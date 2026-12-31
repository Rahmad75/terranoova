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
    // Tight contact shadow directly under trunk base (narrower than canopy)
    bCtx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    bCtx.beginPath();
    bCtx.ellipse(32, 77.5, 11, 2.5, 0, 0, Math.PI * 2);
    bCtx.fill();

    // Brown trunk touching exact bottom edge y = 80
    bCtx.fillStyle = '#7c4d2b';
    bCtx.beginPath();
    bCtx.roundRect(28.5, 42, 7, 38, [2, 2, 1, 1]);
    bCtx.fill();
    bCtx.fillStyle = '#9b663d';
    bCtx.fillRect(29.5, 44, 2.5, 34);

    // Lower dark foliage sphere
    bCtx.fillStyle = '#2d7a4a';
    bCtx.beginPath();
    bCtx.arc(32, 38, 17, 0, Math.PI * 2);
    bCtx.fill();

    // Mid green foliage spheres (stacked depth)
    bCtx.fillStyle = '#3f995b';
    bCtx.beginPath();
    bCtx.arc(23, 30, 12, 0, Math.PI * 2);
    bCtx.arc(41, 31, 11.5, 0, Math.PI * 2);
    bCtx.fill();

    // Upper sunlit crown sphere
    bCtx.fillStyle = '#5bb86e';
    bCtx.beginPath();
    bCtx.arc(32, 18, 13.5, 0, Math.PI * 2);
    bCtx.fill();

    // Top-left sunlit highlight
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
    // Tight contact shadow directly under trunk base (narrower than frond span)
    pCtx.fillStyle = 'rgba(15, 23, 42, 0.2)';
    pCtx.beginPath();
    pCtx.ellipse(32, 85.5, 9, 2.5, 0, 0, Math.PI * 2);
    pCtx.fill();

    // Gently curved slender brown trunk touching exact bottom edge y = 88
    pCtx.strokeStyle = '#85532f';
    pCtx.lineWidth = 5.5;
    pCtx.lineCap = 'round';
    pCtx.beginPath();
    pCtx.moveTo(32, 86);
    pCtx.quadraticCurveTo(27, 56, 33, 24);
    pCtx.stroke();

    // Trunk sunlit edge
    pCtx.strokeStyle = '#a87045';
    pCtx.lineWidth = 2;
    pCtx.beginPath();
    pCtx.moveTo(31, 85);
    pCtx.quadraticCurveTo(26, 56, 32, 25);
    pCtx.stroke();

    // Arching palm fronds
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

    // Small coconuts under crown
    pCtx.fillStyle = '#6c4322';
    pCtx.beginPath();
    pCtx.arc(31, 26, 2.2, 0, Math.PI * 2);
    pCtx.arc(35.2, 26.5, 2, 0, Math.PI * 2);
    pCtx.fill();
  }

  return { broadleaf, palm };
}
