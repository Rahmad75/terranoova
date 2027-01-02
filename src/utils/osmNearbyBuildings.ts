import {
  computeRingAreaM2,
  computeRingCentroid,
  ensureClosedRing,
} from './polygonArea';

export const OSM_NEARBY_RADIUS_M = 300;
export const MAX_OSM_NEARBY_BUILDINGS = 400;
export const OSM_ROOF_CAP_HEIGHT_M = 0.45;

const OVERPASS_ENDPOINTS = [
  'https://overpass.openstreetmap.fr/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.nchc.org.tw/api/interpreter',
] as const;

const FETCH_TIMEOUT_MS = 10000;
const RETRY_BACKOFF_MS = 30000;

export const PASTEL_BUILDING_PALETTES = [
  { wall: '#fef0a6', roof: '#dcc468' }, // kuning pastel lembut
  { wall: '#f9bddf', roof: '#d18cb3' }, // merah muda lembut
  { wall: '#a3f0bf', roof: '#6fc490' }, // hijau mint lembut
  { wall: '#abcffd', roof: '#7ba6d6' }, // biru muda lembut
  { wall: '#d2c6fe', roof: '#a496d6' }, // ungu lavender lembut
  { wall: '#fcc993', roof: '#d6a069' }, // persik oranye lembut
] as const;

export interface OsmNearbyBuilding {
  id: number;
  ring: [number, number][];
  centroid: [number, number];
  areaM2: number;
  heightM: number;
  distanceM: number;
  wallColor: string;
  roofColor: string;
}

interface OverpassPoint {
  lat: number;
  lon: number;
}

interface OverpassWay {
  type: 'way';
  id: number;
  geometry?: OverpassPoint[];
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements?: OverpassWay[];
}

export interface OsmBuildingMultiPolygonFeature {
  type: 'Feature';
  properties: { color: string; base: number; height: number };
  geometry: { type: 'MultiPolygon'; coordinates: [number, number][][][] };
}

export interface OsmBuildingFeatureCollection {
  type: 'FeatureCollection';
  features: OsmBuildingMultiPolygonFeature[];
}

export interface MergedOsmBuildingGeoJson {
  walls: OsmBuildingFeatureCollection;
  roofs: OsmBuildingFeatureCollection;
  buildingCount: number;
}

export type OsmNearbyFetchResult =
  | { ok: true; buildings: OsmNearbyBuilding[]; endpoint: string }
  | { ok: false; error: string };

// In-memory session cache (fetched once per house location, never re-fetched on panel toggles)
const sessionCache = new Map<string, { buildings: OsmNearbyBuilding[]; endpoint: string }>();
const inFlightRequests = new Map<string, Promise<OsmNearbyFetchResult>>();
const failedBackoff = new Map<string, { until: number; error: string }>();

function getCacheKey(lat: number, lng: number): string {
  return `${lat.toFixed(4)},${lng.toFixed(4)}`;
}

