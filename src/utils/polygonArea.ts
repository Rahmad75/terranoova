const EARTH_RADIUS_M = 6378137;
const DEG_TO_RAD = Math.PI / 180;

/**
 * Compute geodesic ring area in square meters using spherical excess approximation.
 * Accurate to sub-1% for small building footprints as well as large blocks.
 */
export function computeRingAreaM2(ring: number[][]): number {
  if (ring.length < 3) return 0;
  let total = 0;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const p1 = ring[i];
    const p2 = ring[(i + 1) % n];
    const lon1 = p1[0] * DEG_TO_RAD;
    const lat1 = p1[1] * DEG_TO_RAD;
    const lon2 = p2[0] * DEG_TO_RAD;
    const lat2 = p2[1] * DEG_TO_RAD;
    total += (lon2 - lon1) * (2 + Math.sin(lat1) + Math.sin(lat2));
  }
  return Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
}

/**
 * Compute total footprint area (m²) for a GeoJSON Polygon or MultiPolygon, subtracting holes.
 */
export function computeBuildingAreaM2(
  geometry: { type: string; coordinates: unknown },
): { areaM2: number; outerRing: [number, number][]; centroid: [number, number] } | null {
  if (geometry.type === 'Polygon') {
    const rings = geometry.coordinates as number[][][];
    if (!rings || rings.length === 0 || !rings[0] || rings[0].length < 3) return null;
    let area = computeRingAreaM2(rings[0]);
    for (let i = 1; i < rings.length; i++) {
      area -= computeRingAreaM2(rings[i]);
    }
    const cleanOuter = ensureClosedRing(rings[0]);
    return {
      areaM2: Math.max(1, area),
      outerRing: cleanOuter,
      centroid: computeRingCentroid(cleanOuter),
    };
  }

  if (geometry.type === 'MultiPolygon') {
    const polys = geometry.coordinates as number[][][][];
    if (!polys || polys.length === 0) return null;
    let totalArea = 0;
    let bestOuter: number[][] | null = null;
    let bestArea = -1;
    for (const rings of polys) {
      if (!rings || rings.length === 0 || !rings[0] || rings[0].length < 3) continue;
      let polyArea = computeRingAreaM2(rings[0]);
      for (let i = 1; i < rings.length; i++) {
        polyArea -= computeRingAreaM2(rings[i]);
      }
      polyArea = Math.max(0, polyArea);
      totalArea += polyArea;
      if (polyArea > bestArea) {
        bestArea = polyArea;
        bestOuter = rings[0];
      }
    }
    if (!bestOuter) return null;
    const cleanOuter = ensureClosedRing(bestOuter);
    return {
      areaM2: Math.max(1, totalArea),
      outerRing: cleanOuter,
      centroid: computeRingCentroid(cleanOuter),
    };
  }

  return null;
}

export function ensureClosedRing(ring: number[][]): [number, number][] {
  const out: [number, number][] = ring.map((pt) => [pt[0], pt[1]]);
  if (out.length >= 3) {
    const first = out[0];
    const last = out[out.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      out.push([first[0], first[1]]);
    }
  }
  return out;
}

export function computeRingCentroid(ring: [number, number][]): [number, number] {
  const count = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
    ? ring.length - 1
    : ring.length;
  if (count <= 0) return [0, 0];
  let sumLng = 0;
  let sumLat = 0;
  for (let i = 0; i < count; i++) {
    sumLng += ring[i][0];
    sumLat += ring[i][1];
  }
  return [sumLng / count, sumLat / count];
}

/**
 * Scale a building footprint ring uniformly around its centroid so higher-level houses grow visibly on the map.
 */
export function scaleRingFromCentroid(
  ring: [number, number][],
  centroid: [number, number],
  scale: number,
): [number, number][] {
  return ring.map(([lng, lat]) => [
    centroid[0] + (lng - centroid[0]) * scale,
    centroid[1] + (lat - centroid[1]) * scale,
  ]);
}

export function formatAreaM2(areaM2: number): string {
  if (areaM2 < 10) {
    return `${areaM2.toFixed(1).replace('.', ',')} m²`;
  }
  return `${Math.round(areaM2).toLocaleString('id-ID')} m²`;
}
