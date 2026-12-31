import { useEffect, useRef } from 'react';
import type * as maplibregl from 'maplibre-gl';
import type { Country } from '../data/countries';
import {
  getCountryLanguage,
  isLeftHandTraffic,
  NPC_PHRASES,
  type NpcPhrase,
} from '../data/cityLifeData';
import { createTreeSprites, type TreeSprites } from '../utils/citySprites';

// Hard performance caps
const MAX_TREES = 80;
const MIN_TARGET_TREES = 40;
const MAX_NPCS = 12;
const MAX_VEHICLES = 10; // 8 cars + 2 motorcycles

// Real-world dimensions in METERS
const NPC_HEIGHT_M = 1.7;
const NPC_VISUAL_SCALE = 1.4; // 1.4x visual readability boost at close zoom (still smaller than houses)
const VEHICLE_LANE_OFFSET_M = 1.8; // Strict 1.8m perpendicular lane offset in world meters
const TREE_BROADLEAF_HEIGHT_M = 6.0;
const TREE_PALM_HEIGHT_M = 8.0;
const CAR_LENGTH_M = 4.2;
const CAR_WIDTH_M = 1.8;
const MOTO_LENGTH_M = 2.0;
const MOTO_WIDTH_M = 0.78;

// Zoom visibility thresholds
const MIN_TREE_ZOOM = 15;
const MIN_VEHICLE_ZOOM = 15.5;
const MIN_NPC_ZOOM = 16;
const SCAN_MIN_ZOOM = 14.8;

const CAR_COLORS = [
  '#ef4444',
  '#3b82f6',
  '#f59e0b',
  '#10b981',
  '#06b6d4',
  '#f97316',
  '#f8fafc',
  '#8b5cf6',
];
const MOTO_COLORS = ['#ec4899', '#14b8a6'];
const NPC_SHIRT_COLORS = [
  '#0d9488',
  '#e11d48',
  '#2563eb',
  '#d97706',
  '#7c3aed',
  '#059669',
  '#ea580c',
  '#475569',
];

type LngLat = [number, number];

interface RoadSegment {
  coords: LngLat[];
  cumDist: number[]; // meters
  totalDist: number;
  isMajor: boolean;
  roadHalfWidthM: number;
  midCoord: LngLat;
  onScreen: boolean;
}

interface BuildingPoly {
  ring: number[][];
  minLng: number;
  maxLng: number;
  minLat: number;
  maxLat: number;
}

interface TreeEntity {
  lng: number;
  lat: number;
  isPalm: boolean;
  scaleVar: number; // subtle ±10% natural variation around exact 6m/8m
}

interface NpcEntity {
  roadIdx: number;
  dist: number;
  dir: 1 | -1;
  speed: number; // m/s
  sideOffsetM: number; // meters from centerline
  shirtColor: string;
  hairColor: string;
  walkPhase: number;
  lng: number;
  lat: number;
}

interface VehicleEntity {
  roadIdx: number;
  dist: number;
  dir: 1 | -1;
  baseSpeed: number; // m/s
  speed: number;
  isMoto: boolean;
  color: string;
  alpha: number;
  fadeState: 'in' | 'active' | 'out';
  stuckTime: number;
  hasHeading: boolean;
  lng: number;
  lat: number;
  nextLng: number;
  nextLat: number;
  headingRad: number;
}

interface ActiveBubble {
  npcIndex: number;
  phrase: NpcPhrase;
  expiresAt: number;
}

interface CityLifeLayerProps {
  map: maplibregl.Map | null;
  selectedCountry: Country | null;
}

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

function hashCoord(lng: number, lat: number): number {
  const x = Math.sin(lng * 127.1 + lat * 311.7) * 43758.5453123;
  return x - Math.floor(x);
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

function getBuildingPoly(ring: number[][]): BuildingPoly | null {
  if (ring.length < 3) return null;
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const pt of ring) {
    if (pt[0] < minLng) minLng = pt[0];
    if (pt[0] > maxLng) maxLng = pt[0];
    if (pt[1] < minLat) minLat = pt[1];
    if (pt[1] > maxLat) maxLat = pt[1];
  }
  return { ring, minLng, maxLng, minLat, maxLat };
}

function isPointInsideAnyBuildingPoly(lng: number, lat: number, polys: BuildingPoly[]): boolean {
  for (let i = 0; i < polys.length; i++) {
    const b = polys[i];
    if (lng < b.minLng || lng > b.maxLng || lat < b.minLat || lat > b.maxLat) continue;
    if (pointInRing(lng, lat, b.ring)) return true;
  }
  return false;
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
      return 7.0;
    case 'primary':
      return 5.5;
    case 'secondary':
      return 4.6;
    case 'tertiary':
      return 3.8;
    case 'residential':
    case 'minor':
    case 'unclassified':
      return 2.9;
    case 'service':
    case 'living_street':
      return 2.2;
    case 'pedestrian':
    case 'footway':
    case 'path':
      return 1.2;
    default:
      return 2.8;
  }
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

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const hasSpaces = text.includes(' ');
  const tokens = hasSpaces ? text.split(' ') : [...text];
  const lines: string[] = [];
  let current = '';

  for (const token of tokens) {
    const candidate = current ? (hasSpaces ? `${current} ${token}` : `${current}${token}`) : token;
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

/**
 * Picks up to `count` road indices spatially distributed across the viewport
 * grid so NPCs and vehicles spread naturally across the whole screen rather
 * than clumping on a single intersection.
 */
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

  const visible = candidates.filter((idx) => roads[idx].onScreen);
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

  // Pass 1: pick one longest/best road per occupied cell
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
      const pick = entry.list[pass % entry.list.length];
      if (pass < entry.list.length && !used.has(pick)) {
        picked.push(pick);
        used.add(pick);
        addedInPass = true;
      }
    }
    if (!addedInPass) break;
    pass++;
  }

  // Pass 2: cycle remaining pool if viewport has fewer unique segments than `count`
  let cursor = 0;
  while (picked.length < count && pool.length > 0) {
    picked.push(pool[cursor % pool.length]);
    cursor++;
  }

  return picked;
}

