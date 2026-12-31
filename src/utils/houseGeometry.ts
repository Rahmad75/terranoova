import { getHouseLevelDef } from '../data/houseLevels';
import type { PlayerHouse } from './playerStorage';
import { computeRingAreaM2, computeRingCentroid, ensureClosedRing } from './polygonArea';

export type LngLat = [number, number];

export interface ExtrusionFeature {
  type: 'Feature';
  properties: {
    part: string;
    color: string;
    base: number;
    height: number;
  };
  geometry: {
    type: 'Polygon';
    coordinates: LngLat[][];
  };
}

export interface FillFeature {
  type: 'Feature';
  properties: {
    kind: string;
    color: string;
    stroke?: string;
  };
  geometry: {
    type: 'Polygon';
    coordinates: LngLat[][];
  };
}

export interface LineFeature {
  type: 'Feature';
  properties: {
    kind: string;
    color: string;
  };
  geometry: {
    type: 'LineString';
    coordinates: LngLat[];
  };
}

export interface PlayerHouseScene {
  /** Exact centroid of the lot footprint (used for both model & marker stem) */
  center: LngLat;
  /** Valid closed outer ring of the player's land lot */
  lotRing: LngLat[];
  /** Slightly expanded lot polygon used for MapLibre ['within', ...] OSM building hiding */
  paddedLotRing: LngLat[];
  /** Outer ring of the rendered house model base (for tree exclusion & label check) */
  modelFootprintRing: LngLat[];
  /** Outer ring of the walkway path from gate to door (for tree exclusion) */
  pathRing: LngLat[] | null;
  /** True geodesic land area in m² */
  lotAreaM2: number;
  /** Final capped house model footprint width/depth in meters */
  modelWidthM: number;
  modelDepthM: number;
  /** Total height of the tallest roof/spire element in meters */
  roofTopM: number;
  /** Light-green yard grass + shadow pad polygons */
  yardFeatures: FillFeature[];
  /** Stepping-stone path features */
  pathFeatures: FillFeature[];
  /** Optional subtle lot border line */
  yardBorderFeatures: LineFeature[];
  /** Low-poly fence + house 3D fill-extrusion features */
  extrusionFeatures: ExtrusionFeature[];
}

interface LocalBasis {
  origin: LngLat;
  mPerDegLng: number;
  mPerDegLat: number;
  ux: number; // unit vector along primary (front wall) axis
  uy: number;
  vx: number; // unit vector perpendicular (depth / front-to-back) axis
  vy: number;
}

const M_PER_DEG_LAT = 110540;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function makeFallbackLotRing(lng: number, lat: number, areaM2: number): LngLat[] {
  const safeArea = clamp(Number.isFinite(areaM2) && areaM2 > 0 ? areaM2 : 120, 40, 1000);
  const side = Math.sqrt(safeArea);
  const halfW = side * 0.55;
  const halfD = side * 0.45;
  const mPerDegLng = 111320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const dLng = halfW / mPerDegLng;
  const dLat = halfD / M_PER_DEG_LAT;
  return ensureClosedRing([
    [lng - dLng, lat - dLat],
    [lng + dLng, lat - dLat],
    [lng + dLng, lat + dLat],
    [lng - dLng, lat + dLat],
  ]);
}

function getValidLotRing(house: PlayerHouse): LngLat[] {
  if (Array.isArray(house.footprintRing) && house.footprintRing.length >= 3) {
    const valid = house.footprintRing.filter(
      (pt) => Array.isArray(pt) && Number.isFinite(pt[0]) && Number.isFinite(pt[1]),
    ) as LngLat[];
    if (valid.length >= 3) {
      const closed = ensureClosedRing(valid);
      if (computeRingAreaM2(closed) >= 4) {
        return closed;
      }
    }
  }
  return makeFallbackLotRing(house.lng, house.lat, house.baseAreaM2);
}

function toLocalMeters(pt: LngLat, origin: LngLat, mPerDegLng: number): [number, number] {
  return [(pt[0] - origin[0]) * mPerDegLng, (pt[1] - origin[1]) * M_PER_DEG_LAT];
}

function toLngLat(
  localU: number,
  localV: number,
  basis: LocalBasis,
): LngLat {
  const x = localU * basis.ux + localV * basis.vx;
  const y = localU * basis.uy + localV * basis.vy;
  return [basis.origin[0] + x / basis.mPerDegLng, basis.origin[1] + y / basis.mPerDegLat];
}

