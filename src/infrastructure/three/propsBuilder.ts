import * as THREE from 'three';
import type { LanguageMode, NpcPlacement, RoomStorefront } from '../../domain/types';
import {
  createAnimeFaceTexture,
  createRoomSignTexture,
  createStripedAwningTexture,
  createVendingMachineTexture,
} from '../textures/animeCanvasTextures';
import type { HospitalMaterialPalette } from './materials';

export interface AnimatedNpcHandle {
  group: THREE.Group;
  head: THREE.Object3D;
  rightArm: THREE.Object3D;
  baseY: number;
  phaseOffset: number;
  isFriendlyWave: boolean;
}

export interface UpdatableSignHandle {
  room: RoomStorefront;
  material: THREE.MeshStandardMaterial;
}

export function createSakuraTree(scale = 1.0): THREE.Group {
  const tree = new THREE.Group();

  const barkMat = new THREE.MeshStandardMaterial({
    color: '#6e5043',
    roughness: 0.9,
    metalness: 0.02,
  });

  // Main slightly curved tapered trunk
  const lowerTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 2.3, 10), barkMat);
  lowerTrunk.position.set(0, 1.15, 0);
  lowerTrunk.rotation.z = 0.05;
  lowerTrunk.castShadow = true;
  tree.add(lowerTrunk);

  const upperTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.25, 2.1, 9), barkMat);
  upperTrunk.position.set(-0.08, 3.05, 0.04);
  upperTrunk.rotation.z = -0.06;
  upperTrunk.castShadow = true;
  tree.add(upperTrunk);

  // 5 spreading primary branches
  const branchSpecs: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
    len: number;
    rTop: number;
    rBot: number;
  }> = [
    { pos: [0.55, 3.3, 0.3], rot: [0.25, 0, -0.68], len: 1.9, rTop: 0.06, rBot: 0.14 },
    { pos: [-0.65, 3.5, -0.2], rot: [-0.2, 0.3, 0.72], len: 2.0, rTop: 0.06, rBot: 0.14 },
    { pos: [0.1, 3.7, -0.65], rot: [-0.62, 0, 0.12], len: 1.85, rTop: 0.06, rBot: 0.13 },
    { pos: [-0.2, 3.85, 0.65], rot: [0.65, 0, 0.2], len: 1.75, rTop: 0.05, rBot: 0.12 },
    { pos: [0.22, 4.35, -0.05], rot: [-0.15, 0, -0.25], len: 1.55, rTop: 0.05, rBot: 0.11 },
  ];

  for (const b of branchSpecs) {
    const branch = new THREE.Mesh(
      new THREE.CylinderGeometry(b.rTop, b.rBot, b.len, 8),
      barkMat
    );
    branch.position.set(...b.pos);
    branch.rotation.set(...b.rot);
    branch.castShadow = true;
    tree.add(branch);
  }

  // 42 lush clustered pastel sakura blossom puffs in 4 harmonious anime pinks
  const pinkPalette = ['#ffb8c9', '#ffd1df', '#ffe6ef', '#f59ab2'];
  const blossomMats = pinkPalette.map(
    (c) =>
      new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.85,
        metalness: 0.0,
        flatShading: true,
      })
  );

  const canopyCenters: Array<[number, number, number, number]> = [
    [0.0, 5.2, 0.0, 1.05],
    [1.25, 4.2, 0.65, 0.95],
    [-1.35, 4.35, -0.45, 0.98],
    [0.25, 4.55, -1.3, 0.92],
    [-0.45, 4.65, 1.25, 0.9],
    [1.1, 4.85, -0.75, 0.85],
    [-1.05, 4.95, 0.75, 0.88],
    [0.45, 5.55, 0.55, 0.78],
    [-0.55, 5.45, -0.55, 0.82],
  ];

  const puffGeo = new THREE.IcosahedronGeometry(1, 1);
  let idx = 0;
  for (const [cx, cy, cz, baseR] of canopyCenters) {
    // Central cluster + 4 organic satellite puffs
    for (let k = 0; k < 5; k++) {
      const ang = (k / 4) * Math.PI * 2 + idx * 0.7;
      const offsetR = k === 0 ? 0 : baseR * 0.62;
      const puffR = k === 0 ? baseR * 0.82 : baseR * (0.48 + ((idx * 17) % 10) * 0.025);
      const puff = new THREE.Mesh(puffGeo, blossomMats[idx % blossomMats.length]);
      puff.scale.set(puffR * 1.15, puffR * 0.82, puffR * 1.1);
      puff.position.set(
        cx + Math.cos(ang) * offsetR,
        cy + (k === 0 ? 0.12 : ((idx % 3) - 1) * 0.24),
        cz + Math.sin(ang) * offsetR
      );
      puff.rotation.set(idx * 0.4, idx * 0.9, idx * 0.2);
      puff.castShadow = true;
      tree.add(puff);
      idx++;
    }
  }

  tree.scale.setScalar(scale);
  return tree;
}

