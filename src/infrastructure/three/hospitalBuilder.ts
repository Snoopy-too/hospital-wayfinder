import * as THREE from 'three';
import type {
  ElevatorDef,
  ElevatorVisualState,
  EscalatorDef,
  FloorId,
  HospitalLayout,
  LanguageMode,
  RoomIcon,
} from '../../domain/types';
import {
  createElevatorDisplayTexture,
  createOverheadLandmarkSignTexture,
  createRoomSignTexture,
  createSkyDomeTexture,
  createWarmFloorTexture,
} from '../textures/animeCanvasTextures';
import type { HospitalMaterialPalette } from './materials';
import {
  type AnimatedNpcHandle,
  createAnimeNpc,
  createCircularInfoDesk,
  createPaymentKiosk,
  createPottedPlant,
  createRoomStorefrontMesh,
  createSakuraTree,
  createVendingMachine,
  createWaitingBench,
  type UpdatableSignHandle,
} from './propsBuilder';

export interface ElevatorRig {
  def: ElevatorDef;
  cabGroup: THREE.Group;
  door1FLeft: THREE.Mesh;
  door1FRight: THREE.Mesh;
  door2FLeft: THREE.Mesh;
  door2FRight: THREE.Mesh;
  doorHalfWidth: number;
  displayMaterials: THREE.MeshStandardMaterial[];
  lastDisplayKey: string;
}

export interface EscalatorStepRig {
  def: EscalatorDef;
  steps: THREE.Mesh[];
  phase: number;
}

export interface OverheadSignHandle {
  titleEn: string;
  titleJa: string;
  accentHex: string;
  icon: RoomIcon;
  material: THREE.MeshStandardMaterial;
}

export interface PetalParticleState {
  mesh: THREE.InstancedMesh;
  seeds: Array<{ x: number; y: number; z: number; speed: number; phase: number; radius: number }>;
}

export interface BuiltHospitalScene {
  root: THREE.Group;
  elevators: Map<string, ElevatorRig>;
  escalators: EscalatorStepRig[];
  npcs: AnimatedNpcHandle[];
  roomSigns: UpdatableSignHandle[];
  overheadSigns: OverheadSignHandle[];
  petals: PetalParticleState;
  updateLanguage: (lang: LanguageMode) => void;
  updateElevators: (states: Map<string, ElevatorVisualState>) => void;
  updateAnimations: (elapsedSec: number, dt: number) => void;
}

