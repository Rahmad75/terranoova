import type * as maplibregl from 'maplibre-gl';
import { computeBuildingAreaM2 } from './polygonArea';

export interface StitchedBuildingResult {
  areaM2: number;
  footprintRing: [number, number][];
  highlightRings: [number, number][][];
  centroid: [number, number];
  fragmentCount: number;
}

interface CandidatePiece {
  key: string;
  idKey: string | null;
  height: number | null;
  areaM2: number;
  outerRing: [number, number][];
  centroid: [number, number];
  minLng: number;
  maxLng: number;
  minLat: number;
  maxLat: number;
  seamEdges: SeamEdge[];
}

interface SeamEdge {
  axis: 'x' | 'y'; // 'x' = vertical tile seam (constant lng/mercX), 'y' = horizontal tile seam (constant lat/mercY)
  gridLine: number; // integer grid index at z=14
  coordMin: number; // along-seam start in meters approx (deg)
  coordMax: number; // along-seam end in deg
}

const OPENMAPTILES_MAX_ZOOM = 14;
const TILE_COUNT = Math.pow(2, OPENMAPTILES_MAX_ZOOM);
const STRICT_TILE_GRID_EPS = 0.00045; // 2445m * 0.00045 ≈ 1.1m at equator
const SEAM_SPAN_OVERLAP_DEG = 0.00001; // ~1.1m minimum overlap along shared tile seam

function lngToMercX(lng: number): number {
  return (lng + 180) / 360;
}

function latToMercY(lat: number): number {
  const sinLat = Math.sin((Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180);
  return 0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI);
}

function extractSeamEdges(ring: [number, number][]): SeamEdge[] {
  const edges: SeamEdge[] = [];
  for (let i = 0; i < ring.length - 1; i++) {
    const a = ring[i];
    const b = ring[i + 1];
    const ax = lngToMercX(a[0]) * TILE_COUNT;
    const bx = lngToMercX(b[0]) * TILE_COUNT;
    const ay = latToMercY(a[1]) * TILE_COUNT;
    const by = latToMercY(b[1]) * TILE_COUNT;

    // Vertical tile seam (constant x near integer)
    const gx = Math.round((ax + bx) / 2);
    if (Math.abs(ax - gx) < STRICT_TILE_GRID_EPS && Math.abs(bx - gx) < STRICT_TILE_GRID_EPS) {
      const cMin = Math.min(a[1], b[1]);
      const cMax = Math.max(a[1], b[1]);
      if (cMax - cMin > SEAM_SPAN_OVERLAP_DEG) {
        edges.push({ axis: 'x', gridLine: gx, coordMin: cMin, coordMax: cMax });
      }
    }

    // Horizontal tile seam (constant y near integer)
    const gy = Math.round((ay + by) / 2);
    if (Math.abs(ay - gy) < STRICT_TILE_GRID_EPS && Math.abs(by - gy) < STRICT_TILE_GRID_EPS) {
      const cMin = Math.min(a[0], b[0]);
      const cMax = Math.max(a[0], b[0]);
      if (cMax - cMin > SEAM_SPAN_OVERLAP_DEG) {
        edges.push({ axis: 'y', gridLine: gy, coordMin: cMin, coordMax: cMax });
      }
    }
  }
  return edges;
}

function computeBBox(ring: [number, number][]) {
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [lng, lat] = ring[i];
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return { minLng, maxLng, minLat, maxLat };
}

function normalizeIdKey(id: unknown): string | null {
  if (typeof id === 'number' && Number.isFinite(id) && id > 0) return `id:${id}`;
  if (typeof id === 'string' && id.trim().length > 0 && id.trim() !== '0') return `id:${id.trim()}`;
  return null;
}

