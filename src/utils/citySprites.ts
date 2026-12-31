export interface TreeSprites {
  broadleaf: HTMLCanvasElement;
  palm: HTMLCanvasElement;
}

export interface VehicleSpriteData {
  id: string;
  width: number;
  height: number;
  data: Uint8Array;
}

export const CAR_SPRITE_COLORS = [
  '#ef4444', // merah cerah
  '#3b82f6', // biru cerah
  '#f59e0b', // kuning amber
  '#10b981', // hijau zamrud
  '#06b6d4', // cyan cerah
  '#f97316', // oranye
  '#f8fafc', // putih mutiara
  '#8b5cf6', // ungu cerah
];

export const MOTO_SPRITE_COLORS = [
  '#ec4899', // pink cerah
  '#14b8a6', // teal cerah
];

/**
 * Generates a lightweight repeating 64x64 cream building facade pattern with
 * neat blue-slate square windows for MapLibre fill-extrusion-pattern.
 */
export function createFacadePatternImageData(): {
  width: number;
  height: number;
  data: Uint8Array;
} | null {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#f2e8d5';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#e4d6bd';
  ctx.fillRect(0, 0, size, 2);
  ctx.fillRect(0, 32, size, 2);

  const winW = 14;
  const winH = 16;
  const xs = [9, 41];
  const ys = [9, 41];

  for (const x of xs) {
    for (const y of ys) {
      ctx.fillStyle = '#cbbca3';
      ctx.fillRect(x - 1, y - 1, winW + 2, winH + 2);

      ctx.fillStyle = '#6f8ea4';
      ctx.fillRect(x, y, winW, winH);

      ctx.fillStyle = '#97b4c8';
      ctx.fillRect(x + 1, y + 1, winW - 2, 6);

      ctx.fillStyle = '#e8dfd0';
      ctx.fillRect(x + winW / 2 - 0.5, y, 1, winH);

      ctx.fillStyle = '#dfd2bc';
      ctx.fillRect(x - 2, y + winH + 1, winW + 4, 2);
    }
  }

  const imageData = ctx.getImageData(0, 0, size, size);
  return {
    width: size,
    height: size,
    data: new Uint8Array(imageData.data.buffer),
  };
}

/**
 * Generates crisp top-down 2D car sprites (facing North / UP = 0° bearing)
 * on 64x128 canvases where body width = 44px for exact asphalt-width scaling.
 */
function createCarSpriteData(id: string, bodyColor: string): VehicleSpriteData | null {
  const w = 64;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const bx = 10; // body left edge -> bodyW = 44px
  const by = 12; // body top (front) -> bodyH = 104px
  const bw = 44;
  const bh = 104;

  // Soft ground drop shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.beginPath();
  ctx.roundRect(bx - 1, by + 4, bw + 4, bh + 2, 13);
  ctx.fill();

  // 4 small dark wheels tucked cleanly against the sides
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.roundRect(bx - 3, by + 16, 6, 20, 2.5);
  ctx.roundRect(bx + bw - 3, by + 16, 6, 20, 2.5);
  ctx.roundRect(bx - 3, by + bh - 36, 6, 20, 2.5);
  ctx.roundRect(bx + bw - 3, by + bh - 36, 6, 20, 2.5);
  ctx.fill();

  // Side mirrors
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.roundRect(bx - 4, by + 35, 6, 5, 2);
  ctx.roundRect(bx + bw - 2, by + 35, 6, 5, 2);
  ctx.fill();

  // Main rounded car body
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 12);
  ctx.fill();

  // Crisp subtle edge outline so bright white cars stand out on warm asphalt
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.26)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Hood subtle highlight crease
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.beginPath();
  ctx.roundRect(bx + 7, by + 7, bw - 14, 22, 6);
  ctx.fill();

  // Dark tinted front windshield (facing UP / front)
  ctx.fillStyle = '#243447';
  ctx.beginPath();
  ctx.roundRect(bx + 5, by + 30, bw - 10, 17, [8, 8, 3, 3]);
  ctx.fill();
  // Windshield glass reflection
  ctx.fillStyle = 'rgba(148, 210, 240, 0.32)';
  ctx.beginPath();
  ctx.roundRect(bx + 8, by + 32, 12, 12, 3);
  ctx.fill();

  // Dark tinted rear window
  ctx.fillStyle = '#243447';
  ctx.beginPath();
  ctx.roundRect(bx + 6, by + bh - 26, bw - 12, 13, [3, 3, 7, 7]);
  ctx.fill();

  // Side window strips
  ctx.fillStyle = '#334155';
  ctx.fillRect(bx + 4, by + 49, 4, bh - 77);
  ctx.fillRect(bx + bw - 8, by + 49, 4, bh - 77);

  // Clean sunlit roof panel
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.roundRect(bx + 8, by + 46, bw - 16, bh - 72, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.beginPath();
  ctx.roundRect(bx + 10, by + 48, bw - 20, bh - 78, 5);
  ctx.fill();

  // Bright headlights (front / top)
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.roundRect(bx + 6, by + 1, 10, 4.5, 2);
  ctx.roundRect(bx + bw - 16, by + 1, 10, 4.5, 2);
  ctx.fill();

  // Red taillights (rear / bottom)
  ctx.fillStyle = '#e11d48';
  ctx.beginPath();
  ctx.roundRect(bx + 6, by + bh - 5, 10, 4, 2);
  ctx.roundRect(bx + bw - 16, by + bh - 5, 10, 4, 2);
  ctx.fill();

  const img = ctx.getImageData(0, 0, w, h);
  return { id, width: w, height: h, data: new Uint8Array(img.data.buffer) };
}