export function buildHospitalScene(
  layout: HospitalLayout,
  palette: HospitalMaterialPalette,
  initialLang: LanguageMode
): BuiltHospitalScene {
  const root = new THREE.Group();
  const roomSigns: UpdatableSignHandle[] = [];
  const overheadSigns: OverheadSignHandle[] = [];
  const elevators = new Map<string, ElevatorRig>();
  const escalators: EscalatorStepRig[] = [];
  const npcs: AnimatedNpcHandle[] = [];

  const FH = layout.floorHeight; // 4.6m
  const CH = layout.ceilingHeight; // 4.0m
  const SLAB_H = FH - CH; // 0.6m

  // 1. Anime Sky Dome & Sunny Outdoor Garden Plaza (seen through panoramic glass & skylight!)
  buildSkyAndOutdoorGarden(root, palette);

  // 2. Floor & Ceiling Structural Slabs (with clean Central Atrium void on 2F!)
  buildFloorsAndCeilings(root, layout, palette, FH, CH, SLAB_H);

  // 3. Architectural Corridor Walls on 1F and 2F
  buildFloorWalls(root, 1, 0, CH, palette);
  buildFloorWalls(root, 2, FH, CH, palette);

  // 4. Sunlit Central Courtyard (1F garden + 2F glass balcony + soaring Sakura tree + falling petals!)
  const petals = buildCourtyardAtrium(root, palette, FH);

  // 5. Working Interactive Elevators (Central & East — full cabs, sliding doors, glowing buttons!)
  for (const elevDef of layout.elevators) {
    const rig = buildInteractiveElevator(elevDef, FH, CH, palette);
    root.add(rig.root);
    elevators.set(elevDef.id, rig.handle);
  }

  // 6. Animated Central Escalators (UP & DOWN)
  for (const escDef of layout.escalators) {
    const rig = buildInteractiveEscalator(escDef, FH, palette);
    root.add(rig.root);
    escalators.push(rig.handle);
  }

  // 7. West Sunlit Switchback Stairwell
  for (const stairDef of layout.stairs) {
    root.add(buildWestStairwell(stairDef, FH, CH, palette));
  }

  // 8. All 1F & 2F Room Storefronts & Tappable Anime Plaques
  for (const room of layout.rooms) {
    const storefront = createRoomStorefrontMesh(room, palette, initialLang, roomSigns);
    root.add(storefront);
  }

  // 9. Non-Spoiler Overhead Hanging Landmark Signs (Elevators, Escalator, Stairs, Restrooms)
  buildLandmarkOverheadSigns(root, FH, initialLang, overheadSigns, palette);

  // 10. Cozy Anime Interior Props (Circular Info Desk, Benches, Potted Plants, Vending Machines, Kiosks, Artwork)
  buildInteriorProps(root, palette, FH);

  // 11. Articulated Friendly Anime Staff & Visitor NPCs
  layout.npcs.forEach((npc, idx) => {
    const handle = createAnimeNpc(npc, idx);
    handle.baseY = (npc.floor - 1) * FH;
    handle.group.position.y = handle.baseY;
    root.add(handle.group);
    npcs.push(handle);
  });

  // 12. Warm Ceiling Light Panels along corridors
  buildCeilingLightPanels(root, palette, 0, CH);
  buildCeilingLightPanels(root, palette, FH, CH);

  const dummy = new THREE.Object3D();

  return {
    root,
    elevators,
    escalators,
    npcs,
    roomSigns,
    overheadSigns,
    petals,

    updateLanguage(lang: LanguageMode): void {
      for (const entry of roomSigns) {
        const oldMap = entry.material.map;
        const newTex = createRoomSignTexture(entry.room, lang);
        entry.material.map = newTex;
        entry.material.emissiveMap = newTex;
        entry.material.needsUpdate = true;
        oldMap?.dispose();
      }
      for (const oh of overheadSigns) {
        const oldMap = oh.material.map;
        const newTex = createOverheadLandmarkSignTexture(
          oh.titleEn,
          oh.titleJa,
          oh.accentHex,
          oh.icon,
          lang
        );
        oh.material.map = newTex;
        oh.material.emissiveMap = newTex;
        oh.material.needsUpdate = true;
        oldMap?.dispose();
      }
    },

    updateElevators(states: Map<string, ElevatorVisualState>): void {
      for (const [id, st] of states.entries()) {
        const rig = elevators.get(id);
        if (!rig) continue;

        // Smoothly move cab Y from 0.0 (1F) to FH (2F)
        rig.cabGroup.position.y = (st.cabFloorProgress - 1.0) * FH;

        // Slide twin doors smoothly apart in local X
        const slideOffset = rig.doorHalfWidth * 0.92;
        rig.door1FLeft.position.x = -rig.doorHalfWidth / 2 - st.door1FOpen * slideOffset;
        rig.door1FRight.position.x = rig.doorHalfWidth / 2 + st.door1FOpen * slideOffset;

        rig.door2FLeft.position.x = -rig.doorHalfWidth / 2 - st.door2FOpen * slideOffset;
        rig.door2FRight.position.x = rig.doorHalfWidth / 2 + st.door2FOpen * slideOffset;

        const key = `${st.displayFloor}_${st.travelDirection}`;
        if (key !== rig.lastDisplayKey) {
          rig.lastDisplayKey = key;
          const newTex = createElevatorDisplayTexture(st.displayFloor, st.travelDirection);
          for (const mat of rig.displayMaterials) {
            const prev = mat.map;
            mat.map = newTex;
            mat.emissiveMap = newTex;
            mat.needsUpdate = true;
            prev?.dispose();
          }
        }
      }
    },

    updateAnimations(elapsedSec: number, dt: number): void {
      // Gentle breathing & friendly wave on anime NPCs
      for (const npc of npcs) {
        const breath = Math.sin(elapsedSec * 2.1 + npc.phaseOffset) * 0.014;
        npc.group.position.y = npc.baseY + breath;
        npc.head.rotation.y = Math.sin(elapsedSec * 0.85 + npc.phaseOffset) * 0.16;
        if (npc.isFriendlyWave) {
          const waveCycle = Math.sin(elapsedSec * 1.4 + npc.phaseOffset);
          // Positive rotation.z lifts the +X shoulder arm OUTWARD and UPWARD cleanly (never through torso!)
          const targetZ = waveCycle > 0.25 ? 2.35 + Math.sin(elapsedSec * 7.5) * 0.24 : 0;
          const targetX = waveCycle > 0.25 ? 0.22 : 0;
          const blend = Math.min(1, dt * 6.0);
          npc.rightArm.rotation.z += (targetZ - npc.rightArm.rotation.z) * blend;
          npc.rightArm.rotation.x += (targetX - npc.rightArm.rotation.x) * blend;
        }
      }

      // Circulate escalator steps smoothly!
      for (const escRig of escalators) {
        const speed = 0.22;
        escRig.phase = (escRig.phase + dt * speed) % 1;
        const count = escRig.steps.length;
        const { startFloor, endFloor, startZ, endZ } = escRig.def;
        const y0 = (startFloor - 1) * FH;
        const y1 = (endFloor - 1) * FH;

        for (let i = 0; i < count; i++) {
          const step = escRig.steps[i];
          if (!step) continue;
          const t = (i / count + escRig.phase) % 1;
          step.position.y = y0 + (y1 - y0) * t + 0.06;
          step.position.z = startZ + (endZ - startZ) * t;
        }
      }

      // Gently drifting sakura petals in the sunlit central courtyard!
      const { mesh, seeds } = petals;
      for (let i = 0; i < seeds.length; i++) {
        const p = seeds[i];
        if (!p) continue;
        p.y -= p.speed * dt;
        if (p.y < 0.25) {
          p.y = 6.2 + (i % 4) * 0.5;
        }
        const swayX = p.x + Math.sin(elapsedSec * 0.9 + p.phase) * p.radius;
        const swayZ = p.z + Math.cos(elapsedSec * 0.75 + p.phase) * p.radius;
        dummy.position.set(swayX, p.y, swayZ);
        dummy.rotation.set(
          elapsedSec * 1.1 + p.phase,
          elapsedSec * 0.8 + p.phase,
          Math.sin(elapsedSec + p.phase) * 0.7
        );
        dummy.scale.set(0.08, 0.02, 0.055);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

function addWallSegment(
  parent: THREE.Group,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  yBase: number,
  height: number,
  palette: HospitalMaterialPalette,
  thickness = 0.24
): void {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return;

  // Clone material UV scale cleanly only via BoxGeometry UV adjustment so texture tiles evenly per 4m
  const geo = new THREE.BoxGeometry(len, height, thickness);
  const uv = geo.attributes.uv;
  if (uv) {
    const repeatX = Math.max(1, len / 4.0);
    for (let i = 0; i < uv.count; i++) {
      // Scale U along the wall length for clean wainscoting panel spacing
      const u = uv.getX(i);
      uv.setX(i, u * repeatX);
    }
    uv.needsUpdate = true;
  }

  const mesh = new THREE.Mesh(geo, palette.wallMain);
  mesh.position.set((x1 + x2) / 2, yBase + height / 2, (z1 + z2) / 2);
  mesh.rotation.y = -Math.atan2(dz, dx);
  mesh.receiveShadow = true;
  parent.add(mesh);
}

function buildSkyAndOutdoorGarden(root: THREE.Group, palette: HospitalMaterialPalette): void {
  const skyTex = createSkyDomeTexture();
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(95, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
  );
  skyDome.position.set(0, 8, 0);
  root.add(skyDome);

  // Sunny grass garden apron outside the South Rotunda glass windows (z = +20 to +42)
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(76, 32), palette.courtyardGrass);
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.set(0, -0.05, 34);
  lawn.receiveShadow = true;
  root.add(lawn);

  // Warm stone entrance promenade leading away from Main Entrance
  const walkway = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.08, 16), palette.courtyardStone);
  walkway.position.set(0, -0.02, 28);
  root.add(walkway);

  // Two outdoor blooming sakura trees framing the sunny South Rotunda view!
  const treeL = createSakuraTree(1.25);
  treeL.position.set(-7.5, 0, 26.5);
  root.add(treeL);

  const treeR = createSakuraTree(1.18);
  treeR.position.set(7.8, 0, 27.5);
  root.add(treeR);

  const treeMid = createSakuraTree(1.05);
  treeMid.position.set(0.5, 0, 34.5);
  root.add(treeMid);
}

function buildFloorsAndCeilings(
  root: THREE.Group,
  layout: HospitalLayout,
  palette: HospitalMaterialPalette,
  FH: number,
  CH: number,
  SLAB_H: number
): void {
  // 1F Main Floor Slab
  const floor1 = new THREE.Mesh(new THREE.BoxGeometry(48, 0.2, 40), palette.floorTerrazzo);
  floor1.position.set(0, -0.1, 2);
  floor1.receiveShadow = true;
  root.add(floor1);

  // Warm inlaid wood rotunda floor on 1F & 2F
  const rotundaFloor1 = new THREE.Mesh(new THREE.CylinderGeometry(6.3, 6.3, 0.04, 16), palette.floorWood);
  rotundaFloor1.position.set(0, 0.015, 14);
  rotundaFloor1.receiveShadow = true;
  root.add(rotundaFloor1);

  const rotundaFloor2 = new THREE.Mesh(new THREE.CylinderGeometry(6.3, 6.3, 0.04, 16), palette.floorWood);
  rotundaFloor2.position.set(0, FH + 0.015, 14);
  rotundaFloor2.receiveShadow = true;
  root.add(rotundaFloor2);

  // Pastel corridor guide-stripe overlays on 1F & 2F (just like friendly Japanese hospitals!)
  for (const floorIdx of [0, 1]) {
    const fy = floorIdx * FH + 0.012;
    for (const corr of layout.corridors) {
      if (!corr.stripeColor) continue;
      const w = corr.xMax - corr.xMin;
      const d = corr.zMax - corr.zMin;
      const isHorizontal = w > d;
      const stripeW = isHorizontal ? w - 0.6 : 0.42;
      const stripeD = isHorizontal ? 0.42 : d - 0.6;
      const stripeTex = createWarmFloorTexture(corr.floorTint, corr.stripeColor);
      const stripeMat = new THREE.MeshStandardMaterial({
        color: corr.stripeColor,
        map: stripeTex,
        transparent: true,
        opacity: 0.42,
        roughness: 0.55,
      });
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(stripeW, stripeD), stripeMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set((corr.xMin + corr.xMax) / 2, fy, (corr.zMin + corr.zMax) / 2);
      root.add(strip);
    }
  }

  // 2F Structural Floor Slab (thickness SLAB_H = 0.6m, bottom at CH = 4.0, top at FH = 4.6)
  // Built from 4 clean non-overlapping slabs around the exact Atrium Void: x in [-6, +8], z in [-4.4, +4.0]
  const slabPieces: Array<[number, number, number, number]> = [
    [-23, 23, 4.0, 21.0], // South Slab (South Ave + 2F Rotunda)
    [-23, 23, -17.0, -4.4], // North Slab (North Ave + NW/NE Spurs + Top Escalator Bridge)
    [-23, -6.0, -4.4, 4.0], // West Wing Slab
    [8.0, 23, -4.4, 4.0], // East Wing Slab
  ];

  for (const [x1, x2, z1, z2] of slabPieces) {
    const w = x2 - x1;
    const d = z2 - z1;
    // 2F top floor + 1F ceiling underside combined as solid slab
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, SLAB_H, d), [
      palette.woodLight,
      palette.woodLight,
      palette.floorTerrazzo,
      palette.ceiling,
      palette.woodLight,
      palette.woodLight,
    ]);
    slab.position.set((x1 + x2) / 2, CH + SLAB_H / 2, (z1 + z2) / 2);
    slab.receiveShadow = true;
    root.add(slab);

    // 2F Ceiling slab (at y = FH + CH = 8.6m) leaving atrium skylight open!
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w, 0.35, d), palette.ceiling);
    roof.position.set((x1 + x2) / 2, FH + CH + 0.175, (z1 + z2) / 2);
    root.add(roof);
  }

  // Sunlit Glass Skylight Canopy arching over the Central Atrium (x: -6..8, z: -4.4..4.0)
  const skylightFrame = new THREE.Group();
  skylightFrame.position.set(1.0, FH + CH + 0.2, -0.2);

  const glassRoof = new THREE.Mesh(new THREE.PlaneGeometry(14.4, 8.8), palette.glassClear);
  glassRoof.rotation.x = Math.PI / 2;
  glassRoof.position.y = 0.4;
  skylightFrame.add(glassRoof);

  // Warm oak skylight beams casting cozy anime rib shadows
  for (let bx = -6.5; bx <= 6.5; bx += 2.6) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 8.8), palette.woodWarm);
    beam.position.set(bx, 0.26, 0);
    skylightFrame.add(beam);
  }
  for (let bz = -4.2; bz <= 4.2; bz += 2.8) {
    const cross = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.18, 0.16), palette.woodWarm);
    cross.position.set(0, 0.32, bz);
    skylightFrame.add(cross);
  }
  root.add(skylightFrame);
}