function parsePiece(feat: maplibregl.GeoJSONFeature | maplibregl.MapGeoJSONFeature): CandidatePiece | null {
  if (!feat.geometry || (feat.geometry.type !== 'Polygon' && feat.geometry.type !== 'MultiPolygon')) {
    return null;
  }
  const parsed = computeBuildingAreaM2(feat.geometry);
  if (!parsed || parsed.areaM2 <= 0) return null;

  const bbox = computeBBox(parsed.outerRing);
  const props = (feat.properties || {}) as Record<string, unknown>;
  const rawH = Number(props.render_height ?? props.height);
  const height = Number.isFinite(rawH) && rawH > 0 ? Math.round(rawH) : null;
  const key = `${parsed.centroid[0].toFixed(6)},${parsed.centroid[1].toFixed(6)},${Math.round(parsed.areaM2 * 10)}`;

  return {
    key,
    idKey: normalizeIdKey(feat.id ?? props.osm_id),
    height,
    areaM2: parsed.areaM2,
    outerRing: parsed.outerRing,
    centroid: parsed.centroid,
    minLng: bbox.minLng,
    maxLng: bbox.maxLng,
    minLat: bbox.minLat,
    maxLat: bbox.maxLat,
    seamEdges: extractSeamEdges(parsed.outerRing),
  };
}

function bboxesNear(a: CandidatePiece, b: CandidatePiece, padDeg = 0.00008): boolean {
  return (
    a.minLng - padDeg <= b.maxLng &&
    a.maxLng + padDeg >= b.minLng &&
    a.minLat - padDeg <= b.maxLat &&
    a.maxLat + padDeg >= b.minLat
  );
}

function sharesTileSeam(a: CandidatePiece, b: CandidatePiece): boolean {
  if (a.seamEdges.length === 0 || b.seamEdges.length === 0) return false;
  // Require compatible height when both pieces report height so neighboring towers/sheds stay separate
  if (a.height !== null && b.height !== null && Math.abs(a.height - b.height) > 2) {
    return false;
  }
  for (let i = 0; i < a.seamEdges.length; i++) {
    const ea = a.seamEdges[i];
    for (let j = 0; j < b.seamEdges.length; j++) {
      const eb = b.seamEdges[j];
      if (ea.axis !== eb.axis || ea.gridLine !== eb.gridLine) continue;
      const overlap = Math.min(ea.coordMax, eb.coordMax) - Math.max(ea.coordMin, eb.coordMin);
      if (overlap > SEAM_SPAN_OVERLAP_DEG) {
        return true;
      }
    }
  }
  return false;
}

function pointInRingSimple(lng: number, lat: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-18) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Pure helper exposed for unit testing tile-seam stitching math without a live MapLibre map.
 */
export function stitchBuildingPieces(
  seed: CandidatePiece,
  allPieces: CandidatePiece[],
): StitchedBuildingResult {
  const uniqueMap = new Map<string, CandidatePiece>();
  uniqueMap.set(seed.key, seed);
  for (let i = 0; i < allPieces.length; i++) {
    const p = allPieces[i];
    if (!uniqueMap.has(p.key)) {
      uniqueMap.set(p.key, p);
    }
  }

  const pieces = Array.from(uniqueMap.values());
  const inGroup = new Set<string>([seed.key]);
  const queue: CandidatePiece[] = [seed];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (let i = 0; i < pieces.length; i++) {
      const cand = pieces[i];
      if (inGroup.has(cand.key)) continue;

      const sameIdNearby =
        cur.idKey !== null && cand.idKey === cur.idKey && bboxesNear(cur, cand, 0.00015);
      const seamMatch = bboxesNear(cur, cand, 0.00008) && sharesTileSeam(cur, cand);

      if (sameIdNearby || seamMatch) {
        inGroup.add(cand.key);
        queue.push(cand);
      }
    }
  }

  const group = pieces.filter((p) => inGroup.has(p.key));
  let totalArea = 0;
  let largest = group[0];
  let weightedLng = 0;
  let weightedLat = 0;

  for (const p of group) {
    totalArea += p.areaM2;
    weightedLng += p.centroid[0] * p.areaM2;
    weightedLat += p.centroid[1] * p.areaM2;
    if (p.areaM2 > largest.areaM2) {
      largest = p;
    }
  }

  return {
    areaM2: Math.max(1, totalArea),
    footprintRing: largest.outerRing,
    highlightRings: group.map((g) => g.outerRing),
    centroid: [weightedLng / totalArea, weightedLat / totalArea],
    fragmentCount: group.length,
  };
}

