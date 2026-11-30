import {
  facingToYaw,
  HospitalGraph,
  lerpAngle,
  normalizeAngle,
  yawFromDelta,
} from '../domain/graph';
import type {
  CameraPose,
  ElevatorDef,
  ElevatorVisualState,
  EscalatorDef,
  FloorId,
  HospitalLayout,
  NavigationPhase,
  NavigationSnapshot,
  StairDef,
  WaypointNode,
} from '../domain/types';
import type { AudioFeedbackPort } from './ports';

type PendingArrivalAction =
  | { type: 'elevator'; elevatorId: string }
  | { type: 'escalator'; escalatorId: string }
  | { type: 'stairs'; stairId: string }
  | { type: 'face_point'; x: number; z: number }
  | null;

function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function clampPitch(pitch: number): number {
  return Math.max(-0.58, Math.min(0.62, pitch));
}

export class NavigationEngine {
  private phase: NavigationPhase = 'IDLE';
  private floor: FloorId = 1;
  private currentWaypointId: string;
  private pose: CameraPose;
  private visitedWaypointIds: string[] = [];
  private statusMessage: string | null = null;
  private statusTimeout = 0;

  // Walking state
  private walkQueue: WaypointNode[] = [];
  private segmentStartPos = { x: 0, z: 0 };
  private segmentEndPos = { x: 0, z: 0 };
  private segmentTargetYaw = 0;
  private segmentDuration = 0;
  private segmentElapsed = 0;
  private walkBobPhase = 0;
  private stepSoundCooldown = 0;
  private pendingAction: PendingArrivalAction = null;

  // Smooth look-snap animation (when user taps Re-center or room plaque)
  private lookSnapActive = false;
  private lookSnapFromYaw = 0;
  private lookSnapToYaw = 0;
  private lookSnapFromPitch = 0;
  private lookSnapToPitch = 0;
  private lookSnapElapsed = 0;
  private lookSnapDuration = 0.35;

  // Elevator state
  private activeElevator: ElevatorDef | null = null;
  private elevatorTargetFloor: FloorId = 2;
  private elevatorStageTime = 0;
  private elevatorSubStage = 0;
  private elevatorStartPose: CameraPose = { x: 0, y: 1.62, z: 0, yaw: 0, pitch: 0 };
  private readonly elevatorVisuals = new Map<string, ElevatorVisualState>();

  // Escalator state
  private activeEscalator: EscalatorDef | null = null;
  private escalatorElapsed = 0;
  private escalatorStartPos = { x: 0, y: 0, z: 0 };
  private escalatorStartYaw = 0;

  // Stairs state
  private activeStair: StairDef | null = null;
  private stairTargetFloor: FloorId = 2;
  private stairElapsed = 0;
  private stairWaypoints: Array<{ x: number; y: number; z: number; yaw: number }> = [];

  private readonly listeners = new Set<(snapshot: NavigationSnapshot) => void>();

  constructor(
    private readonly layout: HospitalLayout,
    private readonly graph: HospitalGraph,
    private readonly audio: AudioFeedbackPort
  ) {
    for (const elev of layout.elevators) {
      this.elevatorVisuals.set(elev.id, {
        elevatorId: elev.id,
        door1FOpen: 0,
        door2FOpen: 0,
        cabFloorProgress: 1.0,
        displayFloor: 1,
        travelDirection: 'idle',
      });
    }

    const defaultPreset = layout.startPresets[0];
    if (!defaultPreset) {
      throw new Error('At least one start preset is required');
    }
    const startWp = graph.getWaypoint(defaultPreset.waypointId);
    this.floor = defaultPreset.floor;
    this.currentWaypointId = startWp.id;
    this.pose = {
      x: startWp.x,
      y: this.floorBaseY(this.floor) + layout.eyeHeight,
      z: startWp.z,
      yaw: defaultPreset.initialYaw,
      pitch: 0,
    };
    this.visitedWaypointIds = [startWp.id];
  }