function buildFloorWalls(
  root: THREE.Group,
  floor: FloorId,
  yBase: number,
  CH: number,
  palette: HospitalMaterialPalette
): void {
  const g = new THREE.Group();

  // --- South Avenue South Wall (z = +8), opening x in [-6, +6] for South Rotunda ---
  addWallSegment(g, -22, 8, -6, 8, yBase, CH, palette);
  addWallSegment(g, 6, 8, 22, 8, yBase, CH, palette);

  // --- South Rotunda Side Walls (x = -6 and x = +6, z = +8..+20) ---
  addWallSegment(g, -6, 8, -6, 20, yBase, CH, palette);
  addWallSegment(g, 6, 8, 6, 20, yBase, CH, palette);

  // Cozy chamfered wooden architectural columns in the Rotunda corners
  for (const [cx, cz] of [
    [-5.8, 8.2],
    [5.8, 8.2],
    [-5.8, 19.8],
    [5.8, 19.8],
  ]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, CH, 12), palette.woodLight);
    col.position.set(cx ?? 0, yBase + CH / 2, cz ?? 0);
    g.add(col);
  }

  // Panoramic sunlit glass wall at z = +20 (Main Entrance on 1F, Sky Overlook on 2F)
  const glassSouth = new THREE.Mesh(new THREE.PlaneGeometry(11.8, CH - 0.5), palette.glassClear);
  glassSouth.position.set(0, yBase + CH / 2 + 0.1, 20);
  g.add(glassSouth);

  // Warm oak window mullions along z = +20
  const topHeader = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.45, 0.24), palette.woodWarm);
  topHeader.position.set(0, yBase + CH - 0.22, 20);
  g.add(topHeader);
  for (const mx of [-4.2, -2.2, 2.2, 4.2]) {
    const mul = new THREE.Mesh(new THREE.BoxGeometry(0.16, CH, 0.22), palette.woodWarm);
    mul.position.set(mx, yBase + CH / 2, 20);
    g.add(mul);
  }
  if (floor === 2) {
    // Low window sill bench wall along 2F Sakura Overlook
    const sill = new THREE.Mesh(new THREE.BoxGeometry(12.0, 0.85, 0.28), palette.woodLight);
    sill.position.set(0, yBase + 0.425, 19.95);
    g.add(sill);
  }

  // --- Far-West Outer Wall (x = -22), opening z in [-3.2, +1.2] for West Stairwell ---
  addWallSegment(g, -22, -10, -22, -3.2, yBase, CH, palette);
  addWallSegment(g, -22, 1.2, -22, 8, yBase, CH, palette);

  // --- Far-East Outer Wall (x = +22), opening z in [-2.1, +0.1] for East Elevator ---
  addWallSegment(g, 22, -10, 22, -2.1, yBase, CH, palette);
  addWallSegment(g, 22, 0.1, 22, 8, yBase, CH, palette);

  // --- North Avenue North Wall (z = -10) ---
  // Openings: NW Spur [-16, -12], Central Elevator [-3.1, -0.9], NE Spur [+12, +16]
  addWallSegment(g, -22, -10, -16, -10, yBase, CH, palette);
  addWallSegment(g, -12, -10, -3.1, -10, yBase, CH, palette);
  addWallSegment(g, -0.9, -10, 12, -10, yBase, CH, palette);
  addWallSegment(g, 16, -10, 22, -10, yBase, CH, palette);

  // --- North-West Spur (x in [-16, -12], z in [-16, -10]) ---
  addWallSegment(g, -16, -16, -16, -10, yBase, CH, palette);
  addWallSegment(g, -12, -16, -12, -10, yBase, CH, palette);
  addWallSegment(g, -16, -16, -12, -16, yBase, CH, palette);

  // --- North-East Spur (x in [+12, +16], z in [-16, -10]) ---
  addWallSegment(g, 12, -16, 12, -10, yBase, CH, palette);
  addWallSegment(g, 16, -16, 16, -10, yBase, CH, palette);
  addWallSegment(g, 12, -16, 16, -16, yBase, CH, palette);

  // --- West Interior Block (x in [-18, -10], z in [-6, +4]) ---
  addWallSegment(g, -18, 4, -10, 4, yBase, CH, palette);
  addWallSegment(g, -18, -6, -10, -6, yBase, CH, palette);
  addWallSegment(g, -18, -6, -18, 4, yBase, CH, palette);
  addWallSegment(g, -10, -6, -10, 4, yBase, CH, palette);

  // --- East Interior Block (x in [+12, +18], z in [-6, +4]) ---
  addWallSegment(g, 12, 4, 18, 4, yBase, CH, palette);
  addWallSegment(g, 12, -6, 18, -6, yBase, CH, palette);
  addWallSegment(g, 12, -6, 12, 4, yBase, CH, palette);
  addWallSegment(g, 18, -6, 18, 4, yBase, CH, palette);

  root.add(g);
}