function haversineDistanceM(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371000;
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLng = (lng2 - lng1) * toRad;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getRingBounds(ring: [number, number][]): {
  minLng: number;
  maxLng: number;
  minLat: number;
  maxLat: number;
} {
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

function pointInRing(lng: number, lat: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  const ccw = (p1x: number, p1y: number, p2x: number, p2y: number, p3x: number, p3y: number) =>
    (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
  return (
    ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
    ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy)
  );
}

export function ringsOverlap(a: [number, number][], b: [number, number][]): boolean {
  if (a.length < 3 || b.length < 3) return false;
  const ba = getRingBounds(a);
  const bb = getRingBounds(b);
  if (ba.maxLng < bb.minLng || bb.maxLng < ba.minLng || ba.maxLat < bb.minLat || bb.maxLat < ba.minLat) {
    return false;
  }

  const ca = computeRingCentroid(a);
  if (pointInRing(ca[0], ca[1], b)) return true;
  const cb = computeRingCentroid(b);
  if (pointInRing(cb[0], cb[1], a)) return true;

  for (let i = 0; i < a.length; i++) {
    if (pointInRing(a[i][0], a[i][1], b)) return true;
  }
  for (let i = 0; i < b.length; i++) {
    if (pointInRing(b[i][0], b[i][1], a)) return true;
  }

  const na = a.length;
  const nb = b.length;
  for (let i = 0; i < na - 1; i++) {
    const [ax, ay] = a[i];
    const [bx, by] = a[i + 1];
    for (let j = 0; j < nb - 1; j++) {
      const [cx, cy] = b[j];
      const [dx, dy] = b[j + 1];
      if (segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy)) return true;
    }
  }
  return false;
}

function resolveBuildingHeightM(tags: Record<string, string> | undefined, areaM2: number): number {
  const rawLevels = tags?.['building:levels'];
  if (typeof rawLevels === 'string' && rawLevels.trim().length > 0) {
    const parsed = parseFloat(rawLevels.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.min(80, Math.max(1, parsed)) * 3;
    }
  }

  // Fallback estimation from footprint area
  if (areaM2 < 80) return 4;
  if (areaM2 <= 250) return 7;
  return 12;
}

function parseOverpassBuildings(
  data: OverpassResponse,
  centerLat: number,
  centerLng: number,
): OsmNearbyBuilding[] {
  const elements = Array.isArray(data?.elements) ? data.elements : [];
  const results: OsmNearbyBuilding[] = [];
  const seenIds = new Set<number>();

  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    if (!el || el.type !== 'way' || typeof el.id !== 'number' || seenIds.has(el.id)) continue;
    const geom = el.geometry;
    if (!Array.isArray(geom) || geom.length < 4) continue;

    const rawRing: number[][] = [];
    for (let p = 0; p < geom.length; p++) {
      const pt = geom[p];
      if (
        pt &&
        typeof pt.lon === 'number' &&
        typeof pt.lat === 'number' &&
        Number.isFinite(pt.lon) &&
        Number.isFinite(pt.lat)
      ) {
        rawRing.push([pt.lon, pt.lat]);
      }
    }
    if (rawRing.length < 3) continue;

    const ring = ensureClosedRing(rawRing);
    if (ring.length < 4) continue;

    const areaM2 = computeRingAreaM2(ring);
    if (!Number.isFinite(areaM2) || areaM2 < 6) continue;

    const centroid = computeRingCentroid(ring);
    const distanceM = haversineDistanceM(centerLat, centerLng, centroid[1], centroid[0]);
    const heightM = resolveBuildingHeightM(el.tags, areaM2);
    const palette = PASTEL_BUILDING_PALETTES[Math.abs(el.id) % PASTEL_BUILDING_PALETTES.length];

    seenIds.add(el.id);
    results.push({
      id: el.id,
      ring,
      centroid,
      areaM2,
      heightM,
      distanceM,
      wallColor: palette.wall,
      roofColor: palette.roof,
    });
  }

  results.sort((a, b) => a.distanceM - b.distanceM);

  // Assign distinct pastel colors greedily so adjacent buildings within 45m do not share the same color
  const NEIGHBOR_COLOR_RADIUS_M = 45;
  const assignedPaletteIdx: number[] = [];
  for (let i = 0; i < results.length; i++) {
    const curr = results[i];
    const usedCounts = new Array<number>(PASTEL_BUILDING_PALETTES.length).fill(0);
    for (let j = 0; j < i; j++) {
      const prev = results[j];
      const d = haversineDistanceM(
        curr.centroid[1],
        curr.centroid[0],
        prev.centroid[1],
        prev.centroid[0],
      );
      if (d <= NEIGHBOR_COLOR_RADIUS_M) {
        usedCounts[assignedPaletteIdx[j]]++;
      }
    }

    const startIdx = i % PASTEL_BUILDING_PALETTES.length;
    let bestIdx = startIdx;
    let bestCount = usedCounts[startIdx];
    for (let offset = 1; offset < PASTEL_BUILDING_PALETTES.length; offset++) {
      const idx = (startIdx + offset) % PASTEL_BUILDING_PALETTES.length;
      if (usedCounts[idx] < bestCount) {
        bestCount = usedCounts[idx];
        bestIdx = idx;
      }
      if (bestCount === 0) break;
    }

    assignedPaletteIdx.push(bestIdx);
    curr.wallColor = PASTEL_BUILDING_PALETTES[bestIdx].wall;
    curr.roofColor = PASTEL_BUILDING_PALETTES[bestIdx].roof;
  }

  return results;
}