export function createPottedPlant(potHex = '#e6b89c', scale = 1.0): THREE.Group {
  const group = new THREE.Group();

  const potMat = new THREE.MeshStandardMaterial({
    color: potHex,
    roughness: 0.72,
    metalness: 0.04,
  });
  const soilMat = new THREE.MeshStandardMaterial({ color: '#6b5344', roughness: 0.95 });
  const stemMat = new THREE.MeshStandardMaterial({ color: '#5f7a4d', roughness: 0.85 });
  const leafColors = ['#7cb875', '#92c985', '#68a364'];
  const leafMats = leafColors.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.82, flatShading: true })
  );

  // Tapered ceramic pot + rim
  const potBody = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.23, 0.5, 12), potMat);
  potBody.position.y = 0.25;
  potBody.castShadow = true;
  group.add(potBody);

  const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 8, 16), potMat);
  potRim.rotation.x = Math.PI / 2;
  potRim.position.y = 0.49;
  group.add(potRim);

  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 12), soilMat);
  soil.position.y = 0.47;
  group.add(soil);

  // 3 graceful stems + 15 clustered foliage puffs
  const puffGeo = new THREE.IcosahedronGeometry(1, 1);
  const stems: Array<[number, number, number, number]> = [
    [0, 0.88, 0, 0.05],
    [0.14, 0.76, 0.1, -0.22],
    [-0.13, 0.78, -0.1, 0.2],
  ];

  stems.forEach(([sx, sy, sz, tilt], sIdx) => {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.65, 6), stemMat);
    stem.position.set(sx * 0.5, 0.65, sz * 0.5);
    stem.rotation.z = tilt;
    group.add(stem);

    for (let k = 0; k < 5; k++) {
      const ang = (k / 5) * Math.PI * 2 + sIdx * 1.1;
      const r = 0.14 + (k % 3) * 0.035;
      const puff = new THREE.Mesh(puffGeo, leafMats[(sIdx + k) % leafMats.length]);
      puff.scale.set(r * 1.25, r * 0.85, r * 1.1);
      puff.position.set(
        sx + Math.cos(ang) * 0.18,
        sy + 0.18 + (k % 2) * 0.18,
        sz + Math.sin(ang) * 0.18
      );
      puff.castShadow = true;
      group.add(puff);
    }
  });

  group.scale.setScalar(scale);
  return group;
}