function buildCourtyardAtrium(
  root: THREE.Group,
  palette: HospitalMaterialPalette,
  FH: number
): PetalParticleState {
  const atrium = new THREE.Group();

  // 1F Courtyard lush lawn bed (x in [-5.8, +1.4], z in [-5.6, +3.6])
  const gardenBed = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.08, 9.2), palette.courtyardGrass);
  gardenBed.position.set(-2.2, 0.04, -1.0);
  gardenBed.receiveShadow = true;
  atrium.add(gardenBed);

  // Warm timber planter curb around courtyard garden
  const borderPositions: Array<[number, number, number, number]> = [
    [-2.2, 3.65, 7.4, 0.18],
    [-2.2, -5.65, 7.4, 0.18],
    [1.45, -1.0, 0.18, 9.4],
  ];
  for (const [bx, bz, bw, bd] of borderPositions) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.24, bd), palette.woodWarm);
    curb.position.set(bx, 0.12, bz);
    atrium.add(curb);
  }

  // Cute stone stepping tiles from West Courtyard Archway (-6, -1.5) into courtyard center (-2.6, -1.5)
  for (let i = 0; i < 4; i++) {
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.06, 10), palette.courtyardStone);
    stone.position.set(-5.3 + i * 0.92, 0.08, -1.5 + (i % 2 === 0 ? 0.08 : -0.08));
    atrium.add(stone);
  }

  // Hero blooming Sakura Tree soaring from 1F Courtyard right up into the 2F open atrium!
  const heroSakura = createSakuraTree(1.08);
  heroSakura.position.set(-1.3, 0.08, -0.6);
  atrium.add(heroSakura);

  // Cozy courtyard garden bench
  const gardenBench = createWaitingBench(palette, 'mint', 2.0);
  gardenBench.position.set(-1.1, 0.08, -3.5);
  gardenBench.rotation.y = 0.2;
  atrium.add(gardenBench);

  // Low sunlit glass partitions around 1F courtyard (keeping open archway on x = -6, z in [-3.1, +0.1])
  const addLowGlassRail = (x1: number, z1: number, x2: number, z2: number, yBase: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = -Math.atan2(dz, dx);
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;

    const glass = new THREE.Mesh(new THREE.BoxGeometry(len, 0.96, 0.06), palette.glassClear);
    glass.position.set(cx, yBase + 0.56, cz);
    glass.rotation.y = angle;
    atrium.add(glass);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(len + 0.06, 0.09, 0.12), palette.woodWarm);
    rail.position.set(cx, yBase + 1.08, cz);
    rail.rotation.y = angle;
    atrium.add(rail);
  };

  // 1F Courtyard low glass borders
  addLowGlassRail(-6.0, 4.0, 1.5, 4.0, 0);
  addLowGlassRail(-6.0, -6.0, 1.5, -6.0, 0);
  addLowGlassRail(-6.0, -6.0, -6.0, -3.2, 0);
  addLowGlassRail(-6.0, 0.2, -6.0, 4.0, 0);

  // 1F Cozy Birch Alcove underneath the top half of the escalators (x in [1.6, 8.0], z in [-6.0, -1.6])
  const underEscBox = new THREE.Mesh(new THREE.BoxGeometry(6.3, 2.35, 4.2), palette.woodLight);
  underEscBox.position.set(4.8, 1.175, -3.8);
  atrium.add(underEscBox);

  // 2F Open Atrium Balcony Glass & Oak Safety Railings!
  addLowGlassRail(-6.0, 4.0, 8.0, 4.0, FH); // South balcony overlooking courtyard & escalators
  addLowGlassRail(-6.0, -4.4, -6.0, 4.0, FH); // West balcony right across from 2F Gift Shop!
  addLowGlassRail(8.0, -4.4, 8.0, 4.0, FH); // East balcony beside Central-East corridor
  addLowGlassRail(-6.0, -4.4, 2.1, -4.4, FH); // North balcony beside Courtyard (clear of UP/DOWN escalators!)

  // 48 Gently Drifting Sakura Petals (InstancedMesh)
  const petalGeo = new THREE.PlaneGeometry(1, 1);
  const petalMat = new THREE.MeshBasicMaterial({
    color: '#ffc4d6',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.88,
  });
  const count = 48;
  const petalMesh = new THREE.InstancedMesh(petalGeo, petalMat, count);
  const seeds = Array.from({ length: count }, (_, i) => ({
    x: -4.2 + ((i * 37) % 52) * 0.1,
    y: 0.6 + ((i * 53) % 60) * 0.1,
    z: -4.2 + ((i * 29) % 66) * 0.1,
    speed: 0.35 + (i % 5) * 0.08,
    phase: i * 0.77,
    radius: 0.35 + (i % 4) * 0.14,
  }));
  atrium.add(petalMesh);

  root.add(atrium);
  return { mesh: petalMesh, seeds };
}