/**
 * Generates sleek top-down 2D motorcycle sprites (facing North / UP = 0° bearing)
 * on matching 64x128 canvases so they scale proportionally smaller/slimmer than cars.
 */
function createMotoSpriteData(id: string, bikeColor: string): VehicleSpriteData | null {
  const w = 64;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = w / 2;

  // Soft narrow ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
  ctx.beginPath();
  ctx.ellipse(cx + 1, 66, 12, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  // Front & rear dark tires
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.roundRect(cx - 4.5, 30, 9, 20, 4);
  ctx.roundRect(cx - 5, 80, 10, 20, 4);
  ctx.fill();

  // Handlebar
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 14, 46);
  ctx.lineTo(cx + 14, 46);
  ctx.stroke();

  // Slim colored motorcycle body / fairing
  ctx.fillStyle = bikeColor;
  ctx.beginPath();
  ctx.roundRect(cx - 8, 38, 16, 52, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Headlight glow dot at front
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(cx, 39, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Rider jacket shoulders
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.roundRect(cx - 11, 56, 22, 16, 7);
  ctx.fill();

  // Rider helmet
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(cx, 62, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Visor stripe facing front (up)
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(cx, 61, 7.5, Math.PI * 1.18, Math.PI * 1.82);
  ctx.fill();

  const img = ctx.getImageData(0, 0, w, h);
  return { id, width: w, height: h, data: new Uint8Array(img.data.buffer) };
}

export function createAllVehicleSprites(): VehicleSpriteData[] {
  const sprites: VehicleSpriteData[] = [];
  CAR_SPRITE_COLORS.forEach((color, idx) => {
    const s = createCarSpriteData(`terranoova-car-${idx}`, color);
    if (s) sprites.push(s);
  });
  MOTO_SPRITE_COLORS.forEach((color, idx) => {
    const s = createMotoSpriteData(`terranoova-moto-${idx}`, color);
    if (s) sprites.push(s);
  });
  return sprites;
}

/**
 * Pre-renders lightweight bottom-anchored 3D-styled tree sprites onto offscreen
 * canvases. Both sprites touch the exact bottom edge (y = height) so drawing at
 * (p.x - w/2, p.y - h) places the trunk base firmly on the ground coordinate.
 */
export function createTreeSprites(): TreeSprites {
  // --- Broadleaf stacked green sphere tree (real height = 6m) ---
  const broadleaf = document.createElement('canvas');
  broadleaf.width = 64;
  broadleaf.height = 80;
  const bCtx = broadleaf.getContext('2d');
  if (bCtx) {
    bCtx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    bCtx.beginPath();
    bCtx.ellipse(32, 77.5, 11, 2.5, 0, 0, Math.PI * 2);
    bCtx.fill();

    bCtx.fillStyle = '#7c4d2b';
    bCtx.beginPath();
    bCtx.roundRect(28.5, 42, 7, 38, [2, 2, 1, 1]);
    bCtx.fill();
    bCtx.fillStyle = '#9b663d';
    bCtx.fillRect(29.5, 44, 2.5, 34);

    bCtx.fillStyle = '#2d7a4a';
    bCtx.beginPath();
    bCtx.arc(32, 38, 17, 0, Math.PI * 2);
    bCtx.fill();

    bCtx.fillStyle = '#3f995b';
    bCtx.beginPath();
    bCtx.arc(23, 30, 12, 0, Math.PI * 2);
    bCtx.arc(41, 31, 11.5, 0, Math.PI * 2);
    bCtx.fill();

    bCtx.fillStyle = '#5bb86e';
    bCtx.beginPath();
    bCtx.arc(32, 18, 13.5, 0, Math.PI * 2);
    bCtx.fill();

    bCtx.fillStyle = '#84d48c';
    bCtx.beginPath();
    bCtx.arc(28, 13, 6.5, 0, Math.PI * 2);
    bCtx.fill();
  }

  // --- Tropical Palm tree (real height = 8m, lat -23..23) ---
  const palm = document.createElement('canvas');
  palm.width = 64;
  palm.height = 88;
  const pCtx = palm.getContext('2d');
  if (pCtx) {
    pCtx.fillStyle = 'rgba(15, 23, 42, 0.2)';
    pCtx.beginPath();
    pCtx.ellipse(32, 85.5, 9, 2.5, 0, 0, Math.PI * 2);
    pCtx.fill();

    pCtx.strokeStyle = '#85532f';
    pCtx.lineWidth = 5.5;
    pCtx.lineCap = 'round';
    pCtx.beginPath();
    pCtx.moveTo(32, 86);
    pCtx.quadraticCurveTo(27, 56, 33, 24);
    pCtx.stroke();

    pCtx.strokeStyle = '#a87045';
    pCtx.lineWidth = 2;
    pCtx.beginPath();
    pCtx.moveTo(31, 85);
    pCtx.quadraticCurveTo(26, 56, 32, 25);
    pCtx.stroke();

    const crownX = 33;
    const crownY = 23;
    const fronds = [
      { angle: -2.65, len: 22, droop: 10, color: '#2f854f' },
      { angle: -1.9, len: 19, droop: 3, color: '#45a35f' },
      { angle: -0.95, len: 20, droop: 3, color: '#49a964' },
      { angle: -0.2, len: 23, droop: 11, color: '#2d7d4b' },
      { angle: 0.45, len: 21, droop: 13, color: '#399658' },
      { angle: 2.35, len: 20, droop: 13, color: '#3d995b' },
    ];

    for (const frond of fronds) {
      const endX = crownX + Math.cos(frond.angle) * frond.len;
      const endY = crownY + Math.sin(frond.angle) * frond.len + frond.droop;
      const ctrlX = (crownX + endX) / 2;
      const ctrlY = Math.min(crownY, endY) - 8;

      pCtx.strokeStyle = frond.color;
      pCtx.lineWidth = 4.6;
      pCtx.lineCap = 'round';
      pCtx.beginPath();
      pCtx.moveTo(crownX, crownY);
      pCtx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
      pCtx.stroke();

      pCtx.strokeStyle = '#73ca7b';
      pCtx.lineWidth = 1.4;
      pCtx.beginPath();
      pCtx.moveTo(crownX, crownY);
      pCtx.quadraticCurveTo(ctrlX, ctrlY - 1, (ctrlX + endX) / 2, (ctrlY + endY) / 2 - 2);
      pCtx.stroke();
    }

    pCtx.fillStyle = '#6c4322';
    pCtx.beginPath();
    pCtx.arc(31, 26, 2.2, 0, Math.PI * 2);
    pCtx.arc(35.2, 26.5, 2, 0, Math.PI * 2);
    pCtx.fill();
  }

  return { broadleaf, palm };
}