function pointInRingXY(px: number, py: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Find the angle of the longest straight edge of the lot polygon so the house aligns cleanly.
 */
function findPrimaryAxisAngle(localRing: [number, number][]): number {
  let bestLenSq = -1;
  let bestAngle = 0;
  for (let i = 0; i < localRing.length - 1; i++) {
    const dx = localRing[i + 1][0] - localRing[i][0];
    const dy = localRing[i + 1][1] - localRing[i][1];
    const lenSq = dx * dx + dy * dy;
    if (lenSq > bestLenSq) {
      bestLenSq = lenSq;
      bestAngle = Math.atan2(dy, dx);
    }
  }
  return bestAngle;
}

/**
 * Expand a polygon ring radially outward from its centroid by `padMeters`.
 */
export function expandRingFromCentroidM(ring: LngLat[], padMeters: number): LngLat[] {
  const centroid = computeRingCentroid(ring);
  const mPerDegLng = 111320 * Math.max(0.2, Math.cos((centroid[1] * Math.PI) / 180));
  const closed = ensureClosedRing(ring);
  const out: LngLat[] = [];
  for (let i = 0; i < closed.length - 1; i++) {
    const [dx, dy] = toLocalMeters(closed[i], centroid, mPerDegLng);
    const len = Math.hypot(dx, dy);
    if (len < 0.01) {
      out.push([closed[i][0], closed[i][1]]);
    } else {
      const scale = (len + padMeters) / len;
      out.push([
        centroid[0] + (dx * scale) / mPerDegLng,
        centroid[1] + (dy * scale) / M_PER_DEG_LAT,
      ]);
    }
  }
  return ensureClosedRing(out);
}

/**
 * Ray-cast from local origin (0,0) in direction (dirX, dirY) to find nearest exit distance to lot edge.
 */
function rayDistanceToRing(
  localRing: [number, number][],
  dirX: number,
  dirY: number,
): number | null {
  let bestT: number | null = null;
  for (let i = 0; i < localRing.length - 1; i++) {
    const ax = localRing[i][0];
    const ay = localRing[i][1];
    const sx = localRing[i + 1][0] - ax;
    const sy = localRing[i + 1][1] - ay;
    const denom = dirX * sy - dirY * sx;
    if (Math.abs(denom) < 1e-8) continue;
    const t = (ax * sy - ay * sx) / denom;
    const u = (ax * dirY - ay * dirX) / denom;
    if (t > 0.2 && u >= -0.001 && u <= 1.001) {
      if (bestT === null || t < bestT) {
        bestT = t;
      }
    }
  }
  return bestT;
}

/**
 * Build a rotated rectangle in local (u, v) space around origin (or offset u0, v0).
 */
function makeBoxRing(
  basis: LocalBasis,
  uMin: number,
  uMax: number,
  vMin: number,
  vMax: number,
): LngLat[] {
  return ensureClosedRing([
    toLngLat(uMin, vMin, basis),
    toLngLat(uMax, vMin, basis),
    toLngLat(uMax, vMax, basis),
    toLngLat(uMin, vMax, basis),
  ]);
}

function makeOctagonRing(
  basis: LocalBasis,
  uCenter: number,
  vCenter: number,
  radiusM: number,
  sides = 8,
): LngLat[] {
  const pts: LngLat[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + Math.PI / sides;
    pts.push(toLngLat(uCenter + Math.cos(a) * radiusM, vCenter + Math.sin(a) * radiusM, basis));
  }
  return ensureClosedRing(pts);
}

/**
 * Level-specific capped model dimensions in meters derived from geodesic lot area.
 * Even on a 774 m² lot, Lv.1–2 remain cozy huts surrounded by a generous green yard,
 * while higher levels scale up progressively and majestically.
 */
function computeCappedModelDims(
  level: number,
  lotAreaM2: number,
  localRing: [number, number][],
  basis: LocalBasis,
): { widthM: number; depthM: number } {
  const clampedLvl = Math.max(1, Math.min(10, Math.floor(level)));
  const rawBase = Math.sqrt(Math.max(16, lotAreaM2));

  // [areaFactor, minWidthM, maxWidthM, depthRatio]
  const SPECS: Record<number, [number, number, number, number]> = {
    1: [0.42, 4.8, 7.6, 0.78], // Pondok Atap Daun
    2: [0.48, 5.8, 9.2, 0.80], // Gubuk Bambu
    3: [0.54, 6.8, 10.6, 0.80], // Rumah Panggung
    4: [0.59, 7.6, 12.0, 0.82], // Rumah Kayu Jati
    5: [0.64, 8.6, 13.4, 0.82], // Rumah Keluarga
    6: [0.68, 9.4, 14.6, 0.82], // Rumah Taman Bunga
    7: [0.72, 10.2, 15.8, 0.82], // Rumah Bata Merah
    8: [0.76, 11.0, 17.0, 0.80], // Vila Dua Lantai
    9: [0.80, 12.0, 18.5, 0.80], // Rumah Megah
    10: [0.85, 13.2, 20.5, 0.82], // Istana Terranoova
  };

  const [factor, minW, maxW, depthRatio] = SPECS[clampedLvl];
  let widthM = clamp(rawBase * factor, minW, maxW);
  let depthM = widthM * depthRatio;

  // Safety check: ensure the centered house rectangle fits comfortably inside the lot polygon
  // (max 78% of safe inscribed span so there is always room for a green yard + fence).
  const checkFits = (w: number, d: number): boolean => {
    const hw = w / 2;
    const hd = d / 2;
    const margin = Math.max(0.6, Math.min(1.8, Math.min(hw, hd) * 0.25));
    const sampleUV: [number, number][] = [
      [-hw - margin, -hd - margin],
      [hw + margin, -hd - margin],
      [hw + margin, hd + margin],
      [-hw - margin, hd + margin],
      [0, -hd - margin],
      [0, hd + margin],
      [-hw - margin, 0],
      [hw + margin, 0],
    ];
    for (let i = 0; i < sampleUV.length; i++) {
      const [su, sv] = sampleUV[i];
      const lx = su * basis.ux + sv * basis.vx;
      const ly = su * basis.uy + sv * basis.vy;
      if (!pointInRingXY(lx, ly, localRing)) return false;
    }
    return true;
  };

  // Shrink smoothly if lot is narrow or L-shaped (up to floor of 3.2m wide)
  let shrink = 1.0;
  while (shrink > 0.32 && !checkFits(widthM * shrink, depthM * shrink)) {
    shrink -= 0.05;
  }

  if (shrink < 1.0) {
    widthM = Math.max(3.2, widthM * shrink);
    depthM = Math.max(2.6, depthM * shrink);
  }

  return { widthM, depthM };
}

function addBox(
  out: ExtrusionFeature[],
  basis: LocalBasis,
  part: string,
  color: string,
  uMin: number,
  uMax: number,
  vMin: number,
  vMax: number,
  base: number,
  height: number,
): void {
  out.push({
    type: 'Feature',
    properties: { part, color, base, height },
    geometry: {
      type: 'Polygon',
      coordinates: [makeBoxRing(basis, uMin, uMax, vMin, vMax)],
    },
  });
}

function addOctagon(
  out: ExtrusionFeature[],
  basis: LocalBasis,
  part: string,
  color: string,
  uCenter: number,
  vCenter: number,
  radiusM: number,
  base: number,
  height: number,
): void {
  out.push({
    type: 'Feature',
    properties: { part, color, base, height },
    geometry: {
      type: 'Polygon',
      coordinates: [makeOctagonRing(basis, uCenter, vCenter, radiusM, 8)],
    },
  });
}

/**
 * Add a lightweight stepped gable roof oriented along the primary (u) axis.
 */
function addSteppedGableRoof(
  out: ExtrusionFeature[],
  basis: LocalBasis,
  uHalf: number,
  vHalf: number,
  overhangU: number,
  overhangV: number,
  startH: number,
  roofH: number,
  tierColors: string[],
): number {
  const tiers = tierColors.length;
  const stepH = roofH / tiers;
  const totalU = uHalf + overhangU;
  const totalV = vHalf + overhangV;

  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    // Shrink smoothly along the slope (v) and slightly along gable ends (u)
    const curV = totalV * (1 - t * 0.78);
    const curU = totalU * (1 - t * 0.08);
    const base = startH + i * stepH;
    const height = base + stepH + 0.04;
    addBox(out, basis, 'roof', tierColors[i], -curU, curU, -curV, curV, base, height);
  }
  return startH + roofH;
}