export function createAnimeNpc(npc: NpcPlacement, idx: number): AnimatedNpcHandle {
  const root = new THREE.Group();
  root.position.set(npc.x, 0, npc.z);
  root.rotation.y = npc.yaw;

  const skinMat = new THREE.MeshStandardMaterial({ color: '#fde0cc', roughness: 0.75 });
  const faceTex = createAnimeFaceTexture('#fde0cc');
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: npc.hairColor, roughness: 0.65 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: npc.shirtColor, roughness: 0.8 });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: npc.role === 'doctor' ? '#58687a' : npc.role === 'nurse' ? '#f7f4f0' : '#6c7a8c',
    roughness: 0.84,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#5c4b45', roughness: 0.7 });

  // Legs & cute shoes (grounded cleanly at y = 0)
  for (const side of [-1, 1]) {
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.2), shoeMat);
    shoe.position.set(side * 0.1, 0.04, 0.03);
    root.add(shoe);

    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.66, 8), pantsMat);
    leg.position.set(side * 0.1, 0.41, 0);
    leg.castShadow = true;
    root.add(leg);
  }

  // Torso (slightly stylized warm anime proportions, total height ~1.62m)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.56, 10), shirtMat);
  torso.position.y = 0.99;
  torso.castShadow = true;
  root.add(torso);

  // Role-specific outfit details
  if (npc.role === 'doctor') {
    const lapelMat = new THREE.MeshStandardMaterial({ color: '#6b9ac4', roughness: 0.8 });
    const innerShirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.04), lapelMat);
    innerShirt.position.set(0, 1.03, 0.16);
    root.add(innerShirt);

    // Cute stethoscope around neck
    const stethMat = new THREE.MeshStandardMaterial({ color: '#4d5d73', roughness: 0.45 });
    const steth = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.016, 8, 16, Math.PI * 1.2), stethMat);
    steth.position.set(0, 1.18, 0.06);
    steth.rotation.x = Math.PI / 2.6;
    steth.rotation.z = -Math.PI * 0.1;
    root.add(steth);
  } else if (npc.role === 'shopkeeper') {
    const apronMat = new THREE.MeshStandardMaterial({ color: '#fff8ee', roughness: 0.85 });
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.46, 0.04), apronMat);
    apron.position.set(0, 0.86, 0.18);
    root.add(apron);
  } else if (npc.role === 'nurse' || npc.role === 'receptionist') {
    const collarMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 });
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 0.08, 10), collarMat);
    collar.position.set(0, 1.24, 0);
    root.add(collar);
  }

  // Articulated Arms (angled gently OUTWARD from torso; seamless shoulder spheres!)
  const shoulderGeo = new THREE.SphereGeometry(0.056, 8, 8);

  const leftArmGroup = new THREE.Group();
  leftArmGroup.position.set(-0.22, 1.19, 0);
  leftArmGroup.add(new THREE.Mesh(shoulderGeo, shirtMat));
  const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.42, 8), shirtMat);
  leftArm.position.set(-0.03, -0.2, 0);
  leftArm.rotation.z = -0.14;
  leftArmGroup.add(leftArm);
  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), skinMat);
  leftHand.position.set(-0.06, -0.42, 0);
  leftArmGroup.add(leftHand);
  root.add(leftArmGroup);

  const rightArmGroup = new THREE.Group();
  rightArmGroup.position.set(0.22, 1.19, 0);
  rightArmGroup.add(new THREE.Mesh(shoulderGeo, shirtMat));
  const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.42, 8), shirtMat);
  rightArm.position.set(0.03, -0.2, 0);
  rightArm.rotation.z = 0.14;
  rightArmGroup.add(rightArm);
  const rightHand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), skinMat);
  rightHand.position.set(0.06, -0.42, 0);
  rightArmGroup.add(rightHand);
  root.add(rightArmGroup);

  // Neck & Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.38, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.1, 8), skinMat);
  neck.position.y = -0.06;
  headGroup.add(neck);

  // Slightly oversized charming anime head
  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.185, 16, 14), skinMat);
  headSphere.position.y = 0.09;
  headSphere.castShadow = true;
  headGroup.add(headSphere);

  // Curved anime face plate oriented cleanly on local +Z front of head!
  const facePlate = new THREE.Mesh(
    new THREE.SphereGeometry(
      0.19,
      14,
      12,
      Math.PI * 0.18,
      Math.PI * 0.64,
      Math.PI * 0.26,
      Math.PI * 0.52
    ),
    faceMat
  );
  facePlate.position.y = 0.09;
  headGroup.add(facePlate);

  // Styled anime hair crown seated flush on head sphere (no dark forehead gap!)
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.194, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45),
    hairMat
  );
  hairCap.position.y = 0.095;
  headGroup.add(hairCap);

  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), hairMat);
  hairBack.scale.set(1.06, 1.12, 0.78);
  hairBack.position.set(0, 0.07, -0.07);
  headGroup.add(hairBack);

  // Side hair locks
  for (const side of [-1, 1]) {
    const sideLock = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.02, 0.2, 6), hairMat);
    sideLock.position.set(side * 0.16, 0.04, 0.07);
    sideLock.rotation.z = side * 0.12;
    headGroup.add(sideLock);
  }

  // Cute Nurse Cap for nurses!
  if (npc.role === 'nurse') {
    const capMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 });
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.1), capMat);
    cap.position.set(0, 0.31, -0.01);
    cap.rotation.x = -0.15;
    headGroup.add(cap);

    const crossMat = new THREE.MeshStandardMaterial({ color: '#e66c6c', roughness: 0.6 });
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.018, 0.015), crossMat);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.055, 0.015), crossMat);
    c1.position.set(0, 0.31, 0.045);
    c2.position.set(0, 0.31, 0.045);
    headGroup.add(c1, c2);
  }

  root.add(headGroup);

  return {
    group: root,
    head: headGroup,
    rightArm: rightArmGroup,
    baseY: 0,
    phaseOffset: idx * 1.15,
    isFriendlyWave: npc.role === 'receptionist' || npc.role === 'shopkeeper',
  };
}

