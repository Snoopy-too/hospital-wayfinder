import * as THREE from 'three';
import {
  createWallWainscotTexture,
  createWarmFloorTexture,
  createWoodFloorTexture,
} from '../textures/animeCanvasTextures';

export interface HospitalMaterialPalette {
  wallMain: THREE.MeshStandardMaterial;
  wallAccentCream: THREE.MeshStandardMaterial;
  ceiling: THREE.MeshStandardMaterial;
  ceilingLight: THREE.MeshStandardMaterial;
  woodWarm: THREE.MeshStandardMaterial;
  woodLight: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  floorTerrazzo: THREE.MeshStandardMaterial;
  floorWood: THREE.MeshStandardMaterial;
  courtyardGrass: THREE.MeshStandardMaterial;
  courtyardStone: THREE.MeshStandardMaterial;
  glassClear: THREE.MeshPhysicalMaterial;
  glassFrosted: THREE.MeshPhysicalMaterial;
  metalChampagne: THREE.MeshStandardMaterial;
  metalChrome: THREE.MeshStandardMaterial;
  elevatorDoor: THREE.MeshStandardMaterial;
  escalatorStep: THREE.MeshStandardMaterial;
  escalatorRail: THREE.MeshStandardMaterial;
  cushionPeach: THREE.MeshStandardMaterial;
  cushionMint: THREE.MeshStandardMaterial;
  cushionSky: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createHospitalMaterialPalette(): HospitalMaterialPalette {
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const wallTex = createWallWainscotTexture();
  wallTex.repeat.set(1, 1);
  textures.push(wallTex);

  const floorTex = createWarmFloorTexture('#f8efe2');
  floorTex.repeat.set(16, 16);
  textures.push(floorTex);

  const woodFloorTex = createWoodFloorTexture();
  woodFloorTex.repeat.set(4, 4);
  textures.push(woodFloorTex);

  const wallMain = trackMat(
    new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.85,
      metalness: 0.02,
    })
  );

  const wallAccentCream = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fbf4e6',
      roughness: 0.88,
      metalness: 0.02,
    })
  );

  const ceiling = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fcf7ee',
      roughness: 0.92,
      metalness: 0.0,
    })
  );

  const ceilingLight = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#fffdf7',
      emissive: new THREE.Color('#ffefc9'),
      emissiveIntensity: 0.95,
      roughness: 0.3,
    })
  );

  const woodWarm = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#d4a373',
      roughness: 0.68,
      metalness: 0.04,
    })
  );

  const woodLight = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ebd0ae',
      roughness: 0.72,
      metalness: 0.02,
    })
  );

  const woodDark = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#8f6544',
      roughness: 0.65,
      metalness: 0.05,
    })
  );

  const floorTerrazzo = trackMat(
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.52,
      metalness: 0.04,
    })
  );

  const floorWood = trackMat(
    new THREE.MeshStandardMaterial({
      map: woodFloorTex,
      roughness: 0.56,
      metalness: 0.03,
    })
  );

  const courtyardGrass = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#a8d59b',
      roughness: 0.92,
      metalness: 0.0,
    })
  );

  const courtyardStone = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ebe2d5',
      roughness: 0.84,
      metalness: 0.02,
    })
  );

  const glassClear = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#d9f0fa',
      transparent: true,
      opacity: 0.34,
      roughness: 0.1,
      metalness: 0.05,
      transmission: 0.1,
      depthWrite: false,
    })
  );

  const glassFrosted = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#eef6fa',
      transparent: true,
      opacity: 0.58,
      roughness: 0.42,
      metalness: 0.04,
      depthWrite: false,
    })
  );

  const metalChampagne = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#dfc7a7',
      roughness: 0.34,
      metalness: 0.55,
    })
  );

  const metalChrome = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#dde3e8',
      roughness: 0.25,
      metalness: 0.72,
    })
  );

  const elevatorDoor = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#e6d8c5',
      roughness: 0.32,
      metalness: 0.48,
    })
  );

  const escalatorStep = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#737d8c',
      roughness: 0.55,
      metalness: 0.35,
    })
  );

  const escalatorRail = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#4c464f',
      roughness: 0.42,
      metalness: 0.15,
    })
  );

  const cushionPeach = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f2a89b',
      roughness: 0.86,
      metalness: 0.0,
    })
  );

  const cushionMint = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#96cfb8',
      roughness: 0.86,
      metalness: 0.0,
    })
  );

  const cushionSky = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#95c4e6',
      roughness: 0.86,
      metalness: 0.0,
    })
  );

  return {
    wallMain,
    wallAccentCream,
    ceiling,
    ceilingLight,
    woodWarm,
    woodLight,
    woodDark,
    floorTerrazzo,
    floorWood,
    courtyardGrass,
    courtyardStone,
    glassClear,
    glassFrosted,
    metalChampagne,
    metalChrome,
    elevatorDoor,
    escalatorStep,
    escalatorRail,
    cushionPeach,
    cushionMint,
    cushionSky,
    dispose: () => {
      for (const t of textures) t.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
