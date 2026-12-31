export interface TreeSprites {
  broadleaf: HTMLCanvasElement;
  palm: HTMLCanvasElement;
}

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

  // Warm cream plaster wall base
  ctx.fillStyle = '#f2e8d5';
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal floor band lines
  ctx.fillStyle = '#e4d6bd';
  ctx.fillRect(0, 0, size, 2);
  ctx.fillRect(0, 32, size, 2);

  // Crisp 2x2 grid of blue-slate windows (repeats cleanly across tall/wide walls)
  const winW = 14;
  const winH = 16;
  const xs = [9, 41];
  const ys = [9, 41];

  for (const x of xs) {
    for (const y of ys) {
      // Recessed window frame
      ctx.fillStyle = '#cbbca3';
      ctx.fillRect(x - 1, y - 1, winW + 2, winH + 2);

      // Blue-slate window glass
      ctx.fillStyle = '#6f8ea4';
      ctx.fillRect(x, y, winW, winH);

      // Soft upper sky reflection inside glass
      ctx.fillStyle = '#97b4c8';
      ctx.fillRect(x + 1, y + 1, winW - 2, 6);

      // Neat center window mullion bar
      ctx.fillStyle = '#e8dfd0';
      ctx.fillRect(x + winW / 2 - 0.5, y, 1, winH);

      // Subtle window sill highlight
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
 * Pre-renders lightweight 3D-styled tree sprites (broadleaf + tropical palm)
 * onto offscreen canvases for fast instanced drawing in the single rAF loop.
 */
export function createTreeSprites(): TreeSprites {
  // --- Broadleaf stacked green sphere tree ---
  const broadleaf = document.createElement('canvas');
  broadleaf.width = 64;
  broadleaf.height = 80;
  const bCtx = broadleaf.getContext('2d');
  if (bCtx) {
    // Ground contact shadow
    bCtx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    bCtx.beginPath();
    bCtx.ellipse(34, 72, 16, 6, 0, 0, Math.PI * 2);
    bCtx.fill();

    // Brown trunk
    bCtx.fillStyle = '#7c4d2b';
    bCtx.beginPath();
    bCtx.roundRect(28, 44, 8, 28, 3);
    bCtx.fill();
    bCtx.fillStyle = '#98633a';
    bCtx.fillRect(29, 45, 3, 25);

    // Lower dark foliage sphere
    bCtx.fillStyle = '#2f7d4d';
    bCtx.beginPath();
    bCtx.arc(32, 42, 18, 0, Math.PI * 2);
    bCtx.fill();

    // Mid bright green foliage spheres (stacked effect)
    bCtx.fillStyle = '#409a5c';
    bCtx.beginPath();
    bCtx.arc(24, 34, 13, 0, Math.PI * 2);
    bCtx.arc(40, 35, 12, 0, Math.PI * 2);
    bCtx.fill();

    // Upper sunlit crown sphere
    bCtx.fillStyle = '#5bb86e';
    bCtx.beginPath();
    bCtx.arc(32, 23, 14, 0, Math.PI * 2);
    bCtx.fill();

    // Top-left sunlit highlight
    bCtx.fillStyle = '#80d188';
    bCtx.beginPath();
    bCtx.arc(28, 18, 7, 0, Math.PI * 2);
    bCtx.fill();
  }

  // --- Tropical Palm tree (lat -23..23) ---
  const palm = document.createElement('canvas');
  palm.width = 64;
  palm.height = 84;
  const pCtx = palm.getContext('2d');
  if (pCtx) {
    // Ground contact shadow
    pCtx.fillStyle = 'rgba(15, 23, 42, 0.2)';
    pCtx.beginPath();
    pCtx.ellipse(34, 76, 15, 5.5, 0, 0, Math.PI * 2);
    pCtx.fill();

    // Gently curved brown trunk
    pCtx.strokeStyle = '#85532f';
    pCtx.lineWidth = 6.5;
    pCtx.lineCap = 'round';
    pCtx.beginPath();
    pCtx.moveTo(31, 75);
    pCtx.quadraticCurveTo(25, 50, 33, 26);
    pCtx.stroke();

    // Trunk sunlit edge rings
    pCtx.strokeStyle = '#a46c42';
    pCtx.lineWidth = 2.5;
    pCtx.beginPath();
    pCtx.moveTo(30, 74);
    pCtx.quadraticCurveTo(24, 50, 32, 27);
    pCtx.stroke();

    // Arching palm fronds
    const crownX = 33;
    const crownY = 25;
    const fronds = [
      { angle: -2.6, len: 24, droop: 10, color: '#2f854f' },
      { angle: -1.9, len: 21, droop: 4, color: '#45a35f' },
      { angle: -0.9, len: 22, droop: 4, color: '#48a863' },
      { angle: -0.25, len: 25, droop: 12, color: '#2d7d4b' },
      { angle: 0.45, len: 23, droop: 14, color: '#399658' },
      { angle: 2.35, len: 22, droop: 14, color: '#3d995b' },
    ];

    for (const frond of fronds) {
      const endX = crownX + Math.cos(frond.angle) * frond.len;
      const endY = crownY + Math.sin(frond.angle) * frond.len + frond.droop;
      const ctrlX = (crownX + endX) / 2;
      const ctrlY = Math.min(crownY, endY) - 9;

      pCtx.strokeStyle = frond.color;
      pCtx.lineWidth = 5;
      pCtx.lineCap = 'round';
      pCtx.beginPath();
      pCtx.moveTo(crownX, crownY);
      pCtx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
      pCtx.stroke();

      pCtx.strokeStyle = '#73ca7b';
      pCtx.lineWidth = 1.6;
      pCtx.beginPath();
      pCtx.moveTo(crownX, crownY);
      pCtx.quadraticCurveTo(ctrlX, ctrlY - 1, (ctrlX + endX) / 2, (ctrlY + endY) / 2 - 2);
      pCtx.stroke();
    }

    // Small coconuts under crown
    pCtx.fillStyle = '#6c4322';
    pCtx.beginPath();
    pCtx.arc(31, 28, 2.5, 0, Math.PI * 2);
    pCtx.arc(35.5, 28.5, 2.3, 0, Math.PI * 2);
    pCtx.fill();
  }

  return { broadleaf, palm };
}
