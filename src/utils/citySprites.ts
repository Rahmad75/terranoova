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

export interface TreeSpriteData {
  id: string;
  width: number;
  height: number;
  data: Uint8Array;
}

export interface NpcSpriteData {
  id: string;
  width: number;
  height: number;
  data: Uint8Array;
}

const NPC_OUTFITS: Array<{
  shirt: string;
  pants: string;
  hair: string;
  skin: string;
  accent?: string;
  hat?: string;
}> = [
  { shirt: '#0d9488', pants: '#334155', hair: '#3b2416', skin: '#f9d5b8', accent: '#5eead4' },
  { shirt: '#f43f5e', pants: '#1e293b', hair: '#1e1b24', skin: '#f4c7a1', hat: '#fbbf24' },
  { shirt: '#2563eb', pants: '#1e3a5f', hair: '#5a3921', skin: '#f8d2b0', accent: '#93c5fd' },
  { shirt: '#f59e0b', pants: '#3f3f46', hair: '#271a12', skin: '#e8b991', accent: '#fef3c7' },
  { shirt: '#7c3aed', pants: '#1e293b', hair: '#3f2214', skin: '#f6d0b1', hat: '#ec4899' },
  { shirt: '#10b981', pants: '#334155', hair: '#1f2937', skin: '#f2c49e', accent: '#a7f3d0' },
];

/**
 * Generates crisp 2x-DPI chibi NPC sprites (64x92 -> 32x46 logical px at pixelRatio: 2).
 * Feet & soft elliptical shadow sit right at the exact bottom edge (y = 89) so
 * MapLibre `icon-anchor: "bottom"` pins every NPC firmly on the sidewalk.
 */