export function createWaitingBench(
  palette: HospitalMaterialPalette,
  cushionVariant: 'peach' | 'mint' | 'sky' = 'peach',
  length = 2.2
): THREE.Group {
  const bench = new THREE.Group();
  const cushionMat =
    cushionVariant === 'peach'
      ? palette.cushionPeach
      : cushionVariant === 'mint'
        ? palette.cushionMint
        : palette.cushionSky;

  // Oak base frame & 4 tapered legs
  const seatFrame = new THREE.Mesh(new THREE.BoxGeometry(length, 0.08, 0.62), palette.woodWarm);
  seatFrame.position.y = 0.4;
  seatFrame.castShadow = true;
  bench.add(seatFrame);

  for (const lx of [-length / 2 + 0.14, length / 2 - 0.14]) {
    for (const lz of [-0.24, 0.24]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.028, 0.38, 8), palette.woodDark);
      leg.position.set(lx, 0.19, lz);
      bench.add(leg);
    }
    // Rounded armrests
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.56), palette.woodWarm);
    arm.position.set(lx, 0.54, 0);
    bench.add(arm);
  }

  // Soft pastel seat & backrest cushions
  const seatCushion = new THREE.Mesh(new THREE.BoxGeometry(length - 0.18, 0.1, 0.56), cushionMat);
  seatCushion.position.set(0, 0.48, 0.02);
  seatCushion.castShadow = true;
  bench.add(seatCushion);

  const backCushion = new THREE.Mesh(new THREE.BoxGeometry(length - 0.18, 0.42, 0.1), cushionMat);
  backCushion.position.set(0, 0.74, -0.24);
  backCushion.rotation.x = -0.1;
  backCushion.castShadow = true;
  bench.add(backCushion);

  return bench;
}

export function createCircularInfoDesk(palette: HospitalMaterialPalette): THREE.Group {
  const desk = new THREE.Group();

  // Warm curved birch desk body (open cylinder ring)
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(1.75, 1.72, 1.0, 20, 1, true, -Math.PI * 0.78, Math.PI * 1.56),
    palette.woodLight
  );
  base.material.side = THREE.DoubleSide;
  base.position.y = 0.5;
  base.castShadow = true;
  desk.add(base);

  // Solid warm desk counter top ring
  const topRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.75, 0.22, 10, 24, Math.PI * 1.56),
    palette.woodWarm
  );
  topRing.rotation.x = Math.PI / 2;
  topRing.rotation.z = -Math.PI * 0.28;
  topRing.position.y = 1.02;
  desk.add(topRing);

  // Inner workspace desk slab
  const innerCounter = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.62, 0.08, 20), palette.woodLight);
  innerCounter.position.y = 0.84;
  desk.add(innerCounter);

  // Cute computer monitor facing receptionist
  const monMat = new THREE.MeshStandardMaterial({ color: '#4d5766', roughness: 0.4 });
  const screenMat = new THREE.MeshStandardMaterial({
    color: '#c9ecff',
    emissive: new THREE.Color('#9ad7f5'),
    emissiveIntensity: 0.65,
  });
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.07, 0.16, 8), monMat);
  stand.position.set(-0.55, 1.12, -1.1);
  desk.add(stand);

  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.03), screenMat);
  screen.position.set(-0.55, 1.28, -1.1);
  screen.rotation.y = 0.35;
  desk.add(screen);

  // Cute ceramic flower vase with pink sakura blossoms on front counter!
  const vaseMat = new THREE.MeshStandardMaterial({ color: '#fff8ef', roughness: 0.35 });
  const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.26, 10), vaseMat);
  vase.position.set(0.75, 1.18, 1.25);
  desk.add(vase);

  const bloomMat = new THREE.MeshStandardMaterial({ color: '#ffb4c8', roughness: 0.8, flatShading: true });
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const fl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.08, 0), bloomMat);
    fl.position.set(0.75 + Math.cos(ang) * 0.07, 1.38 + (i % 2) * 0.06, 1.25 + Math.sin(ang) * 0.07);
    desk.add(fl);
  }

  return desk;
}