/**
 * Add perimeter fence along `lotRing` with an opening around the gate point (`gateWorld`).
 */
function buildFenceFeatures(
  out: ExtrusionFeature[],
  lotRing: LngLat[],
  origin: LngLat,
  mPerDegLng: number,
  gateLocal: [number, number] | null,
  level: number,
): void {
  const isStoneFence = level >= 7;
  const isWhiteFence = level >= 5 && level <= 6;
  const railColor = isStoneFence
    ? level >= 9
      ? '#efe3c6'
      : '#e2e8f0'
    : isWhiteFence
      ? '#f8fafc'
      : level === 1
        ? '#8f6942'
        : '#a67b4f';
  const postColor = isStoneFence
    ? level >= 9
      ? '#d4b46a'
      : '#94a3b8'
    : isWhiteFence
      ? '#e2e8f0'
      : '#6e4d2d';

  const gateHalfW = 1.15; // 2.3m gate opening
  const railThick = isStoneFence ? 0.28 : 0.16;
  const railH = isStoneFence ? 1.15 : 0.88;
  const postHalf = isStoneFence ? 0.22 : 0.14;
  const postH = isStoneFence ? 1.38 : 1.08;

  const localPts = lotRing.map((p) => toLocalMeters(p, origin, mPerDegLng));
  const localToLngLat = (x: number, y: number): LngLat => [
    origin[0] + x / mPerDegLng,
    origin[1] + y / M_PER_DEG_LAT,
  ];

  const pushSegment = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    halfW: number,
    base: number,
    height: number,
    color: string,
  ) => {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 0.25) return;
    const nx = (-dy / len) * halfW;
    const ny = (dx / len) * halfW;
    out.push({
      type: 'Feature',
      properties: { part: 'fence', color, base, height },
      geometry: {
        type: 'Polygon',
        coordinates: [
          ensureClosedRing([
            localToLngLat(ax + nx, ay + ny),
            localToLngLat(bx + nx, by + ny),
            localToLngLat(bx - nx, by - ny),
            localToLngLat(ax - nx, ay - ny),
          ]),
        ],
      },
    });
  };

  const pushPost = (x: number, y: number) => {
    out.push({
      type: 'Feature',
      properties: { part: 'fence', color: postColor, base: 0, height: postH },
      geometry: {
        type: 'Polygon',
        coordinates: [
          ensureClosedRing([
            localToLngLat(x - postHalf, y - postHalf),
            localToLngLat(x + postHalf, y - postHalf),
            localToLngLat(x + postHalf, y + postHalf),
            localToLngLat(x - postHalf, y + postHalf),
          ]),
        ],
      },
    });
  };

  for (let i = 0; i < localPts.length - 1; i++) {
    const [ax, ay] = localPts[i];
    const [bx, by] = localPts[i + 1];
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 0.4) continue;

    // Check if the gate falls on this edge
    let gapStart: number | null = null;
    let gapEnd: number | null = null;
    if (gateLocal) {
      const t = clamp(((gateLocal[0] - ax) * dx + (gateLocal[1] - ay) * dy) / (len * len), 0, 1);
      const cx = ax + dx * t;
      const cy = ay + dy * t;
      const dist = Math.hypot(gateLocal[0] - cx, gateLocal[1] - cy);
      if (dist < 1.2) {
        const gCenter = t * len;
        gapStart = Math.max(0.25, gCenter - gateHalfW);
        gapEnd = Math.min(len - 0.25, gCenter + gateHalfW);
      }
    }

    const spans: [number, number][] =
      gapStart !== null && gapEnd !== null && gapEnd > gapStart
        ? [
            [0, gapStart],
            [gapEnd, len],
          ]
        : [[0, len]];

    for (const [s0, s1] of spans) {
      if (s1 - s0 < 0.35) continue;
      const p0x = ax + (dx * s0) / len;
      const p0y = ay + (dy * s0) / len;
      const p1x = ax + (dx * s1) / len;
      const p1y = ay + (dy * s1) / len;

      if (isStoneFence) {
        pushSegment(p0x, p0y, p1x, p1y, railThick / 2, 0, railH, railColor);
      } else {
        // Two crisp horizontal wooden rails for airy daylight garden fence
        pushSegment(p0x, p0y, p1x, p1y, railThick / 2, 0.18, 0.36, railColor);
        pushSegment(p0x, p0y, p1x, p1y, railThick / 2, 0.62, railH, railColor);
      }

      // Posts at span endpoints & spaced every ~5m
      const postCount = Math.max(1, Math.min(12, Math.floor((s1 - s0) / 5.0)));
      for (let k = 0; k <= postCount; k++) {
        const frac = postCount === 0 ? 0 : k / postCount;
        // Skip duplicate corner end-post on the last vertex since next edge adds it
        if (k === postCount && s1 >= len - 0.01 && gapStart === null) continue;
        pushPost(p0x + (p1x - p0x) * frac, p0y + (p1y - p0y) * frac);
      }
    }
  }
}