async function fetchFromEndpoint(endpoint: string, query: string): Promise<OverpassResponse> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const url = `${endpoint}?data=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as OverpassResponse;
  } finally {
    window.clearTimeout(timer);
  }
}

function getShortEndpointHost(endpoint: string): string {
  try {
    return new URL(endpoint).hostname;
  } catch {
    return endpoint;
  }
}

export function isOsmNearbyCached(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return sessionCache.has(getCacheKey(lat, lng));
}

/**
 * Fetches OSM `way["building"]` within 300m of the player's house coordinates (lat,lon order)
 * and caches the result in memory for the entire session.
 * Returns structured `{ ok, buildings, endpoint }` or `{ ok: false, error }` so callers can
 * fall back gracefully while surfacing exact failure details when debugging.
 */
export async function fetchOsmNearbyBuildings(
  lat: number,
  lng: number,
): Promise<OsmNearbyFetchResult> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { ok: false, error: 'Koordinat rumah tidak valid' };
  }

  const key = getCacheKey(lat, lng);
  const cached = sessionCache.get(key);
  if (cached) {
    return { ok: true, buildings: cached.buildings, endpoint: cached.endpoint };
  }

  const backoff = failedBackoff.get(key);
  if (backoff && Date.now() < backoff.until) {
    return { ok: false, error: backoff.error };
  }

  const pending = inFlightRequests.get(key);
  if (pending) return pending;

  // Strictly Overpass (around:radius,lat,lon) order
  const query = `[out:json][timeout:10];way["building"](around:${OSM_NEARBY_RADIUS_M},${lat.toFixed(6)},${lng.toFixed(6)});out geom;`;

  const promise = (async (): Promise<OsmNearbyFetchResult> => {
    const errors: string[] = [];
    for (let i = 0; i < OVERPASS_ENDPOINTS.length; i++) {
      const endpoint = OVERPASS_ENDPOINTS[i];
      const host = getShortEndpointHost(endpoint);
      try {
        const data = await fetchFromEndpoint(endpoint, query);
        if (!Array.isArray(data?.elements)) {
          throw new Error('Format JSON tanpa elements');
        }
        const parsed = parseOverpassBuildings(data, lat, lng);
        sessionCache.set(key, { buildings: parsed, endpoint: host });
        failedBackoff.delete(key);
        return { ok: true, buildings: parsed, endpoint: host };
      } catch (err) {
        const reason =
          err instanceof DOMException && err.name === 'AbortError'
            ? 'timeout >10s'
            : err instanceof Error
              ? err.message
              : String(err);
        errors.push(`${host}: ${reason}`);
      }
    }
    const combinedError = errors.join(' | ');
    failedBackoff.set(key, { until: Date.now() + RETRY_BACKOFF_MS, error: combinedError });
    return { ok: false, error: combinedError };
  })().finally(() => {
    inFlightRequests.delete(key);
  });

  inFlightRequests.set(key, promise);
  return promise;
}

/**
 * Filters out buildings overlapping the excluded house rings (player's house + optional neighbors),
 * keeps the closest 400 buildings, and merges buildings sharing the same color & height
 * into single MultiPolygon geometries to minimize mobile GPU draw calls.
 */
export function buildMergedOsmBuildingGeoJson(
  buildings: OsmNearbyBuilding[],
  excludeRings: [number, number][][],
): MergedOsmBuildingGeoJson {
  const closedExcludes = excludeRings
    .filter((r) => Array.isArray(r) && r.length >= 3)
    .map((r) => ensureClosedRing(r));

  const kept: OsmNearbyBuilding[] = [];
  for (let i = 0; i < buildings.length; i++) {
    if (kept.length >= MAX_OSM_NEARBY_BUILDINGS) break;
    const b = buildings[i];
    let overlaps = false;
    for (let e = 0; e < closedExcludes.length; e++) {
      if (ringsOverlap(b.ring, closedExcludes[e])) {
        overlaps = true;
        break;
      }
    }
    if (!overlaps) kept.push(b);
  }

  const wallGroups = new Map<string, { color: string; height: number; polys: [number, number][][][] }>();
  const roofGroups = new Map<string, { color: string; base: number; height: number; polys: [number, number][][][] }>();

  for (let i = 0; i < kept.length; i++) {
    const b = kept[i];
    const h = Math.round(b.heightM * 10) / 10;
    const key = `${b.wallColor}|${h}`;

    let wg = wallGroups.get(key);
    if (!wg) {
      wg = { color: b.wallColor, height: h, polys: [] };
      wallGroups.set(key, wg);
    }
    wg.polys.push([b.ring]);

    let rg = roofGroups.get(key);
    if (!rg) {
      rg = { color: b.roofColor, base: h, height: Math.round((h + OSM_ROOF_CAP_HEIGHT_M) * 10) / 10, polys: [] };
      roofGroups.set(key, rg);
    }
    rg.polys.push([b.ring]);
  }

  const wallFeatures: OsmBuildingMultiPolygonFeature[] = [];
  wallGroups.forEach((wg) => {
    wallFeatures.push({
      type: 'Feature',
      properties: { color: wg.color, base: 0, height: wg.height },
      geometry: { type: 'MultiPolygon', coordinates: wg.polys },
    });
  });

  const roofFeatures: OsmBuildingMultiPolygonFeature[] = [];
  roofGroups.forEach((rg) => {
    roofFeatures.push({
      type: 'Feature',
      properties: { color: rg.color, base: rg.base, height: rg.height },
      geometry: { type: 'MultiPolygon', coordinates: rg.polys },
    });
  });

  return {
    walls: { type: 'FeatureCollection', features: wallFeatures },
    roofs: { type: 'FeatureCollection', features: roofFeatures },
    buildingCount: kept.length,
  };
}

export function buildCirclePolygon(
  lng: number,
  lat: number,
  radiusM: number,
  segments = 32,
): [number, number][] {
  const ring: [number, number][] = [];
  const dLat = radiusM / 111320;
  const cosLat = Math.max(0.01, Math.cos((lat * Math.PI) / 180));
  const dLng = radiusM / (111320 * cosLat);
  for (let i = 0; i < segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    ring.push([lng + Math.cos(theta) * dLng, lat + Math.sin(theta) * dLat]);
  }
  ring.push([ring[0][0], ring[0][1]]);
  return ring;
}