  subscribe(listener: (snapshot: NavigationSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): NavigationSnapshot {
    return {
      phase: this.phase,
      floor: this.floor,
      currentWaypointId: this.currentWaypointId,
      pose: { ...this.pose },
      activeElevatorId: this.activeElevator?.id ?? null,
      activeEscalatorId: this.activeEscalator?.id ?? null,
      activeStairId: this.activeStair?.id ?? null,
      visitedWaypointIds: [...this.visitedWaypointIds],
      nearbyRooms: this.graph.getRoomsAtWaypoint(this.currentWaypointId),
      statusMessage: this.statusMessage,
    };
  }

  getElevatorVisualStates(): Map<string, ElevatorVisualState> {
    return this.elevatorVisuals;
  }

  getFloor(): FloorId {
    return this.floor;
  }

  getCurrentWaypointId(): string {
    return this.currentWaypointId;
  }

  getPhase(): NavigationPhase {
    return this.phase;
  }

  resetToPreset(presetId: string): void {
    const preset = this.layout.startPresets.find((p) => p.id === presetId) ?? this.layout.startPresets[0];
    if (!preset) return;
    const wp = this.graph.getWaypoint(preset.waypointId);

    this.phase = 'IDLE';
    this.floor = preset.floor;
    this.currentWaypointId = wp.id;
    this.walkQueue = [];
    this.pendingAction = null;
    this.activeElevator = null;
    this.activeEscalator = null;
    this.activeStair = null;
    this.lookSnapActive = false;
    this.pose = {
      x: wp.x,
      y: this.floorBaseY(this.floor) + this.layout.eyeHeight,
      z: wp.z,
      yaw: preset.initialYaw,
      pitch: 0,
    };
    this.visitedWaypointIds = [wp.id];

    // Close all elevator doors gently on reset
    for (const st of this.elevatorVisuals.values()) {
      st.door1FOpen = 0;
      st.door2FOpen = 0;
      st.cabFloorProgress = this.floor === 1 ? 1 : 2;
      st.displayFloor = this.floor;
      st.travelDirection = 'idle';
    }

    this.setTransientMessage(`Started at ${preset.nameEn}`, 2.4);
    this.emit();
  }

  applyLookDelta(deltaYaw: number, deltaPitch: number): void {
    // Allow looking around freely in IDLE, WALKING, ELEVATOR_CAB_SELECT, ESCALATOR_RIDING
    if (
      this.phase === 'ELEVATOR_BOARDING' ||
      this.phase === 'ELEVATOR_EXITING' ||
      this.phase === 'STAIRS_CLIMBING'
    ) {
      return;
    }
    this.lookSnapActive = false;
    this.pose.yaw = normalizeAngle(this.pose.yaw + deltaYaw);
    this.pose.pitch = clampPitch(this.pose.pitch + deltaPitch);
  }

  /**
   * Gently turns the student toward the corridor direction closest to their current view,
   * or toward a specific connected neighbor.
   */
  recenterLook(): void {
    if (this.phase !== 'IDLE') return;
    const current = this.graph.getWaypoint(this.currentWaypointId);
    const neighbors = this.graph.getDirectWalkNeighbors(this.currentWaypointId);
    if (neighbors.length === 0) return;

    let bestYaw = this.pose.yaw;
    let smallestDiff = Infinity;
    for (const n of neighbors) {
      const targetYaw = yawFromDelta(n.x - current.x, n.z - current.z);
      const diff = Math.abs(normalizeAngle(targetYaw - this.pose.yaw));
      if (diff < smallestDiff) {
        smallestDiff = diff;
        bestYaw = targetYaw;
      }
    }

    this.startLookSnap(bestYaw, 0);
    this.audio.playTap();
  }

  quickTurn(direction: 'left' | 'right' | 'around'): void {
    if (this.phase !== 'IDLE' && this.phase !== 'ELEVATOR_CAB_SELECT') return;

    const currentYaw = this.pose.yaw;
    const cardinalAxes = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

    // Collect exact pathway yaws from current waypoint (hallways + escalators/elevators/stairs)
    const pathwayYaws: number[] = [];
    if (this.phase === 'IDLE') {
      const current = this.graph.getWaypoint(this.currentWaypointId);
      for (const n of this.graph.getDirectWalkNeighbors(this.currentWaypointId)) {
        pathwayYaws.push(yawFromDelta(n.x - current.x, n.z - current.z));
      }
      if (current.transportId) {
        const elev = this.layout.elevators.find((e) => e.id === current.transportId);
        if (elev) {
          pathwayYaws.push(normalizeAngle(facingToYaw(elev.facing) + Math.PI));
        }
        const esc = this.layout.escalators.find((e) => e.id === current.transportId);
        if (esc) {
          pathwayYaws.push(esc.exitYaw);
        }
        const stair = this.layout.stairs.find((s) => s.id === current.transportId);
        if (stair) {
          pathwayYaws.push(normalizeAngle(facingToYaw(stair.facing) + Math.PI));
        }
      }
    }

    const targetYaw =
      direction === 'around'
        ? this.pickNearestAroundYaw(currentYaw, pathwayYaws, cardinalAxes)
        : this.pickNearestTurnYaw(direction, currentYaw, pathwayYaws, cardinalAxes);

    this.startLookSnap(targetYaw, 0);
    this.audio.playTap();
  }

  private pickNearestTurnYaw(
    direction: 'left' | 'right',
    currentYaw: number,
    pathwayYaws: number[],
    cardinalAxes: number[]
  ): number {
    // Small 8° deadzone so already-aligned views advance to the next pathway rather than staying put
    const minAngle = 0.14;
    const maxAngle = 2.35; // ~135°
    const sign = direction === 'left' ? 1 : -1;

    const findBestInPool = (pool: number[]): number | null => {
      let bestYaw: number | null = null;
      let smallestAbsDelta = Infinity;
      for (const candidate of pool) {
        const delta = normalizeAngle(candidate - currentYaw);
        if (delta * sign > minAngle && Math.abs(delta) <= maxAngle) {
          if (Math.abs(delta) < smallestAbsDelta) {
            smallestAbsDelta = Math.abs(delta);
            bestYaw = candidate;
          }
        }
      }
      return bestYaw;
    };

    // Prefer snapping to an actual hallway/escalator pathway; fall back to cardinal 90° grid (e.g. side doors or inside cab)
    return (
      findBestInPool(pathwayYaws) ??
      findBestInPool(cardinalAxes) ??
      normalizeAngle(currentYaw + sign * (Math.PI / 2))
    );
  }

  private pickNearestAroundYaw(
    currentYaw: number,
    pathwayYaws: number[],
    cardinalAxes: number[]
  ): number {
    const idealOpposite = normalizeAngle(currentYaw + Math.PI);
    const pool = pathwayYaws.length > 0 ? pathwayYaws : cardinalAxes;
    let bestYaw = idealOpposite;
    let smallestDiff = Infinity;
    for (const candidate of pool) {
      const diff = Math.abs(normalizeAngle(candidate - idealOpposite));
      if (diff < smallestDiff && diff < 1.1) {
        smallestDiff = diff;
        bestYaw = candidate;
      }
    }
    return bestYaw;
  }

  /**
   * Tap-to-Walk to any waypoint on the current floor.
   */
  walkToWaypoint(targetWaypointId: string, facePointAfter?: { x: number; z: number }): void {
    if (this.phase !== 'IDLE' && this.phase !== 'WALKING') {
      return;
    }
    const target = this.graph.getWaypoint(targetWaypointId);
    if (target.floor !== this.floor) {
      return;
    }

    if (target.id === this.currentWaypointId && this.phase === 'IDLE') {
      if (facePointAfter) {
        const yaw = yawFromDelta(facePointAfter.x - this.pose.x, facePointAfter.z - this.pose.z);
        this.startLookSnap(yaw, 0);
      }
      return;
    }

    const path = this.graph.findSameFloorWalkPath(this.currentWaypointId, target.id);
    if (path.length <= 1) {
      return;
    }

    this.audio.playTap();
    this.pendingAction = facePointAfter
      ? { type: 'face_point', x: facePointAfter.x, z: facePointAfter.z }
      : null;
    this.beginWalkPath(path.slice(1));
  }

  /**
   * Tap an elevator door/call button: walks to the lobby first if needed, then opens doors & boards.
   */
  interactWithElevator(elevatorId: string): void {
    if (this.phase !== 'IDLE' && this.phase !== 'WALKING') return;
    const elev = this.layout.elevators.find((e) => e.id === elevatorId);
    if (!elev) return;

    const lobbyWpId = this.floor === 1 ? elev.lobbyWaypoint1F : elev.lobbyWaypoint2F;
    if (this.currentWaypointId === lobbyWpId && this.phase === 'IDLE') {
      this.startElevatorBoarding(elev);
      return;
    }

    const path = this.graph.findSameFloorWalkPath(this.currentWaypointId, lobbyWpId);
    if (path.length > 1) {
      this.audio.playTap();
      this.pendingAction = { type: 'elevator', elevatorId };
      this.beginWalkPath(path.slice(1));
    }
  }

  /**
   * Called when student taps 1F or 2F button inside the elevator cab (3D button or HUD panel).
   */
  selectElevatorFloor(targetFloor: FloorId): void {
    if (this.phase !== 'ELEVATOR_CAB_SELECT' || !this.activeElevator) return;
    this.audio.playButtonBeep();

    if (targetFloor === this.floor) {
      // Same floor selected -> step smoothly back out
      this.startElevatorExit();
      return;
    }

    this.elevatorTargetFloor = targetFloor;
    this.phase = 'ELEVATOR_TRAVELING';
    this.elevatorStageTime = 0;
    this.elevatorSubStage = 0;
    this.audio.playDoorSlide();
    this.setTransientMessage(
      targetFloor === 2 ? 'Going up to 2F...' : 'Going down to 1F...',
      2.6
    );
    this.emit();
  }

  exitElevatorNow(): void {
    if (this.phase !== 'ELEVATOR_CAB_SELECT' || !this.activeElevator) return;
    this.audio.playTap();
    this.startElevatorExit();
  }

  /**
   * Tap an escalator: checks direction, walks to entry, rides smoothly between 1F and 2F.
   */
  interactWithEscalator(escalatorId: string): void {
    if (this.phase !== 'IDLE' && this.phase !== 'WALKING') return;
    const esc = this.layout.escalators.find((e) => e.id === escalatorId);
    if (!esc) return;

    if (esc.startFloor !== this.floor) {
      const hint =
        this.floor === 1
          ? 'That escalator comes DOWN from 2F! Tap the UP escalator right beside it.'
          : 'That escalator comes UP from 1F! Tap the DOWN escalator right beside it.';
      this.setTransientMessage(hint, 3.2);
      this.emit();
      return;
    }

    if (this.currentWaypointId === esc.entryWaypointId && this.phase === 'IDLE') {
      this.startEscalatorRide(esc);
      return;
    }

    const path = this.graph.findSameFloorWalkPath(this.currentWaypointId, esc.entryWaypointId);
    if (path.length > 1) {
      this.audio.playTap();
      this.pendingAction = { type: 'escalator', escalatorId };
      this.beginWalkPath(path.slice(1));
    }
  }

  /**
   * Tap the West Stairwell: walks to stairwell door and climbs/descends smoothly.
   */
  interactWithStairs(stairId: string): void {
    if (this.phase !== 'IDLE' && this.phase !== 'WALKING') return;
    const stair = this.layout.stairs.find((s) => s.id === stairId);
    if (!stair) return;

    const entryWp = this.floor === 1 ? stair.waypoint1F : stair.waypoint2F;
    if (this.currentWaypointId === entryWp && this.phase === 'IDLE') {
      this.startStairClimb(stair);
      return;
    }

    const path = this.graph.findSameFloorWalkPath(this.currentWaypointId, entryWp);
    if (path.length > 1) {
      this.audio.playTap();
      this.pendingAction = { type: 'stairs', stairId };
      this.beginWalkPath(path.slice(1));
    }
  }

  /**
   * Per-frame animation update.
   */
  update(dt: number): void {
    const safeDt = Math.min(dt, 0.08);

    if (this.statusTimeout > 0) {
      this.statusTimeout -= safeDt;
      if (this.statusTimeout <= 0) {
        this.statusMessage = null;
        this.emit();
      }
    }

    if (this.lookSnapActive) {
      this.lookSnapElapsed += safeDt;
      const t = easeInOutCubic(this.lookSnapElapsed / this.lookSnapDuration);
      this.pose.yaw = lerpAngle(this.lookSnapFromYaw, this.lookSnapToYaw, t);
      this.pose.pitch =
        this.lookSnapFromPitch + (this.lookSnapToPitch - this.lookSnapFromPitch) * t;
      if (this.lookSnapElapsed >= this.lookSnapDuration) {
        this.lookSnapActive = false;
      }
    }

    // Gently close any doors of inactive elevators
    for (const [id, vis] of this.elevatorVisuals.entries()) {
      if (this.activeElevator?.id !== id) {
        vis.door1FOpen = Math.max(0, vis.door1FOpen - safeDt * 1.4);
        vis.door2FOpen = Math.max(0, vis.door2FOpen - safeDt * 1.4);
        vis.travelDirection = 'idle';
      }
    }

    switch (this.phase) {
      case 'WALKING':
        this.updateWalking(safeDt);
        break;
      case 'ELEVATOR_BOARDING':
        this.updateElevatorBoarding(safeDt);
        break;
      case 'ELEVATOR_TRAVELING':
        this.updateElevatorTraveling(safeDt);
        break;
      case 'ELEVATOR_EXITING':
        this.updateElevatorExiting(safeDt);
        break;
      case 'ESCALATOR_RIDING':
        this.updateEscalatorRide(safeDt);
        break;
      case 'STAIRS_CLIMBING':
        this.updateStairClimb(safeDt);
        break;
      default:
        break;
    }
  }

  private floorBaseY(floor: FloorId): number {
    return (floor - 1) * this.layout.floorHeight;
  }

  private setTransientMessage(msg: string, durationSec: number): void {
    this.statusMessage = msg;
    this.statusTimeout = durationSec;
  }

  private startLookSnap(targetYaw: number, targetPitch: number): void {
    this.lookSnapActive = true;
    this.lookSnapFromYaw = this.pose.yaw;
    this.lookSnapToYaw = targetYaw;
    this.lookSnapFromPitch = this.pose.pitch;
    this.lookSnapToPitch = clampPitch(targetPitch);
    this.lookSnapElapsed = 0;
    this.lookSnapDuration = 0.34;
  }

  private beginWalkPath(queue: WaypointNode[]): void {
    if (queue.length === 0) return;
    this.walkQueue = [...queue];
    this.phase = 'WALKING';
    this.lookSnapActive = false;
    this.startNextWalkSegment();
    this.emit();
  }

  private startNextWalkSegment(): void {
    const nextWp = this.walkQueue[0];
    if (!nextWp) return;

    this.segmentStartPos = { x: this.pose.x, z: this.pose.z };
    this.segmentEndPos = { x: nextWp.x, z: nextWp.z };
    const dist = Math.hypot(
      this.segmentEndPos.x - this.segmentStartPos.x,
      this.segmentEndPos.z - this.segmentStartPos.z
    );
    this.segmentTargetYaw = yawFromDelta(
      this.segmentEndPos.x - this.segmentStartPos.x,
      this.segmentEndPos.z - this.segmentStartPos.z
    );
    // Natural anime brisk stroll (~4.2 m/s), capped cleanly for crisp feel
    this.segmentDuration = Math.max(0.32, dist / 4.2);
    this.segmentElapsed = 0;
  }

  private updateWalking(dt: number): void {
    const nextWp = this.walkQueue[0];
    if (!nextWp) {
      this.phase = 'IDLE';
      this.emit();
      return;
    }

    this.segmentElapsed += dt;
    const rawT = Math.min(1, this.segmentElapsed / this.segmentDuration);
    const t =
      this.walkQueue.length > 1
        ? rawT // keep silky constant momentum across multi-waypoint corridors
        : easeInOutCubic(rawT);

    this.pose.x = this.segmentStartPos.x + (this.segmentEndPos.x - this.segmentStartPos.x) * t;
    this.pose.z = this.segmentStartPos.z + (this.segmentEndPos.z - this.segmentStartPos.z) * t;

    // Subtle natural walking bob
    this.walkBobPhase += dt * 9.0;
    const bobAmp = this.walkQueue.length === 1 ? Math.sin(rawT * Math.PI) * 0.035 : 0.032;
    this.pose.y =
      this.floorBaseY(this.floor) + this.layout.eyeHeight + Math.sin(this.walkBobPhase) * bobAmp;

    // Gently steer heading along corridor while still allowing subtle manual look
    const turnBlend = Math.min(1, dt * 6.5);
    this.pose.yaw = lerpAngle(this.pose.yaw, this.segmentTargetYaw, turnBlend);
    this.pose.pitch += (0 - this.pose.pitch) * Math.min(1, dt * 4.5);

    this.stepSoundCooldown -= dt;
    if (this.stepSoundCooldown <= 0) {
      this.audio.playStep();
      this.stepSoundCooldown = 0.44;
    }

    if (rawT >= 1) {
      this.currentWaypointId = nextWp.id;
      this.pose.x = nextWp.x;
      this.pose.z = nextWp.z;
      this.pose.y = this.floorBaseY(this.floor) + this.layout.eyeHeight;

      if (this.visitedWaypointIds[this.visitedWaypointIds.length - 1] !== nextWp.id) {
        this.visitedWaypointIds.push(nextWp.id);
      }

      this.walkQueue.shift();
      if (this.walkQueue.length > 0) {
        this.startNextWalkSegment();
        this.emit();
      } else {
        this.phase = 'IDLE';
        const action = this.pendingAction;
        this.pendingAction = null;
        this.emit();

        if (action?.type === 'elevator') {
          const elev = this.layout.elevators.find((e) => e.id === action.elevatorId);
          if (elev) this.startElevatorBoarding(elev);
        } else if (action?.type === 'escalator') {
          const esc = this.layout.escalators.find((e) => e.id === action.escalatorId);
          if (esc) this.startEscalatorRide(esc);
        } else if (action?.type === 'stairs') {
          const stair = this.layout.stairs.find((s) => s.id === action.stairId);
          if (stair) this.startStairClimb(stair);
        } else if (action?.type === 'face_point') {
          const yaw = yawFromDelta(action.x - this.pose.x, action.z - this.pose.z);
          this.startLookSnap(yaw, 0);
        }
      }
    }
  }

  private startElevatorBoarding(elev: ElevatorDef): void {
    this.activeElevator = elev;
    this.phase = 'ELEVATOR_BOARDING';
    this.elevatorStageTime = 0;
    this.elevatorSubStage = 0;
    this.elevatorStartPose = { ...this.pose };

    const vis = this.elevatorVisuals.get(elev.id);
    if (vis) {
      vis.cabFloorProgress = this.floor === 1 ? 1.0 : 2.0;
      vis.displayFloor = this.floor;
      vis.travelDirection = 'idle';
    }

    this.audio.playElevatorChime();
    this.audio.playDoorSlide();
    this.setTransientMessage(`Opening ${elev.nameEn}...`, 2.0);
    this.emit();
  }

  private updateElevatorBoarding(dt: number): void {
    const elev = this.activeElevator;
    if (!elev) return;
    const vis = this.elevatorVisuals.get(elev.id);
    if (!vis) return;

    this.elevatorStageTime += dt;
    const baseY = this.floorBaseY(this.floor) + this.layout.eyeHeight;
    // Direction looking INTO the elevator cab (opposite of facing out)
    const outYaw = facingToYaw(elev.facing);
    const inYaw = normalizeAngle(outYaw + Math.PI);

    if (this.elevatorSubStage === 0) {
      // Doors slide open (0.0 -> 0.72s) while facing elevator entrance
      const t = easeInOutCubic(this.elevatorStageTime / 0.72);
      if (this.floor === 1) vis.door1FOpen = t;
      else vis.door2FOpen = t;

      this.pose.yaw = lerpAngle(this.elevatorStartPose.yaw, inYaw, t);
      this.pose.pitch = this.elevatorStartPose.pitch * (1 - t);

      if (this.elevatorStageTime >= 0.72) {
        this.elevatorSubStage = 1;
        this.elevatorStageTime = 0;
        this.elevatorStartPose = { ...this.pose };
      }
    } else if (this.elevatorSubStage === 1) {
      // Smoothly step inside cab (0.0 -> 0.75s)
      const t = easeInOutCubic(this.elevatorStageTime / 0.75);
      this.pose.x = this.elevatorStartPose.x + (elev.cabX - this.elevatorStartPose.x) * t;
      this.pose.z = this.elevatorStartPose.z + (elev.cabZ - this.elevatorStartPose.z) * t;
      this.pose.y = baseY + Math.sin(t * Math.PI * 2) * 0.02;

      if (this.elevatorStageTime >= 0.75) {
        this.elevatorSubStage = 2;
        this.elevatorStageTime = 0;
        this.elevatorStartPose = { ...this.pose };
      }
    } else {
      // Turn around inside cab to face the doors & glowing 1F/2F button panel (0.0 -> 0.55s)
      const t = easeInOutCubic(this.elevatorStageTime / 0.55);
      this.pose.x = elev.cabX;
      this.pose.z = elev.cabZ;
      this.pose.y = baseY;
      this.pose.yaw = lerpAngle(this.elevatorStartPose.yaw, outYaw, t);

      if (this.elevatorStageTime >= 0.55) {
        this.phase = 'ELEVATOR_CAB_SELECT';
        this.setTransientMessage('Inside elevator — tap 1F or 2F!', 4.0);
        this.emit();
      }
    }
  }

  private updateElevatorTraveling(dt: number): void {
    const elev = this.activeElevator;
    if (!elev) return;
    const vis = this.elevatorVisuals.get(elev.id);
    if (!vis) return;

    this.elevatorStageTime += dt;
    const startFloor = this.floor;
    const targetFloor = this.elevatorTargetFloor;
    const startY = this.floorBaseY(startFloor) + this.layout.eyeHeight;
    const endY = this.floorBaseY(targetFloor) + this.layout.eyeHeight;

    if (this.elevatorSubStage === 0) {
      // Slide doors smoothly closed (0.72s)
      const t = easeInOutCubic(this.elevatorStageTime / 0.72);
      if (startFloor === 1) vis.door1FOpen = 1 - t;
      else vis.door2FOpen = 1 - t;

      if (this.elevatorStageTime >= 0.72) {
        this.elevatorSubStage = 1;
        this.elevatorStageTime = 0;
        vis.travelDirection = targetFloor > startFloor ? 'up' : 'down';
      }
    } else if (this.elevatorSubStage === 1) {
      // Ride smoothly up/down between 1F and 2F (1.65s)
      const t = easeInOutCubic(this.elevatorStageTime / 1.65);
      this.pose.y = startY + (endY - startY) * t;
      vis.cabFloorProgress = startFloor + (targetFloor - startFloor) * t;
      vis.displayFloor = t > 0.55 ? targetFloor : startFloor;

      if (this.elevatorStageTime >= 1.65) {
        this.floor = targetFloor;
        vis.cabFloorProgress = targetFloor;
        vis.displayFloor = targetFloor;
        vis.travelDirection = 'idle';
        this.elevatorSubStage = 2;
        this.elevatorStageTime = 0;
        this.audio.playElevatorChime();
        this.audio.playDoorSlide();
        this.setTransientMessage(`Arrived on ${targetFloor}F!`, 2.0);
        this.emit();
      }
    } else {
      // Open destination floor doors (0.72s)
      const t = easeInOutCubic(this.elevatorStageTime / 0.72);
      if (targetFloor === 1) vis.door1FOpen = t;
      else vis.door2FOpen = t;

      if (this.elevatorStageTime >= 0.72) {
        this.startElevatorExit();
      }
    }
  }

  private startElevatorExit(): void {
    const elev = this.activeElevator;
    if (!elev) return;
    this.phase = 'ELEVATOR_EXITING';
    this.elevatorStageTime = 0;
    this.elevatorStartPose = { ...this.pose };
    this.emit();
  }

  private updateElevatorExiting(dt: number): void {
    const elev = this.activeElevator;
    if (!elev) return;
    const vis = this.elevatorVisuals.get(elev.id);
    if (!vis) return;

    const lobbyWpId = this.floor === 1 ? elev.lobbyWaypoint1F : elev.lobbyWaypoint2F;
    const lobbyWp = this.graph.getWaypoint(lobbyWpId);
    const outYaw = facingToYaw(elev.facing);

    this.elevatorStageTime += dt;
    const t = easeInOutCubic(this.elevatorStageTime / 0.78);
    this.pose.x = this.elevatorStartPose.x + (lobbyWp.x - this.elevatorStartPose.x) * t;
    this.pose.z = this.elevatorStartPose.z + (lobbyWp.z - this.elevatorStartPose.z) * t;
    this.pose.y =
      this.floorBaseY(this.floor) + this.layout.eyeHeight + Math.sin(t * Math.PI * 2) * 0.02;
    this.pose.yaw = lerpAngle(this.elevatorStartPose.yaw, outYaw, t);
    this.pose.pitch = this.elevatorStartPose.pitch * (1 - t);

    if (this.elevatorStageTime >= 0.78) {
      this.currentWaypointId = lobbyWp.id;
      this.pose.x = lobbyWp.x;
      this.pose.z = lobbyWp.z;
      this.pose.y = this.floorBaseY(this.floor) + this.layout.eyeHeight;
      this.pose.yaw = outYaw;
      this.pose.pitch = 0;
      if (this.visitedWaypointIds[this.visitedWaypointIds.length - 1] !== lobbyWp.id) {
        this.visitedWaypointIds.push(lobbyWp.id);
      }

      this.activeElevator = null;
      this.phase = 'IDLE';
      this.audio.playDoorSlide();
      this.emit();
    }
  }

  private startEscalatorRide(esc: EscalatorDef): void {
    this.activeEscalator = esc;
    this.phase = 'ESCALATOR_RIDING';
    this.escalatorElapsed = 0;
    this.escalatorStartPos = { x: this.pose.x, y: this.pose.y, z: this.pose.z };
    this.escalatorStartYaw = this.pose.yaw;
    this.setTransientMessage(
      esc.direction === 'up' ? 'Riding escalator up to 2F...' : 'Riding escalator down to 1F...',
      2.6
    );
    this.emit();
  }

  private updateEscalatorRide(dt: number): void {
    const esc = this.activeEscalator;
    if (!esc) return;

    this.escalatorElapsed += dt;
    const duration = 2.6;
    const t = Math.min(1, this.escalatorElapsed / duration);
    const exitWp = this.graph.getWaypoint(esc.exitWaypointId);

    const startY = this.floorBaseY(esc.startFloor) + this.layout.eyeHeight;
    const endY = this.floorBaseY(esc.endFloor) + this.layout.eyeHeight;

    // Phase 1 (0..0.15): step onto escalator; Phase 2 (0.15..0.85): steady diagonal glide; Phase 3 (0.85..1): step off
    if (t < 0.15) {
      const k = easeInOutCubic(t / 0.15);
      this.pose.x = this.escalatorStartPos.x + (esc.x - this.escalatorStartPos.x) * k;
      this.pose.z = this.escalatorStartPos.z + (esc.startZ - this.escalatorStartPos.z) * k;
      this.pose.y = startY;
      this.pose.yaw = lerpAngle(this.escalatorStartYaw, esc.exitYaw, k);
    } else if (t < 0.85) {
      const k = (t - 0.15) / 0.7;
      this.pose.x = esc.x;
      this.pose.z = esc.startZ + (esc.endZ - esc.startZ) * k;
      this.pose.y = startY + (endY - startY) * k;
      // Gently align toward travel direction while riding
      this.pose.yaw = lerpAngle(this.pose.yaw, esc.exitYaw, Math.min(1, dt * 2.5));
    } else {
      const k = easeInOutCubic((t - 0.85) / 0.15);
      this.pose.x = esc.x + (exitWp.x - esc.x) * k;
      this.pose.z = esc.endZ + (exitWp.z - esc.endZ) * k;
      this.pose.y = endY;
    }

    if (t >= 1) {
      this.floor = esc.endFloor;
      this.currentWaypointId = exitWp.id;
      this.pose.x = exitWp.x;
      this.pose.z = exitWp.z;
      this.pose.y = endY;
      this.pose.yaw = esc.exitYaw;
      this.pose.pitch = 0;
      if (this.visitedWaypointIds[this.visitedWaypointIds.length - 1] !== exitWp.id) {
        this.visitedWaypointIds.push(exitWp.id);
      }
      this.activeEscalator = null;
      this.phase = 'IDLE';
      this.audio.playStep();
      this.setTransientMessage(`Arrived on ${this.floor}F!`, 2.0);
      this.emit();
    }
  }

  private startStairClimb(stair: StairDef): void {
    this.activeStair = stair;
    this.stairTargetFloor = this.floor === 1 ? 2 : 1;
    this.phase = 'STAIRS_CLIMBING';
    this.stairElapsed = 0;

    const y0 = this.floorBaseY(this.floor) + this.layout.eyeHeight;
    const y1 = this.floorBaseY(this.stairTargetFloor) + this.layout.eyeHeight;
    const yMid = (y0 + y1) / 2;

    const exitWp = this.graph.getWaypoint(
      this.stairTargetFloor === 1 ? stair.waypoint1F : stair.waypoint2F
    );

    // Switchback inside West Stairwell bay (x: -22 to -27.2, z: -3.2 to +1.0)
    this.stairWaypoints = [
      { x: this.pose.x, y: y0, z: this.pose.z, yaw: Math.PI / 2 }, // facing West into stairwell
      { x: -23.0, y: y0, z: -2.4, yaw: Math.PI / 2 },
      { x: -26.4, y: yMid, z: -2.4, yaw: Math.PI }, // mid landing facing South
      { x: -26.4, y: yMid, z: 0.4, yaw: -Math.PI / 2 }, // turn back East
      { x: -23.0, y: y1, z: 0.4, yaw: -Math.PI / 2 },
      { x: exitWp.x, y: y1, z: exitWp.z, yaw: -Math.PI / 2 }, // step out facing East into corridor
    ];

    this.setTransientMessage(
      this.stairTargetFloor === 2 ? 'Walking up West Stairs to 2F...' : 'Walking down West Stairs to 1F...',
      2.6
    );
    this.emit();
  }

  private updateStairClimb(dt: number): void {
    const stair = this.activeStair;
    if (!stair || this.stairWaypoints.length < 2) return;

    this.stairElapsed += dt;
    const totalDuration = 2.6;
    const u = Math.min(1, this.stairElapsed / totalDuration);
    const segments = this.stairWaypoints.length - 1;
    const scaled = u * segments;
    const idx = Math.min(segments - 1, Math.floor(scaled));
    const localT = easeInOutCubic(scaled - idx);

    const a = this.stairWaypoints[idx];
    const b = this.stairWaypoints[idx + 1];
    if (!a || !b) return;

    this.pose.x = a.x + (b.x - a.x) * localT;
    this.pose.y = a.y + (b.y - a.y) * localT + Math.sin(this.stairElapsed * 12) * 0.035;
    this.pose.z = a.z + (b.z - a.z) * localT;
    this.pose.yaw = lerpAngle(a.yaw, b.yaw, localT);
    this.pose.pitch = 0;

    this.stepSoundCooldown -= dt;
    if (this.stepSoundCooldown <= 0) {
      this.audio.playStep();
      this.stepSoundCooldown = 0.34;
    }

    if (u >= 1) {
      this.floor = this.stairTargetFloor;
      const exitWp = this.graph.getWaypoint(
        this.floor === 1 ? stair.waypoint1F : stair.waypoint2F
      );
      this.currentWaypointId = exitWp.id;
      this.pose.x = exitWp.x;
      this.pose.y = this.floorBaseY(this.floor) + this.layout.eyeHeight;
      this.pose.z = exitWp.z;
      this.pose.yaw = facingToYaw(stair.facing);
      this.pose.pitch = 0;
      if (this.visitedWaypointIds[this.visitedWaypointIds.length - 1] !== exitWp.id) {
        this.visitedWaypointIds.push(exitWp.id);
      }

      this.activeStair = null;
      this.phase = 'IDLE';
      this.setTransientMessage(`Arrived on ${this.floor}F!`, 2.0);
      this.emit();
    }
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }
}
