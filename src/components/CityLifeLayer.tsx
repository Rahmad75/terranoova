import { useEffect, useRef } from 'react';
import type * as maplibregl from 'maplibre-gl';
import type { Country } from '../data/countries';
import { INDONESIAN_NPC_PHRASES } from '../data/cityLifeData';
import {
  createAllNpcSprites,
  createAllTreeSpriteData,
  createAllVehicleSprites,
  createRoadMarkingSpriteData,
  NPC_VARIANT_COUNT,
} from '../utils/citySprites';
import type { PlayerHouseScene } from '../utils/houseGeometry';

// Hard performance caps
const MAX_TREES = 55;
const MIN_TREE_SPACING_M = 20;
const MAX_NPCS = 10; // 8-12 lightweight visible NPCs
const MAX_VEHICLES = 10; // 8 cars + 2 motorcycles
const MAX_BUILDING_POLYS = 2500;
const MAX_ACTIVE_BUBBLES = 2;

// Real-world dimensions & zoom rules (strictly in geographic meters, never screen pixels)
const VEHICLE_LANE_OFFSET_MAJOR_M = 1.6;
const VEHICLE_LANE_OFFSET_CITY_M = 1.2;
const VEHICLE_LANE_OFFSET_MINOR_M = 0.3;
const VEHICLE_LANE_OFFSET_ALLEY_M = 0.1;
const NPC_LOGICAL_HEIGHT_PX = 46; // 92px canvas at pixelRatio: 2
const TREE_GRID_LAT_STEP = 26 / 110540; // ~26m deterministic world grid
const MAX_MARKING_INTERSECTIONS = 16;

// Zoom visibility thresholds
const MIN_TREE_ZOOM = 15;
const MIN_VEHICLE_ZOOM = 15.5;
const MIN_NPC_ZOOM = 15.8;
const MIN_MARKING_ZOOM = 16.2;
const SCAN_MIN_ZOOM = 14.8;

// MapLibre source & layer IDs
const MARKING_SOURCE_ID = 'terranoova-road-markings-source';
const MARKING_LAYER_ID = 'terranoova-road-markings-layer';
const VEHICLE_SOURCE_ID = 'terranoova-vehicles-source';
const VEHICLE_LAYER_ID = 'terranoova-vehicles-layer';
const TREE_SOURCE_ID = 'terranoova-trees-source';
const TREE_LAYER_ID = 'terranoova-trees-layer';
const NPC_SOURCE_ID = 'terranoova-npcs-source';
const NPC_LAYER_ID = 'terranoova-npcs-layer';

type LngLat = [number, number];

interface RoadMarkingEntity {
  lng: number;
  lat: number;
  bearingDeg: number;
  sprite: 'terranoova-zebra-cross' | 'terranoova-lane-arrow';
  scaleFactor: number;
}

interface RoadSegment {
  coords: LngLat[];
  cumDist: number[];
  totalDist: number;
  roadClass: string;
  isMajor: boolean;
  isIntersectionMajor: boolean;
  isSidewalkFriendly: boolean;
  roadHalfWidthM: number;
  midCoord: LngLat;
  onScreen: boolean;
  key: string;
}

interface BuildingFootprint {
  outer: number[][];
  holes: number[][][];
  minLng: number;
  maxLng: number;
  minLat: number;
  maxLat: number;
}

interface TreeEntity {
  id: string;
  lng: number;
  lat: number;
  isPalm: boolean;
  sizeFactor: number; // tiny deterministic variation 0.9..1.08
}

interface NpcEntity {
  roadIdx: number;
  dist: number;
  dir: 1 | -1;
  speed: number;
  sideOffsetM: number;
  variantIdx: number;
  walkPhase: number;
  lng: number;
  lat: number;
}

interface VehicleEntity {
  roadIdx: number;
  dist: number;
  dir: 1 | -1;
  baseSpeed: number;
  speed: number;
  isMoto: boolean;
  spriteId: string;
  alpha: number;
  fadeState: 'in' | 'active' | 'out';
  stuckTime: number;
  hasBearing: boolean;
  lng: number;
  lat: number;
  bearingDeg: number;
}

interface ActiveBubble {
  npcIndex: number;
  text: string;
  startedAt: number;
  expiresAt: number;
}

interface CityLifeLayerProps {
  map: maplibregl.Map | null;
  selectedCountry: Country | null;
  playerHouseScene?: PlayerHouseScene | null;
}

// ---------- Pure Math Helpers ----------

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function distMeters(a: LngLat, b: LngLat): number {
  const meanLatRad = ((a[1] + b[1]) * 0.5 * Math.PI) / 180;
  const dx = (b[0] - a[0]) * 111320 * Math.cos(meanLatRad);
  const dy = (b[1] - a[1]) * 110540;
  return Math.hypot(dx, dy);
}