function buildInteractiveElevator(
  def: ElevatorDef,
  FH: number,
  CH: number,
  palette: HospitalMaterialPalette
): { root: THREE.Group; handle: ElevatorRig } {
  const root = new THREE.Group();
  root.position.set(def.doorX, 0, def.doorZ);
  // Rotate so local +Z points OUT into corridor, local -Z points INTO elevator shaft!
  const rotMap = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 } as const;
  root.rotation.y = rotMap[def.facing];

  const shaftH = FH + CH; // 8.6m full two-story shaft!
  const doorW = 2.0;
  const doorH = 2.42;
  const doorHalfW = doorW / 2;

  const accentMat = new THREE.MeshStandardMaterial({ color: def.accentColor, roughness: 0.55 });
  const shaftWallMat = new THREE.MeshStandardMaterial({ color: '#e9dfd0', roughness: 0.85 });

  // Solid shaft side & back walls enclosing the two-story elevator shaft (local z: 0 to -3.5)
  const backShaft = new THREE.Mesh(new THREE.BoxGeometry(3.8, shaftH, 0.2), shaftWallMat);
  backShaft.position.set(0, shaftH / 2, -3.5);
  root.add(backShaft);

  for (const side of [-1, 1]) {
    const sideShaft = new THREE.Mesh(new THREE.BoxGeometry(0.2, shaftH, 3.6), shaftWallMat);
    sideShaft.position.set(side * 1.9, shaftH / 2, -1.75);
    root.add(sideShaft);
  }

  // Helper to construct each floor's exterior elevator doorway portal + twin sliding doors + call button
  const displayMaterials: THREE.MeshStandardMaterial[] = [];

  const createFloorPortal = (floor: FloorId) => {
    const fy = (floor - 1) * FH;
    const portal = new THREE.Group();
    portal.position.y = fy;

    // Warm champagne & pastel portal surround
    const topWall = new THREE.Mesh(new THREE.BoxGeometry(2.4, CH - doorH, 0.24), palette.wallAccentCream);
    topWall.position.set(0, doorH + (CH - doorH) / 2, 0.02);
    portal.add(topWall);

    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.34, 0.22, 0.26), accentMat);
    frameTop.position.set(0, doorH + 0.1, 0.08);
    portal.add(frameTop);

    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.18, doorH, 0.26), palette.metalChampagne);
      pillar.position.set(side * (doorW / 2 + 0.09), doorH / 2, 0.08);
      portal.add(pillar);
    }

    // Twin sliding doors (slide along local X!)
    const leftDoor = new THREE.Mesh(
      new THREE.BoxGeometry(doorHalfW - 0.02, doorH - 0.04, 0.08),
      palette.elevatorDoor
    );
    leftDoor.position.set(-doorHalfW / 2, doorH / 2, 0.02);
    leftDoor.userData = { interactiveType: 'elevator', elevatorId: def.id };
    portal.add(leftDoor);

    const rightDoor = new THREE.Mesh(
      new THREE.BoxGeometry(doorHalfW - 0.02, doorH - 0.04, 0.08),
      palette.elevatorDoor
    );
    rightDoor.position.set(doorHalfW / 2, doorH / 2, 0.02);
    rightDoor.userData = { interactiveType: 'elevator', elevatorId: def.id };
    portal.add(rightDoor);

    // Cute accent vertical trim stripe on doors
    for (const dMesh of [leftDoor, rightDoor]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, doorH - 0.2, 0.1), accentMat);
      dMesh.add(strip);
    }

    // Glowing LED Floor Display above doors
    const dispTex = createElevatorDisplayTexture(1, 'idle');
    const dispMat = new THREE.MeshStandardMaterial({
      map: dispTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: dispTex,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    });
    displayMaterials.push(dispMat);
    const dispBox = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.34, 0.08), dispMat);
    dispBox.position.set(0, doorH + 0.45, 0.14);
    portal.add(dispBox);

    // Exterior Call Button Panel right beside doors (tappable!)
    const callPlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.06), palette.metalChampagne);
    callPlate.position.set(doorW / 2 + 0.34, 1.25, 0.12);
    callPlate.userData = { interactiveType: 'elevator', elevatorId: def.id };
    portal.add(callPlate);

    const glowBtn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.04, 14),
      new THREE.MeshStandardMaterial({
        color: '#ffdf91',
        emissive: new THREE.Color('#ffb85c'),
        emissiveIntensity: 0.9,
      })
    );
    glowBtn.rotation.x = Math.PI / 2;
    glowBtn.position.set(doorW / 2 + 0.34, 1.25, 0.16);
    glowBtn.userData = { interactiveType: 'elevator', elevatorId: def.id };
    portal.add(glowBtn);

    root.add(portal);
    return { leftDoor, rightDoor };
  };

  const doors1F = createFloorPortal(1);
  const doors2F = createFloorPortal(2);

  // Full Moving Interior Elevator Cab (local z: -0.15 to -3.35, width 3.3m, height 2.85m!)
  const cabGroup = new THREE.Group();
  const cabW = 3.3;
  const cabD = 3.15;
  const cabH = 2.85;
  const cabCenterZ = -1.75;

  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(cabW, 0.1, cabD), palette.floorWood);
  cabFloor.position.set(0, 0.03, cabCenterZ);
  cabGroup.add(cabFloor);

  const cabCeiling = new THREE.Mesh(new THREE.BoxGeometry(cabW, 0.1, cabD), palette.ceiling);
  cabCeiling.position.set(0, cabH, cabCenterZ);
  cabGroup.add(cabCeiling);

  // Glowing warm overhead skylight panel inside the cab
  const cabLamp = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.8), palette.ceilingLight);
  cabLamp.rotation.x = Math.PI / 2;
  cabLamp.position.set(0, cabH - 0.06, cabCenterZ);
  cabGroup.add(cabLamp);

  // Cozy wood-paneled interior cab walls + chrome handrails + mirror!
  const cabBack = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, 0.08), palette.woodLight);
  cabBack.position.set(0, cabH / 2, cabCenterZ - cabD / 2);
  cabGroup.add(cabBack);

  const cabMirror = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.35),
    new THREE.MeshStandardMaterial({ color: '#ddeef5', roughness: 0.12, metalness: 0.78 })
  );
  cabMirror.position.set(0, 1.55, cabCenterZ - cabD / 2 + 0.06);
  cabGroup.add(cabMirror);

  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.08, cabH, cabD), palette.woodLight);
    wall.position.set(side * (cabW / 2), cabH / 2, cabCenterZ);
    cabGroup.add(wall);

    // Chrome safety handrail
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, cabD - 0.5, 10), palette.metalChrome);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(side * (cabW / 2 - 0.12), 0.92, cabCenterZ);
    cabGroup.add(rail);
  }

  // Front interior fascia flanks around doorway opening
  for (const side of [-1, 1]) {
    const flank = new THREE.Mesh(new THREE.BoxGeometry(0.65, cabH, 0.08), palette.metalChampagne);
    flank.position.set(side * 1.32, cabH / 2, -0.22);
    cabGroup.add(flank);
  }
  const cabFrontHeader = new THREE.Mesh(new THREE.BoxGeometry(cabW, 0.45, 0.08), palette.metalChampagne);
  cabFrontHeader.position.set(0, cabH - 0.22, -0.22);
  cabGroup.add(cabFrontHeader);

  // Interior LED Floor Display above cab door
  const cabDispTex = createElevatorDisplayTexture(1, 'idle');
  const cabDispMat = new THREE.MeshStandardMaterial({
    map: cabDispTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: cabDispTex,
    emissiveIntensity: 0.85,
  });
  displayMaterials.push(cabDispMat);
  const cabDisp = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.28), cabDispMat);
  cabDisp.position.set(0, cabH - 0.22, -0.28);
  cabDisp.rotation.y = Math.PI;
  cabGroup.add(cabDisp);

  // Clickable 3D Interior 1F / 2F Floor Buttons right on the cab's right front panel!
  const panelBg = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.85, 0.05), palette.woodDark);
  panelBg.position.set(-1.32, 1.32, -0.28);
  cabGroup.add(panelBg);

  const makeCabButton = (floorNum: 1 | 2, yPos: number, hex: string) => {
    const btnCanvas = document.createElement('canvas');
    btnCanvas.width = 128;
    btnCanvas.height = 128;
    const ctx = btnCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = hex;
      ctx.beginPath();
      ctx.arc(64, 64, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.fillStyle = '#3a2c28';
      ctx.font = '800 54px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${floorNum}F`, 64, 68);
    }
    const tex = new THREE.CanvasTexture(btnCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const btn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.05, 18),
      new THREE.MeshStandardMaterial({
        map: tex,
        emissive: new THREE.Color(hex),
        emissiveIntensity: 0.45,
      })
    );
    btn.rotation.x = Math.PI / 2;
    btn.rotation.z = Math.PI;
    btn.position.set(-1.32, yPos, -0.32);
    btn.userData = {
      interactiveType: 'elevator_btn',
      elevatorId: def.id,
      targetFloor: floorNum,
    };
    cabGroup.add(btn);
  };

  makeCabButton(2, 1.5, '#ffcad4');
  makeCabButton(1, 1.15, '#bfe6d9');

  root.add(cabGroup);

  return {
    root,
    handle: {
      def,
      cabGroup,
      door1FLeft: doors1F.leftDoor,
      door1FRight: doors1F.rightDoor,
      door2FLeft: doors2F.leftDoor,
      door2FRight: doors2F.rightDoor,
      doorHalfWidth: doorHalfW,
      displayMaterials,
      lastDisplayKey: '1_idle',
    },
  };
}