export function CityLifeLayer({ map, selectedCountry }: CityLifeLayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const countryRef = useRef<Country | null>(selectedCountry);
  countryRef.current = selectedCountry;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!map || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sprites: TreeSprites = createTreeSprites();

    let roads: RoadSegment[] = [];
    let majorRoadIndices: number[] = [];
    let walkRoadIndices: number[] = [];
    let buildingPolys: BuildingPoly[] = [];
    let trees: TreeEntity[] = [];
    let npcs: NpcEntity[] = [];
    let vehicles: VehicleEntity[] = [];

    let activeBubble: ActiveBubble | null = null;
    let nextBubbleAt = performance.now() + 3000;
    let scanTimer: number | null = null;
    let rafId: number | null = null;
    let lastTime = performance.now();
    let isDisposed = false;
    let lastCanvasW = 0;
    let lastCanvasH = 0;
    let lastScanCenterKey = '';

    const resizeCanvas = () => {
      const parent = canvas.parentElement;
      const w = parent ? parent.clientWidth : window.innerWidth;
      const h = parent ? parent.clientHeight : window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      if (w !== lastCanvasW || h !== lastCanvasH) {
        lastCanvasW = w;
        lastCanvasH = h;
        canvas.width = Math.max(1, Math.round(w * dpr));
        canvas.height = Math.max(1, Math.round(h * dpr));
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    /**
     * Computes horizontal pixels-per-meter at two screen Y rows once per frame
     * using real map.unproject calls so every entity respects real-world meters
     * across zoom, latitude, bearing, AND pitch perspective foreshortening.
     */
    const computePxPerMeterRamp = (): {
      yTop: number;
      yBot: number;
      pxTop: number;
      pxBot: number;
      basePxPerMeter: number;
    } => {
      const cx = lastCanvasW * 0.5;
      const yTop = lastCanvasH * 0.25;
      const yBot = lastCanvasH * 0.75;

      const sampleAtY = (y: number): number => {
        const left = map.unproject([cx - 12, y]);
        const right = map.unproject([cx + 12, y]);
        const d = distMeters([left.lng, left.lat], [right.lng, right.lat]);
        if (!Number.isFinite(d) || d <= 0.05) return 0;
        return 24 / d;
      };

      const latRad = (map.getCenter().lat * Math.PI) / 180;
      const zoom = map.getZoom();
      // Exact MapLibre 512px Web Mercator fallback at map center
      const fallbackPxPerM =
        (512 * Math.pow(2, zoom)) / (40075016.686 * Math.max(0.2, Math.cos(latRad)));

      const rawTop = sampleAtY(yTop);
      const rawBot = sampleAtY(yBot);

      const pxTop =
        rawTop > 0 ? clamp(rawTop, fallbackPxPerM * 0.35, fallbackPxPerM * 2.2) : fallbackPxPerM;
      const pxBot =
        rawBot > 0 ? clamp(rawBot, fallbackPxPerM * 0.45, fallbackPxPerM * 2.6) : fallbackPxPerM;

      return { yTop, yBot, pxTop, pxBot, basePxPerMeter: fallbackPxPerM };
    };

    const pickConnectedRoad = (
      currentIdx: number,
      endCoord: LngLat,
      allowedIndices: number[],
      thresholdMeters = 18,
    ): { roadIdx: number; dir: 1 | -1 } | null => {
      const options: { roadIdx: number; dir: 1 | -1; d: number }[] = [];
      for (let i = 0; i < allowedIndices.length; i++) {
        const idx = allowedIndices[i];
        if (idx === currentIdx) continue;
        const seg = roads[idx];
        const dStart = distMeters(endCoord, seg.coords[0]);
        if (dStart < thresholdMeters) {
          options.push({ roadIdx: idx, dir: 1, d: dStart });
        } else {
          const dEnd = distMeters(endCoord, seg.coords[seg.coords.length - 1]);
          if (dEnd < thresholdMeters) {
            options.push({ roadIdx: idx, dir: -1, d: dEnd });
          }
        }
      }
      if (options.length === 0) return null;
      options.sort((a, b) => a.d - b.d);
      const bestChoices = options.slice(0, Math.min(2, options.length));
      const picked = bestChoices[Math.floor(Math.random() * bestChoices.length)];
      return { roadIdx: picked.roadIdx, dir: picked.dir };
    };

    const buildRoadSegments = (rawFeatures: maplibregl.MapGeoJSONFeature[]) => {
      const parsed: RoadSegment[] = [];
      const seenKeys = new Set<string>();
      // Strictly allowed vehicle road classes (no footway, path, pedestrian, service, track)
      const vehicleClasses = new Set([
        'primary',
        'secondary',
        'tertiary',
        'residential',
      ]);
      const walkClasses = new Set([
        'minor',
        'service',
        'residential',
        'living_street',
        'unclassified',
        'pedestrian',
        'footway',
        'path',
        'tertiary',
        'secondary',
        'primary',
      ]);

      const bounds = map.getBounds();
      const majorIds: number[] = [];
      const walkIds: number[] = [];

      for (let f = 0; f < rawFeatures.length && parsed.length < 360; f++) {
        const feat = rawFeatures[f];
        if (!feat.geometry) continue;
        const props = (feat.properties || {}) as Record<string, unknown>;
        const cls = String(props.class || '');
        if (cls === 'rail' || cls === 'transit' || cls === 'ferry') continue;

        const isVehicleRoad = vehicleClasses.has(cls);
        const isWalk = walkClasses.has(cls);
        if (!isVehicleRoad && !isWalk) continue;

        const roadHalfWidthM = getRoadHalfWidthMeters(cls);
        const lines: number[][][] =
          feat.geometry.type === 'LineString'
            ? [feat.geometry.coordinates]
            : feat.geometry.type === 'MultiLineString'
              ? feat.geometry.coordinates
              : [];

        for (const rawLine of lines) {
          if (rawLine.length < 2 || parsed.length >= 360) continue;
          const coords: LngLat[] = [];
          const cumDist: number[] = [0];
          let totalDist = 0;

          // Keep dense curve vertices (only drop near-zero duplicate vertices < 0.2m)
          for (let i = 0; i < rawLine.length; i++) {
            const pt: LngLat = [rawLine[i][0], rawLine[i][1]];
            if (coords.length > 0) {
              const d = distMeters(coords[coords.length - 1], pt);
              if (d < 0.2) continue;
              totalDist += d;
              cumDist.push(totalDist);
            }
            coords.push(pt);
          }

          if (coords.length < 2 || totalDist < 16) continue;

          const start = coords[0];
          const end = coords[coords.length - 1];
          const dedupKey = `${start[0].toFixed(5)},${start[1].toFixed(5)}|${end[0].toFixed(5)},${end[1].toFixed(5)}|${coords.length}`;
          if (seenKeys.has(dedupKey)) continue;
          seenKeys.add(dedupKey);

          const midCoord = coords[Math.floor(coords.length / 2)];
          const onScreen = coords.some((c) => bounds.contains(c));

          const idx = parsed.length;
          parsed.push({
            coords,
            cumDist,
            totalDist,
            isMajor: isVehicleRoad,
            roadHalfWidthM,
            midCoord,
            onScreen,
          });
          if (isVehicleRoad && totalDist >= 22) majorIds.push(idx);
          if (isWalk && totalDist >= 16) walkIds.push(idx);
        }
      }

      if (walkIds.length === 0 && majorIds.length > 0) {
        walkIds.push(...majorIds.slice(0, 40));
      }

      roads = parsed;
      majorRoadIndices = majorIds;
      walkRoadIndices = walkIds;
    };

    const spawnEntities = () => {
      const countryCode = countryRef.current?.code;
      const isLeft = isLeftHandTraffic(countryCode);
      const laneSign = isLeft ? -1 : 1;
      const bounds = map.getBounds();

      // --- Spawn 12 well-spread NPCs across viewport roads ---
      const npcRoads = pickSpreadRoadIndices(roads, walkRoadIndices, MAX_NPCS, bounds, 4, 3);
      const nextNpcs: NpcEntity[] = [];

      for (let i = 0; i < npcRoads.length && nextNpcs.length < MAX_NPCS; i++) {
        const roadIdx = npcRoads[i];
        const seg = roads[roadIdx];
        if (!seg) continue;

        const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
        const dist = (0.15 + ((i * 0.29) % 0.7)) * seg.totalDist;
        const sideSign = i % 2 === 0 ? 1 : -1;
        const sideOffsetM = sideSign * (seg.roadHalfWidthM + 0.85);
        const pos = sampleSegmentAtDist(seg, dist, sideOffsetM, dir);

        nextNpcs.push({
          roadIdx,
          dist,
          dir,
          speed: 1.15 + Math.random() * 0.45,
          sideOffsetM,
          shirtColor: NPC_SHIRT_COLORS[i % NPC_SHIRT_COLORS.length],
          hairColor: i % 3 === 0 ? '#3b2416' : i % 3 === 1 ? '#1e293b' : '#5b3a24',
          walkPhase: Math.random() * Math.PI * 2,
          lng: pos.lng,
          lat: pos.lat,
        });
      }
      npcs = nextNpcs;
      activeBubble = null;
      nextBubbleAt = performance.now() + 2600 + Math.random() * 2600;

      // --- Spawn 10 well-spread Vehicles (8 cars + 2 motorcycles) strictly on primary/secondary/tertiary/residential ---
      const vehRoads = pickSpreadRoadIndices(roads, majorRoadIndices, MAX_VEHICLES, bounds, 4, 3);
      const nextVehicles: VehicleEntity[] = [];
      const exactLaneOffsetM = laneSign * VEHICLE_LANE_OFFSET_M;

      for (let i = 0; i < vehRoads.length && nextVehicles.length < MAX_VEHICLES; i++) {
        const isMoto = i >= MAX_VEHICLES - 2; // 2 motorcycles
        const roadIdx = vehRoads[i];
        const seg = roads[roadIdx];
        if (!seg) continue;

        const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
        const dist = (0.12 + ((i * 0.23 + Math.random() * 0.14) % 0.76)) * seg.totalDist;
        const baseSpeed = isMoto ? 10.5 + Math.random() * 2.5 : 7.5 + Math.random() * 2.5;
        const pos = sampleSegmentAtDist(seg, dist, exactLaneOffsetM, dir);

        nextVehicles.push({
          roadIdx,
          dist,
          dir,
          baseSpeed,
          speed: baseSpeed,
          isMoto,
          color: isMoto ? MOTO_COLORS[i % MOTO_COLORS.length] : CAR_COLORS[i % CAR_COLORS.length],
          alpha: 1,
          fadeState: 'active',
          stuckTime: 0,
          hasHeading: false,
          lng: pos.lng,
          lat: pos.lat,
          nextLng: pos.nextLng,
          nextLat: pos.nextLat,
          headingRad: 0,
        });
      }
      vehicles = nextVehicles;
    };

    const scanViewportFeatures = () => {
      if (isDisposed || !map.isStyleLoaded()) return;
      const z = map.getZoom();
      if (z < SCAN_MIN_ZOOM) {
        trees = [];
        roads = [];
        majorRoadIndices = [];
        walkRoadIndices = [];
        npcs = [];
        vehicles = [];
        buildingPolys = [];
        activeBubble = null;
        return;
      }

      const center = map.getCenter();
      const centerKey = `${center.lng.toFixed(3)},${center.lat.toFixed(3)},${z.toFixed(1)}`;
      if (centerKey === lastScanCenterKey && (trees.length > 0 || roads.length > 0)) {
        return;
      }
      lastScanCenterKey = centerKey;

      let allFeatures: maplibregl.MapGeoJSONFeature[] = [];
      try {
        allFeatures = map.queryRenderedFeatures();
      } catch {
        return;
      }

      const roadFeats: maplibregl.MapGeoJSONFeature[] = [];
      const bPolys: BuildingPoly[] = [];
      const foundTrees: TreeEntity[] = [];
      const parkPolys: number[][][] = [];
      const seenTreeKeys = new Set<string>();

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

      for (let i = 0; i < allFeatures.length; i++) {
        const feat = allFeatures[i];
        const sourceLayer = feat.sourceLayer || '';
        const props = (feat.properties || {}) as Record<string, unknown>;

        if (sourceLayer === 'transportation') {
          roadFeats.push(feat);
          continue;
        }

        if (sourceLayer === 'building' && bPolys.length < 350 && feat.geometry) {
          const outerRing =
            feat.geometry.type === 'Polygon'
              ? feat.geometry.coordinates[0]
              : feat.geometry.type === 'MultiPolygon'
                ? feat.geometry.coordinates[0]?.[0]
                : null;
          if (outerRing) {
            const poly = getBuildingPoly(outerRing);
            if (poly) bPolys.push(poly);
          }
          continue;
        }

        // Direct natural=tree point features if available
        if (
          feat.geometry?.type === 'Point' &&
          (props.natural === 'tree' || props.class === 'tree' || props.subclass === 'tree') &&
          foundTrees.length < MAX_TREES
        ) {
          const [lng, lat] = feat.geometry.coordinates;
          const key = `${lng.toFixed(5)},${lat.toFixed(5)}`;
          if (!seenTreeKeys.has(key)) {
            seenTreeKeys.add(key);
            foundTrees.push({
              lng,
              lat,
              isPalm: lat >= -23 && lat <= 23,
              scaleVar: 0.9 + hashCoord(lng, lat) * 0.2,
            });
          }
          continue;
        }

        // Park / wood / forest / grass polygons for green-space tree placement
        if (
          parkPolys.length < 60 &&
          (sourceLayer === 'park' ||
            sourceLayer === 'landcover' ||
            sourceLayer === 'landuse') &&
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
              if (r && r.length >= 3 && parkPolys.length < 60) {
                parkPolys.push(r);
              }
            }
          }
        }
      }

      buildingPolys = bPolys;
      buildRoadSegments(roadFeats);

      const bounds = map.getBounds();

      const tryAddTree = (lng: number, lat: number, minGapM = 12): boolean => {
        if (foundTrees.length >= MAX_TREES) return false;
        if (!bounds.contains([lng, lat])) return false;
        if (isPointInsideAnyBuildingPoly(lng, lat, buildingPolys)) return false;
        if (isPointOnAnyRoad(lng, lat, roads, 0.9)) return false;

        // Avoid stacking two trees right on top of each other
        for (let k = 0; k < foundTrees.length; k++) {
          if (distMeters([lng, lat], [foundTrees[k].lng, foundTrees[k].lat]) < minGapM) {
            return false;
          }
        }

        const key = `${lng.toFixed(4)},${lat.toFixed(4)}`;
        if (seenTreeKeys.has(key)) return false;
        seenTreeKeys.add(key);

        foundTrees.push({
          lng,
          lat,
          isPalm: lat >= -23 && lat <= 23,
          scaleVar: 0.9 + hashCoord(lng * 3.7, lat * 2.9) * 0.22,
        });
        return true;
      };

      // Pass 1: Spread trees inside real green polygons (parks, forests, grass)
      for (let p = 0; p < parkPolys.length && foundTrees.length < MAX_TREES; p++) {
        const ring = parkPolys[p];
        const poly = getBuildingPoly(ring);
        if (!poly) continue;

        const minLng = Math.max(poly.minLng, bounds.getWest());
        const maxLng = Math.min(poly.maxLng, bounds.getEast());
        const minLat = Math.max(poly.minLat, bounds.getSouth());
        const maxLat = Math.min(poly.maxLat, bounds.getNorth());
        if (maxLng <= minLng || maxLat <= minLat) continue;

        const areaW = distMeters([minLng, minLat], [maxLng, minLat]);
        const areaH = distMeters([minLng, minLat], [minLng, maxLat]);
        if (areaW < 8 || areaH < 8) continue;

        const spacing = 22;
        const cols = Math.min(8, Math.max(2, Math.floor(areaW / spacing)));
        const rows = Math.min(8, Math.max(2, Math.floor(areaH / spacing)));

        for (let r = 0; r < rows && foundTrees.length < MAX_TREES; r++) {
          for (let c = 0; c < cols && foundTrees.length < MAX_TREES; c++) {
            const u = (c + 0.2 + hashCoord(c + p * 3.1, r + 1.7) * 0.6) / cols;
            const v = (r + 0.2 + hashCoord(r + p * 2.3, c + 4.9) * 0.6) / rows;
            const lng = minLng + (maxLng - minLng) * u;
            const lat = minLat + (maxLat - minLat) * v;
            if (!pointInRing(lng, lat, ring)) continue;
            tryAddTree(lng, lat, 13);
          }
        }
      }

      // Pass 2: Distribute street-side trees along roads so viewport reaches 40–80 trees
      // (strictly outside road asphalt and outside buildings!)
      const streetCandidates = walkRoadIndices.length > 0 ? walkRoadIndices : majorRoadIndices;
      if (streetCandidates.length > 0 && foundTrees.length < MAX_TREES) {
        const target = Math.min(MAX_TREES, Math.max(MIN_TARGET_TREES, 62));
        for (let pass = 0; pass < 3 && foundTrees.length < target; pass++) {
          for (let i = 0; i < streetCandidates.length && foundTrees.length < target; i++) {
            const seg = roads[streetCandidates[i]];
            if (!seg || !seg.onScreen) continue;
            const frac = 0.2 + pass * 0.3;
            const dist = seg.totalDist * frac;
            if (dist > seg.totalDist - 4) continue;
            const side = (i + pass) % 2 === 0 ? 1 : -1;
            const offsetM = side * (seg.roadHalfWidthM + 2.4 + (pass % 2) * 0.6);
            const pos = sampleSegmentAtDist(seg, dist, offsetM, 1);
            tryAddTree(pos.lng, pos.lat, 15);
          }
        }
      }

      // Pass 3: If dense neighborhood still under 40, place remaining trees in open gaps
      if (foundTrees.length < MIN_TARGET_TREES) {
        const west = bounds.getWest();
        const east = bounds.getEast();
        const south = bounds.getSouth();
        const north = bounds.getNorth();
        for (let attempt = 0; attempt < 240 && foundTrees.length < MIN_TARGET_TREES; attempt++) {
          const u = hashCoord(attempt * 1.37, center.lng * 10);
          const v = hashCoord(attempt * 2.13, center.lat * 10);
          const lng = west + (east - west) * (0.08 + u * 0.84);
          const lat = south + (north - south) * (0.08 + v * 0.84);
          tryAddTree(lng, lat, 12);
        }
      }

      trees = foundTrees.slice(0, MAX_TREES);
      spawnEntities();
    };

    const scheduleScan = () => {
      if (scanTimer !== null) window.clearTimeout(scanTimer);
      scanTimer = window.setTimeout(() => {
        scanTimer = null;
        scanViewportFeatures();
      }, 220);
    };

    const updateSimulation = (now: number, dt: number, zoom: number) => {
      const countryCode = countryRef.current?.code;
      const isLeft = isLeftHandTraffic(countryCode);
      const laneSign = isLeft ? -1 : 1;

      // Update NPCs (visible zoom >= 16)
      if (zoom >= MIN_NPC_ZOOM - 0.15 && npcs.length > 0) {
        for (let i = 0; i < npcs.length; i++) {
          const npc = npcs[i];
          const seg = roads[npc.roadIdx];
          if (!seg) continue;

          npc.dist += npc.speed * npc.dir * dt;
          npc.walkPhase += dt * 7.5;

          if (npc.dist >= seg.totalDist || npc.dist <= 0) {
            const endCoord =
              npc.dist >= seg.totalDist ? seg.coords[seg.coords.length - 1] : seg.coords[0];
            const turn = pickConnectedRoad(npc.roadIdx, endCoord, walkRoadIndices);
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
          const pos = sampleSegmentAtDist(activeSeg, npc.dist, npc.sideOffsetM, npc.dir);
          npc.lng = pos.lng;
          npc.lat = pos.lat;
        }

        // Schedule 1 random NPC chat bubble every 6–10 seconds lasting 4 seconds
        if (activeBubble && now >= activeBubble.expiresAt) {
          activeBubble = null;
          nextBubbleAt = now + 6000 + Math.random() * 4000;
        }
        if (!activeBubble && now >= nextBubbleAt && zoom >= MIN_NPC_ZOOM) {
          const lang = getCountryLanguage(countryCode);
          const list = NPC_PHRASES[lang];
          const phrase = list[Math.floor(Math.random() * list.length)];
          const npcIndex = Math.floor(Math.random() * npcs.length);
          activeBubble = {
            npcIndex,
            phrase,
            expiresAt: now + 4000,
          };
        }
      } else {
        activeBubble = null;
      }

      // Update Vehicles (visible zoom >= 15.5) — exact polyline interpolation, 1.8m lane offset, fade respawn on dead-end
      if (zoom >= MIN_VEHICLE_ZOOM - 0.15 && vehicles.length > 0) {
        const exactLaneOffsetM = laneSign * VEHICLE_LANE_OFFSET_M;

        const respawnVehicle = (v: VehicleEntity) => {
          const visible = majorRoadIndices.filter((idx) => roads[idx]?.onScreen);
          const pool = visible.length > 0 ? visible : majorRoadIndices;
          if (pool.length === 0) return;
          const nextIdx = pool[Math.floor(Math.random() * pool.length)];
          const nextSeg = roads[nextIdx];
          if (!nextSeg) return;
          const nextDir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
          v.roadIdx = nextIdx;
          v.dir = nextDir;
          v.dist = nextDir === 1 ? 1.5 : Math.max(1.5, nextSeg.totalDist - 1.5);
          v.speed = v.baseSpeed * 0.85;
          v.alpha = 0;
          v.fadeState = 'in';
          v.stuckTime = 0;
          v.hasHeading = false;
        };

        for (let i = 0; i < vehicles.length; i++) {
          const v = vehicles[i];
          const seg = roads[v.roadIdx];
          if (!seg) {
            respawnVehicle(v);
            continue;
          }

          if (v.fadeState === 'in') {
            v.alpha = Math.min(1, v.alpha + dt * 2.4);
            if (v.alpha >= 1) v.fadeState = 'active';
          } else if (v.fadeState === 'out') {
            v.alpha = Math.max(0, v.alpha - dt * 2.5);
            v.speed = Math.max(0, v.speed - dt * 8);
            if (v.alpha <= 0.01) {
              respawnVehicle(v);
              continue;
            }
          }

          if (v.fadeState !== 'out') {
            // Check spacing ahead in exact same road & direction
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
              const turn = pickConnectedRoad(v.roadIdx, endCoord, majorRoadIndices, 14);
              if (turn) {
                v.roadIdx = turn.roadIdx;
                v.dir = turn.dir;
                v.dist = turn.dir === 1 ? 0.5 : Math.max(0.5, roads[turn.roadIdx].totalDist - 0.5);
              } else {
                // Dead-end: fade out cleanly and respawn on another visible road (never reverse across grass)
                v.dist = clamp(v.dist, 0.2, seg.totalDist - 0.2);
                v.fadeState = 'out';
              }
            }
          }

          const activeSeg = roads[v.roadIdx];
          if (!activeSeg) continue;
          const pos = sampleSegmentAtDist(activeSeg, v.dist, exactLaneOffsetM, v.dir);
          // Smooth lookahead along the actual polyline curve for realistic corner turning
          const aheadDist = clamp(v.dist + v.dir * 3.5, 0, activeSeg.totalDist);
          const aheadPos =
            Math.abs(aheadDist - v.dist) >= 0.6
              ? sampleSegmentAtDist(activeSeg, aheadDist, exactLaneOffsetM, v.dir)
              : { lng: pos.nextLng, lat: pos.nextLat };

          v.lng = pos.lng;
          v.lat = pos.lat;
          v.nextLng = aheadPos.lng;
          v.nextLat = aheadPos.lat;

          const pA = map.project([pos.lng, pos.lat]);
          const pB = map.project([aheadPos.lng, aheadPos.lat]);
          const targetHeading = Math.atan2(pB.y - pA.y, pB.x - pA.x);

          if (!v.hasHeading) {
            v.headingRad = targetHeading;
            v.hasHeading = true;
          } else {
            // Shortest angular difference interpolation for smooth bends
            let delta = targetHeading - v.headingRad;
            while (delta > Math.PI) delta -= Math.PI * 2;
            while (delta < -Math.PI) delta += Math.PI * 2;
            v.headingRad += delta * Math.min(1, dt * 9);
          }
        }
      }
    };

    const drawVehicle = (
      x: number,
      y: number,
      headingRad: number,
      pxPerMeter: number,
      isMoto: boolean,
      color: string,
    ) => {
      const lengthPx = (isMoto ? MOTO_LENGTH_M : CAR_LENGTH_M) * pxPerMeter;
      const widthPx = (isMoto ? MOTO_WIDTH_M : CAR_WIDTH_M) * pxPerMeter;
      if (lengthPx < 1.5) return;

      const halfL = lengthPx / 2;
      const halfW = widthPx / 2;
      const radius = Math.max(0.6, widthPx * 0.28);

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(headingRad);

      if (isMoto) {
        // Tight shadow strictly inside bike footprint
        ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
        ctx.beginPath();
        ctx.ellipse(0, widthPx * 0.22, halfL * 0.92, halfW * 0.92, 0, 0, Math.PI * 2);
        ctx.fill();

        // Slim bike body
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(-halfL, -halfW * 0.65, lengthPx, widthPx * 1.3 * 0.65, radius);
        ctx.fill();

        // Tiny wheels
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-halfL * 1.02, -widthPx * 0.18, lengthPx * 0.26, widthPx * 0.36);
        ctx.fillRect(halfL * 0.45, -widthPx * 0.18, lengthPx * 0.26, widthPx * 0.36);

        // Rider helmet (proportional ~0.3m diameter)
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(-lengthPx * 0.05, 0, Math.max(0.8, 0.22 * pxPerMeter), 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Tight shadow matching car body footprint
        ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
        ctx.beginPath();
        ctx.roundRect(-halfL, -halfW + Math.max(0.6, 0.18 * pxPerMeter), lengthPx, widthPx, radius);
        ctx.fill();

        // Rounded car body (exact 4.2m × 1.8m)
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(-halfL, -halfW, lengthPx, widthPx, radius);
        ctx.fill();

        if (lengthPx >= 4) {
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.2)';
          ctx.lineWidth = Math.max(0.4, 0.08 * pxPerMeter);
          ctx.stroke();

          // Tinted windshield / cabin band
          const cabinL = lengthPx * 0.54;
          const cabinW = widthPx * 0.8;
          ctx.fillStyle = '#334155';
          ctx.beginPath();
          ctx.roundRect(-cabinL * 0.52, -cabinW / 2, cabinL, cabinW, Math.max(0.5, widthPx * 0.14));
          ctx.fill();

          // Bright roof panel
          ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
          ctx.beginPath();
          ctx.roundRect(
            -cabinL * 0.36,
            -cabinW * 0.38,
            cabinL * 0.62,
            cabinW * 0.76,
            Math.max(0.4, widthPx * 0.1),
          );
          ctx.fill();

          // Crisp headlights
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(halfL - lengthPx * 0.07, -halfW * 0.78, lengthPx * 0.07, widthPx * 0.24);
          ctx.fillRect(halfL - lengthPx * 0.07, halfW * 0.54, lengthPx * 0.07, widthPx * 0.24);

          // Taillights
          ctx.fillStyle = '#f43f5e';
          ctx.fillRect(-halfL, -halfW * 0.78, lengthPx * 0.06, widthPx * 0.22);
          ctx.fillRect(-halfL, halfW * 0.56, lengthPx * 0.06, widthPx * 0.22);
        }
      }

      ctx.restore();
    };

    const drawNpc = (
      x: number,
      y: number,
      pxPerMeter: number,
      walkPhase: number,
      shirtColor: string,
      hairColor: string,
    ) => {
      // Visual height = 1.7m * 1.4 = 2.38m for crisp readability at zoom 18-19 (still smaller than houses)
      const h = NPC_HEIGHT_M * NPC_VISUAL_SCALE * pxPerMeter;
      if (h < 1.2) return;

      const bodyW = h * 0.34;
      const bob = Math.abs(Math.sin(walkPhase)) * h * 0.06;
      const stride = Math.sin(walkPhase) * h * 0.1;

      ctx.save();
      ctx.translate(x, y);

      // Tight contact shadow directly under feet (never wider than shoulders)
      ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, 0, bodyW * 0.55, Math.max(0.5, bodyW * 0.2), 0, 0, Math.PI * 2);
      ctx.fill();

      // Tiny walking legs touching y = 0
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(0.6, h * 0.1);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-bodyW * 0.22, -h * 0.34);
      ctx.lineTo(-bodyW * 0.22 - stride * 0.45, 0);
      ctx.moveTo(bodyW * 0.22, -h * 0.34);
      ctx.lineTo(bodyW * 0.22 + stride * 0.45, 0);
      ctx.stroke();

      // Torso / shirt
      ctx.fillStyle = shirtColor;
      ctx.beginPath();
      ctx.roundRect(-bodyW / 2, -h * 0.72 - bob, bodyW, h * 0.42, bodyW * 0.32);
      ctx.fill();

      // Head
      const headR = h * 0.15;
      const headY = -h * 0.85 - bob;
      ctx.fillStyle = '#f8d5b8';
      ctx.beginPath();
      ctx.arc(0, headY, headR, 0, Math.PI * 2);
      ctx.fill();

      // Hair cap
      ctx.fillStyle = hairColor;
      ctx.beginPath();
      ctx.arc(0, headY - headR * 0.15, headR * 0.98, Math.PI, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    const drawSpeechBubble = (x: number, y: number, phrase: NpcPhrase, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;

      const maxBubbleW = Math.min(220, lastCanvasW - 36);
      const padX = 11;
      const padY = 8;

      ctx.font = '700 11.5px "Plus Jakarta Sans", sans-serif';
      const localLines = wrapTextLines(ctx, phrase.local, maxBubbleW - padX * 2, 2);

      ctx.font = '500 9.5px "Plus Jakarta Sans", sans-serif';
      const enLines = wrapTextLines(ctx, phrase.en, maxBubbleW - padX * 2, 2);

      let widest = 0;
      ctx.font = '700 11.5px "Plus Jakarta Sans", sans-serif';
      for (const l of localLines) widest = Math.max(widest, ctx.measureText(l).width);
      ctx.font = '500 9.5px "Plus Jakarta Sans", sans-serif';
      for (const l of enLines) widest = Math.max(widest, ctx.measureText(l).width);

      const boxW = Math.min(maxBubbleW, Math.max(96, widest + padX * 2));
      const boxH = padY * 2 + localLines.length * 14 + enLines.length * 12 + 3;

      const bx = clamp(x - boxW / 2, 8, lastCanvasW - boxW - 8);
      const by = clamp(y - boxH - 10, 62, lastCanvasH - boxH - 104);

      // Shadow + crisp white card
      ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.97)';
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 12);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      ctx.strokeStyle = 'rgba(13, 148, 136, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Pointer triangle
      const tipX = clamp(x, bx + 14, bx + boxW - 14);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.97)';
      ctx.beginPath();
      ctx.moveTo(tipX - 5, by + boxH - 0.5);
      ctx.lineTo(tipX + 5, by + boxH - 0.5);
      ctx.lineTo(tipX, by + boxH + 6);
      ctx.closePath();
      ctx.fill();

      // Local sentence
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.font = '700 11.5px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#0f172a';
      let cursorY = by + padY;
      for (const line of localLines) {
        ctx.fillText(line, bx + padX, cursorY);
        cursorY += 14;
      }

      // English translation subtitle
      cursorY += 3;
      ctx.font = '500 9.5px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#64748b';
      for (const line of enLines) {
        ctx.fillText(line, bx + padX, cursorY);
        cursorY += 12;
      }

      ctx.restore();
    };

    const renderFrame = (now: number) => {
      if (isDisposed || document.hidden) {
        rafId = null;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const zoom = map.getZoom();
      ctx.clearRect(0, 0, lastCanvasW, lastCanvasH);

      if (zoom >= SCAN_MIN_ZOOM) {
        updateSimulation(now, dt, zoom);

        const { yTop, yBot, pxTop, pxBot } = computePxPerMeterRamp();
        const getPxPerMeterAtY = (y: number): number => {
          const t = clamp((y - yTop) / Math.max(1, yBot - yTop), -0.35, 1.45);
          return Math.max(0.05, pxTop + (pxBot - pxTop) * t);
        };

        const treeAlpha = smoothstep(MIN_TREE_ZOOM - 0.15, MIN_TREE_ZOOM + 0.25, zoom);
        const vehicleAlpha = smoothstep(MIN_VEHICLE_ZOOM - 0.15, MIN_VEHICLE_ZOOM + 0.2, zoom);
        const npcAlpha = smoothstep(MIN_NPC_ZOOM - 0.15, MIN_NPC_ZOOM + 0.2, zoom);

        type RenderItem = {
          sortY: number;
          draw: () => void;
        };
        const items: RenderItem[] = [];

        // Queue Trees (max 80, real-world height 6m broadleaf / 8m palm, bottom-anchored)
        if (treeAlpha > 0.01 && trees.length > 0) {
          for (let i = 0; i < trees.length; i++) {
            const t = trees[i];
            const p = map.project([t.lng, t.lat]);
            if (p.x < -40 || p.x > lastCanvasW + 40 || p.y < -50 || p.y > lastCanvasH + 50) continue;

            const ppm = getPxPerMeterAtY(p.y);
            const realHeightM = (t.isPalm ? TREE_PALM_HEIGHT_M : TREE_BROADLEAF_HEIGHT_M) * t.scaleVar;
            const sprite = t.isPalm ? sprites.palm : sprites.broadleaf;
            const drawH = realHeightM * ppm;
            const drawW = drawH * (sprite.width / sprite.height);

            items.push({
              sortY: p.y,
              draw: () => {
                ctx.globalAlpha = treeAlpha;
                // Anchor exact bottom edge of trunk to ground point (p.x, p.y)
                ctx.drawImage(sprite, p.x - drawW / 2, p.y - drawH, drawW, drawH);
              },
            });
          }
        }

        // Queue Vehicles (max 10, real-world 4.2m×1.8m car / 2.0m motor, with smooth fade-out/in alpha)
        if (vehicleAlpha > 0.01 && vehicles.length > 0) {
          for (let i = 0; i < vehicles.length; i++) {
            const v = vehicles[i];
            if (v.alpha <= 0.01) continue;
            const p = map.project([v.lng, v.lat]);
            if (p.x < -30 || p.x > lastCanvasW + 30 || p.y < -30 || p.y > lastCanvasH + 30) continue;
            const ppm = getPxPerMeterAtY(p.y);

            items.push({
              sortY: p.y,
              draw: () => {
                ctx.globalAlpha = vehicleAlpha * v.alpha;
                drawVehicle(p.x, p.y, v.headingRad, ppm, v.isMoto, v.color);
              },
            });
          }
        }

        // Queue NPCs (max 12, 1.4x visual height = 2.38m, feet anchored strictly to ground)
        let talkingBubbleCoords: { x: number; y: number; phrase: NpcPhrase } | null = null;
        if (npcAlpha > 0.01 && npcs.length > 0) {
          for (let i = 0; i < npcs.length; i++) {
            const n = npcs[i];
            const p = map.project([n.lng, n.lat]);
            if (p.x < -24 || p.x > lastCanvasW + 24 || p.y < -30 || p.y > lastCanvasH + 24) continue;
            const ppm = getPxPerMeterAtY(p.y);

            items.push({
              sortY: p.y,
              draw: () => {
                ctx.globalAlpha = npcAlpha;
                drawNpc(p.x, p.y, ppm, n.walkPhase, n.shirtColor, n.hairColor);
              },
            });

            if (activeBubble && activeBubble.npcIndex === i) {
              talkingBubbleCoords = {
                x: p.x,
                y: p.y - NPC_HEIGHT_M * NPC_VISUAL_SCALE * ppm,
                phrase: activeBubble.phrase,
              };
            }
          }
        }

        // Depth-sort back to front
        items.sort((a, b) => a.sortY - b.sortY);
        for (let i = 0; i < items.length; i++) {
          items[i].draw();
        }
        ctx.globalAlpha = 1;

        // Render active chat bubble cleanly above talking NPC
        if (talkingBubbleCoords && activeBubble) {
          const remaining = activeBubble.expiresAt - now;
          const fadeOut = remaining < 350 ? clamp(remaining / 350, 0, 1) : 1;
          const elapsed = 4000 - remaining;
          const fadeIn = elapsed < 220 ? clamp(elapsed / 220, 0, 1) : 1;
          drawSpeechBubble(
            talkingBubbleCoords.x,
            talkingBubbleCoords.y,
            talkingBubbleCoords.phrase,
            Math.min(fadeIn, fadeOut) * npcAlpha,
          );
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

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    map.on('moveend', scheduleScan);
    map.on('zoomend', scheduleScan);

    if (map.isStyleLoaded()) {
      scanViewportFeatures();
    } else {
      map.once('load', scanViewportFeatures);
    }

    lastTime = performance.now();
    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      isDisposed = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (scanTimer !== null) window.clearTimeout(scanTimer);
      window.removeEventListener('resize', resizeCanvas);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      map.off('moveend', scheduleScan);
      map.off('zoomend', scheduleScan);
    };
  }, [map]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 w-full h-full"
    />
  );
}
