import * as THREE from 'three';
import type { LanguageMode, RoomIcon, RoomStorefront } from '../../domain/types';

const FONT_STACK =
  '"Hiragino Maru Gothic ProN", "Yu Gothic UI", "Quicksand", "Nunito", system-ui, sans-serif';

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawCuteIcon(
  ctx: CanvasRenderingContext2D,
  icon: RoomIcon,
  cx: number,
  cy: number,
  size: number,
  color: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(3, size * 0.11);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const r = size * 0.42;

  switch (icon) {
    case 'cross':
    case 'ambulance': {
      const arm = r * 0.9;
      const thick = r * 0.42;
      roundedRect(ctx, -thick / 2, -arm, thick, arm * 2, thick * 0.3);
      ctx.fill();
      roundedRect(ctx, -arm, -thick / 2, arm * 2, thick, thick * 0.3);
      ctx.fill();
      break;
    }
    case 'gift': {
      // Cute gift box with bow
      roundedRect(ctx, -r * 0.78, -r * 0.3, r * 1.56, r * 1.1, r * 0.18);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-r * 0.14, -r * 0.3, r * 0.28, r * 1.1);
      ctx.fillRect(-r * 0.78, r * 0.12, r * 1.56, r * 0.24);
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.ellipse(-r * 0.32, -r * 0.55, r * 0.32, r * 0.2, -0.35, 0, Math.PI * 2);
      ctx.ellipse(r * 0.32, -r * 0.55, r * 0.32, r * 0.2, 0.35, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'icu': {
      // Heart with ECG pulse line
      ctx.beginPath();
      ctx.moveTo(0, r * 0.8);
      ctx.bezierCurveTo(-r * 1.1, r * 0.1, -r * 1.0, -r * 0.85, 0, -r * 0.32);
      ctx.bezierCurveTo(r * 1.0, -r * 0.85, r * 1.1, r * 0.1, 0, r * 0.8);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(3, size * 0.08);
      ctx.beginPath();
      ctx.moveTo(-r * 0.65, r * 0.05);
      ctx.lineTo(-r * 0.25, r * 0.05);
      ctx.lineTo(-r * 0.08, -r * 0.28);
      ctx.lineTo(r * 0.12, r * 0.32);
      ctx.lineTo(r * 0.28, r * 0.05);
      ctx.lineTo(r * 0.65, r * 0.05);
      ctx.stroke();
      break;
    }
    case 'gcu':
    case 'baby': {
      // Cute glowing star & smiling moon motif
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r * 0.92 : r * 0.44;
        const ang = (i * Math.PI) / 5 - Math.PI / 2;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-r * 0.18, -r * 0.05, r * 0.09, 0, Math.PI * 2);
      ctx.arc(r * 0.18, -r * 0.05, r * 0.09, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'pharmacy': {
      // Pill capsule
      ctx.rotate(-Math.PI / 4);
      roundedRect(ctx, -r * 0.85, -r * 0.42, r * 1.7, r * 0.84, r * 0.42);
      ctx.stroke();
      ctx.beginPath();
      roundedRect(ctx, -r * 0.85, -r * 0.42, r * 0.88, r * 0.84, r * 0.38);
      ctx.fill();
      break;
    }
    case 'restroom': {
      // Cute stylized figures
      ctx.beginPath();
      ctx.arc(-r * 0.42, -r * 0.55, r * 0.22, 0, Math.PI * 2);
      ctx.arc(r * 0.42, -r * 0.55, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      roundedRect(ctx, -r * 0.66, -r * 0.22, r * 0.48, r * 0.95, r * 0.16);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r * 0.42, -r * 0.24);
      ctx.lineTo(r * 0.78, r * 0.72);
      ctx.lineTo(r * 0.06, r * 0.72);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'cafe': {
      // Steaming cup
      roundedRect(ctx, -r * 0.68, -r * 0.22, r * 1.1, r * 0.95, r * 0.24);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(r * 0.44, r * 0.2, r * 0.28, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.32, -r * 0.44);
      ctx.quadraticCurveTo(-r * 0.42, -r * 0.68, -r * 0.22, -r * 0.84);
      ctx.moveTo(r * 0.08, -r * 0.44);
      ctx.quadraticCurveTo(-r * 0.02, -r * 0.68, r * 0.18, -r * 0.84);
      ctx.stroke();
      break;
    }
    case 'heart': {
      ctx.beginPath();
      ctx.moveTo(0, r * 0.78);
      ctx.bezierCurveTo(-r * 1.1, r * 0.1, -r * 0.98, -r * 0.82, 0, -r * 0.3);
      ctx.bezierCurveTo(r * 0.98, -r * 0.82, r * 1.1, r * 0.1, 0, r * 0.78);
      ctx.fill();
      break;
    }
    case 'tree': {
      // Blossom flower
      for (let i = 0; i < 5; i++) {
        const ang = (i * Math.PI * 2) / 5 - Math.PI / 2;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * r * 0.42, Math.sin(ang) * r * 0.42, r * 0.34, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffe599';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'eye': {
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, 0);
      ctx.quadraticCurveTo(0, -r * 0.75, r * 0.9, 0);
      ctx.quadraticCurveTo(0, r * 0.75, -r * 0.9, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'info': {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -r * 0.36, r * 0.13, 0, Math.PI * 2);
      ctx.fill();
      roundedRect(ctx, -r * 0.12, -r * 0.1, r * 0.24, r * 0.62, r * 0.1);
      ctx.fill();
      break;
    }
    case 'elevator': {
      roundedRect(ctx, -r * 0.78, -r * 0.78, r * 1.56, r * 1.56, r * 0.22);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.28, -r * 0.08);
      ctx.lineTo(-r * 0.28, -r * 0.48);
      ctx.moveTo(-r * 0.48, -r * 0.28);
      ctx.lineTo(-r * 0.28, -r * 0.48);
      ctx.lineTo(-r * 0.08, -r * 0.28);
      ctx.moveTo(r * 0.28, r * 0.08);
      ctx.lineTo(r * 0.28, r * 0.48);
      ctx.moveTo(r * 0.08, r * 0.28);
      ctx.lineTo(r * 0.28, r * 0.48);
      ctx.lineTo(r * 0.48, r * 0.28);
      ctx.stroke();
      break;
    }
    case 'escalator': {
      ctx.beginPath();
      ctx.moveTo(-r * 0.78, r * 0.55);
      ctx.lineTo(-r * 0.35, r * 0.55);
      ctx.lineTo(r * 0.38, -r * 0.45);
      ctx.lineTo(r * 0.78, -r * 0.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-r * 0.08, -r * 0.38, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'stairs': {
      ctx.beginPath();
      ctx.moveTo(-r * 0.75, r * 0.65);
      ctx.lineTo(-r * 0.25, r * 0.65);
      ctx.lineTo(-r * 0.25, r * 0.2);
      ctx.lineTo(r * 0.25, r * 0.2);
      ctx.lineTo(r * 0.25, -r * 0.25);
      ctx.lineTo(r * 0.75, -r * 0.25);
      ctx.lineTo(r * 0.75, -r * 0.65);
      ctx.stroke();
      break;
    }
    default: {
      // Friendly rounded medical sparkle / badge
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      const arm = r * 0.45;
      const th = r * 0.22;
      roundedRect(ctx, -th / 2, -arm, th, arm * 2, th * 0.4);
      ctx.fill();
      roundedRect(ctx, -arm, -th / 2, arm * 2, th, th * 0.4);
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}

export function createWarmFloorTexture(
  baseHex: string,
  stripeHex?: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle warm terrazzo grid tiles
    ctx.strokeStyle = 'rgba(175, 145, 118, 0.16)';
    ctx.lineWidth = 3;
    const step = 128;
    for (let i = 0; i <= 512; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    // Soft terrazzo pastel speckles (adds warm anime craft texture)
    const dots = ['#e8cfc0', '#f5e1c8', '#d9e3d5', '#ffffff'];
    for (let i = 0; i < 160; i++) {
      const px = ((i * 73) % 500) + 6;
      const py = ((i * 137) % 500) + 6;
      const rad = (i % 3) + 1.5;
      ctx.fillStyle = dots[i % dots.length] ?? '#ffffff';
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (stripeHex) {
      ctx.fillStyle = stripeHex;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(236, 0, 40, 512);
      ctx.globalAlpha = 1;
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createWoodFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#e8cba5';
    ctx.fillRect(0, 0, 512, 512);

    const plankH = 64;
    const tones = ['#e6c59c', '#edd0ab', '#dfbc92', '#f1d7b4'];
    for (let row = 0; row < 8; row++) {
      ctx.fillStyle = tones[row % tones.length] ?? '#e8cba5';
      ctx.fillRect(0, row * plankH, 512, plankH);

      // Soft wood grain lines
      ctx.strokeStyle = 'rgba(154, 108, 66, 0.16)';
      ctx.lineWidth = 2;
      for (let g = 0; g < 4; g++) {
        ctx.beginPath();
        const gy = row * plankH + 10 + g * 14;
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(170, gy + 4, 340, gy - 4, 512, gy);
        ctx.stroke();
      }

      // Plank seams
      ctx.strokeStyle = 'rgba(135, 92, 56, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, row * plankH);
      ctx.lineTo(512, row * plankH);
      ctx.stroke();

      const jointX = ((row * 193) % 380) + 64;
      ctx.beginPath();
      ctx.moveTo(jointX, row * plankH);
      ctx.lineTo(jointX, (row + 1) * plankH);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createWallWainscotTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Upper warm cream anime plaster wall
    const grad = ctx.createLinearGradient(0, 0, 0, 355);
    grad.addColorStop(0, '#fdf8ef');
    grad.addColorStop(1, '#f7eddc');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 355);

    // Subtle soft wallpaper grain
    ctx.fillStyle = 'rgba(215, 190, 160, 0.08)';
    for (let y = 16; y < 340; y += 32) {
      ctx.fillRect(0, y, 512, 2);
    }

    // Oak chair rail trim
    ctx.fillStyle = '#cf9e6e';
    ctx.fillRect(0, 352, 512, 18);
    ctx.fillStyle = '#e4be95';
    ctx.fillRect(0, 354, 512, 5);

    // Warm lower birch-wood wainscoting panels
    ctx.fillStyle = '#e5c59c';
    ctx.fillRect(0, 370, 512, 122);

    ctx.strokeStyle = 'rgba(155, 110, 68, 0.22)';
    ctx.lineWidth = 4;
    for (let x = 0; x < 512; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 370);
      ctx.lineTo(x, 492);
      ctx.stroke();
    }

    // Warm oak baseboard
    ctx.fillStyle = '#b9895b';
    ctx.fillRect(0, 492, 512, 20);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createRoomSignTexture(
  room: RoomStorefront,
  lang: LanguageMode
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 224;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Solid warm cream background edge-to-edge (eliminates black opaque corner artifacts!)
    ctx.fillStyle = '#fffaf2';
    ctx.fillRect(0, 0, 768, 224);

    // Subtle outer wooden-pastel framing border
    ctx.strokeStyle = '#e5cfa9';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 760, 216);

    // Warm cream rounded pill inset with pastel accent border
    ctx.fillStyle = '#fffdf9';
    roundedRect(ctx, 14, 14, 740, 196, 28);
    ctx.fill();

    ctx.strokeStyle = room.accentColor;
    ctx.lineWidth = 10;
    roundedRect(ctx, 18, 18, 732, 188, 24);
    ctx.stroke();

    // Left colored icon badge
    ctx.fillStyle = room.accentColor;
    roundedRect(ctx, 32, 34, 156, 156, 26);
    ctx.fill();

    // Inner soft circle for cute icon
    ctx.fillStyle = '#fffdf8';
    ctx.beginPath();
    ctx.arc(110, 112, 56, 0, Math.PI * 2);
    ctx.fill();

    drawCuteIcon(ctx, room.icon, 110, 112, 86, room.accentColor);

    // Optional reception letter pill (e.g., A, B, C, H, M)
    let textStartX = 214;
    if (room.shortCode) {
      ctx.fillStyle = room.accentColor;
      ctx.beginPath();
      ctx.arc(240, 74, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 32px ${FONT_STACK}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(room.shortCode, 240, 76);
      textStartX = 282;
    }

    // Room English Name
    ctx.fillStyle = '#3d2f2a';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const maxTextW = 730 - textStartX;
    let fontSize = lang === 'bi' ? 44 : 52;
    ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
    while (ctx.measureText(room.nameEn).width > maxTextW && fontSize > 26) {
      fontSize -= 2;
      ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
    }

    if (lang === 'bi') {
      ctx.fillText(room.nameEn, textStartX, 82);
      // Warm Japanese subtitle
      ctx.fillStyle = '#7c655c';
      let jaSize = 32;
      ctx.font = `700 ${jaSize}px ${FONT_STACK}`;
      while (ctx.measureText(room.nameJa).width > 730 - 214 && jaSize > 20) {
        jaSize -= 2;
        ctx.font = `700 ${jaSize}px ${FONT_STACK}`;
      }
      ctx.fillText(room.nameJa, 214, 150);
    } else {
      ctx.fillText(room.nameEn, textStartX, 112);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createOverheadLandmarkSignTexture(
  titleEn: string,
  titleJa: string,
  accentHex: string,
  icon: RoomIcon,
  lang: LanguageMode
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Solid warm cream fill edge-to-edge (no dark corners on BoxGeometry!)
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(0, 0, 640, 160);

    ctx.fillStyle = accentHex;
    roundedRect(ctx, 8, 8, 132, 144, 20);
    ctx.fill();

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 8;
    roundedRect(ctx, 8, 8, 624, 144, 20);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(74, 80, 44, 0, Math.PI * 2);
    ctx.fill();
    drawCuteIcon(ctx, icon, 74, 80, 68, accentHex);

    ctx.fillStyle = '#3f302b';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    if (lang === 'bi') {
      ctx.font = `800 36px ${FONT_STACK}`;
      ctx.fillText(titleEn, 166, 58);
      ctx.fillStyle = '#7b655c';
      ctx.font = `700 28px ${FONT_STACK}`;
      ctx.fillText(titleJa, 166, 108);
    } else {
      ctx.font = `800 42px ${FONT_STACK}`;
      ctx.fillText(titleEn, 166, 82);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createElevatorDisplayTexture(
  floor: 1 | 2,
  direction: 'up' | 'down' | 'idle'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#2d2428';
    roundedRect(ctx, 4, 4, 248, 88, 16);
    ctx.fill();

    ctx.strokeStyle = '#d9b58b';
    ctx.lineWidth = 5;
    roundedRect(ctx, 6, 6, 244, 84, 15);
    ctx.stroke();

    // Glowing warm amber-coral anime LED digits
    const arrow = direction === 'up' ? '▲ ' : direction === 'down' ? '▼ ' : '● ';
    ctx.fillStyle = direction === 'idle' ? '#ffd98a' : '#ff9eb5';
    ctx.font = `800 50px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${arrow}${floor}F`, 128, 52);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAnimeFaceTexture(skinHex: string, blushHex = '#f7a1a8'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = skinHex;
    ctx.fillRect(0, 0, 256, 256);

    // Cute warm anime eyes
    for (const ex of [92, 164]) {
      ctx.fillStyle = '#3a2b2e';
      ctx.beginPath();
      ctx.ellipse(ex, 126, 15, 20, 0, 0, Math.PI * 2);
      ctx.fill();

      // Starry highlight sparkle
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 5, 118, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex + 5, 134, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft pastel rosy cheeks
    ctx.fillStyle = blushHex;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(66, 152, 17, 10, 0, 0, Math.PI * 2);
    ctx.ellipse(190, 152, 17, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Gentle friendly smile
    ctx.strokeStyle = '#995c5c';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(128, 154, 15, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStripedAwningTexture(stripeHex: string, creamHex = '#fff8ee'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? stripeHex : creamHex;
      ctx.fillRect(i * 32, 0, 32, 256);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createSkyDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Makoto Shinkai / Ghibli warm afternoon sky gradient
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, '#6db5ed');
    grad.addColorStop(0.35, '#9bd4f7');
    grad.addColorStop(0.62, '#d8effa');
    grad.addColorStop(0.8, '#ffecd6');
    grad.addColorStop(1.0, '#f7d8c4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    // Soft fluffy anime clouds
    const drawCloud = (cx: number, cy: number, scale: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(255, 253, 248, 0.92)';
      const puffs = [
        [-45, 8, 28],
        [-18, -6, 36],
        [22, -10, 40],
        [56, 6, 30],
        [0, 14, 34],
      ];
      for (const [px, py, r] of puffs) {
        if (px !== undefined && py !== undefined && r !== undefined) {
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    };

    drawCloud(180, 175, 1.35);
    drawCloud(480, 140, 1.1);
    drawCloud(760, 185, 1.45);
    drawCloud(930, 150, 0.95);
    drawCloud(320, 230, 0.9);
    drawCloud(640, 235, 1.0);

    // Distant soft spring green hills at the horizon
    ctx.fillStyle = '#b4d6b5';
    ctx.beginPath();
    ctx.moveTo(0, 512);
    ctx.lineTo(0, 395);
    ctx.quadraticCurveTo(180, 345, 360, 390);
    ctx.quadraticCurveTo(560, 340, 740, 385);
    ctx.quadraticCurveTo(890, 355, 1024, 388);
    ctx.lineTo(1024, 512);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createVendingMachineTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Cozy pastel white-and-peach Japanese drink machine
    ctx.fillStyle = '#fff8f2';
    ctx.fillRect(0, 0, 256, 512);
    ctx.fillStyle = '#f29e8e';
    ctx.fillRect(0, 0, 256, 48);

    // Illuminated drink showcase
    ctx.fillStyle = '#eef8ff';
    roundedRect(ctx, 18, 64, 220, 240, 14);
    ctx.fill();
    ctx.strokeStyle = '#c8d6e0';
    ctx.lineWidth = 4;
    ctx.stroke();

    const drinkColors = [
      '#78c48d', '#f5a962', '#82c0e8', '#f28b9c', '#ffe07d', '#c39be0',
      '#68b5a6', '#e87878', '#a3d47d', '#f2c078', '#7ba9e0', '#f5a3ba',
    ];
    for (let row = 0; row < 3; row++) {
      const shelfY = 128 + row * 74;
      ctx.fillStyle = '#d4dee6';
      ctx.fillRect(24, shelfY, 208, 6);
      for (let col = 0; col < 5; col++) {
        const cx = 36 + col * 39;
        const c = drinkColors[(row * 5 + col) % drinkColors.length] ?? '#82c0e8';
        ctx.fillStyle = c;
        roundedRect(ctx, cx, shelfY - 46, 26, 44, 6);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx + 4, shelfY - 30, 18, 10);
      }
    }

    // Dispense chute
    ctx.fillStyle = '#5c5559';
    roundedRect(ctx, 28, 354, 150, 74, 12);
    ctx.fill();

    // Coin/IC card pad
    ctx.fillStyle = '#89c7db';
    roundedRect(ctx, 192, 336, 44, 60, 8);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