function buildInteractiveEscalator(
  def: EscalatorDef,
  FH: number,
  palette: HospitalMaterialPalette
): { root: THREE.Group; handle: EscalatorStepRig } {
  const root = new THREE.Group();
  const x = def.x;
  const y0 = (def.startFloor - 1) * FH;
  const y1 = (def.endFloor - 1) * FH;
  const z0 = def.startZ;
  const z1 = def.endZ;

  const dz = z1 - z0;
  const dy = y1 - y0;
  const slopeLen = Math.hypot(dz, dy);
  const pitchAngle = Math.atan2(dy, Math.abs(dz));
  const midY = (y0 + y1) / 2;
  const midZ = (z0 + z1) / 2;

  const dirSign = dz < 0 ? 1 : -1; // up runs toward -Z (startZ=4 -> endZ=-4.2)

  // Inclined steel truss spine
  const truss = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.42, slopeLen + 0.4), palette.metalChampagne);
  truss.position.set(x, midY - 0.16, midZ);
  truss.rotation.x = dirSign * pitchAngle;
  root.add(truss);

  // Clear glass balustrades + sleek dark moving handrails on both sides
  for (const side of [-0.78, 0.78]) {
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, slopeLen + 0.2), palette.glassClear);
    glass.position.set(x + side, midY + 0.56, midZ);
    glass.rotation.x = dirSign * pitchAngle;
    root.add(glass);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, slopeLen + 0.5), palette.escalatorRail);
    rail.position.set(x + side, midY + 1.04, midZ);
    rail.rotation.x = dirSign * pitchAngle;
    root.add(rail);
  }

  // 22 animated moving horizontal steps!
  const steps: THREE.Mesh[] = [];
  const stepGeo = new THREE.BoxGeometry(1.36, 0.14, 0.4);
  const yellowTrimMat = new THREE.MeshStandardMaterial({ color: '#f7d060', roughness: 0.6 });
  for (let i = 0; i < 22; i++) {
    const step = new THREE.Mesh(stepGeo, palette.escalatorStep);
    const t = i / 22;
    step.position.set(x, y0 + dy * t + 0.06, z0 + dz * t);
    // Safety yellow step lip
    const lip = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.02, 0.05), yellowTrimMat);
    lip.position.set(0, 0.075, dirSign > 0 ? 0.18 : -0.18);
    step.add(lip);
    step.userData = { interactiveType: 'escalator', escalatorId: def.id };
    root.add(step);
    steps.push(step);
  }

  // Grounded glowing direction entry gate at boarding end (with sleek side posts down to floor!)
  const archColor = def.direction === 'up' ? '#70c4a3' : '#eb9873';
  const archMat = new THREE.MeshStandardMaterial({
    color: archColor,
    emissive: new THREE.Color(archColor),
    emissiveIntensity: 0.35,
  });
  const gateZ = z0 + (dirSign > 0 ? 0.25 : -0.25);
  const entryArch = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.16, 0.14), archMat);
  entryArch.position.set(x, y0 + 2.48, gateZ);
  entryArch.userData = { interactiveType: 'escalator', escalatorId: def.id };
  root.add(entryArch);
  for (const side of [-0.82, 0.82]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.48, 0.12), palette.metalChampagne);
    post.position.set(x + side, y0 + 1.24, gateZ);
    post.userData = { interactiveType: 'escalator', escalatorId: def.id };
    root.add(post);
  }

  // Generous invisible tap hitbox along the entire escalator slope
  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 2.2, slopeLen + 1.2),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.set(x, midY + 0.8, midZ);
  hitBox.rotation.x = dirSign * pitchAngle;
  hitBox.userData = { interactiveType: 'escalator', escalatorId: def.id };
  root.add(hitBox);

  return {
    root,
    handle: { def, steps, phase: 0 },
  };
}