export function createVendingMachine(palette: HospitalMaterialPalette): THREE.Group {
  const vm = new THREE.Group();
  const frontTex = createVendingMachineTexture();
  const frontMat = new THREE.MeshStandardMaterial({
    map: frontTex,
    emissive: new THREE.Color('#fff5eb'),
    emissiveIntensity: 0.22,
    roughness: 0.35,
  });
  const sideMat = new THREE.MeshStandardMaterial({ color: '#f5eae0', roughness: 0.65 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.92, 0.72), [
    sideMat,
    sideMat,
    palette.woodWarm,
    sideMat,
    frontMat,
    sideMat,
  ]);
  body.position.y = 0.96;
  body.castShadow = true;
  vm.add(body);

  return vm;
}

export function createPaymentKiosk(palette: HospitalMaterialPalette): THREE.Group {
  const kiosk = new THREE.Group();
  const shellMat = new THREE.MeshStandardMaterial({ color: '#eef4f2', roughness: 0.45 });
  const screenMat = new THREE.MeshStandardMaterial({
    color: '#d4f2ec',
    emissive: new THREE.Color('#9be3d4'),
    emissiveIntensity: 0.7,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.56, 0.56), shellMat);
  base.position.y = 0.78;
  base.castShadow = true;
  kiosk.add(base);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.1, 0.64), palette.woodWarm);
  hood.position.set(0, 1.58, 0.02);
  kiosk.add(hood);

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), screenMat);
  screen.position.set(0, 1.18, 0.29);
  screen.rotation.x = -0.18;
  kiosk.add(screen);

  return kiosk;
}