function createChibiNpcSpriteData(
  id: string,
  outfit: (typeof NPC_OUTFITS)[number],
  frame: 0 | 1,
): NpcSpriteData | null {
  const w = 64;
  const h = 92;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = w / 2;
  const bob = frame === 1 ? -1.8 : 0;
  const leftLegY = frame === 0 ? -1.5 : 1.5;
  const rightLegY = frame === 0 ? 1.5 : -1.5;

  // Ground elliptical drop shadow so feet read firmly grounded on sidewalk
  ctx.fillStyle = 'rgba(15, 23, 42, 0.30)';
  ctx.beginPath();
  ctx.ellipse(cx, 87, 15, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shoes
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.ellipse(cx - 7, 84.5 + leftLegY, 5.2, 3.2, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 7, 84.5 + rightLegY, 5.2, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs / pants
  ctx.fillStyle = outfit.pants;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(cx - 11.5, 69 + bob + leftLegY * 0.6, 9, 15, 4);
  ctx.roundRect(cx + 2.5, 69 + bob + rightLegY * 0.6, 9, 15, 4);
  ctx.fill();
  ctx.stroke();

  // Arms swinging gently
  ctx.fillStyle = outfit.shirt;
  ctx.beginPath();
  ctx.roundRect(cx - 21, 50 + bob + rightLegY * 0.8, 8.5, 16, 4.2);
  ctx.roundRect(cx + 12.5, 50 + bob + leftLegY * 0.8, 8.5, 16, 4.2);
  ctx.fill();
  ctx.stroke();

  // Hands
  ctx.fillStyle = outfit.skin;
  ctx.beginPath();
  ctx.arc(cx - 16.8, 66.5 + bob + rightLegY * 0.8, 3.4, 0, Math.PI * 2);
  ctx.arc(cx + 16.8, 66.5 + bob + leftLegY * 0.8, 3.4, 0, Math.PI * 2);
  ctx.fill();

  // Torso (bright cheerful chibi shirt with soft outline)
  ctx.fillStyle = outfit.shirt;
  ctx.beginPath();
  ctx.roundRect(cx - 13.5, 47 + bob, 27, 25, 9);
  ctx.fill();
  ctx.stroke();

  // Subtle shirt collar / stripe highlight
  ctx.fillStyle = outfit.accent ?? 'rgba(255, 255, 255, 0.38)';
  ctx.beginPath();
  ctx.roundRect(cx - 6, 48.5 + bob, 12, 4.5, 2.2);
  ctx.fill();

  // Cute large chibi head
  const headY = 30 + bob;
  ctx.fillStyle = outfit.skin;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.30)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, headY, 18.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Back/top hair cap
  ctx.fillStyle = outfit.hair;
  ctx.beginPath();
  ctx.arc(cx, headY - 3, 19.2, Math.PI * 0.96, Math.PI * 2.04);
  ctx.quadraticCurveTo(cx + 15, headY - 1, cx + 11, headY - 7);
  ctx.quadraticCurveTo(cx, headY - 2, cx - 11, headY - 7);
  ctx.quadraticCurveTo(cx - 15, headY - 1, cx - 19, headY - 2);
  ctx.closePath();
  ctx.fill();

  // Optional cute cap/hat on select characters
  if (outfit.hat) {
    ctx.fillStyle = outfit.hat;
    ctx.beginPath();
    ctx.arc(cx, headY - 8.5, 16.5, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(cx - 18, headY - 10, 36, 5.5, 2.8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Expressive chibi eyes
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(cx - 6.8, headY + 2.5, 2.4, 3.1, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 6.8, headY + 2.5, 2.4, 3.1, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tiny eye sparkle highlights
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - 7.5, headY + 1.4, 0.9, 0, Math.PI * 2);
  ctx.arc(cx + 6.1, headY + 1.4, 0.9, 0, Math.PI * 2);
  ctx.fill();

  // Rosy cheeks
  ctx.fillStyle = 'rgba(244, 63, 94, 0.28)';
  ctx.beginPath();
  ctx.ellipse(cx - 11.5, headY + 6.8, 3.5, 2, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 11.5, headY + 6.8, 3.5, 2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cheerful tiny smile
  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, headY + 6.5, 3.6, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();

  const img = ctx.getImageData(0, 0, w, h);
  return { id, width: w, height: h, data: new Uint8Array(img.data.buffer) };
}

export function createAllNpcSprites(): NpcSpriteData[] {
  const sprites: NpcSpriteData[] = [];
  NPC_OUTFITS.forEach((outfit, idx) => {
    const a = createChibiNpcSpriteData(`terranoova-npc-${idx}-a`, outfit, 0);
    const b = createChibiNpcSpriteData(`terranoova-npc-${idx}-b`, outfit, 1);
    if (a) sprites.push(a);
    if (b) sprites.push(b);
  });
  return sprites;
}

export const NPC_VARIANT_COUNT = NPC_OUTFITS.length;

/**
 * Pre-renders lightweight bottom-anchored tree sprites onto crisp offscreen
 * canvases. Both sprites touch the exact bottom edge (y = height) so
 * MapLibre `icon-anchor: "bottom"` places the trunk base firmly on the ground.
 */
export function createTreeSprites(): TreeSprites {
  // --- Broadleaf stacked green sphere tree (96x120 -> 48x60 logical at pixelRatio: 2) ---
  const broadleaf = document.createElement('canvas');
  broadleaf.width = 96;
  broadleaf.height = 120;
  const bCtx = broadleaf.getContext('2d');
  if (bCtx) {
    bCtx.scale(1.5, 1.5);
    // Soft ground shadow centered right under trunk base
    bCtx.fillStyle = 'rgba(15, 23, 42, 0.24)';
    bCtx.beginPath();
    bCtx.ellipse(32, 77.5, 13, 3.2, 0, 0, Math.PI * 2);
    bCtx.fill();

    // Trunk touching exact bottom
    bCtx.fillStyle = '#7c4d2b';
    bCtx.beginPath();
    bCtx.roundRect(28, 42, 8, 37, [2, 2, 1.5, 1.5]);
    bCtx.fill();
    bCtx.fillStyle = '#9b663d';
    bCtx.fillRect(29.5, 44, 2.5, 33);

    // Layered lush canopy
    bCtx.fillStyle = '#2d7a4a';
    bCtx.beginPath();
    bCtx.arc(32, 38, 17.5, 0, Math.PI * 2);
    bCtx.fill();

    bCtx.fillStyle = '#3f995b';
    bCtx.beginPath();
    bCtx.arc(22.5, 30, 12.2, 0, Math.PI * 2);
    bCtx.arc(41.5, 31, 11.8, 0, Math.PI * 2);
    bCtx.fill();

    bCtx.fillStyle = '#5bb86e';
    bCtx.beginPath();
    bCtx.arc(32, 18.5, 13.8, 0, Math.PI * 2);
    bCtx.fill();

    bCtx.fillStyle = '#84d48c';
    bCtx.beginPath();
    bCtx.arc(28, 13, 6.8, 0, Math.PI * 2);
    bCtx.fill();
  }

  // --- Tropical Palm tree (96x132 -> 48x66 logical at pixelRatio: 2) ---
  const palm = document.createElement('canvas');
  palm.width = 96;
  palm.height = 132;
  const pCtx = palm.getContext('2d');
  if (pCtx) {
    pCtx.scale(1.5, 1.5);
    pCtx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    pCtx.beginPath();
    pCtx.ellipse(32, 85.5, 10.5, 3.0, 0, 0, Math.PI * 2);
    pCtx.fill();

    pCtx.strokeStyle = '#85532f';
    pCtx.lineWidth = 5.8;
    pCtx.lineCap = 'round';
    pCtx.beginPath();
    pCtx.moveTo(32, 86);
    pCtx.quadraticCurveTo(27, 56, 33, 24);
    pCtx.stroke();

    pCtx.strokeStyle = '#a87045';
    pCtx.lineWidth = 2.2;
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
      pCtx.lineWidth = 4.8;
      pCtx.lineCap = 'round';
      pCtx.beginPath();
      pCtx.moveTo(crownX, crownY);
      pCtx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
      pCtx.stroke();

      pCtx.strokeStyle = '#73ca7b';
      pCtx.lineWidth = 1.5;
      pCtx.beginPath();
      pCtx.moveTo(crownX, crownY);
      pCtx.quadraticCurveTo(ctrlX, ctrlY - 1, (ctrlX + endX) / 2, (ctrlY + endY) / 2 - 2);
      pCtx.stroke();
    }

    pCtx.fillStyle = '#6c4322';
    pCtx.beginPath();
    pCtx.arc(31, 26, 2.3, 0, Math.PI * 2);
    pCtx.arc(35.2, 26.5, 2.1, 0, Math.PI * 2);
    pCtx.fill();
  }

  return { broadleaf, palm };
}

export function createAllTreeSpriteData(): TreeSpriteData[] {
  const { broadleaf, palm } = createTreeSprites();
  const out: TreeSpriteData[] = [];
  const bCtx = broadleaf.getContext('2d');
  if (bCtx) {
    const img = bCtx.getImageData(0, 0, broadleaf.width, broadleaf.height);
    out.push({
      id: 'terranoova-tree-broadleaf',
      width: broadleaf.width,
      height: broadleaf.height,
      data: new Uint8Array(img.data.buffer),
    });
  }
  const pCtx = palm.getContext('2d');
  if (pCtx) {
    const img = pCtx.getImageData(0, 0, palm.width, palm.height);
    out.push({
      id: 'terranoova-tree-palm',
      width: palm.width,
      height: palm.height,
      data: new Uint8Array(img.data.buffer),
    });
  }
  return out;
}

export interface RoadMarkingSpriteData {
  id: string;
  width: number;
  height: number;
  data: Uint8Array;
}

/**
 * Generates subtle, high-DPI top-down white road markings for major intersections:
 * 1) Zebra crosswalk stripes perpendicular to road heading (bearing 0° = crossing E-W across N-S road)
 * 2) Simple directional lane arrow pointing North (0° bearing)
 */
export function createRoadMarkingSpriteData(): RoadMarkingSpriteData[] {
  const out: RoadMarkingSpriteData[] = [];

  // 1. Zebra crosswalk (128x44 px at pixelRatio: 2 -> 64x22 logical px)
  const zw = 128;
  const zh = 44;
  const zCanvas = document.createElement('canvas');
  zCanvas.width = zw;
  zCanvas.height = zh;
  const zCtx = zCanvas.getContext('2d');
  if (zCtx) {
    zCtx.clearRect(0, 0, zw, zh);
    zCtx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    const stripeCount = 7;
    const marginX = 6;
    const usableW = zw - marginX * 2;
    const step = usableW / stripeCount;
    const stripeW = step * 0.56;
    const padY = 5;
    for (let i = 0; i < stripeCount; i++) {
      const sx = marginX + i * step + (step - stripeW) * 0.5;
      zCtx.beginPath();
      zCtx.roundRect(sx, padY, stripeW, zh - padY * 2, 2.5);
      zCtx.fill();
    }
    const zImg = zCtx.getImageData(0, 0, zw, zh);
    out.push({
      id: 'terranoova-zebra-cross',
      width: zw,
      height: zh,
      data: new Uint8Array(zImg.data.buffer),
    });
  }

  // 2. Simple lane arrow (36x72 px at pixelRatio: 2 -> 18x36 logical px, pointing North)
  const aw = 36;
  const ah = 72;
  const aCanvas = document.createElement('canvas');
  aCanvas.width = aw;
  aCanvas.height = ah;
  const aCtx = aCanvas.getContext('2d');
  if (aCtx) {
    aCtx.clearRect(0, 0, aw, ah);
    aCtx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    // Arrowhead
    aCtx.beginPath();
    aCtx.moveTo(aw * 0.5, 6);
    aCtx.lineTo(aw - 4, 30);
    aCtx.lineTo(aw * 0.5 + 5.5, 30);
    aCtx.lineTo(aw * 0.5 + 5.5, ah - 8);
    aCtx.lineTo(aw * 0.5 - 5.5, ah - 8);
    aCtx.lineTo(aw * 0.5 - 5.5, 30);
    aCtx.lineTo(4, 30);
    aCtx.closePath();
    aCtx.fill();
    const aImg = aCtx.getImageData(0, 0, aw, ah);
    out.push({
      id: 'terranoova-lane-arrow',
      width: aw,
      height: ah,
      data: new Uint8Array(aImg.data.buffer),
    });
  }

  return out;
}