function buildWestStairwell(
  def: { id: string; doorX: number; doorZ: number },
  FH: number,
  CH: number,
  palette: HospitalMaterialPalette
): THREE.Group {
  const g = new THREE.Group();
  const totalH = FH + CH; // 8.6m

  // Enclosed warm sunlit stairwell bay: x in [-28, -22], z in [-3.4, +1.4]
  const bayW = 6.0;
  const bayD = 4.8;
  const cx = -25.0;
  const cz = -1.0;

  // Floor & Roof of stairwell
  const fl = new THREE.Mesh(new THREE.BoxGeometry(bayW, 0.2, bayD), palette.floorWood);
  fl.position.set(cx, -0.1, cz);
  g.add(fl);
  const rf = new THREE.Mesh(new THREE.BoxGeometry(bayW, 0.3, bayD), palette.ceiling);
  rf.position.set(cx, totalH + 0.15, cz);
  g.add(rf);

  // North & South stairwell walls
  addWallSegment(g, -28, -3.4, -22, -3.4, 0, totalH, palette);
  addWallSegment(g, -28, 1.4, -22, 1.4, 0, totalH, palette);

  // Tall sunlit frosted anime window on West exterior wall (x = -28)!
  const sunWindow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, totalH - 1.0),
    new THREE.MeshStandardMaterial({
      color: '#fff6e0',
      emissive: new THREE.Color('#ffecc4'),
      emissiveIntensity: 0.72,
    })
  );
  sunWindow.rotation.y = Math.PI / 2;
  sunWindow.position.set(-27.9, totalH / 2, cz);
  g.add(sunWindow);

  // Flight 1 (1F up to mid-landing at x = -26.5, y = FH/2, z = -2.3)
  const stepsPerFlight = 10;
  for (let i = 0; i < stepsPerFlight; i++) {
    const t = i / stepsPerFlight;
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 2.0), palette.woodWarm);
    step.position.set(-22.6 - t * 3.4, (FH / 2) * t + 0.11, -2.3);
    step.userData = { interactiveType: 'stairs', stairId: def.id };
    g.add(step);
  }

  // Sunlit Mid-Landing Platform
  const landing = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.2, 4.6), palette.floorWood);
  landing.position.set(-26.9, FH / 2, cz);
  g.add(landing);

  // Flight 2 (mid-landing back East up to 2F at z = +0.2)
  for (let i = 0; i < stepsPerFlight; i++) {
    const t = i / stepsPerFlight;
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 2.0), palette.woodWarm);
    step.position.set(-26.0 + t * 3.4, FH / 2 + (FH / 2) * t + 0.11, 0.2);
    step.userData = { interactiveType: 'stairs', stairId: def.id };
    g.add(step);
  }

  // Stairwell doorway arches & clickable hitboxes on BOTH 1F and 2F
  const stairAccent = new THREE.MeshStandardMaterial({ color: '#8ab895', roughness: 0.6 });
  for (const fy of [0, FH]) {
    const arch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 4.4), stairAccent);
    arch.position.set(-22.0, fy + 2.7, -1.0);
    g.add(arch);

    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 3.2, 4.2),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.set(-22.2, fy + 1.6, -1.0);
    hit.userData = { interactiveType: 'stairs', stairId: def.id };
    g.add(hit);
  }

  return g;
}

function buildLandmarkOverheadSigns(
  root: THREE.Group,
  FH: number,
  lang: LanguageMode,
  registry: OverheadSignHandle[],
  palette: HospitalMaterialPalette
): void {
  const rodMat = new THREE.MeshStandardMaterial({ color: '#c7aa82', metalness: 0.45, roughness: 0.4 });

  const addSign = (
    floor: FloorId,
    x: number,
    z: number,
    rotY: number,
    titleEn: string,
    titleJa: string,
    accentHex: string,
    icon: RoomIcon
  ) => {
    const yBase = (floor - 1) * FH;
    const tex = createOverheadLandmarkSignTexture(titleEn, titleJa, accentHex, icon, lang);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: tex,
      emissiveIntensity: 0.24,
      roughness: 0.4,
    });
    registry.push({ titleEn, titleJa, accentHex, icon, material: mat });

    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.52, 0.08),
      [palette.woodLight, palette.woodLight, palette.woodLight, palette.woodLight, mat, mat]
    );
    sign.position.set(x, yBase + 3.25, z);
    sign.rotation.y = rotY;
    root.add(sign);

    // Thin brass ceiling hanger rods
    for (const offset of [-0.78, 0.78]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6), rodMat);
      rod.position.set(
        x + Math.cos(rotY) * offset,
        yBase + 3.74,
        z - Math.sin(rotY) * offset
      );
      root.add(rod);
    }
  };

  for (const floor of [1, 2] as const) {
    // Non-spoiler wayfinding landmark signs only!
    addSign(floor, 0, 7.6, 0, `${floor}F Main Hallway`, `${floor}F 中央通路`, '#e89b82', 'info');
    addSign(floor, -2.0, -7.2, 0, 'Central Elevator', '中央エレベーター', '#e89973', 'elevator');
    addSign(floor, 20.0, -1.0, -Math.PI / 2, 'East Elevator', '東エレベーター', '#76abcf', 'elevator');
    addSign(floor, -20.0, -1.0, Math.PI / 2, 'West Stairs', '西階段', '#7ab589', 'stairs');
    addSign(
      floor,
      floor === 1 ? 3.3 : 6.1,
      floor === 1 ? 4.4 : -6.2,
      floor === 1 ? 0 : Math.PI,
      floor === 1 ? 'Escalator ↑ 2F' : 'Escalator ↓ 1F',
      floor === 1 ? '上りエスカレーター' : '下りエスカレーター',
      floor === 1 ? '#68b896' : '#e69470',
      'escalator'
    );
    addSign(floor, -14.0, -9.8, 0, `${floor}F North-West Wing`, `${floor}F 北西ウィング`, '#85bde0', 'cross');
    addSign(floor, 14.0, -9.8, 0, `${floor}F North-East Wing`, `${floor}F 北東ウィング`, '#e0857b', 'cross');
  }
}