/**
 * Generates the complete lightweight procedural house scene (yard, fence, path, level-specific house).
 */
export function buildPlayerHouseScene(house: PlayerHouse): PlayerHouseScene {
  const level = Math.max(1, Math.min(10, Math.floor(house.level || 1)));
  const def = getHouseLevelDef(level);
  const lotRing = getValidLotRing(house);
  const lotAreaM2 = Math.max(4, computeRingAreaM2(lotRing) || house.baseAreaM2 || 80);
  const center = computeRingCentroid(lotRing);
  const mPerDegLng = 111320 * Math.max(0.2, Math.cos((center[1] * Math.PI) / 180));

  const localRing = lotRing.map((p) => toLocalMeters(p, center, mPerDegLng));
  const angleRad = findPrimaryAxisAngle(localRing);
  const ux = Math.cos(angleRad);
  const uy = Math.sin(angleRad);
  const basis: LocalBasis = {
    origin: center,
    mPerDegLng,
    mPerDegLat: M_PER_DEG_LAT,
    ux,
    uy,
    vx: -uy, // perpendicular front direction
    vy: ux,
  };

  // Pick front direction (+v or -v) that reaches the lot edge closest (facing nearest street/edge)
  const distPosV = rayDistanceToRing(localRing, basis.vx, basis.vy);
  const distNegV = rayDistanceToRing(localRing, -basis.vx, -basis.vy);
  if (distNegV !== null && (distPosV === null || distNegV < distPosV)) {
    basis.vx = -basis.vx;
    basis.vy = -basis.vy;
    basis.ux = -basis.ux;
    basis.uy = -basis.uy;
  }

  const frontRayDist = rayDistanceToRing(localRing, basis.vx, basis.vy);
  const { widthM, depthM } = computeCappedModelDims(level, lotAreaM2, localRing, basis);
  const hw = widthM / 2;
  const hd = depthM / 2;

  const modelFootprintRing = makeBoxRing(basis, -hw, hw, -hd, hd);
  const paddedLotRing = expandRingFromCentroidM(lotRing, 1.5);

  // Build front walkway path from door (v = hd) straight to the fence gate (v = gateDist)
  const pathFeatures: FillFeature[] = [];
  let pathRing: LngLat[] | null = null;
  let gateLocal: [number, number] | null = null;
  const pathHalfW = clamp(widthM * 0.14, 0.55, 0.95);

  if (frontRayDist !== null && frontRayDist > hd + 0.4) {
    const gateV = frontRayDist;
    gateLocal = [gateV * basis.vx, gateV * basis.vy];
    pathRing = makeBoxRing(basis, -pathHalfW, pathHalfW, hd - 0.15, gateV + 0.25);
    pathFeatures.push({
      type: 'Feature',
      properties: { kind: 'path-base', color: '#e6d8c3' },
      geometry: { type: 'Polygon', coordinates: [pathRing] },
    });

    // Cute stepping stones spaced down the walkway
    const walkwayLen = Math.max(0, gateV - hd);
    const stoneCount = Math.min(8, Math.max(2, Math.floor(walkwayLen / 1.15)));
    for (let s = 0; s < stoneCount; s++) {
      const sv = hd + 0.45 + (walkwayLen - 0.9) * (stoneCount === 1 ? 0.5 : s / (stoneCount - 1));
      const sw = pathHalfW * 0.72;
      const sd = 0.28;
      pathFeatures.push({
        type: 'Feature',
        properties: { kind: 'stepping-stone', color: '#f3ede0' },
        geometry: {
          type: 'Polygon',
          coordinates: [makeBoxRing(basis, -sw, sw, sv - sd, sv + sd)],
        },
      });
    }
  }

  // Build lush light-green yard grass + subtle grounded lawn pad under the house
  const yardFeatures: FillFeature[] = [
    {
      type: 'Feature',
      properties: { kind: 'yard', color: '#b7e49c' },
      geometry: { type: 'Polygon', coordinates: [lotRing] },
    },
    {
      type: 'Feature',
      properties: { kind: 'yard-pad', color: '#9cd17e' },
      geometry: {
        type: 'Polygon',
        coordinates: [makeBoxRing(basis, -hw - 0.85, hw + 0.85, -hd - 0.85, hd + 0.85)],
      },
    },
  ];

  const yardBorderFeatures: LineFeature[] = [
    {
      type: 'Feature',
      properties: { kind: 'yard-border', color: '#78b85a' },
      geometry: { type: 'LineString', coordinates: lotRing },
    },
  ];

  const extrusions: ExtrusionFeature[] = [];
  buildFenceFeatures(extrusions, lotRing, center, mPerDegLng, gateLocal, level);

  // Build distinct procedural house architecture per level
  let roofTopM = def.wallHeightM + def.roofHeightM;
  const doorHalfW = clamp(widthM * 0.13, 0.5, 1.0);
  const winHalfW = clamp(widthM * 0.12, 0.42, 0.85);
  const winOffsetU = Math.max(doorHalfW + winHalfW + 0.35, hw * 0.56);

  if (level === 1) {
    // Lv.1 Pondok Atap Daun: cozy small timber hut with overhanging green leaf roof
    addBox(extrusions, basis, 'base', '#8d6e4c', -hw - 0.18, hw + 0.18, -hd - 0.18, hd + 0.18, 0, 0.28);
    addBox(extrusions, basis, 'wall', def.wallColor, -hw, hw, -hd, hd, 0.28, 3.0);

    // 4 timber corner posts
    const pR = 0.16;
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        addOctagon(extrusions, basis, 'trim', def.trimColor, sx * (hw - 0.06), sy * (hd - 0.06), pR, 0, 3.1);
      }
    }

    // Cozy doorway & small window glow on front wall (+v)
    addBox(extrusions, basis, 'door', '#5c3d22', -doorHalfW, doorHalfW, hd - 0.05, hd + 0.14, 0.28, 2.05);
    if (widthM >= 4.4) {
      addBox(extrusions, basis, 'window', '#fde68a', winOffsetU - winHalfW * 0.7, winOffsetU + winHalfW * 0.7, hd - 0.04, hd + 0.1, 1.35, 2.15);
    }

    // Stepped pitched leaf roof
    roofTopM = addSteppedGableRoof(
      extrusions,
      basis,
      hw,
      hd,
      0.65,
      0.7,
      2.95,
      2.4,
      ['#5b8744', '#6f9c54', '#7fad5f', '#92bd6c'],
    );
    // Ridge beam
    addBox(extrusions, basis, 'trim', '#6b4f32', -hw - 0.72, hw + 0.72, -0.14, 0.14, roofTopM - 0.15, roofTopM + 0.18);
  } else if (level === 2) {
    // Lv.2 Gubuk Bambu: larger, nicer raised bamboo hut with front porch, stilts & golden thatch roof
    const porchDepth = Math.min(1.5, Math.max(1.0, depthM * 0.24));
    const houseVMin = -hd;
    const houseVMax = hd - porchDepth * 0.45;
    const deckVMax = hd + porchDepth * 0.55;

    // 6 bamboo stilts lifting the raised deck floor off the ground
    for (const sx of [-1, 0, 1]) {
      for (const sy of [houseVMin + 0.22, deckVMax - 0.22]) {
        addOctagon(extrusions, basis, 'trim', '#7c6230', sx * (hw - 0.22), sy, 0.16, 0, 0.65);
      }
    }

    // Raised bamboo deck & front steps leading cleanly to the stepping-stone path
    addBox(extrusions, basis, 'base', '#b59452', -hw - 0.12, hw + 0.12, houseVMin - 0.12, deckVMax, 0.52, 0.78);
    addBox(extrusions, basis, 'base', '#a18042', -doorHalfW - 0.35, doorHalfW + 0.35, deckVMax, deckVMax + 0.48, 0.0, 0.32);
    addBox(extrusions, basis, 'base', '#b59452', -doorHalfW - 0.28, doorHalfW + 0.28, deckVMax, deckVMax + 0.24, 0.3, 0.58);

    // Bamboo main cabin body (noticeably taller & wider than Lv.1)
    addBox(extrusions, basis, 'wall', def.wallColor, -hw, hw, houseVMin, houseVMax, 0.78, 4.15);

    // Vertical bamboo wall ribs & porch support pillars
    const ribX = [-hw, -hw * 0.5, hw * 0.5, hw];
    for (const rx of ribX) {
      addOctagon(extrusions, basis, 'trim', def.trimColor, rx, houseVMax + 0.04, 0.11, 0.78, 4.2);
      addOctagon(extrusions, basis, 'trim', def.trimColor, rx, houseVMin - 0.04, 0.11, 0.78, 4.2);
    }
    // Front porch support posts + low bamboo side rail
    addOctagon(extrusions, basis, 'trim', def.trimColor, -hw + 0.16, deckVMax - 0.14, 0.13, 0.78, 3.8);
    addOctagon(extrusions, basis, 'trim', def.trimColor, hw - 0.16, deckVMax - 0.14, 0.13, 0.78, 3.8);
    addBox(extrusions, basis, 'trim', def.trimColor, -hw + 0.12, -doorHalfW - 0.45, deckVMax - 0.18, deckVMax - 0.06, 1.35, 1.55);
    addBox(extrusions, basis, 'trim', def.trimColor, doorHalfW + 0.45, hw - 0.12, deckVMax - 0.18, deckVMax - 0.06, 1.35, 1.55);

    // Wooden door + 2 warm bamboo windows
    addBox(extrusions, basis, 'door', '#6f4e27', -doorHalfW, doorHalfW, houseVMax - 0.05, houseVMax + 0.15, 0.78, 2.85);
    if (widthM >= 4.8) {
      for (const sx of [-1, 1]) {
        addBox(
          extrusions,
          basis,
          'window',
          '#fde68a',
          sx * winOffsetU - winHalfW * 0.8,
          sx * winOffsetU + winHalfW * 0.8,
          houseVMax - 0.04,
          houseVMax + 0.11,
          2.05,
          3.05,
        );
      }
    }

    // Lush layered golden thatch gable roof overhanging both cabin and porch
    const roofCenterOffset = (houseVMin + deckVMax) / 2;
    const roofHalfV = (deckVMax - houseVMin) / 2 + 0.65;
    const thatchColors = ['#9c763e', '#b38b4e', '#c79f60', '#d6b273', '#e0c084'];
    const stepH = 3.1 / thatchColors.length;
    for (let i = 0; i < thatchColors.length; i++) {
      const t = i / thatchColors.length;
      const curV = roofHalfV * (1 - t * 0.78);
      const curU = (hw + 0.85) * (1 - t * 0.08);
      addBox(
        extrusions,
        basis,
        'roof',
        thatchColors[i],
        -curU,
        curU,
        roofCenterOffset - curV,
        roofCenterOffset + curV,
        3.95 + i * stepH,
        3.95 + (i + 1) * stepH + 0.05,
      );
    }
    roofTopM = 3.95 + 3.1 + 0.18;
    addBox(
      extrusions,
      basis,
      'trim',
      '#7a5c2d',
      -hw - 0.85,
      hw + 0.85,
      roofCenterOffset - 0.15,
      roofCenterOffset + 0.15,
      roofTopM - 0.25,
      roofTopM,
    );
  } else if (level <= 4) {
    // Lv.3 Rumah Panggung / Lv.4 Rumah Kayu Jati
    const isStilt = level === 3;
    const floorBase = isStilt ? 1.15 : 0.6;
    const wallTop = isStilt ? 5.2 : 5.8;

    if (isStilt) {
      for (const sx of [-1, 0, 1]) {
        for (const sy of [-1, 1]) {
          addOctagon(extrusions, basis, 'trim', def.trimColor, sx * (hw - 0.3), sy * (hd - 0.3), 0.2, 0, floorBase);
        }
      }
    } else {
      addBox(extrusions, basis, 'base', '#cbd5e1', -hw - 0.25, hw + 0.25, -hd - 0.25, hd + 0.25, 0, floorBase);
    }

    // Porch deck & stairs
    addBox(extrusions, basis, 'base', def.trimColor, -hw - 0.15, hw + 0.15, -hd - 0.1, hd + 1.0, floorBase - 0.22, floorBase + 0.06);
    addBox(extrusions, basis, 'base', def.trimColor, -doorHalfW - 0.4, doorHalfW + 0.4, hd + 1.0, hd + 1.65, 0, floorBase * 0.55);

    // Main timber walls
    addBox(extrusions, basis, 'wall', def.wallColor, -hw, hw, -hd, hd, floorBase, wallTop);

    // Door & windows
    addBox(extrusions, basis, 'door', def.trimColor, -doorHalfW, doorHalfW, hd - 0.04, hd + 0.16, floorBase, floorBase + 2.35);
    for (const sx of [-1, 1]) {
      addBox(extrusions, basis, 'window', def.accentColor, sx * winOffsetU - winHalfW, sx * winOffsetU + winHalfW, hd - 0.04, hd + 0.12, floorBase + 1.2, floorBase + 2.45);
    }

    // Porch overhang pillars
    addOctagon(extrusions, basis, 'trim', def.trimColor, -hw + 0.2, hd + 0.8, 0.16, floorBase, wallTop - 0.4);
    addOctagon(extrusions, basis, 'trim', def.trimColor, hw - 0.2, hd + 0.8, 0.16, floorBase, wallTop - 0.4);

    roofTopM = addSteppedGableRoof(
      extrusions,
      basis,
      hw,
      hd + 0.35,
      0.95,
      0.95,
      wallTop - 0.15,
      def.roofHeightM + 1.2,
      [def.trimColor, def.roofColor, def.roofColor, '#a16247'],
    );
  } else if (level <= 7) {
    // Lv.5 Rumah Keluarga / Lv.6 Rumah Taman Bunga / Lv.7 Rumah Bata Merah
    const floor1Top = 4.4;
    const floor2Top = 4.4 + (level === 7 ? 3.8 : 3.2);
    addBox(extrusions, basis, 'base', '#d6d3d1', -hw - 0.3, hw + 0.3, -hd - 0.3, hd + 0.7, 0, 0.5);
    addBox(extrusions, basis, 'wall', def.wallColor, -hw, hw, -hd, hd, 0.5, floor1Top);

    // Eave band separating 1st & 2nd floor
    addBox(extrusions, basis, 'trim', def.roofColor, -hw - 0.55, hw + 0.55, -hd - 0.45, hd + 0.85, floor1Top - 0.15, floor1Top + 0.38);

    // Second story block
    const u2 = hw * 0.74;
    const v2 = hd * 0.72;
    addBox(extrusions, basis, 'tier', def.wallColor, -u2, u2, -v2, v2, floor1Top + 0.35, floor2Top);

    // Front door & glowing accent windows
    addBox(extrusions, basis, 'door', def.trimColor, -doorHalfW, doorHalfW, hd - 0.04, hd + 0.16, 0.5, 2.75);
    for (const sx of [-1, 1]) {
      addBox(extrusions, basis, 'window', def.accentColor, sx * winOffsetU - winHalfW, sx * winOffsetU + winHalfW, hd - 0.04, hd + 0.12, 1.8, 3.2);
      addBox(extrusions, basis, 'window', def.accentColor, sx * (u2 * 0.52) - winHalfW * 0.8, sx * (u2 * 0.52) + winHalfW * 0.8, v2 - 0.04, v2 + 0.12, floor1Top + 1.35, floor2Top - 0.55);
    }

    // Flower planters on Lv.6
    if (level === 6) {
      for (const sx of [-1, 1]) {
        addBox(extrusions, basis, 'trim', def.trimColor, sx * (hw - 0.7) - 0.7, sx * (hw - 0.7) + 0.7, hd + 0.15, hd + 0.9, 0.5, 1.15);
        addBox(extrusions, basis, 'accent', def.accentColor, sx * (hw - 0.7) - 0.55, sx * (hw - 0.7) + 0.55, hd + 0.25, hd + 0.8, 1.15, 1.55);
      }
    }

    // Chimney on Lv.7
    if (level === 7) {
      addBox(extrusions, basis, 'trim', '#64748b', u2 * 0.55, u2 * 0.55 + 0.9, -v2 * 0.45, -v2 * 0.45 + 0.9, floor2Top, floor2Top + 2.8);
    }

    roofTopM = addSteppedGableRoof(
      extrusions,
      basis,
      u2,
      v2,
      0.85,
      0.85,
      floor2Top,
      def.roofHeightM + 1.1,
      [def.roofColor, def.roofColor, def.trimColor === '#f5efe6' ? '#334155' : def.roofColor],
    );
  } else if (level <= 9) {
    // Lv.8 Vila Dua Lantai / Lv.9 Rumah Megah
    const f1Top = level === 9 ? 5.6 : 4.8;
    const f2Top = level === 9 ? 11.2 : 9.4;
    addBox(extrusions, basis, 'base', '#cbd5e1', -hw - 0.45, hw + 0.45, -hd - 0.45, hd + 1.0, 0, 0.65);

    // Side wings + main body
    addBox(extrusions, basis, 'wall', def.wallColor, -hw, hw, -hd, hd, 0.65, f1Top);
    addBox(extrusions, basis, 'trim', def.trimColor, -hw - 0.55, hw + 0.55, -hd - 0.45, hd + 0.85, f1Top - 0.15, f1Top + 0.42);

    // Upper luxury tier
    const u2 = hw * 0.78;
    const v2 = hd * 0.76;
    addBox(extrusions, basis, 'tier', def.wallColor, -u2, u2, -v2, v2, f1Top + 0.42, f2Top);

    // Portico pillars on front entrance
    for (const px of [-doorHalfW - 1.1, -doorHalfW - 0.2, doorHalfW + 0.2, doorHalfW + 1.1]) {
      if (Math.abs(px) <= hw - 0.25) {
        addOctagon(extrusions, basis, 'trim', '#f8fafc', px, hd + 0.65, 0.22, 0.65, f1Top);
      }
    }

    // Accent turquoise pool pad on Lv.8
    if (level === 8) {
      addBox(extrusions, basis, 'accent', def.accentColor, hw * 0.25, hw - 0.35, hd + 0.2, hd + 0.95, 0.1, 0.45);
    }

    addBox(extrusions, basis, 'door', def.roofColor, -doorHalfW, doorHalfW, hd - 0.04, hd + 0.16, 0.65, 3.3);
    for (const sx of [-1, 1]) {
      addBox(extrusions, basis, 'window', def.accentColor, sx * (u2 * 0.56) - winHalfW * 0.9, sx * (u2 * 0.56) + winHalfW * 0.9, v2 - 0.04, v2 + 0.14, f1Top + 1.5, f2Top - 0.8);
    }

    roofTopM = addSteppedGableRoof(
      extrusions,
      basis,
      u2,
      v2,
      0.9,
      0.9,
      f2Top,
      def.roofHeightM + 1.4,
      [def.roofColor, def.roofColor, def.trimColor, def.roofColor],
    );
  } else {
    // Lv.10 Istana Terranoova: grand ivory palace with 4 corner turrets & golden dome spire
    addBox(extrusions, basis, 'base', '#0f766e', -hw - 0.55, hw + 0.55, -hd - 0.55, hd + 1.1, 0, 0.85);
    addBox(extrusions, basis, 'wall', def.wallColor, -hw, hw, -hd, hd, 0.85, 7.2);
    addBox(extrusions, basis, 'trim', def.trimColor, -hw - 0.5, hw + 0.5, -hd - 0.5, hd + 0.85, 7.0, 7.65);

    const u2 = hw * 0.72;
    const v2 = hd * 0.72;
    addBox(extrusions, basis, 'tier', def.wallColor, -u2, u2, -v2, v2, 7.65, 13.8);
    addBox(extrusions, basis, 'trim', '#eab308', -u2 - 0.4, u2 + 0.4, -v2 - 0.4, v2 + 0.4, 13.6, 14.3);

    // 4 Corner turret towers with golden spires
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const tx = sx * (hw - 0.65);
        const ty = sy * (hd - 0.65);
        addOctagon(extrusions, basis, 'wall', def.wallColor, tx, ty, 1.45, 0.85, 11.4);
        addOctagon(extrusions, basis, 'roof', '#eab308', tx, ty, 1.75, 11.4, 13.0);
        addOctagon(extrusions, basis, 'roof', '#facc15', tx, ty, 1.05, 13.0, 14.6);
        addOctagon(extrusions, basis, 'roof', '#fef08a', tx, ty, 0.42, 14.6, 16.0);
      }
    }

    // Grand entrance & palace windows
    addBox(extrusions, basis, 'door', def.trimColor, -doorHalfW * 1.15, doorHalfW * 1.15, hd - 0.05, hd + 0.2, 0.85, 4.4);
    for (const sx of [-1, 1]) {
      addBox(extrusions, basis, 'window', def.accentColor, sx * (u2 * 0.5) - winHalfW, sx * (u2 * 0.5) + winHalfW, v2 - 0.04, v2 + 0.14, 9.2, 12.2);
    }

    // Central golden dome / spire
    const domeSteps: [number, number, string][] = [
      [Math.min(u2, v2) * 0.82, 2.2, '#ca8a04'],
      [Math.min(u2, v2) * 0.68, 2.2, '#eab308'],
      [Math.min(u2, v2) * 0.48, 2.0, '#facc15'],
      [Math.min(u2, v2) * 0.24, 1.8, '#fde047'],
    ];
    let curH = 14.3;
    for (const [r, dh, col] of domeSteps) {
      addOctagon(extrusions, basis, 'roof', col, 0, 0, r, curH, curH + dh);
      curH += dh;
    }
    roofTopM = curH;
  }

  return {
    center,
    lotRing,
    paddedLotRing,
    modelFootprintRing,
    pathRing,
    lotAreaM2,
    modelWidthM: widthM,
    modelDepthM: depthM,
    roofTopM,
    yardFeatures,
    pathFeatures,
    yardBorderFeatures,
    extrusionFeatures: extrusions,
  };
}