export function createRoomStorefrontMesh(
  room: RoomStorefront,
  palette: HospitalMaterialPalette,
  lang: LanguageMode,
  signRegistry: UpdatableSignHandle[]
): THREE.Group {
  const group = new THREE.Group();
  const floorY = (room.floor - 1) * 4.6;
  group.position.set(room.doorX, floorY, room.doorZ);

  // Rotate so local +Z points OUT into the corridor
  const rotMap = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 } as const;
  group.rotation.y = rotMap[room.facing];

  const accentMat = new THREE.MeshStandardMaterial({
    color: room.accentColor,
    roughness: 0.62,
    metalness: 0.04,
  });
  const interiorWarmGlow = new THREE.MeshStandardMaterial({
    color: '#fff6e3',
    emissive: new THREE.Color('#ffe7bd'),
    emissiveIntensity: 0.55,
    roughness: 0.85,
  });

  const w = Math.min(room.width, 5.2);

  // Special clean floating-sign handling for center-rotunda Information Desk & panoramic glass entrances
  const skipWallPortal =
    room.id === '1f_info_desk' ||
    room.id === '1f_main_entrance' ||
    room.id === '2f_sky_lounge';

  if (!skipWallPortal) {
    // Base architectural portal trim (protrudes slightly +0.05m so ZERO z-fighting against corridor walls)
    const headerBar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, 0.14), accentMat);
    headerBar.position.set(0, 2.52, 0.07);
    group.add(headerBar);

    for (const side of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.52, 0.14), palette.woodWarm);
      jamb.position.set(side * (w / 2 - 0.07), 1.26, 0.06);
      group.add(jamb);
    }
  }

  // Style-specific bespoke 3D details!
  if (!skipWallPortal) switch (room.style) {
    case 'shop_awning': {
      // Cozy Anime Gift Shop ("Sakura Mart") with striped awning, display shelves & cute goodies!
      const awningTex = createStripedAwningTexture(room.accentColor, '#fff9f0');
      const awningMat = new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.8 });
      const awning = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.12, 0.92), awningMat);
      awning.position.set(0, 2.62, 0.44);
      awning.rotation.x = 0.28;
      awning.castShadow = true;
      group.add(awning);

      // Warm opaque backlit display backdrop (protrudes slightly past wall so wainscot never clips)
      const backdrop = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, 2.36, 0.06), interiorWarmGlow);
      backdrop.position.set(0, 1.22, 0.12);
      group.add(backdrop);

      const goodColors = ['#ff9db2', '#8cd3c5', '#ffd87a', '#9fc5f0', '#f5a97f', '#c7a4e6'];
      const ribbonMat = new THREE.MeshStandardMaterial({ color: '#fffdf8', roughness: 0.5 });
      for (let shelf = 0; shelf < 3; shelf++) {
        const sy = 0.72 + shelf * 0.52;
        const plank = new THREE.Mesh(new THREE.BoxGeometry(w - 0.56, 0.06, 0.24), palette.woodWarm);
        plank.position.set(0, sy, 0.22);
        group.add(plank);

        for (let item = 0; item < 6; item++) {
          const ix = -w / 2 + 0.65 + item * ((w - 1.3) / 5);
          const itemMat = new THREE.MeshStandardMaterial({
            color: goodColors[(shelf * 6 + item) % goodColors.length],
            roughness: 0.55,
          });
          if (item % 3 === 0) {
            // Cute ribbon-wrapped gift box!
            const gift = new THREE.Group();
            gift.position.set(ix, sy + 0.16, 0.24);
            gift.add(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.16), itemMat));
            gift.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.25, 0.17), ribbonMat));
            gift.add(new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.05, 0.17), ribbonMat));
            group.add(gift);
          } else if (item % 3 === 1) {
            // Adorable plushie teddy bear silhouette with round ears!
            const bear = new THREE.Group();
            bear.position.set(ix, sy + 0.15, 0.24);
            const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), itemMat);
            body.scale.set(1, 1.15, 0.85);
            bear.add(body);
            const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), itemMat);
            head.position.y = 0.14;
            bear.add(head);
            for (const ex of [-0.07, 0.07]) {
              const ear = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), itemMat);
              ear.position.set(ex, 0.22, 0);
              bear.add(ear);
            }
            group.add(bear);
          } else {
            // Colorful juice/snack bottle with white label!
            const bottle = new THREE.Group();
            bottle.position.set(ix, sy + 0.17, 0.24);
            bottle.add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.26, 10), itemMat));
            bottle.add(new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.09, 10), ribbonMat));
            const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 8), ribbonMat);
            cap.position.y = 0.15;
            bottle.add(cap);
            group.add(bottle);
          }
        }
      }

      // Glass shopfront pane
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.32, 2.32), palette.glassClear);
      glass.position.set(0, 1.22, 0.38);
      group.add(glass);
      break;
    }

    case 'cafe_counter': {
      const awningTex = createStripedAwningTexture('#d68b5e', '#fff7eb');
      const awningMat = new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.8 });
      const awning = new THREE.Mesh(new THREE.BoxGeometry(w + 0.15, 0.1, 0.8), awningMat);
      awning.position.set(0, 2.58, 0.38);
      awning.rotation.x = 0.26;
      group.add(awning);

      const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.3, 2.35), interiorWarmGlow);
      backdrop.position.set(0, 1.22, 0.03);
      group.add(backdrop);

      const counter = new THREE.Mesh(new THREE.BoxGeometry(w - 0.2, 1.0, 0.52), palette.woodWarm);
      counter.position.set(0, 0.5, 0.26);
      group.add(counter);

      // Cute pastry dome case
      const dome = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.42, 0.38), palette.glassClear);
      dome.position.set(-0.6, 1.21, 0.32);
      group.add(dome);
      const pastryMat = new THREE.MeshStandardMaterial({ color: '#e3a562', roughness: 0.7 });
      for (const px of [-0.85, -0.6, -0.35]) {
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), pastryMat);
        bun.scale.set(1.2, 0.75, 1.0);
        bun.position.set(px, 1.07, 0.32);
        group.add(bun);
      }
      break;
    }

    case 'icu_airlock': {
      // Distinctive ICU double frosted automatic doors + warm backlit medical glass + monitor glow!
      const glowFrame = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.18, 0.34, 0.18),
        new THREE.MeshStandardMaterial({
          color: '#e0635a',
          emissive: new THREE.Color('#e0635a'),
          emissiveIntensity: 0.3,
          roughness: 0.5,
        })
      );
      glowFrame.position.set(0, 2.58, 0.08);
      group.add(glowFrame);

      // Warm backlit medical bay interior seen through observation glass
      const icuInterior = new THREE.Mesh(
        new THREE.PlaneGeometry(w - 0.32, 2.38),
        new THREE.MeshStandardMaterial({
          color: '#fff4ea',
          emissive: new THREE.Color('#ffd9c4'),
          emissiveIntensity: 0.45,
        })
      );
      icuInterior.position.set(0, 1.22, 0.03);
      group.add(icuInterior);

      // Double automatic stainless-and-frosted doors
      for (const side of [-1, 1]) {
        const doorLeaf = new THREE.Mesh(
          new THREE.BoxGeometry((w - 0.4) / 2 - 0.04, 2.36, 0.08),
          palette.metalChampagne
        );
        doorLeaf.position.set(side * ((w - 0.4) / 4), 1.2, 0.08);
        group.add(doorLeaf);

        const visionGlass = new THREE.Mesh(
          new THREE.PlaneGeometry((w - 0.4) / 2 - 0.34, 1.25),
          palette.glassFrosted
        );
        visionGlass.position.set(side * ((w - 0.4) / 4), 1.48, 0.13);
        group.add(visionGlass);
      }

      // Wall hand-sanitizer station beside ICU door
      const san = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.34, 0.14),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 })
      );
      san.position.set(w / 2 + 0.24, 1.32, 0.08);
      group.add(san);
      break;
    }

    case 'gcu_nursery': {
      // Adorable warm pastel sky-blue & buttercream GCU (Growing Care Unit) entrance!
      const softBg = new THREE.Mesh(
        new THREE.PlaneGeometry(w - 0.32, 2.38),
        new THREE.MeshStandardMaterial({
          color: '#eaf7ff',
          emissive: new THREE.Color('#d2eeff'),
          emissiveIntensity: 0.55,
        })
      );
      softBg.position.set(0, 1.22, 0.03);
      group.add(softBg);

      // Warm oak lower wainscot + wide nursery observation window + twinkling gold stars!
      const lowerPanel = new THREE.Mesh(new THREE.BoxGeometry(w - 0.32, 1.05, 0.1), palette.woodLight);
      lowerPanel.position.set(0, 0.54, 0.08);
      group.add(lowerPanel);

      const windowPane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.42, 1.24), palette.glassClear);
      windowPane.position.set(0, 1.72, 0.14);
      group.add(windowPane);

      // Cute floating star & moon mobile accents inside window
      const starMat = new THREE.MeshStandardMaterial({
        color: '#ffe07d',
        emissive: new THREE.Color('#ffd35c'),
        emissiveIntensity: 0.7,
      });
      for (const [sx, sy] of [
        [-0.85, 2.02],
        [0, 2.15],
        [0.85, 1.98],
      ]) {
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), starMat);
        star.position.set(sx ?? 0, sy ?? 2.0, 0.08);
        group.add(star);
      }
      break;
    }

    case 'counter_open': {
      const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.3, 2.38), interiorWarmGlow);
      backdrop.position.set(0, 1.22, 0.03);
      group.add(backdrop);

      const counter = new THREE.Mesh(new THREE.BoxGeometry(w - 0.24, 0.96, 0.46), palette.woodLight);
      counter.position.set(0, 0.48, 0.22);
      group.add(counter);

      const counterTop = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.08, 0.54), palette.woodWarm);
      counterTop.position.set(0, 0.98, 0.24);
      group.add(counterTop);

      const divider = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.4, 0.85), palette.glassClear);
      divider.position.set(0, 1.44, 0.24);
      group.add(divider);
      break;
    }

    case 'restroom_entry': {
      // Warm slatted privacy screen + pastel doorway portal
      const back = new THREE.Mesh(
        new THREE.PlaneGeometry(w - 0.3, 2.38),
        new THREE.MeshStandardMaterial({ color: '#e9eff4', roughness: 0.85 })
      );
      back.position.set(0, 1.22, 0.03);
      group.add(back);

      for (let i = -3; i <= 3; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.34, 0.12), palette.woodWarm);
        slat.position.set(i * 0.28, 1.2, 0.1);
        group.add(slat);
      }
      break;
    }

    case 'entrance_sliding': {
      // Wide glass sliding hospital entrance doors letting sunny outside daylight in!
      const glassDoors = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.3, 2.4), palette.glassClear);
      glassDoors.position.set(0, 1.22, 0.06);
      group.add(glassDoors);

      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.4, 0.1), palette.metalChampagne);
      mullion.position.set(0, 1.22, 0.08);
      group.add(mullion);
      break;
    }

    case 'lounge_open': {
      const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.3, 2.38), interiorWarmGlow);
      backdrop.position.set(0, 1.22, 0.03);
      group.add(backdrop);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.36, 2.32), palette.glassClear);
      glass.position.set(0, 1.22, 0.1);
      group.add(glass);
      break;
    }

    default: {
      // Warm anime clinic wooden/glass door
      const doorW = Math.min(w - 0.5, 2.2);
      const doorMat = new THREE.MeshStandardMaterial({ color: '#f3e1c8', roughness: 0.65 });
      const door = new THREE.Mesh(new THREE.BoxGeometry(doorW, 2.34, 0.08), doorMat);
      door.position.set(0, 1.19, 0.06);
      group.add(door);

      const glassWin = new THREE.Mesh(
        new THREE.PlaneGeometry(doorW * 0.48, 1.05),
        palette.glassFrosted
      );
      glassWin.position.set(0, 1.54, 0.11);
      group.add(glassWin);

      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 8), palette.metalChrome);
      handle.position.set(doorW * 0.36, 1.12, 0.13);
      group.add(handle);
      break;
    }
  }

  // Crisp Anime Doorway Sign Plaque mounted cleanly above doorway (tappable!)
  const signTex = createRoomSignTexture(room, lang);
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    roughness: 0.45,
    metalness: 0.02,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: signTex,
    emissiveIntensity: 0.18,
  });
  signRegistry.push({ room, material: signMat });

  const signW = Math.min(2.45, Math.max(1.85, w * 0.68));
  const signH = signW * (224 / 768);
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(signW, signH, 0.06),
    [palette.woodLight, palette.woodLight, palette.woodLight, palette.woodLight, signMat, signMat]
  );
  signBoard.position.set(0, skipWallPortal ? 3.22 : 3.02, 0.1);
  if (room.id === '1f_info_desk') {
    // Hang cleanly from ceiling above the circular info desk (zero floating bar!)
    signBoard.position.set(0, 3.18, -1.6);
    const rodMat = new THREE.MeshStandardMaterial({ color: '#c7aa82', metalness: 0.45, roughness: 0.4 });
    for (const rx of [-0.75, 0.75]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.52, 6), rodMat);
      rod.position.set(rx, 3.74, -1.6);
      group.add(rod);
    }
  }
  signBoard.userData = {
    interactiveType: 'room',
    roomId: room.id,
    waypointId: room.waypointId,
    doorX: room.doorX,
    doorZ: room.doorZ,
  };
  group.add(signBoard);

  // Invisible generous tap hit-box over the storefront so students can tap the door directly
  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, 3.3, 0.45),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.set(0, 1.65, 0.2);
  hitMesh.userData = {
    interactiveType: 'room',
    roomId: room.id,
    waypointId: room.waypointId,
    doorX: room.doorX,
    doorZ: room.doorZ,
  };
  group.add(hitMesh);

  return group;
}