function buildInteriorProps(
  root: THREE.Group,
  palette: HospitalMaterialPalette,
  FH: number
): void {
  // 1F Circular Information Desk right in center of South Rotunda
  const infoDesk = createCircularInfoDesk(palette);
  infoDesk.position.set(0, 0, 13.8);
  root.add(infoDesk);

  // 2F Cozy Circular Sky Lounge Sofa Island directly above the 1F Information Desk
  const loungeIsland = new THREE.Group();
  loungeIsland.position.set(0, FH, 13.8);
  const lowTable = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.0, 0.45, 16), palette.woodLight);
  lowTable.position.y = 0.225;
  loungeIsland.add(lowTable);
  const centerPlant = createPottedPlant('#f2c0b6', 0.95);
  centerPlant.position.set(0, 0.45, 0);
  loungeIsland.add(centerPlant);
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2 + 0.4;
    const miniBench = createWaitingBench(palette, i === 0 ? 'peach' : i === 1 ? 'mint' : 'sky', 1.45);
    miniBench.position.set(Math.cos(ang) * 1.9, 0, Math.sin(ang) * 1.9);
    miniBench.rotation.y = -ang + Math.PI / 2;
    loungeIsland.add(miniBench);
  }
  root.add(loungeIsland);

  // 1F Automated Payment Machines tucked along West Rotunda wall (x = -5.4, z = 10.6..12.0)
  for (const kz of [10.4, 11.4]) {
    const kiosk = createPaymentKiosk(palette);
    kiosk.position.set(-5.35, 0, kz);
    kiosk.rotation.y = Math.PI / 2;
    root.add(kiosk);
  }

  // Cozy Pastel Japanese Vending Machines on BOTH 1F & 2F (Northeast corner + South Ave East)
  for (const fy of [0, FH]) {
    const vm1 = createVendingMachine(palette);
    vm1.position.set(17.4, fy, -6.5);
    vm1.rotation.y = Math.PI;
    root.add(vm1);

    const vm2 = createVendingMachine(palette);
    vm2.position.set(17.4, fy, 1.5);
    vm2.rotation.y = Math.PI / 2;
    root.add(vm2);
  }

  // Cozy Waiting Benches tucked cleanly against wall piers (never blocking corridors!)
  const benchSpecs: Array<{
    floor: FloorId;
    x: number;
    z: number;
    rotY: number;
    color: 'peach' | 'mint' | 'sky';
  }> = [
    { floor: 1, x: -11.0, z: 4.55, rotY: 0, color: 'mint' },
    { floor: 1, x: -14.0, z: -6.55, rotY: Math.PI, color: 'peach' },
    { floor: 1, x: 4.8, z: -6.55, rotY: Math.PI, color: 'sky' },
    { floor: 1, x: 18.55, z: -2.2, rotY: Math.PI / 2, color: 'peach' },
    { floor: 2, x: -11.0, z: 4.55, rotY: 0, color: 'sky' },
    { floor: 2, x: -14.0, z: -6.55, rotY: Math.PI, color: 'peach' },
    { floor: 2, x: 12.6, z: -12.2, rotY: Math.PI / 2, color: 'peach' }, // ICU quiet hallway bench
    { floor: 2, x: -12.6, z: -12.2, rotY: -Math.PI / 2, color: 'sky' }, // Pediatrics/GCU bench
  ];

  for (const b of benchSpecs) {
    const bench = createWaitingBench(palette, b.color, 2.0);
    bench.position.set(b.x, (b.floor - 1) * FH, b.z);
    bench.rotation.y = b.rotY;
    root.add(bench);
  }

  // Lush Potted Indoor Plants bringing cozy anime warmth to corners on 1F & 2F!
  const plantCoords: Array<[FloorId, number, number, string]> = [
    [1, -4.9, 8.6, '#e8b499'],
    [1, 4.9, 8.6, '#a8cfba'],
    [1, -17.3, 4.6, '#e8b499'],
    [1, 17.3, 4.6, '#a5c5df'],
    [1, -5.2, -9.3, '#e8b499'],
    [1, 11.2, -9.3, '#a8cfba'],
    [1, -12.6, -15.3, '#a8cfba'],
    [1, 12.6, -15.3, '#e8b499'],
    [2, -4.9, 8.6, '#f0b8c5'],
    [2, 4.9, 8.6, '#a8cfba'],
    [2, -9.4, 3.2, '#f0b8c5'],
    [2, -9.4, -5.2, '#a5c5df'],
    [2, 11.4, 3.2, '#e8b499'],
    [2, -12.6, -15.3, '#a5c5df'], // Near GCU!
    [2, 12.6, -15.3, '#f0b8c5'], // Near ICU!
  ];

  for (const [floor, px, pz, potColor] of plantCoords) {
    const plant = createPottedPlant(potColor, 0.95);
    plant.position.set(px, (floor - 1) * FH, pz);
    root.add(plant);
  }
}

function buildCeilingLightPanels(
  root: THREE.Group,
  palette: HospitalMaterialPalette,
  yBase: number,
  CH: number
): void {
  const lightGeo = new THREE.PlaneGeometry(1.4, 1.4);
  const positions: Array<[number, number]> = [
    [0, 14],
    [-19, 6],
    [-13, 6],
    [-8, 6],
    [0, 6],
    [10, 6],
    [15, 6],
    [20, 6],
    [-8, -1.5],
    [10, -1.5],
    [-20, -1],
    [20, -1],
    [-19, -8],
    [-14, -8],
    [-8, -8],
    [-2, -8],
    [6, -8],
    [14, -8],
    [20, -8],
    [-14, -13.5],
    [14, -13.5],
  ];

  for (const [lx, lz] of positions) {
    const panel = new THREE.Mesh(lightGeo, palette.ceilingLight);
    panel.rotation.x = Math.PI / 2;
    panel.position.set(lx, yBase + CH - 0.02, lz);
    root.add(panel);
  }
}