function hashInt(a: number, b: number): number {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function hashCoord(lng: number, lat: number): number {
  return hashInt(lng * 10000, lat * 10000);
}

function getTreeLngStepForLat(lat: number): number {
  // Quantize to 1° latitude bands so panning slightly never shifts world longitude grid
  const bandLat = Math.round(lat);
  return 26 / (111320 * Math.max(0.25, Math.cos((bandLat * Math.PI) / 180)));
}

function getNpcIconScale(zoom: number): number {
  // Keeps chibi NPC height around 36-44px across city zoom (16..20)
  if (zoom <= 15.5) return 0.72;
  if (zoom <= 16.5) return 0.72 + ((zoom - 15.5) / 1.0) * 0.08;
  if (zoom <= 17.5) return 0.8 + ((zoom - 16.5) / 1.0) * 0.08;
  if (zoom <= 18.5) return 0.88 + ((zoom - 17.5) / 1.0) * 0.06;
  if (zoom <= 20.0) return 0.94 + ((zoom - 18.5) / 1.5) * 0.04;
  return 0.98;
}

function pointInRing(lng: number, lat: number, ring: number[][]): boolean {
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

function pointToSegmentDistMeters(pt: LngLat, a: LngLat, b: LngLat): number {
  const cosLat = Math.cos(((a[1] + b[1]) * 0.5 * Math.PI) / 180) || 1;
  const px = (pt[0] - a[0]) * 111320 * cosLat;
  const py = (pt[1] - a[1]) * 110540;
  const bx = (b[0] - a[0]) * 111320 * cosLat;
  const by = (b[1] - a[1]) * 110540;
  const lenSq = bx * bx + by * by;
  const t = lenSq > 0 ? clamp((px * bx + py * by) / lenSq, 0, 1) : 0;
  return Math.hypot(px - bx * t, py - by * t);
}

function buildFootprint(rings: number[][][]): BuildingFootprint | null {
  if (!rings || rings.length === 0 || rings[0].length < 3) return null;
  const outer = rings[0];
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (let i = 0; i < outer.length; i++) {
    const x = outer[i][0];
    const y = outer[i][1];
    if (x < minLng) minLng = x;
    if (x > maxLng) maxLng = x;
    if (y < minLat) minLat = y;
    if (y > maxLat) maxLat = y;
  }
  return {
    outer,
    holes: rings.slice(1).filter((h) => h && h.length >= 3),
    minLng,
    maxLng,
    minLat,
    maxLat,
  };
}

function getHouseExclusionFootprints(scene: PlayerHouseScene | null): {
  lot: BuildingFootprint | null;
  model: BuildingFootprint | null;
  path: BuildingFootprint | null;
} {
  if (!scene) return { lot: null, model: null, path: null };
  return {
    lot: buildFootprint([scene.lotRing]),
    model: buildFootprint([scene.modelFootprintRing]),
    path: scene.pathRing ? buildFootprint([scene.pathRing]) : null,
  };
}

function isPointInsideBuilding(
  lng: number,
  lat: number,
  buildings: BuildingFootprint[],
  marginM = 0,
): boolean {
  const degLat = marginM / 110540;
  const degLng = marginM / (111320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    if (
      lng < b.minLng - degLng ||
      lng > b.maxLng + degLng ||
      lat < b.minLat - degLat ||
      lat > b.maxLat + degLat
    ) {
      continue;
    }

    if (pointInRing(lng, lat, b.outer)) {
      let inHole = false;
      for (let h = 0; h < b.holes.length; h++) {
        if (pointInRing(lng, lat, b.holes[h])) {
          inHole = true;
          break;
        }
      }
      if (!inHole) return true;
    }

    if (marginM > 0) {
      const pt: LngLat = [lng, lat];
      for (let k = 0; k < b.outer.length - 1; k++) {
        if (
          pointToSegmentDistMeters(
            pt,
            [b.outer[k][0], b.outer[k][1]],
            [b.outer[k + 1][0], b.outer[k + 1][1]],
          ) < marginM
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

function isPointOnAnyRoad(lng: number, lat: number, roads: RoadSegment[], padM = 0): boolean {
  const pt: LngLat = [lng, lat];
  for (let r = 0; r < roads.length; r++) {
    const seg = roads[r];
    const clearDist = seg.roadHalfWidthM + padM;
    for (let i = 0; i < seg.coords.length - 1; i++) {
      if (pointToSegmentDistMeters(pt, seg.coords[i], seg.coords[i + 1]) < clearDist) {
        return true;
      }
    }
  }
  return false;
}

function getRoadHalfWidthMeters(cls: string): number {
  switch (cls) {
    case 'motorway':
    case 'trunk':
      return 6.4;
    case 'primary':
      return 5.9;
    case 'secondary':
      return 5.6;
    case 'tertiary':
      return 4.4;
    case 'residential':
      return 4.0;
    case 'minor':
    case 'unclassified':
      return 2.6;
    case 'service':
    case 'living_street':
      return 2.0;
    case 'pedestrian':
    case 'footway':
    case 'path':
      return 1.2;
    default:
      return 2.5;
  }
}

function getVehicleLaneOffsetMeters(seg?: RoadSegment | null): number {
  if (!seg) return -VEHICLE_LANE_OFFSET_CITY_M;
  const cls = seg.roadClass;
  if (cls === 'motorway' || cls === 'trunk' || cls === 'primary' || cls === 'secondary') {
    return -VEHICLE_LANE_OFFSET_MAJOR_M;
  }
  if (cls === 'tertiary' || cls === 'residential') {
    return -VEHICLE_LANE_OFFSET_CITY_M;
  }
  if (cls === 'minor' || cls === 'unclassified') {
    return -VEHICLE_LANE_OFFSET_MINOR_M;
  }
  // Narrow alleys / service streets stay almost dead-center on the asphalt
  return -VEHICLE_LANE_OFFSET_ALLEY_M;
}

function sampleSegmentAtDist(
  seg: RoadSegment,
  dist: number,
  sideOffsetMeters: number,
  dir: 1 | -1,
): { lng: number; lat: number; nextLng: number; nextLat: number } {
  const clamped = clamp(dist, 0, seg.totalDist);
  let i = 0;
  while (i < seg.cumDist.length - 2 && seg.cumDist[i + 1] < clamped) {
    i++;
  }
  const d0 = seg.cumDist[i];
  const d1 = seg.cumDist[i + 1];
  const t = d1 > d0 ? (clamped - d0) / (d1 - d0) : 0;

  const p0 = seg.coords[i];
  const p1 = seg.coords[i + 1];
  const baseLng = p0[0] + (p1[0] - p0[0]) * t;
  const baseLat = p0[1] + (p1[1] - p0[1]) * t;

  const cosLat = Math.cos((baseLat * Math.PI) / 180) || 1;
  const vx = (p1[0] - p0[0]) * 111320 * cosLat * dir;
  const vy = (p1[1] - p0[1]) * 110540 * dir;
  const vLen = Math.hypot(vx, vy) || 1;
  const ux = vx / vLen;
  const uy = vy / vLen;

  // Right-hand perpendicular vector relative to travel heading
  const rx = uy;
  const ry = -ux;

  const lng = baseLng + (rx * sideOffsetMeters) / (111320 * cosLat);
  const lat = baseLat + (ry * sideOffsetMeters) / 110540;
  const nextLng = lng + (ux * 5) / (111320 * cosLat);
  const nextLat = lat + (uy * 5) / 110540;

  return { lng, lat, nextLng, nextLat };
}

function segmentIntersectsBuildings(
  seg: RoadSegment,
  sideOffsetM: number,
  dir: 1 | -1,
  buildings: BuildingFootprint[],
  marginM: number,
): boolean {
  const steps = Math.min(18, Math.max(3, Math.ceil(seg.totalDist / 12)));
  for (let s = 0; s <= steps; s++) {
    const d = (seg.totalDist * s) / steps;
    const p = sampleSegmentAtDist(seg, d, sideOffsetM, dir);
    if (isPointInsideBuilding(p.lng, p.lat, buildings, marginM)) {
      return true;
    }
  }
  return false;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const tokens = text.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const token of tokens) {
    const candidate = current ? `${current} ${token}` : token;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = token;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function pickSpreadRoadIndices(
  roads: RoadSegment[],
  candidates: number[],
  count: number,
  bounds: maplibregl.LngLatBounds,
  gridCols = 4,
  gridRows = 3,
): number[] {
  if (candidates.length === 0) return [];

  const west = bounds.getWest();
  const east = bounds.getEast();
  const south = bounds.getSouth();
  const north = bounds.getNorth();
  const spanLng = Math.max(1e-6, east - west);
  const spanLat = Math.max(1e-6, north - south);

  const visible = candidates.filter((idx) => roads[idx]?.onScreen);
  const pool = visible.length > 0 ? visible : candidates;

  const cells: number[][] = Array.from({ length: gridCols * gridRows }, () => []);
  for (const idx of pool) {
    const [lng, lat] = roads[idx].midCoord;
    const c = clamp(Math.floor(((lng - west) / spanLng) * gridCols), 0, gridCols - 1);
    const r = clamp(Math.floor(((lat - south) / spanLat) * gridRows), 0, gridRows - 1);
    cells[r * gridCols + c].push(idx);
  }

  const picked: number[] = [];
  const used = new Set<number>();

  const cellOrder = cells
    .map((list, cellIdx) => ({ list, cellIdx }))
    .filter((entry) => entry.list.length > 0);
  for (const entry of cellOrder) {
    entry.list.sort((a, b) => roads[b].totalDist - roads[a].totalDist);
  }

  let pass = 0;
  while (picked.length < count && pass < 8) {
    let addedInPass = false;
    for (const entry of cellOrder) {
      if (picked.length >= count) break;
      if (pass < entry.list.length) {
        const pick = entry.list[pass];
        if (!used.has(pick)) {
          picked.push(pick);
          used.add(pick);
          addedInPass = true;
        }
      }
    }
    if (!addedInPass) break;
    pass++;
  }

  let cursor = 0;
  while (picked.length < count && pool.length > 0 && cursor < pool.length * 2) {
    picked.push(pool[cursor % pool.length]);
    cursor++;
  }

  return picked;
}

function findBeforeBuildingLayerId(map: maplibregl.Map): string | undefined {
  const layers = map.getStyle().layers ?? [];
  const osm3d = layers.find(
    (l) =>
      l.type === 'fill-extrusion' &&
      !l.id.startsWith('terranoova-player-house-') &&
      (('source-layer' in l && String(l['source-layer'] || '') === 'building') ||
        l.id.startsWith('terranoova-buildings-')),
  );
  if (osm3d) return osm3d.id;

  const houseExt = layers.find((l) => l.id === 'terranoova-player-house-extrusion');
  if (houseExt) return houseExt.id;

  const roadLabel = layers.find(
    (l) =>
      l.type === 'symbol' &&
      (('source-layer' in l && String(l['source-layer'] || '') === 'transportation_name') ||
        l.id.toLowerCase().includes('road_label') ||
        l.id.toLowerCase().includes('road-label')),
  );
  return roadLabel?.id;
}

function findPastelStackInfo(map: maplibregl.Map): {
  active: boolean;
  topPastelIdx: number;
  bottomPastelId: string | undefined;
  abovePastelBeforeId: string | undefined;
} {
  const layers = map.getStyle().layers ?? [];
  const wallIdx = layers.findIndex((l) => l.id === 'terranoova-osm-nearby-walls');
  const roofIdx = layers.findIndex((l) => l.id === 'terranoova-osm-nearby-roofs');
  const topPastelIdx = Math.max(wallIdx, roofIdx);
  if (topPastelIdx === -1) {
    return {
      active: false,
      topPastelIdx: -1,
      bottomPastelId: undefined,
      abovePastelBeforeId: undefined,
    };
  }

  const topPastelId = layers[topPastelIdx].id;
  try {
    if (map.getLayoutProperty(topPastelId, 'visibility') === 'none') {
      return {
        active: false,
        topPastelIdx: -1,
        bottomPastelId: undefined,
        abovePastelBeforeId: undefined,
      };
    }
  } catch {
    // assume visible during style transitions
  }

  const bottomPastelIdx =
    wallIdx !== -1 && roofIdx !== -1 ? Math.min(wallIdx, roofIdx) : topPastelIdx;
  const bottomPastelId = layers[bottomPastelIdx].id;

  let abovePastelBeforeId: string | undefined;
  for (let i = topPastelIdx + 1; i < layers.length; i++) {
    const id = layers[i].id;
    if (id === TREE_LAYER_ID || id === NPC_LAYER_ID) continue;
    abovePastelBeforeId = id;
    break;
  }

  return { active: true, topPastelIdx, bottomPastelId, abovePastelBeforeId };
}

export function CityLifeLayer({
  map,
  selectedCountry,
  playerHouseScene = null,
}: CityLifeLayerProps) {
  const bubbleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const countryRef = useRef<Country | null>(selectedCountry);
  countryRef.current = selectedCountry;
  const houseSceneRef = useRef<PlayerHouseScene | null>(playerHouseScene);
  houseSceneRef.current = playerHouseScene;
  const onHouseSceneUpdatedRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    onHouseSceneUpdatedRef.current?.();
  }, [playerHouseScene]);

  useEffect(() => {
    const bubbleCanvas = bubbleCanvasRef.current;
    if (!map || !bubbleCanvas) return;

    const bubbleCtx = bubbleCanvas.getContext('2d');
    if (!bubbleCtx) return;

    let roads: RoadSegment[] = [];
    let majorRoadIndices: number[] = [];
    let walkRoadIndices: number[] = [];
    let osmBuildings: BuildingFootprint[] = [];
    let buildings: BuildingFootprint[] = []; // osmBuildings + player house lot (for NPCs & vehicles)
    let houseModelFootprint: BuildingFootprint | null = null;
    let housePathFootprint: BuildingFootprint | null = null;

    // Persistent deterministic tree map keyed by world grid/station ID (never reshuffled on pan!)
    const persistentTrees = new Map<string, TreeEntity>();
    let visibleTrees: TreeEntity[] = [];
    let lastTreeSignature = '';

    let npcs: NpcEntity[] = [];
    let vehicles: VehicleEntity[] = [];
    let roadMarkings: RoadMarkingEntity[] = [];
    let lastMarkingSignature = '';
    let activeBubbles: ActiveBubble[] = [];
    let nextBubbleSpawnAt = performance.now() + 1800;
    let phraseCursor = 0;

    let scanTimer: number | null = null;
    let rafId: number | null = null;
    let lastTime = performance.now();
    let isDisposed = false;
    let lastCanvasW = 0;
    let lastCanvasH = 0;
    let lastScanCenterKey = '';
    let lastRawBuildingFeatCount = 0;

    const rebuildCombinedBuildings = () => {
      const ex = getHouseExclusionFootprints(houseSceneRef.current);
      houseModelFootprint = ex.model;
      housePathFootprint = ex.path;
      buildings = ex.lot ? [...osmBuildings, ex.lot] : [...osmBuildings];
    };

    const isBlockedForTree = (lng: number, lat: number): boolean => {
      // Strictly never inside any OSM building roof/wall (2.0m buffer)
      if (isPointInsideBuilding(lng, lat, osmBuildings, 2.0)) return true;
      // Strictly never on the player house model or walls (2.2m buffer)
      if (houseModelFootprint && isPointInsideBuilding(lng, lat, [houseModelFootprint], 2.2)) {
        return true;
      }
      // Keep front walkway & stepping stones clear (1.1m buffer)
      if (housePathFootprint && isPointInsideBuilding(lng, lat, [housePathFootprint], 1.1)) {
        return true;
      }
      return false;
    };

    const resizeBubbleCanvas = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = bubbleCanvas.clientWidth || window.innerWidth;
      const h = bubbleCanvas.clientHeight || window.innerHeight;
      lastCanvasW = w;
      lastCanvasH = h;
      bubbleCanvas.width = Math.round(w * dpr);
      bubbleCanvas.height = Math.round(h * dpr);
      bubbleCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const ensureSpritesAndLayers = () => {
      if (isDisposed || !map.isStyleLoaded()) return;

      // Register crisp 2D top-down vehicle sprites
      for (const s of createAllVehicleSprites()) {
        if (!map.hasImage(s.id)) {
          try {
            map.addImage(s.id, { width: s.width, height: s.height, data: s.data }, { pixelRatio: 1 });
          } catch {
            // ignore duplicate race
          }
        }
      }

      // Register crisp high-DPI tree sprites (pixelRatio: 2)
      for (const s of createAllTreeSpriteData()) {
        if (!map.hasImage(s.id)) {
          try {
            map.addImage(s.id, { width: s.width, height: s.height, data: s.data }, { pixelRatio: 2 });
          } catch {
            // ignore duplicate race
          }
        }
      }

      // Register crisp high-DPI chibi NPC sprites (pixelRatio: 2)
      for (const s of createAllNpcSprites()) {
        if (!map.hasImage(s.id)) {
          try {
            map.addImage(s.id, { width: s.width, height: s.height, data: s.data }, { pixelRatio: 2 });
          } catch {
            // ignore duplicate race
          }
        }
      }

      // Register subtle road marking sprites (zebra crosswalk & lane arrow, pixelRatio: 2)
      for (const s of createRoadMarkingSpriteData()) {
        if (!map.hasImage(s.id)) {
          try {
            map.addImage(s.id, { width: s.width, height: s.height, data: s.data }, { pixelRatio: 2 });
          } catch {
            // ignore duplicate race
          }
        }
      }

      const emptyFc = { type: 'FeatureCollection' as const, features: [] };

      if (!map.getSource(MARKING_SOURCE_ID)) {
        try {
          map.addSource(MARKING_SOURCE_ID, { type: 'geojson', data: emptyFc });
        } catch {
          return;
        }
      }
      if (!map.getSource(VEHICLE_SOURCE_ID)) {
        try {
          map.addSource(VEHICLE_SOURCE_ID, { type: 'geojson', data: emptyFc });
        } catch {
          return;
        }
      }
      if (!map.getSource(TREE_SOURCE_ID)) {
        try {
          map.addSource(TREE_SOURCE_ID, { type: 'geojson', data: emptyFc });
        } catch {
          return;
        }
      }
      if (!map.getSource(NPC_SOURCE_ID)) {
        try {
          map.addSource(NPC_SOURCE_ID, { type: 'geojson', data: emptyFc });
        } catch {
          return;
        }
      }

      const layers = map.getStyle().layers ?? [];
      const beforeBuildingId = findBeforeBuildingLayerId(map);
      const pastelInfo = findPastelStackInfo(map);
      const beforeLifeId = pastelInfo.active ? pastelInfo.abovePastelBeforeId : beforeBuildingId;

      // 0. Subtle zebra crosswalks & directional arrows at major intersections (above asphalt, below vehicles)
      if (!map.getLayer(MARKING_LAYER_ID)) {
        const centerlineIdx = layers.findIndex((l) => l.id === 'terranoova-road-centerline');
        const beforeMarkingId =
          centerlineIdx !== -1 && centerlineIdx + 1 < layers.length
            ? layers[centerlineIdx + 1].id
            : beforeBuildingId;
        try {
          map.addLayer(
            {
              id: MARKING_LAYER_ID,
              type: 'symbol',
              source: MARKING_SOURCE_ID,
              minzoom: MIN_MARKING_ZOOM - 0.2,
              layout: {
                'icon-image': ['get', 'sprite'],
                'icon-rotate': ['get', 'bearing'],
                'icon-rotation-alignment': 'map',
                'icon-pitch-alignment': 'map',
                'icon-anchor': 'center',
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
                'icon-size': [
                  'interpolate',
                  ['exponential', 2],
                  ['zoom'],
                  16, ['*', ['get', 'scaleFactor'], 0.24],
                  18, ['*', ['get', 'scaleFactor'], 0.62],
                  20, ['*', ['get', 'scaleFactor'], 1.28],
                ],
              },
              paint: {
                'icon-opacity': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  MIN_MARKING_ZOOM - 0.2, 0,
                  MIN_MARKING_ZOOM + 0.3, 0.88,
                ],
              },
            },
            beforeMarkingId,
          );
        } catch {
          // ignore if style mid-reload
        }
      }

      // 1. Vehicles strictly above asphalt roads & markings, below street labels / 3D buildings
      if (!map.getLayer(VEHICLE_LAYER_ID)) {
        const centerlineIdx = layers.findIndex((l) => l.id === 'terranoova-road-centerline');
        const beforeVehicleId =
          centerlineIdx !== -1 && centerlineIdx + 1 < layers.length
            ? layers[centerlineIdx + 1].id
            : beforeBuildingId;

        try {
          map.addLayer(
            {
              id: VEHICLE_LAYER_ID,
              type: 'symbol',
              source: VEHICLE_SOURCE_ID,
              minzoom: 15.3,
              layout: {
                'icon-image': ['get', 'sprite'],
                'icon-rotate': ['get', 'bearing'],
                'icon-rotation-alignment': 'map',
                'icon-pitch-alignment': 'map',
                'icon-anchor': 'center',
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
                'icon-size': [
                  'interpolate',
                  ['exponential', 2],
                  ['zoom'],
                  14, 0.027,
                  16, 0.073,
                  18, 0.182,
                  20, 0.400,
                ],
              },
              paint: {
                'icon-opacity': ['get', 'opacity'],
              },
            },
            beforeVehicleId,
          );
        } catch {
          // ignore if style mid-reload
        }
      }

      // 2. Trees strictly BELOW 3D buildings (so buildings cover trees behind them!)
      // Anchored at bottom, always upright facing camera, NO sway, gentle zoom-interpolated size.
      if (!map.getLayer(TREE_LAYER_ID)) {
        try {
          map.addLayer(
            {
              id: TREE_LAYER_ID,
              type: 'symbol',
              source: TREE_SOURCE_ID,
              minzoom: MIN_TREE_ZOOM - 0.1,
              layout: {
                'icon-image': ['get', 'sprite'],
                'icon-anchor': 'bottom',
                'icon-pitch-alignment': 'viewport',
                'icon-rotation-alignment': 'viewport',
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
                'icon-size': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  14.5, ['*', ['get', 'sizeFactor'], 0.36],
                  16.0, ['*', ['get', 'sizeFactor'], 0.52],
                  17.5, ['*', ['get', 'sizeFactor'], 0.68],
                  19.0, ['*', ['get', 'sizeFactor'], 0.80],
                  20.0, ['*', ['get', 'sizeFactor'], 0.88],
                ],
              },
              paint: {
                'icon-opacity': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  MIN_TREE_ZOOM - 0.1, 0,
                  MIN_TREE_ZOOM + 0.3, 1,
                ],
              },
            },
            beforeLifeId,
          );
        } catch {
          // ignore if style mid-reload
        }
      }

      // 3. Chibi NPCs strictly BELOW 3D buildings & ABOVE ground/roads/trees
      // Height ~36-44px at city zoom, anchored at bottom so feet & shadow sit firmly on sidewalk!
      if (!map.getLayer(NPC_LAYER_ID)) {
        try {
          map.addLayer(
            {
              id: NPC_LAYER_ID,
              type: 'symbol',
              source: NPC_SOURCE_ID,
              minzoom: MIN_NPC_ZOOM - 0.2,
              layout: {
                'icon-image': ['get', 'sprite'],
                'icon-anchor': 'bottom',
                'icon-pitch-alignment': 'viewport',
                'icon-rotation-alignment': 'viewport',
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
                'icon-size': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  15.5, 0.72,
                  16.5, 0.80,
                  17.5, 0.88,
                  18.5, 0.94,
                  20.0, 0.98,
                ],
              },
              paint: {
                'icon-opacity': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  MIN_NPC_ZOOM - 0.2, 0,
                  MIN_NPC_ZOOM + 0.2, 1,
                ],
              },
            },
            beforeLifeId,
          );
        } catch {
          // ignore if style mid-reload
        }
      }

      // Enforce clean painter's order ONLY when a layer is actually out of order.
      // Calling map.moveLayer unconditionally every frame sets MapLibre's _layerOrderChanged
      // flag and resets symbol PauseablePlacement every frame, hiding trees & NPCs!
      try {
        const curLayers = map.getStyle().layers ?? [];
        const indexOfLayer = (id: string) => curLayers.findIndex((l) => l.id === id);

        const groundBeforeId = pastelInfo.active ? pastelInfo.bottomPastelId : beforeBuildingId;
        if (groundBeforeId) {
          const groundBeforeIdx = indexOfLayer(groundBeforeId);
          if (groundBeforeIdx !== -1) {
            const markingIdx = indexOfLayer(MARKING_LAYER_ID);
            if (markingIdx !== -1 && markingIdx > groundBeforeIdx) {
              map.moveLayer(MARKING_LAYER_ID, groundBeforeId);
            }
            const vehicleIdx = indexOfLayer(VEHICLE_LAYER_ID);
            if (vehicleIdx !== -1 && vehicleIdx > groundBeforeIdx) {
              map.moveLayer(VEHICLE_LAYER_ID, groundBeforeId);
            }
          }
        }

        if (pastelInfo.active) {
          const refreshed = map.getStyle().layers ?? [];
          const wallIdx = refreshed.findIndex((l) => l.id === 'terranoova-osm-nearby-walls');
          const roofIdx = refreshed.findIndex((l) => l.id === 'terranoova-osm-nearby-roofs');
          const topPastelIdx = Math.max(wallIdx, roofIdx);

          const treeIdx = refreshed.findIndex((l) => l.id === TREE_LAYER_ID);
          if (treeIdx !== -1 && treeIdx < topPastelIdx) {
            if (pastelInfo.abovePastelBeforeId) {
              map.moveLayer(TREE_LAYER_ID, pastelInfo.abovePastelBeforeId);
            } else {
              map.moveLayer(TREE_LAYER_ID);
            }
          }
          const npcIdx = refreshed.findIndex((l) => l.id === NPC_LAYER_ID);
          if (npcIdx !== -1 && npcIdx < topPastelIdx) {
            if (pastelInfo.abovePastelBeforeId) {
              map.moveLayer(NPC_LAYER_ID, pastelInfo.abovePastelBeforeId);
            } else {
              map.moveLayer(NPC_LAYER_ID);
            }
          }
        } else if (beforeBuildingId) {
          const refreshed = map.getStyle().layers ?? [];
          const bIdx = refreshed.findIndex((l) => l.id === beforeBuildingId);
          if (bIdx !== -1) {
            const treeIdx = refreshed.findIndex((l) => l.id === TREE_LAYER_ID);
            if (treeIdx !== -1 && treeIdx > bIdx) {
              map.moveLayer(TREE_LAYER_ID, beforeBuildingId);
            }
            const npcIdx = refreshed.findIndex((l) => l.id === NPC_LAYER_ID);
            if (npcIdx !== -1 && npcIdx > bIdx) {
              map.moveLayer(NPC_LAYER_ID, beforeBuildingId);
            }
          }
        }
      } catch {
        // ignore if style mid-reload
      }
    };

    const syncMarkingsGeoJSON = (force = false) => {
      const source = map.getSource(MARKING_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (!source) return;
      const sig = `${roadMarkings.length}:${roadMarkings
        .slice(0, 8)
        .map((m) => `${m.lng.toFixed(5)},${m.lat.toFixed(5)}`)
        .join('|')}`;
      if (!force && sig === lastMarkingSignature) return;
      lastMarkingSignature = sig;
      source.setData({
        type: 'FeatureCollection',
        features: roadMarkings.map((m) => ({
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [m.lng, m.lat] },
          properties: {
            sprite: m.sprite,
            bearing: m.bearingDeg,
            scaleFactor: m.scaleFactor,
          },
        })),
      });
    };

    const syncTreesGeoJSON = (force = false) => {
      const source = map.getSource(TREE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (!source) return;

      const sig = visibleTrees.map((t) => t.id).join('|');
      if (!force && sig === lastTreeSignature) return;
      lastTreeSignature = sig;

      source.setData({
        type: 'FeatureCollection',
        features: visibleTrees.map((t) => ({
          type: 'Feature' as const,
          geometry: {
            type: 'Point' as const,
            coordinates: [t.lng, t.lat],
          },
          properties: {
            sprite: t.isPalm ? 'terranoova-tree-palm' : 'terranoova-tree-broadleaf',
            sizeFactor: t.sizeFactor,
          },
        })),
      });
    };

    const syncNpcsGeoJSON = (zoom: number) => {
      const source = map.getSource(NPC_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (!source) return;

      if (zoom < MIN_NPC_ZOOM - 0.2 || npcs.length === 0) {
        source.setData({ type: 'FeatureCollection', features: [] });
        return;
      }

      source.setData({
        type: 'FeatureCollection',
        features: npcs.map((n) => {
          const frame = Math.sin(n.walkPhase) >= 0 ? 'a' : 'b';
          return {
            type: 'Feature' as const,
            geometry: {
              type: 'Point' as const,
              coordinates: [n.lng, n.lat],
            },
            properties: {
              sprite: `terranoova-npc-${n.variantIdx}-${frame}`,
            },
          };
        }),
      });
    };

    const syncVehiclesGeoJSON = (zoom: number) => {
      const source = map.getSource(VEHICLE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (!source) return;

      const vehicleAlpha = smoothstep(MIN_VEHICLE_ZOOM - 0.15, MIN_VEHICLE_ZOOM + 0.2, zoom);
      if (vehicleAlpha <= 0.01 || vehicles.length === 0) {
        source.setData({ type: 'FeatureCollection', features: [] });
        return;
      }

      const features = [];
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        const opacity = vehicleAlpha * v.alpha;
        if (opacity <= 0.01) continue;
        features.push({
          type: 'Feature' as const,
          geometry: {
            type: 'Point' as const,
            coordinates: [v.lng, v.lat],
          },
          properties: {
            sprite: v.spriteId,
            bearing: v.bearingDeg,
            opacity,
          },
        });
      }

      source.setData({
        type: 'FeatureCollection',
        features,
      });
    };

    const buildRoadSegments = (roadFeats: maplibregl.MapGeoJSONFeature[]) => {
      const nextRoads: RoadSegment[] = [];
      const nextMajor: number[] = [];
      const nextWalk: number[] = [];
      const seenKeys = new Set<string>();
      const bounds = map.getBounds();

      const majorClasses = new Set([
        'motorway',
        'trunk',
        'primary',
        'secondary',
        'tertiary',
        'residential',
      ]);
      const sidewalkClasses = new Set([
        'primary',
        'secondary',
        'tertiary',
        'residential',
        'minor',
        'unclassified',
        'living_street',
        'service',
        'pedestrian',
        'footway',
        'path',
      ]);
      const ignoredClasses = new Set([
        'rail',
        'transit',
        'ferry',
        'pier',
        'aerialway',
        'minor_construction',
        'construction',
      ]);

      const intersectionMajorClasses = new Set([
        'motorway',
        'trunk',
        'primary',
        'secondary',
        'tertiary',
      ]);

      for (let i = 0; i < roadFeats.length; i++) {
        const feat = roadFeats[i];
        const props = (feat.properties || {}) as Record<string, unknown>;
        if (props.brunnel === 'tunnel') continue;
        const cls = String(props.class || '');
        if (ignoredClasses.has(cls)) continue;

        const isMajor = majorClasses.has(cls);
        const isIntersectionMajor = intersectionMajorClasses.has(cls);
        const isSidewalkFriendly = sidewalkClasses.has(cls);
        if (!isMajor && !isSidewalkFriendly) continue;

        const lines: number[][][] =
          feat.geometry?.type === 'LineString'
            ? [feat.geometry.coordinates]
            : feat.geometry?.type === 'MultiLineString'
              ? feat.geometry.coordinates
              : [];

        for (const rawCoords of lines) {
          if (!rawCoords || rawCoords.length < 2) continue;
          const coords: LngLat[] = [];
          const cumDist: number[] = [0];
          let totalDist = 0;

          for (let j = 0; j < rawCoords.length; j++) {
            const pt: LngLat = [rawCoords[j][0], rawCoords[j][1]];
            if (j === 0) {
              coords.push(pt);
              continue;
            }
            const step = distMeters(coords[coords.length - 1], pt);
            if (step < 1.5) continue;
            totalDist += step;
            coords.push(pt);
            cumDist.push(totalDist);
          }

          if (coords.length < 2 || totalDist < 20) continue;

          const first = coords[0];
          const last = coords[coords.length - 1];
          const key = `${first[0].toFixed(5)},${first[1].toFixed(5)}-${last[0].toFixed(5)},${last[1].toFixed(5)}`;
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);

          const midPt = coords[Math.floor(coords.length / 2)];
          const onScreen = coords.some((c) => bounds.contains(c));
          const segIdx = nextRoads.length;

          nextRoads.push({
            coords,
            cumDist,
            totalDist,
            roadClass: cls,
            isMajor,
            isIntersectionMajor,
            isSidewalkFriendly,
            roadHalfWidthM: getRoadHalfWidthMeters(cls),
            midCoord: midPt,
            onScreen,
            key,
          });

          if (isMajor) nextMajor.push(segIdx);
          if (isSidewalkFriendly) nextWalk.push(segIdx);
        }
      }

      roads = nextRoads;
      majorRoadIndices = nextMajor;
      walkRoadIndices = nextWalk;

      // Detect major road intersections (35°-145° crossings) for subtle zebra crosswalks & lane arrows
      const nextMarkings: RoadMarkingEntity[] = [];
      const junctionCenters: LngLat[] = [];
      const endpoints: { segIdx: number; atEnd: boolean; coord: LngLat; headingDeg: number }[] = [];

      const computeSegHeading = (a: LngLat, b: LngLat): number => {
        const dLng = (b[0] - a[0]) * Math.cos(((a[1] + b[1]) * 0.5 * Math.PI) / 180);
        const dLat = b[1] - a[1];
        return ((Math.atan2(dLng, dLat) * 180) / Math.PI + 360) % 360;
      };

      for (let idx = 0; idx < nextRoads.length; idx++) {
        const seg = nextRoads[idx];
        if (!seg.isIntersectionMajor || !seg.onScreen || seg.totalDist < 28) continue;
        const c = seg.coords;
        endpoints.push({
          segIdx: idx,
          atEnd: false,
          coord: c[0],
          headingDeg: computeSegHeading(c[0], c[1]),
        });
        endpoints.push({
          segIdx: idx,
          atEnd: true,
          coord: c[c.length - 1],
          headingDeg: computeSegHeading(c[c.length - 1], c[c.length - 2]),
        });
      }

      for (let i = 0; i < endpoints.length && junctionCenters.length < MAX_MARKING_INTERSECTIONS; i++) {
        const epA = endpoints[i];
        const segA = nextRoads[epA.segIdx];
        let matched = false;
        for (let j = i + 1; j < endpoints.length; j++) {
          const epB = endpoints[j];
          if (epB.segIdx === epA.segIdx) continue;
          if (distMeters(epA.coord, epB.coord) > 7.5) continue;
          // Angle between outgoing directions must indicate a real junction (35°..145°)
          const diff = Math.abs((((epB.headingDeg - epA.headingDeg) + 540) % 360) - 180);
          if (diff < 35 || diff > 145) continue;
          matched = true;
          break;
        }
        if (!matched) continue;

        const tooClose = junctionCenters.some((jc) => distMeters(jc, epA.coord) < 32);
        if (tooClose) continue;
        junctionCenters.push(epA.coord);

        const isWide =
          segA.roadClass === 'motorway' ||
          segA.roadClass === 'trunk' ||
          segA.roadClass === 'primary' ||
          segA.roadClass === 'secondary';
        const zebraScale = isWide ? 1.05 : 0.78;
        const zebraDist = epA.atEnd ? Math.max(4, segA.totalDist - 8) : Math.min(8, segA.totalDist * 0.35);
        const dirIntoRoad: 1 | -1 = epA.atEnd ? -1 : 1;
        const zPos = sampleSegmentAtDist(segA, zebraDist, 0, dirIntoRoad);
        const zBearing = computeSegHeading([zPos.lng, zPos.lat], [zPos.nextLng, zPos.nextLat]);

        nextMarkings.push({
          lng: zPos.lng,
          lat: zPos.lat,
          bearingDeg: zBearing,
          sprite: 'terranoova-zebra-cross',
          scaleFactor: zebraScale,
        });

        // One simple directional arrow in the left lane approaching the crosswalk
        if (segA.totalDist >= 42) {
          const arrowDist = epA.atEnd
            ? Math.max(6, segA.totalDist - 20)
            : Math.min(20, segA.totalDist * 0.45);
          const travelDir: 1 | -1 = epA.atEnd ? 1 : -1;
          const aPos = sampleSegmentAtDist(
            segA,
            arrowDist,
            getVehicleLaneOffsetMeters(segA),
            travelDir,
          );
          const aBearing = computeSegHeading([aPos.lng, aPos.lat], [aPos.nextLng, aPos.nextLat]);
          nextMarkings.push({
            lng: aPos.lng,
            lat: aPos.lat,
            bearingDeg: aBearing,
            sprite: 'terranoova-lane-arrow',
            scaleFactor: isWide ? 0.62 : 0.5,
          });
        }
      }

      roadMarkings = nextMarkings;
    };

    const pickConnectedRoad = (
      currentIdx: number,
      endCoord: LngLat,
      pool: number[],
      sideOffsetM: number,
      checkBuildings: boolean,
      marginM: number,
      maxSnapM = 16,
    ): { roadIdx: number; dir: 1 | -1 } | null => {
      const options: { roadIdx: number; dir: 1 | -1 }[] = [];
      for (let i = 0; i < pool.length; i++) {
        const idx = pool[i];
        if (idx === currentIdx) continue;
        const seg = roads[idx];
        if (!seg) continue;

        const dStart = distMeters(endCoord, seg.coords[0]);
        if (dStart < maxSnapM) {
          const pCheck = sampleSegmentAtDist(seg, Math.min(4, seg.totalDist * 0.25), sideOffsetM, 1);
          if (!checkBuildings || !isPointInsideBuilding(pCheck.lng, pCheck.lat, buildings, marginM)) {
            options.push({ roadIdx: idx, dir: 1 });
          }
          continue;
        }
        const dEnd = distMeters(endCoord, seg.coords[seg.coords.length - 1]);
        if (dEnd < maxSnapM) {
          const pCheck = sampleSegmentAtDist(
            seg,
            Math.max(0, seg.totalDist - Math.min(4, seg.totalDist * 0.25)),
            sideOffsetM,
            -1,
          );
          if (!checkBuildings || !isPointInsideBuilding(pCheck.lng, pCheck.lat, buildings, marginM)) {
            options.push({ roadIdx: idx, dir: -1 });
          }
        }
      }
      if (options.length === 0) return null;
      return options[Math.floor(Math.random() * options.length)];
    };

    const spawnEntities = () => {
      const bounds = map.getBounds();

      const cleanVehicleRoads = majorRoadIndices.filter((idx) => {
        const seg = roads[idx];
        return seg && !segmentIntersectsBuildings(seg, getVehicleLaneOffsetMeters(seg), 1, buildings, 0.4);
      });
      const vehiclePool = cleanVehicleRoads.length > 0 ? cleanVehicleRoads : majorRoadIndices;

      // Spawn 8-10 chibi NPCs strictly on sidewalks (outside asphalt & outside buildings)
      const npcRoads = pickSpreadRoadIndices(roads, walkRoadIndices, MAX_NPCS * 2, bounds, 4, 3);
      const nextNpcs: NpcEntity[] = [];

      for (let i = 0; i < npcRoads.length && nextNpcs.length < MAX_NPCS; i++) {
        const roadIdx = npcRoads[i];
        const seg = roads[roadIdx];
        if (!seg) continue;

        const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
        const preferredSide = i % 2 === 0 ? 1 : -1;
        let placed = false;

        for (const frac of [0.32, 0.68, 0.2, 0.8, 0.5]) {
          if (placed) break;
          for (const sideSign of [preferredSide, -preferredSide]) {
            const dist = frac * seg.totalDist;
            // Walk strictly on sidewalk edge outside asphalt road!
            const sideOffsetM = sideSign * (seg.roadHalfWidthM + 1.35);
            const pos = sampleSegmentAtDist(seg, dist, sideOffsetM, dir);
            if (
              !isPointInsideBuilding(pos.lng, pos.lat, buildings, 0.7) &&
              !isPointOnAnyRoad(pos.lng, pos.lat, roads, 0.35)
            ) {
              nextNpcs.push({
                roadIdx,
                dist,
                dir,
                speed: 1.05 + Math.random() * 0.4,
                sideOffsetM,
                variantIdx: nextNpcs.length % NPC_VARIANT_COUNT,
                walkPhase: Math.random() * Math.PI * 2,
                lng: pos.lng,
                lat: pos.lat,
              });
              placed = true;
              break;
            }
          }
        }
      }

      npcs = nextNpcs;
      activeBubbles = [];
      nextBubbleSpawnAt = performance.now() + 1400;

      // Spawn 10 vehicles (8 cars + 2 motorcycles) strictly on asphalt lane outside buildings
      const vehRoads = pickSpreadRoadIndices(roads, vehiclePool, MAX_VEHICLES * 2, bounds, 4, 3);
      const nextVehicles: VehicleEntity[] = [];

      for (let i = 0; i < vehRoads.length && nextVehicles.length < MAX_VEHICLES; i++) {
        const isMoto = nextVehicles.length >= MAX_VEHICLES - 2;
        const roadIdx = vehRoads[i];
        const seg = roads[roadIdx];
        if (!seg) continue;

        const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
        const laneOffsetM = getVehicleLaneOffsetMeters(seg);
        for (const frac of [0.3, 0.65, 0.15, 0.85, 0.5]) {
          const dist = frac * seg.totalDist;
          const pos = sampleSegmentAtDist(seg, dist, laneOffsetM, dir);
          if (!isPointInsideBuilding(pos.lng, pos.lat, buildings, 0.6)) {
            const dLng = (pos.nextLng - pos.lng) * Math.cos((pos.lat * Math.PI) / 180);
            const dLat = pos.nextLat - pos.lat;
            const bearingDeg = ((Math.atan2(dLng, dLat) * 180) / Math.PI + 360) % 360;
            const baseSpeed = isMoto ? 10.5 + Math.random() * 2.5 : 7.5 + Math.random() * 2.5;
            const spriteId = isMoto
              ? `terranoova-moto-${nextVehicles.length % 2}`
              : `terranoova-car-${nextVehicles.length % 8}`;
            nextVehicles.push({
              roadIdx,
              dist,
              dir,
              baseSpeed,
              speed: baseSpeed,
              isMoto,
              spriteId,
              alpha: 1,
              fadeState: 'active',
              stuckTime: 0,
              hasBearing: true,
              lng: pos.lng,
              lat: pos.lat,
              bearingDeg,
            });
            break;
          }
        }
      }
      vehicles = nextVehicles;
    };

    const refreshVisibleTrees = (bounds: maplibregl.LngLatBounds, forceSync = false) => {
      // Pad bounds slightly so trees don't pop right at viewport edges during panning
      const padLng = Math.max(0.0005, (bounds.getEast() - bounds.getWest()) * 0.15);
      const padLat = Math.max(0.0005, (bounds.getNorth() - bounds.getSouth()) * 0.15);
      const west = bounds.getWest() - padLng;
      const east = bounds.getEast() + padLng;
      const south = bounds.getSouth() - padLat;
      const north = bounds.getNorth() + padLat;

      // Re-validate any persistent trees currently inside viewport against latest buildings & roads
      const candidates: TreeEntity[] = [];
      for (const [id, tree] of persistentTrees.entries()) {
        if (tree.lng < west || tree.lng > east || tree.lat < south || tree.lat > north) {
          continue;
        }
        if (isBlockedForTree(tree.lng, tree.lat) || isPointOnAnyRoad(tree.lng, tree.lat, roads, 1.3)) {
          persistentTrees.delete(id);
          continue;
        }
        candidates.push(tree);
      }

      // Deterministic order based purely on coordinates so panning NEVER reshuffles which trees show
      candidates.sort((a, b) => hashCoord(a.lng, a.lat) - hashCoord(b.lng, b.lat));

      const selected: TreeEntity[] = [];
      for (let i = 0; i < candidates.length && selected.length < MAX_TREES; i++) {
        const c = candidates[i];
        let tooClose = false;
        for (let k = 0; k < selected.length; k++) {
          if (distMeters([c.lng, c.lat], [selected[k].lng, selected[k].lat]) < MIN_TREE_SPACING_M) {
            tooClose = true;
            break;
          }
        }
        if (!tooClose) selected.push(c);
      }

      visibleTrees = selected;
      syncTreesGeoJSON(forceSync);
    };

    const scanViewportFeatures = (force = false) => {
      if (isDisposed || !map.isStyleLoaded()) return;
      const z = map.getZoom();
      if (z < SCAN_MIN_ZOOM) {
        visibleTrees = [];
        roads = [];
        majorRoadIndices = [];
        walkRoadIndices = [];
        npcs = [];
        vehicles = [];
        roadMarkings = [];
        osmBuildings = [];
        buildings = [];
        activeBubbles = [];
        syncMarkingsGeoJSON(true);
        syncTreesGeoJSON(true);
        syncNpcsGeoJSON(z);
        syncVehiclesGeoJSON(z);
        return;
      }

      const center = map.getCenter();
      const centerKey = `${center.lng.toFixed(3)},${center.lat.toFixed(3)},${z.toFixed(1)}`;
      if (!force && centerKey === lastScanCenterKey && (visibleTrees.length > 0 || roads.length > 0)) {
        return;
      }
      lastScanCenterKey = centerKey;

      let allFeatures: maplibregl.MapGeoJSONFeature[] = [];
      let dedicatedBuildingFeats: maplibregl.MapGeoJSONFeature[] = [];
      try {
        allFeatures = map.queryRenderedFeatures();
        const styleLayers = map.getStyle().layers ?? [];
        const buildingLayerIds = styleLayers
          .filter((l) => {
            if (
              l.id.startsWith('terranoova-player-house-') ||
              l.id.startsWith('terranoova-tapped-') ||
              l.id.startsWith('terranoova-suggestion-')
            ) {
              return false;
            }
            const sl = 'source-layer' in l ? String(l['source-layer'] || '') : '';
            return (
              sl === 'building' ||
              l.id.startsWith('terranoova-buildings-') ||
              l.id === 'terranoova-osm-nearby-walls'
            );
          })
          .map((l) => l.id);
        if (buildingLayerIds.length > 0) {
          dedicatedBuildingFeats = map.queryRenderedFeatures({ layers: buildingLayerIds });
        }
      } catch {
        return;
      }

      const roadFeats: maplibregl.MapGeoJSONFeature[] = [];
      const foundBuildings: BuildingFootprint[] = [];
      const naturalTrees: TreeEntity[] = [];
      const parkPolys: number[][][] = [];
      const seenBuildingKeys = new Set<string>();

      const greenClasses = new Set([
        'wood',
        'forest',
        'park',
        'grass',
        'garden',
        'recreation_ground',
        'cemetery',
        'playground',
        'village_green',
        'scrub',
        'meadow',
      ]);

      const buildingSource = dedicatedBuildingFeats.length > 0 ? dedicatedBuildingFeats : allFeatures;
      for (let i = 0; i < buildingSource.length && foundBuildings.length < MAX_BUILDING_POLYS; i++) {
        const feat = buildingSource[i];
        if (!feat.geometry) continue;
        if (dedicatedBuildingFeats.length === 0 && (feat.sourceLayer || '') !== 'building') continue;

        const polyList: number[][][][] =
          feat.geometry.type === 'Polygon'
            ? [feat.geometry.coordinates]
            : feat.geometry.type === 'MultiPolygon'
              ? feat.geometry.coordinates
              : [];
        for (const rings of polyList) {
          if (foundBuildings.length >= MAX_BUILDING_POLYS) break;
          const fp = buildFootprint(rings);
          if (!fp) continue;
          const bKey = `${fp.minLng.toFixed(5)},${fp.minLat.toFixed(5)},${fp.maxLng.toFixed(5)},${fp.maxLat.toFixed(5)},${fp.outer.length}`;
          if (seenBuildingKeys.has(bKey)) continue;
          seenBuildingKeys.add(bKey);
          foundBuildings.push(fp);
        }
      }

      for (let i = 0; i < allFeatures.length; i++) {
        const feat = allFeatures[i];
        const sourceLayer = feat.sourceLayer || '';
        const props = (feat.properties || {}) as Record<string, unknown>;

        if (sourceLayer === 'transportation') {
          roadFeats.push(feat);
          continue;
        }

        if (
          feat.geometry?.type === 'Point' &&
          (props.natural === 'tree' || props.class === 'tree' || props.subclass === 'tree')
        ) {
          const [lng, lat] = feat.geometry.coordinates;
          const id = `n:${lng.toFixed(5)},${lat.toFixed(5)}`;
          naturalTrees.push({
            id,
            lng,
            lat,
            isPalm: lat >= -23 && lat <= 23,
            sizeFactor: 0.92 + hashCoord(lng, lat) * 0.16,
          });
          continue;
        }

        if (
          parkPolys.length < 70 &&
          (sourceLayer === 'park' || sourceLayer === 'landcover' || sourceLayer === 'landuse') &&
          feat.geometry
        ) {
          const cls = String(props.class || '');
          if (sourceLayer === 'park' || greenClasses.has(cls)) {
            const rings =
              feat.geometry.type === 'Polygon'
                ? [feat.geometry.coordinates[0]]
                : feat.geometry.type === 'MultiPolygon'
                  ? feat.geometry.coordinates.map((poly: number[][][]) => poly[0]).filter(Boolean)
                  : [];
            for (const r of rings) {
              if (r && r.length >= 3 && parkPolys.length < 70) {
                parkPolys.push(r);
              }
            }
          }
        }
      }

      osmBuildings = foundBuildings;
      lastRawBuildingFeatCount = dedicatedBuildingFeats.length;
      rebuildCombinedBuildings();
      buildRoadSegments(roadFeats);

      const bounds = map.getBounds();

      const registerTree = (tree: TreeEntity) => {
        if (persistentTrees.has(tree.id)) return;
        if (isBlockedForTree(tree.lng, tree.lat)) return;
        if (isPointOnAnyRoad(tree.lng, tree.lat, roads, 1.4)) return;
        persistentTrees.set(tree.id, tree);
      };

      // 0. Real OSM natural=tree points (strictly validated)
      for (const nt of naturalTrees) {
        registerTree(nt);
      }

      // 1. Green areas / parks using DETERMINISTIC GLOBAL WORLD GRID (zero reshuffling on pan!)
      for (let p = 0; p < parkPolys.length; p++) {
        const ring = parkPolys[p];
        const fp = buildFootprint([ring]);
        if (!fp) continue;

        const minLng = Math.max(fp.minLng, bounds.getWest());
        const maxLng = Math.min(fp.maxLng, bounds.getEast());
        const minLat = Math.max(fp.minLat, bounds.getSouth());
        const maxLat = Math.min(fp.maxLat, bounds.getNorth());
        if (maxLng <= minLng || maxLat <= minLat) continue;

        const stepLng = getTreeLngStepForLat((minLat + maxLat) * 0.5);
        const gxStart = Math.floor(minLng / stepLng);
        const gxEnd = Math.ceil(maxLng / stepLng);
        const gyStart = Math.floor(minLat / TREE_GRID_LAT_STEP);
        const gyEnd = Math.ceil(maxLat / TREE_GRID_LAT_STEP);

        // Guard huge zoom-out loops
        if ((gxEnd - gxStart) * (gyEnd - gyStart) > 400) continue;

        for (let gy = gyStart; gy <= gyEnd; gy++) {
          for (let gx = gxStart; gx <= gxEnd; gx++) {
            // Skip ~20% of grid cells deterministically for airy natural park spacing
            if (hashInt(gx * 13 + 7, gy * 17 + 3) < 0.2) continue;
            const jx = (hashInt(gx, gy) - 0.5) * 0.42;
            const jy = (hashInt(gy + 19, gx + 31) - 0.5) * 0.42;
            const lng = (gx + 0.5 + jx) * stepLng;
            const lat = (gy + 0.5 + jy) * TREE_GRID_LAT_STEP;
            if (!pointInRing(lng, lat, ring)) continue;

            registerTree({
              id: `p:${gx},${gy}`,
              lng,
              lat,
              isPalm: lat >= -23 && lat <= 23,
              sizeFactor: 0.9 + hashInt(gx + 5, gy + 9) * 0.18,
            });
          }
        }
      }

      // 2. Roadside/sidewalk trees at DETERMINISTIC world-coordinate stations along roads
      const STATION_SPACING_M = 34;
      for (let i = 0; i < walkRoadIndices.length; i++) {
        const seg = roads[walkRoadIndices[i]];
        if (!seg || !seg.onScreen || seg.totalDist < 24) continue;

        const stations = Math.min(8, Math.floor(seg.totalDist / STATION_SPACING_M));
        for (let s = 1; s <= stations; s++) {
          const dist = s * STATION_SPACING_M - STATION_SPACING_M * 0.35;
          if (dist < 4 || dist > seg.totalDist - 4) continue;
          const sideSeed = hashCoord(
            seg.coords[0][0] + s * 0.0001,
            seg.coords[0][1] + s * 0.0001,
          );
          const sideSign = sideSeed < 0.5 ? 1 : -1;
          const offsetM = sideSign * (seg.roadHalfWidthM + 2.6);
          const pos = sampleSegmentAtDist(seg, dist, offsetM, 1);
          const gx = Math.round(pos.lng / getTreeLngStepForLat(pos.lat));
          const gy = Math.round(pos.lat / TREE_GRID_LAT_STEP);

          registerTree({
            id: `r:${gx},${gy}`,
            lng: pos.lng,
            lat: pos.lat,
            isPalm: pos.lat >= -23 && pos.lat <= 23,
            sizeFactor: 0.9 + hashInt(gx + 11, gy + 23) * 0.16,
          });
        }
      }

      // Prevent unbounded map growth across long global sessions
      if (persistentTrees.size > 800) {
        const keep = new Set(visibleTrees.map((t) => t.id));
        for (const key of persistentTrees.keys()) {
          if (!keep.has(key) && persistentTrees.size > 500) {
            persistentTrees.delete(key);
          }
        }
      }

      refreshVisibleTrees(bounds, force);
      syncMarkingsGeoJSON(force);
      spawnEntities();
      syncNpcsGeoJSON(z);
      syncVehiclesGeoJSON(z);
    };

    const scheduleScan = (force = false) => {
      if (scanTimer !== null) window.clearTimeout(scanTimer);
      scanTimer = window.setTimeout(() => {
        scanTimer = null;
        scanViewportFeatures(force);
      }, 220);
    };

    const handleIdleCheck = () => {
      if (isDisposed || !map.isStyleLoaded() || map.getZoom() < SCAN_MIN_ZOOM) return;
      try {
        const styleLayers = map.getStyle().layers ?? [];
        const bLayers = styleLayers
          .filter((l) => {
            if (l.id.startsWith('terranoova-player-house-')) return false;
            const sl = 'source-layer' in l ? String(l['source-layer'] || '') : '';
            return (
              sl === 'building' ||
              l.id.startsWith('terranoova-buildings-') ||
              l.id === 'terranoova-osm-nearby-walls'
            );
          })
          .map((l) => l.id);
        if (bLayers.length === 0) return;
        const currentCount = map.queryRenderedFeatures({ layers: bLayers }).length;
        if (currentCount > 0 && lastRawBuildingFeatCount === 0) {
          scheduleScan(true);
        } else if (
          currentCount > lastRawBuildingFeatCount * 1.25 &&
          currentCount - lastRawBuildingFeatCount >= 12
        ) {
          scheduleScan(true);
        }
      } catch {
        // ignore during style transitions
      }
    };

    const respawnNpc = (npc: NpcEntity) => {
      const visible = walkRoadIndices.filter((idx) => roads[idx]?.onScreen);
      const pool = visible.length > 0 ? visible : walkRoadIndices;
      for (let attempt = 0; attempt < 18 && pool.length > 0; attempt++) {
        const roadIdx = pool[Math.floor(Math.random() * pool.length)];
        const seg = roads[roadIdx];
        if (!seg) continue;
        const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
        const dist = (0.15 + Math.random() * 0.7) * seg.totalDist;
        const sideOffsetM = (Math.random() < 0.5 ? 1 : -1) * (seg.roadHalfWidthM + 1.35);
        const pos = sampleSegmentAtDist(seg, dist, sideOffsetM, dir);
        if (
          !isPointInsideBuilding(pos.lng, pos.lat, buildings, 0.7) &&
          !isPointOnAnyRoad(pos.lng, pos.lat, roads, 0.35)
        ) {
          npc.roadIdx = roadIdx;
          npc.dist = dist;
          npc.dir = dir;
          npc.sideOffsetM = sideOffsetM;
          npc.lng = pos.lng;
          npc.lat = pos.lat;
          return;
        }
      }
    };

    const respawnVehicle = (v: VehicleEntity) => {
      const visible = majorRoadIndices.filter((idx) => roads[idx]?.onScreen);
      const pool = visible.length > 0 ? visible : majorRoadIndices;
      if (pool.length === 0) return;

      for (let attempt = 0; attempt < 24; attempt++) {
        const nextIdx = pool[Math.floor(Math.random() * pool.length)];
        const nextSeg = roads[nextIdx];
        if (!nextSeg) continue;
        const nextDir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
        const laneOffsetM = getVehicleLaneOffsetMeters(nextSeg);
        const dist = nextDir === 1 ? 2.0 : Math.max(2.0, nextSeg.totalDist - 2.0);
        const pos = sampleSegmentAtDist(nextSeg, dist, laneOffsetM, nextDir);
        const ahead = sampleSegmentAtDist(
          nextSeg,
          clamp(dist + nextDir * 6, 0, nextSeg.totalDist),
          laneOffsetM,
          nextDir,
        );
        if (
          !isPointInsideBuilding(pos.lng, pos.lat, buildings, 0.5) &&
          !isPointInsideBuilding(ahead.lng, ahead.lat, buildings, 0.4)
        ) {
          v.roadIdx = nextIdx;
          v.dir = nextDir;
          v.dist = dist;
          v.speed = v.baseSpeed * 0.85;
          v.alpha = 0;
          v.fadeState = 'in';
          v.stuckTime = 0;
          v.hasBearing = false;
          return;
        }
      }
    };

    onHouseSceneUpdatedRef.current = () => {
      rebuildCombinedBuildings();
      if (map.getZoom() >= SCAN_MIN_ZOOM) {
        refreshVisibleTrees(map.getBounds(), true);
      }
      for (const npc of npcs) {
        if (isPointInsideBuilding(npc.lng, npc.lat, buildings, 0.6)) {
          respawnNpc(npc);
        }
      }
      for (const v of vehicles) {
        if (isPointInsideBuilding(v.lng, v.lat, buildings, 0.4)) {
          respawnVehicle(v);
        }
      }
    };

    const updateSimulation = (now: number, dt: number, zoom: number) => {

      // Update NPCs walking on sidewalks
      if (zoom >= MIN_NPC_ZOOM - 0.2 && npcs.length > 0) {
        for (let i = 0; i < npcs.length; i++) {
          const npc = npcs[i];
          const seg = roads[npc.roadIdx];
          if (!seg) {
            respawnNpc(npc);
            continue;
          }

          const nextDist = npc.dist + npc.speed * npc.dir * dt;
          const aheadDist = clamp(nextDist + npc.dir * 2.4, 0, seg.totalDist);
          const aheadPos = sampleSegmentAtDist(seg, aheadDist, npc.sideOffsetM, npc.dir);

          if (isPointInsideBuilding(aheadPos.lng, aheadPos.lat, buildings, 0.55)) {
            const oppositeDir: 1 | -1 = npc.dir === 1 ? -1 : 1;
            const oppPos = sampleSegmentAtDist(
              seg,
              clamp(npc.dist + oppositeDir * 2.4, 0, seg.totalDist),
              npc.sideOffsetM,
              oppositeDir,
            );
            if (!isPointInsideBuilding(oppPos.lng, oppPos.lat, buildings, 0.55)) {
              npc.dir = oppositeDir;
            } else {
              respawnNpc(npc);
              continue;
            }
          } else {
            npc.dist = nextDist;
          }

          npc.walkPhase += dt * 6.5;

          if (npc.dist >= seg.totalDist || npc.dist <= 0) {
            const endCoord =
              npc.dist >= seg.totalDist ? seg.coords[seg.coords.length - 1] : seg.coords[0];
            const turn = pickConnectedRoad(
              npc.roadIdx,
              endCoord,
              walkRoadIndices,
              npc.sideOffsetM,
              true,
              0.6,
              18,
            );
            if (turn) {
              npc.roadIdx = turn.roadIdx;
              npc.dir = turn.dir;
              npc.dist = turn.dir === 1 ? 1 : roads[turn.roadIdx].totalDist - 1;
            } else {
              npc.dir = npc.dir === 1 ? -1 : 1;
              npc.dist = clamp(npc.dist, 0.5, seg.totalDist - 0.5);
            }
          }

          const activeSeg = roads[npc.roadIdx];
          if (!activeSeg) continue;
          const pos = sampleSegmentAtDist(activeSeg, npc.dist, npc.sideOffsetM, npc.dir);
          if (isPointInsideBuilding(pos.lng, pos.lat, buildings, 0.45)) {
            respawnNpc(npc);
            continue;
          }
          npc.lng = pos.lng;
          npc.lat = pos.lat;
        }

        // Manage up to MAX_ACTIVE_BUBBLES (2) concurrent casual Indonesian chat bubbles (3-4s each)
        activeBubbles = activeBubbles.filter((b) => now < b.expiresAt && npcs[b.npcIndex]);

        if (zoom >= MIN_NPC_ZOOM && activeBubbles.length < MAX_ACTIVE_BUBBLES && now >= nextBubbleSpawnAt) {
          const speakingSet = new Set(activeBubbles.map((b) => b.npcIndex));
          const activePoints = activeBubbles.map((b) => map.project([npcs[b.npcIndex].lng, npcs[b.npcIndex].lat]));

          const eligible: number[] = [];
          for (let i = 0; i < npcs.length; i++) {
            if (speakingSet.has(i)) continue;
            const p = map.project([npcs[i].lng, npcs[i].lat]);
            if (p.x < 36 || p.x > lastCanvasW - 36 || p.y < 110 || p.y > lastCanvasH - 120) {
              continue;
            }
            const tooClose = activePoints.some((ap) => Math.hypot(p.x - ap.x, p.y - ap.y) < 120);
            if (!tooClose) eligible.push(i);
          }

          if (eligible.length > 0) {
            const npcIndex = eligible[Math.floor(Math.random() * eligible.length)];
            const text = INDONESIAN_NPC_PHRASES[phraseCursor % INDONESIAN_NPC_PHRASES.length];
            phraseCursor++;
            const durationMs = 3200 + Math.random() * 800; // 3.2s - 4.0s
            activeBubbles.push({
              npcIndex,
              text,
              startedAt: now,
              expiresAt: now + durationMs,
            });
            // Stagger next bubble nicely
            nextBubbleSpawnAt = now + 1800 + Math.random() * 1400;
          } else {
            nextBubbleSpawnAt = now + 1200;
          }
        }
      } else {
        activeBubbles = [];
      }

      // Update Vehicles on asphalt lanes
      if (zoom >= MIN_VEHICLE_ZOOM - 0.15 && vehicles.length > 0) {
        for (let i = 0; i < vehicles.length; i++) {
          const v = vehicles[i];
          const seg = roads[v.roadIdx];
          if (!seg) {
            respawnVehicle(v);
            continue;
          }
          const exactLaneOffsetM = getVehicleLaneOffsetMeters(seg);

          if (v.fadeState === 'in') {
            v.alpha = Math.min(1, v.alpha + dt * 2.4);
            if (v.alpha >= 1) v.fadeState = 'active';
          } else if (v.fadeState === 'out') {
            v.alpha = Math.max(0, v.alpha - dt * 3.0);
            v.speed = Math.max(0, v.speed - dt * 10);
            if (v.alpha <= 0.01) {
              respawnVehicle(v);
              continue;
            }
          }

          if (v.fadeState !== 'out') {
            const curPos = sampleSegmentAtDist(seg, v.dist, exactLaneOffsetM, v.dir);
            const ahead4 = sampleSegmentAtDist(
              seg,
              clamp(v.dist + v.dir * 4.0, 0, seg.totalDist),
              exactLaneOffsetM,
              v.dir,
            );
            const ahead8 = sampleSegmentAtDist(
              seg,
              clamp(v.dist + v.dir * 8.0, 0, seg.totalDist),
              exactLaneOffsetM,
              v.dir,
            );
            if (
              isPointInsideBuilding(curPos.lng, curPos.lat, buildings, 0.25) ||
              isPointInsideBuilding(ahead4.lng, ahead4.lat, buildings, 0.25) ||
              isPointInsideBuilding(ahead8.lng, ahead8.lat, buildings, 0.2)
            ) {
              v.fadeState = 'out';
            } else {
              let blocked = false;
              for (let j = 0; j < vehicles.length; j++) {
                if (i === j) continue;
                const other = vehicles[j];
                if (other.fadeState === 'out') continue;
                if (other.roadIdx === v.roadIdx && other.dir === v.dir) {
                  const gap = (other.dist - v.dist) * v.dir;
                  if (gap > 0 && gap < (v.isMoto ? 6 : 9)) {
                    blocked = true;
                    break;
                  }
                }
              }

              if (blocked) {
                v.stuckTime += dt;
                if (v.stuckTime > 1.6) {
                  blocked = false;
                  v.stuckTime = 0;
                }
              } else {
                v.stuckTime = 0;
              }

              const targetSpeed = blocked ? 0 : v.baseSpeed;
              v.speed += (targetSpeed - v.speed) * Math.min(1, dt * 4.5);
              v.dist += v.speed * v.dir * dt;

              if (v.dist >= seg.totalDist || v.dist <= 0) {
                const endCoord =
                  v.dist >= seg.totalDist ? seg.coords[seg.coords.length - 1] : seg.coords[0];
                const turn = pickConnectedRoad(
                  v.roadIdx,
                  endCoord,
                  majorRoadIndices,
                  exactLaneOffsetM,
                  true,
                  0.4,
                  14,
                );
                if (turn) {
                  v.roadIdx = turn.roadIdx;
                  v.dir = turn.dir;
                  v.dist = turn.dir === 1 ? 0.5 : Math.max(0.5, roads[turn.roadIdx].totalDist - 0.5);
                } else {
                  v.dist = clamp(v.dist, 0.2, seg.totalDist - 0.2);
                  v.fadeState = 'out';
                }
              }
            }
          }

          const activeSeg = roads[v.roadIdx];
          if (!activeSeg) continue;
          const activeLaneOffsetM = getVehicleLaneOffsetMeters(activeSeg);
          const pos = sampleSegmentAtDist(activeSeg, v.dist, activeLaneOffsetM, v.dir);
          const aheadDist = clamp(v.dist + v.dir * 3.5, 0, activeSeg.totalDist);
          const aheadPos =
            Math.abs(aheadDist - v.dist) >= 0.6
              ? sampleSegmentAtDist(activeSeg, aheadDist, activeLaneOffsetM, v.dir)
              : { lng: pos.nextLng, lat: pos.nextLat };

          v.lng = pos.lng;
          v.lat = pos.lat;

          const dLng = (aheadPos.lng - pos.lng) * Math.cos((pos.lat * Math.PI) / 180);
          const dLat = aheadPos.lat - pos.lat;
          const targetBearing = ((Math.atan2(dLng, dLat) * 180) / Math.PI + 360) % 360;

          if (!v.hasBearing) {
            v.bearingDeg = targetBearing;
            v.hasBearing = true;
          } else {
            const delta = ((targetBearing - v.bearingDeg + 540) % 360) - 180;
            v.bearingDeg = (v.bearingDeg + delta * Math.min(1, dt * 10) + 360) % 360;
          }
        }
      }
    };

    const drawSpeechBubble = (x: number, headTopY: number, text: string, alpha: number) => {
      if (alpha <= 0.01) return;
      bubbleCtx.save();
      bubbleCtx.globalAlpha = alpha;

      const maxBubbleW = Math.min(198, lastCanvasW - 32);
      const padX = 10;
      const padY = 6.5;

      bubbleCtx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      const lines = wrapTextLines(bubbleCtx, text, maxBubbleW - padX * 2, 2);
      let widest = 0;
      for (const l of lines) widest = Math.max(widest, bubbleCtx.measureText(l).width);

      const lineH = 14;
      const boxW = Math.min(maxBubbleW, Math.max(82, widest + padX * 2));
      const boxH = padY * 2 + lines.length * lineH;

      const bx = clamp(x - boxW / 2, 8, lastCanvasW - boxW - 8);
      const by = clamp(headTopY - boxH - 8, 62, lastCanvasH - boxH - 104);

      bubbleCtx.shadowColor = 'rgba(15, 23, 42, 0.16)';
      bubbleCtx.shadowBlur = 10;
      bubbleCtx.shadowOffsetY = 3;
      bubbleCtx.fillStyle = 'rgba(255, 255, 255, 0.97)';
      bubbleCtx.beginPath();
      bubbleCtx.roundRect(bx, by, boxW, boxH, 12);
      bubbleCtx.fill();
      bubbleCtx.shadowBlur = 0;
      bubbleCtx.shadowOffsetY = 0;

      bubbleCtx.strokeStyle = 'rgba(13, 148, 136, 0.42)';
      bubbleCtx.lineWidth = 1.1;
      bubbleCtx.stroke();

      // Tail pointing cleanly down to the speaking NPC's chibi head
      const tipX = clamp(x, bx + 12, bx + boxW - 12);
      bubbleCtx.fillStyle = 'rgba(255, 255, 255, 0.97)';
      bubbleCtx.beginPath();
      bubbleCtx.moveTo(tipX - 5, by + boxH - 0.5);
      bubbleCtx.lineTo(tipX + 5, by + boxH - 0.5);
      bubbleCtx.lineTo(tipX, by + boxH + 6.5);
      bubbleCtx.closePath();
      bubbleCtx.fill();

      bubbleCtx.strokeStyle = 'rgba(13, 148, 136, 0.42)';
      bubbleCtx.lineWidth = 1.1;
      bubbleCtx.beginPath();
      bubbleCtx.moveTo(tipX - 5, by + boxH);
      bubbleCtx.lineTo(tipX, by + boxH + 6.5);
      bubbleCtx.lineTo(tipX + 5, by + boxH);
      bubbleCtx.stroke();

      bubbleCtx.textBaseline = 'top';
      bubbleCtx.textAlign = 'left';
      bubbleCtx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      bubbleCtx.fillStyle = '#0f172a';
      let cursorY = by + padY;
      for (const line of lines) {
        bubbleCtx.fillText(line, bx + padX, cursorY);
        cursorY += lineH;
      }

      bubbleCtx.restore();
    };

    const renderFrame = (now: number) => {
      if (isDisposed || document.hidden) {
        rafId = null;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const zoom = map.getZoom();
      bubbleCtx.clearRect(0, 0, lastCanvasW, lastCanvasH);

      if (zoom >= SCAN_MIN_ZOOM) {
        ensureSpritesAndLayers();
        updateSimulation(now, dt, zoom);
        syncNpcsGeoJSON(zoom);
        syncVehiclesGeoJSON(zoom);

        // Draw up to 2 crisp casual Indonesian chat bubbles anchored right above speaking NPC heads
        if (activeBubbles.length > 0 && zoom >= MIN_NPC_ZOOM) {
          const npcHeightPx = NPC_LOGICAL_HEIGHT_PX * getNpcIconScale(zoom);
          const npcAlpha = smoothstep(MIN_NPC_ZOOM - 0.2, MIN_NPC_ZOOM + 0.2, zoom);

          for (let i = 0; i < activeBubbles.length; i++) {
            const b = activeBubbles[i];
            const npc = npcs[b.npcIndex];
            if (!npc) continue;
            const p = map.project([npc.lng, npc.lat]);
            if (p.x < -30 || p.x > lastCanvasW + 30 || p.y < 30 || p.y > lastCanvasH + 30) {
              continue;
            }
            const remaining = b.expiresAt - now;
            const elapsed = now - b.startedAt;
            const fadeIn = elapsed < 220 ? clamp(elapsed / 220, 0, 1) : 1;
            const fadeOut = remaining < 360 ? clamp(remaining / 360, 0, 1) : 1;
            drawSpeechBubble(p.x, p.y - npcHeightPx - 2, b.text, Math.min(fadeIn, fadeOut) * npcAlpha);
          }
        }
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else if (!isDisposed && rafId === null) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const handleStyleReady = () => {
      ensureSpritesAndLayers();
      scanViewportFeatures(true);
    };

    const handleMoveOrZoom = () => scheduleScan(false);

    resizeBubbleCanvas();
    window.addEventListener('resize', resizeBubbleCanvas);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    map.on('moveend', handleMoveOrZoom);
    map.on('zoomend', handleMoveOrZoom);
    map.on('idle', handleIdleCheck);
    map.on('style.load', handleStyleReady);

    if (map.isStyleLoaded()) {
      handleStyleReady();
    } else {
      map.once('load', handleStyleReady);
    }

    lastTime = performance.now();
    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      isDisposed = true;
      onHouseSceneUpdatedRef.current = null;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (scanTimer !== null) window.clearTimeout(scanTimer);
      window.removeEventListener('resize', resizeBubbleCanvas);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      map.off('moveend', handleMoveOrZoom);
      map.off('zoomend', handleMoveOrZoom);
      map.off('idle', handleIdleCheck);
      map.off('style.load', handleStyleReady);
      try {
        if (map.getLayer(NPC_LAYER_ID)) map.removeLayer(NPC_LAYER_ID);
        if (map.getSource(NPC_SOURCE_ID)) map.removeSource(NPC_SOURCE_ID);
        if (map.getLayer(TREE_LAYER_ID)) map.removeLayer(TREE_LAYER_ID);
        if (map.getSource(TREE_SOURCE_ID)) map.removeSource(TREE_SOURCE_ID);
        if (map.getLayer(VEHICLE_LAYER_ID)) map.removeLayer(VEHICLE_LAYER_ID);
        if (map.getSource(VEHICLE_SOURCE_ID)) map.removeSource(VEHICLE_SOURCE_ID);
        if (map.getLayer(MARKING_LAYER_ID)) map.removeLayer(MARKING_LAYER_ID);
        if (map.getSource(MARKING_SOURCE_ID)) map.removeSource(MARKING_SOURCE_ID);
      } catch {
        // Ignore if map was already removed
      }
    };
  }, [map]);

  return (
    <canvas
      ref={bubbleCanvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 w-full h-full"
    />
  );
}