/**
 * Resolve the true full-building geodesic area in m² at a map tap point, stitching any
 * vector-tile clipped fragments across tile boundaries and ignoring tiny stacked roof parts.
 */
export function resolveTappedBuildingArea(
  map: maplibregl.Map,
  point: maplibregl.PointLike,
  lngLat: maplibregl.LngLat,
): StitchedBuildingResult | null {
  let hitFeatures: maplibregl.MapGeoJSONFeature[] = [];
  try {
    hitFeatures = map.queryRenderedFeatures(point);
  } catch {
    return null;
  }

  const hitBuildings = hitFeatures
    .filter((f) => f.sourceLayer === 'building')
    .map((f) => ({ feat: f, piece: parsePiece(f) }))
    .filter((item): item is { feat: maplibregl.MapGeoJSONFeature; piece: CandidatePiece } => item.piece !== null);

  if (hitBuildings.length === 0) return null;

  // Prefer the LARGEST building footprint containing the tap point (prevents tiny roof/part overlays from masking big buildings)
  const containing = hitBuildings.filter((b) =>
    pointInRingSimple(lngLat.lng, lngLat.lat, b.piece.outerRing),
  );
  const pool = containing.length > 0 ? containing : hitBuildings;
  pool.sort((a, b) => b.piece.areaM2 - a.piece.areaM2);
  const seedItem = pool[0];
  const sourceId = seedItem.feat.source || 'openmaptiles';

  // Pull full loaded source tile features (includes pieces slightly outside viewport & across tile seams)
  const allCandidates: CandidatePiece[] = [];
  try {
    const sourceFeats = map.querySourceFeatures(sourceId, { sourceLayer: 'building' });
    for (let i = 0; i < sourceFeats.length; i++) {
      const p = parsePiece(sourceFeats[i]);
      if (p) allCandidates.push(p);
    }
  } catch {
    // Fallback to rendered features if source query unavailable
  }

  // Also include rendered features in case a custom style layer or source alias provides them
  try {
    const renderedFeats = map.queryRenderedFeatures();
    for (let i = 0; i < renderedFeats.length; i++) {
      if (renderedFeats[i].sourceLayer !== 'building') continue;
      const p = parsePiece(renderedFeats[i]);
      if (p) allCandidates.push(p);
    }
  } catch {
    // ignore
  }

  // Filter strictly to candidates within ~400m of the tapped point so BFS stays ultra fast
  const nearbyCandidates = allCandidates.filter(
    (p) =>
      Math.abs(p.centroid[0] - lngLat.lng) < 0.004 &&
      Math.abs(p.centroid[1] - lngLat.lat) < 0.004,
  );

  // Also check if another distinct building polygon in the same tile FULLY contains the tapped point
  // and is significantly larger (e.g. tap landed on a small penthouse/roof part extruded above a giant hall)
  let bestSeed = seedItem.piece;
  for (let i = 0; i < nearbyCandidates.length; i++) {
    const cand = nearbyCandidates[i];
    if (
      cand.areaM2 > bestSeed.areaM2 * 1.15 &&
      pointInRingSimple(lngLat.lng, lngLat.lat, cand.outerRing)
    ) {
      bestSeed = cand;
    }
  }

  return stitchBuildingPieces(bestSeed, nearbyCandidates);
}

/** Exported for unit tests */
export function _makeTestPieceFromGeoJSON(
  feature: {
    id?: number | string;
    properties?: Record<string, unknown>;
    geometry: { type: string; coordinates: unknown };
  },
): CandidatePiece | null {
  return parsePiece(feature as unknown as maplibregl.GeoJSONFeature);
}
