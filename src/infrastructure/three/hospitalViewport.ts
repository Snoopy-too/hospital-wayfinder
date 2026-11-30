import * as THREE from 'three';
import type { NavigationEngine } from '../../application/navigationEngine';
import type { HospitalGraph } from '../../domain/graph';
import type { FloorId, HospitalLayout, LanguageMode } from '../../domain/types';
import { buildHospitalScene, type BuiltHospitalScene } from './hospitalBuilder';
import { createHospitalMaterialPalette, type HospitalMaterialPalette } from './materials';
import { WaypointOverlayManager } from './waypointOverlay';

export class HospitalViewport {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;

  private readonly palette: HospitalMaterialPalette;
  private readonly built: BuiltHospitalScene;
  private readonly waypointsOverlay: WaypointOverlayManager;
  private readonly raycaster = new THREE.Raycaster();
  private readonly resizeObserver: ResizeObserver;
  private rafId: number | null = null;
  private lastTime = performance.now();
  private elapsedSec = 0;

  constructor(
    private readonly container: HTMLElement,
    layout: HospitalLayout,
    private readonly graph: HospitalGraph,
    private readonly engine: NavigationEngine,
    initialLang: LanguageMode
  ) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#dbeffa');
    this.scene.fog = new THREE.FogExp2('#f7eee2', 0.0085);

    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 240);
    this.camera = new THREE.PerspectiveCamera(64, w / h, 0.12, 140);
    this.camera.rotation.order = 'YXZ';

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(this.renderer.domElement);

    // Warm anime sunlit lighting rig (zero cold sterile grey shadows!)
    this.setupLighting(layout.floorHeight);

    this.palette = createHospitalMaterialPalette();
    this.built = buildHospitalScene(layout, this.palette, initialLang);
    this.scene.add(this.built.root);

    this.waypointsOverlay = new WaypointOverlayManager(layout);
    this.scene.add(this.waypointsOverlay.group);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.startLoop();
  }

  getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  setLanguage(lang: LanguageMode): void {
    this.built.updateLanguage(lang);
  }

  handleTap(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );

    this.raycaster.setFromCamera(ndc, this.camera);
    const phase = this.engine.getPhase();

    // When inside an elevator cab, check clickable 3D 1F/2F cab buttons first!
    if (phase === 'ELEVATOR_CAB_SELECT') {
      const hits = this.raycaster.intersectObjects(this.built.root.children, true);
      for (const hit of hits) {
        const data = hit.object.userData as {
          interactiveType?: string;
          targetFloor?: FloorId;
        };
        if (data.interactiveType === 'elevator_btn' && data.targetFloor) {
          this.engine.selectElevatorFloor(data.targetFloor);
          return;
        }
      }
      return;
    }

    if (phase !== 'IDLE' && phase !== 'WALKING') {
      return;
    }

    // 1. Check glowing Tap-to-Walk floor pads first (only visible pads on current floor!)
    const padHits = this.raycaster
      .intersectObjects(this.waypointsOverlay.group.children, true)
      .filter((h) => this.isObjectActuallyVisible(h.object));

    // 2. Check 3D interactive hospital elements (elevators, escalators, stairs, room doors/plaques)
    const worldHits = this.raycaster.intersectObjects(this.built.root.children, true);
    let bestWorldHit: {
      distance: number;
      data: Record<string, unknown>;
    } | null = null;

    for (const hit of worldHits) {
      const data = hit.object.userData as Record<string, unknown>;
      if (typeof data.interactiveType === 'string' && hit.distance < 24) {
        bestWorldHit = { distance: hit.distance, data };
        break;
      }
      // Stop raycast through opaque architectural walls so students can't tap through walls!
      if (hit.object instanceof THREE.Mesh && hit.object.visible) {
        const mat = hit.object.material;
        const isTransparent = !Array.isArray(mat) && mat.transparent;
        if (!isTransparent) {
          break;
        }
      }
    }

    const nearestPad = padHits[0];
    // Prefer tapping a floor pad if it's closer (or within 2.5m of a background room hitbox)
    if (
      nearestPad &&
      nearestPad.distance < 26 &&
      (!bestWorldHit || nearestPad.distance <= bestWorldHit.distance + 0.6)
    ) {
      const data = nearestPad.object.userData as { waypointId?: string };
      if (data.waypointId) {
        this.engine.walkToWaypoint(data.waypointId);
        return;
      }
    }

    if (bestWorldHit) {
      const { interactiveType } = bestWorldHit.data;
      if (interactiveType === 'elevator' && typeof bestWorldHit.data.elevatorId === 'string') {
        this.engine.interactWithElevator(bestWorldHit.data.elevatorId);
        return;
      }
      if (interactiveType === 'escalator' && typeof bestWorldHit.data.escalatorId === 'string') {
        this.engine.interactWithEscalator(bestWorldHit.data.escalatorId);
        return;
      }
      if (interactiveType === 'stairs' && typeof bestWorldHit.data.stairId === 'string') {
        this.engine.interactWithStairs(bestWorldHit.data.stairId);
        return;
      }
      if (interactiveType === 'room' && typeof bestWorldHit.data.waypointId === 'string') {
        const doorX = Number(bestWorldHit.data.doorX ?? 0);
        const doorZ = Number(bestWorldHit.data.doorZ ?? 0);
        this.engine.walkToWaypoint(bestWorldHit.data.waypointId, { x: doorX, z: doorZ });
        return;
      }
    }
  }

  dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver.disconnect();
    this.waypointsOverlay.dispose();
    this.palette.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private setupLighting(FH: number): void {
    // Warm sunlit sky + honey-cream ground bounce so shadows feel cozy & anime-bright!
    const hemi = new THREE.HemisphereLight('#fff7e8', '#dfcab4', 1.25);
    this.scene.add(hemi);

    // Golden afternoon sunlight streaming through South Rotunda & Central Courtyard skylight
    const sun = new THREE.DirectionalLight('#fff0d2', 1.35);
    sun.position.set(14, 28, 22);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 75;
    sun.shadow.camera.left = -28;
    sun.shadow.camera.right = 28;
    sun.shadow.camera.top = 28;
    sun.shadow.camera.bottom = -28;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    // Warm indoor fill pools at corridor hubs on both 1F and 2F
    const fillSpots: Array<[number, number, number]> = [
      [0, 3.4, 14],
      [-14, 3.4, 6],
      [14, 3.4, 6],
      [-14, 3.4, -8],
      [14, 3.4, -8],
      [0, FH + 3.4, 14],
      [-14, FH + 3.4, 6],
      [14, FH + 3.4, 6],
      [-14, FH + 3.4, -10],
      [14, FH + 3.4, -10],
    ];

    for (const [lx, ly, lz] of fillSpots) {
      const pt = new THREE.PointLight('#fff4df', 0.65, 22, 1.3);
      pt.position.set(lx, ly, lz);
      this.scene.add(pt);
    }
  }

  private handleResize(): void {
    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private isObjectActuallyVisible(obj: THREE.Object3D): boolean {
    let curr: THREE.Object3D | null = obj;
    while (curr) {
      if (!curr.visible) return false;
      curr = curr.parent;
    }
    return true;
  }

  private startLoop(): void {
    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min((now - this.lastTime) / 1000, 0.08);
      this.lastTime = now;
      this.elapsedSec += dt;

      this.engine.update(dt);
      const snap = this.engine.getSnapshot();

      this.camera.position.set(snap.pose.x, snap.pose.y, snap.pose.z);
      this.camera.rotation.y = snap.pose.yaw;
      this.camera.rotation.x = snap.pose.pitch;

      this.built.updateElevators(this.engine.getElevatorVisualStates());
      this.built.updateAnimations(this.elapsedSec, dt);

      const neighbors = new Set(
        this.graph.getDirectWalkNeighbors(snap.currentWaypointId).map((n) => n.id)
      );
      const hidePads =
        snap.phase === 'ELEVATOR_BOARDING' ||
        snap.phase === 'ELEVATOR_CAB_SELECT' ||
        snap.phase === 'ELEVATOR_TRAVELING' ||
        snap.phase === 'ELEVATOR_EXITING' ||
        snap.phase === 'ESCALATOR_RIDING' ||
        snap.phase === 'STAIRS_CLIMBING';

      this.waypointsOverlay.update(
        this.elapsedSec,
        snap.floor,
        snap.currentWaypointId,
        neighbors,
        hidePads
      );

      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }
}
