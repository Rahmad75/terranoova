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

const MAX_TREES = 80;
const MAX_NPCS = 12;
const MAX_VEHICLES = 10; // 8 cars + 2 motorcycles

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
  cumDist: number[]; // approximate meters
  totalDist: number;
  isMajor: boolean;
}

interface BuildingBBox {
  minLng: number;
  maxLng: number;
  minLat: number;
  maxLat: number;
}

interface TreeEntity {
  lng: number;
  lat: number;
  isPalm: boolean;
  scale: number;
}

interface NpcEntity {
  roadIdx: number;
  dist: number;
  dir: 1 | -1;
  speed: number; // meters per second
  sideOffset: number; // meters
  shirtColor: string;
  hairColor: string;
  walkPhase: number;
  lng: number;
  lat: number;
  headingRad: number;
}

interface VehicleEntity {
  roadIdx: number;
  dist: number;
  dir: 1 | -1;
  baseSpeed: number; // meters per second
  speed: number;
  isMoto: boolean;
  color: string;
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

function getBBoxOfRing(ring: number[][]): BuildingBBox | null {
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
  return { minLng, maxLng, minLat, maxLat };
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

  // Right-hand perpendicular vector relative to travel direction (uy, -ux)
  const rx = uy;
  const ry = -ux;

  const offsetX = rx * sideOffsetMeters;
  const offsetY = ry * sideOffsetMeters;

  const lng = baseLng + offsetX / (111320 * cosLat);
  const lat = baseLat + offsetY / 110540;

  const nextLng = lng + (ux * 6) / (111320 * cosLat);
  const nextLat = lat + (uy * 6) / 110540;

  return { lng, lat, nextLng, nextLat };
}

function isPointInsideAnyBuilding(lng: number, lat: number, boxes: BuildingBBox[]): boolean {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (lng >= b.minLng && lng <= b.maxLng && lat >= b.minLat && lat <= b.maxLat) {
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
    let buildingBoxes: BuildingBBox[] = [];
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

    const pickConnectedRoad = (
      currentIdx: number,
      endCoord: LngLat,
      allowedIndices: number[],
    ): { roadIdx: number; dir: 1 | -1 } | null => {
      let best: { roadIdx: number; dir: 1 | -1; d: number } | null = null;
      const threshold = 22; // meters
      for (let i = 0; i < allowedIndices.length; i++) {
        const idx = allowedIndices[i];
        if (idx === currentIdx) continue;
        const seg = roads[idx];
        const dStart = distMeters(endCoord, seg.coords[0]);
        if (dStart < threshold && (!best || dStart < best.d)) {
          best = { roadIdx: idx, dir: 1, d: dStart };
        }
        const dEnd = distMeters(endCoord, seg.coords[seg.coords.length - 1]);
        if (dEnd < threshold && (!best || dEnd < best.d)) {
          best = { roadIdx: idx, dir: -1, d: dEnd };
        }
      }
      return best ? { roadIdx: best.roadIdx, dir: best.dir } : null;
    };

    const buildRoadSegments = (rawFeatures: maplibregl.MapGeoJSONFeature[]) => {
      const parsed: RoadSegment[] = [];
      const seenKeys = new Set<string>();
      const majorClasses = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);
      const walkClasses = new Set([
        'minor',
        'service',
        'residential',
        'pedestrian',
        'footway',
        'path',
        'tertiary',
        'secondary',
        'primary',
      ]);

      const majorIds: number[] = [];
      const walkIds: number[] = [];

      for (let f = 0; f < rawFeatures.length && parsed.length < 220; f++) {
        const feat = rawFeatures[f];
        if (!feat.geometry) continue;
        const props = (feat.properties || {}) as Record<string, unknown>;
        const cls = String(props.class || '');
        if (cls === 'rail' || cls === 'transit' || cls === 'ferry') continue;

        const isMajor = majorClasses.has(cls);
        const isWalk = walkClasses.has(cls);
        if (!isMajor && !isWalk) continue;

        const lines: number[][][] =
          feat.geometry.type === 'LineString'
            ? [feat.geometry.coordinates]
            : feat.geometry.type === 'MultiLineString'
              ? feat.geometry.coordinates
              : [];

        for (const rawLine of lines) {
          if (rawLine.length < 2 || parsed.length >= 220) continue;
          const coords: LngLat[] = [];
          const cumDist: number[] = [0];
          let totalDist = 0;

          for (let i = 0; i < rawLine.length; i++) {
            const pt: LngLat = [rawLine[i][0], rawLine[i][1]];
            if (coords.length > 0) {
              const d = distMeters(coords[coords.length - 1], pt);
              if (d < 1.5) continue;
              totalDist += d;
              cumDist.push(totalDist);
            }
            coords.push(pt);
          }

          if (coords.length < 2 || totalDist < 28) continue;

          const start = coords[0];
          const end = coords[coords.length - 1];
          const dedupKey = `${start[0].toFixed(4)},${start[1].toFixed(4)}|${end[0].toFixed(4)},${end[1].toFixed(4)}`;
          if (seenKeys.has(dedupKey)) continue;
          seenKeys.add(dedupKey);

          const idx = parsed.length;
          parsed.push({ coords, cumDist, totalDist, isMajor });
          if (isMajor) majorIds.push(idx);
          if (isWalk) walkIds.push(idx);
        }
      }

      // Fallback if viewport only has minor/residential streets
      if (majorIds.length === 0 && walkIds.length > 0) {
        majorIds.push(...walkIds.slice(0, 40));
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
      const laneSign = isLeft ? -1 : 1; // right-hand perpendicular sign relative to heading

      // Spawn up to 12 NPCs
      const nextNpcs: NpcEntity[] = [];
      if (walkRoadIndices.length > 0) {
        for (let i = 0; i < MAX_NPCS; i++) {
          const roadIdx = walkRoadIndices[(i * 7 + Math.floor(Math.random() * 5)) % walkRoadIndices.length];
          const seg = roads[roadIdx];
          if (!seg) continue;
          const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
          const dist = (0.1 + ((i * 0.27 + Math.random() * 0.2) % 0.8)) * seg.totalDist;
          const sideOffset = (i % 2 === 0 ? 1 : -1) * (4.2 + (i % 3) * 0.4);
          const pos = sampleSegmentAtDist(seg, dist, sideOffset, dir);

          nextNpcs.push({
            roadIdx,
            dist,
            dir,
            speed: 1.15 + Math.random() * 0.55,
            sideOffset,
            shirtColor: NPC_SHIRT_COLORS[i % NPC_SHIRT_COLORS.length],
            hairColor: i % 3 === 0 ? '#3b2416' : i % 3 === 1 ? '#1e293b' : '#5b3a24',
            walkPhase: Math.random() * Math.PI * 2,
            lng: pos.lng,
            lat: pos.lat,
            headingRad: 0,
          });
        }
      }
      npcs = nextNpcs;
      activeBubble = null;
      nextBubbleAt = performance.now() + 2500 + Math.random() * 3000;

      // Spawn up to 10 Vehicles (8 cars + 2 motorcycles)
      const nextVehicles: VehicleEntity[] = [];
      if (majorRoadIndices.length > 0) {
        for (let i = 0; i < MAX_VEHICLES; i++) {
          const isMoto = i >= MAX_VEHICLES - 2; // 2 motorcycles
          const roadIdx = majorRoadIndices[(i * 5 + Math.floor(Math.random() * 3)) % majorRoadIndices.length];
          const seg = roads[roadIdx];
          if (!seg) continue;
          const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
          const dist = (0.08 + ((i * 0.19 + Math.random() * 0.18) % 0.82)) * seg.totalDist;
          const baseSpeed = isMoto ? 8.8 + Math.random() * 2.2 : 6.0 + Math.random() * 2.0;
          const laneOffset = laneSign * (isMoto ? 1.85 : 2.35);
          const pos = sampleSegmentAtDist(seg, dist, laneOffset, dir);

          nextVehicles.push({
            roadIdx,
            dist,
            dir,
            baseSpeed,
            speed: baseSpeed,
            isMoto,
            color: isMoto ? MOTO_COLORS[i % MOTO_COLORS.length] : CAR_COLORS[i % CAR_COLORS.length],
            lng: pos.lng,
            lat: pos.lat,
            nextLng: pos.nextLng,
            nextLat: pos.nextLat,
            headingRad: 0,
          });
        }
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
        buildingBoxes = [];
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
      const bBoxes: BuildingBBox[] = [];
      const foundTrees: TreeEntity[] = [];
      const parkPolys: number[][][] = [];
      const seenTreeKeys = new Set<string>();

      const greenClasses = new Set(['wood', 'forest', 'park', 'grass', 'garden', 'recreation_ground', 'cemetery']);

      for (let i = 0; i < allFeatures.length; i++) {
        const feat = allFeatures[i];
        const sourceLayer = feat.sourceLayer || '';
        const props = (feat.properties || {}) as Record<string, unknown>;

        if (sourceLayer === 'transportation') {
          roadFeats.push(feat);
          continue;
        }

        if (sourceLayer === 'building' && bBoxes.length < 180 && feat.geometry) {
          const outerRing =
            feat.geometry.type === 'Polygon'
              ? feat.geometry.coordinates[0]
              : feat.geometry.type === 'MultiPolygon'
                ? feat.geometry.coordinates[0]?.[0]
                : null;
          if (outerRing) {
            const box = getBBoxOfRing(outerRing);
            if (box) bBoxes.push(box);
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
              scale: 0.85 + hashCoord(lng, lat) * 0.32,
            });
          }
          continue;
        }

        // Park / wood / forest / grass polygons for organic tree placement
        if (
          parkPolys.length < 36 &&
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
              if (r && r.length >= 3 && parkPolys.length < 36) {
                parkPolys.push(r);
              }
            }
          }
        }
      }

      buildingBoxes = bBoxes;

      // Sample deterministic tree spots inside real park/forest polygons up to MAX_TREES (80)
      const bounds = map.getBounds();
      for (let p = 0; p < parkPolys.length && foundTrees.length < MAX_TREES; p++) {
        const ring = parkPolys[p];
        const box = getBBoxOfRing(ring);
        if (!box) continue;

        const minLng = Math.max(box.minLng, bounds.getWest());
        const maxLng = Math.min(box.maxLng, bounds.getEast());
        const minLat = Math.max(box.minLat, bounds.getSouth());
        const maxLat = Math.min(box.maxLat, bounds.getNorth());
        if (maxLng <= minLng || maxLat <= minLat) continue;

        const areaW = distMeters([minLng, minLat], [maxLng, minLat]);
        const areaH = distMeters([minLng, minLat], [minLng, maxLat]);
        if (areaW < 18 || areaH < 18) continue;

        const spacing = 36; // meters between sampled trees
        const cols = Math.min(7, Math.max(2, Math.floor(areaW / spacing)));
        const rows = Math.min(7, Math.max(2, Math.floor(areaH / spacing)));

        for (let r = 0; r < rows && foundTrees.length < MAX_TREES; r++) {
          for (let c = 0; c < cols && foundTrees.length < MAX_TREES; c++) {
            const u = (c + 0.2 + hashCoord(c + p * 3.1, r + 1.7) * 0.6) / cols;
            const v = (r + 0.2 + hashCoord(r + p * 2.3, c + 4.9) * 0.6) / rows;
            const lng = minLng + (maxLng - minLng) * u;
            const lat = minLat + (maxLat - minLat) * v;

            if (!pointInRing(lng, lat, ring)) continue;
            const key = `${lng.toFixed(4)},${lat.toFixed(4)}`;
            if (seenTreeKeys.has(key)) continue;
            seenTreeKeys.add(key);

            foundTrees.push({
              lng,
              lat,
              isPalm: lat >= -23 && lat <= 23,
              scale: 0.78 + hashCoord(lng * 3, lat * 3) * 0.36,
            });
          }
        }
      }

      // If downtown viewport has zero green polygons, scatter a few subtle street-side trees near roads
      trees = foundTrees.slice(0, MAX_TREES);

      buildRoadSegments(roadFeats);

      // Re-add a few sidewalk palms/trees if park scan found almost none
      if (trees.length < 12 && walkRoadIndices.length > 0) {
        const cap = Math.min(MAX_TREES, 22);
        for (let i = 0; i < walkRoadIndices.length && trees.length < cap; i++) {
          const seg = roads[walkRoadIndices[i]];
          const side = i % 2 === 0 ? 7.5 : -7.5;
          const pos = sampleSegmentAtDist(seg, seg.totalDist * 0.45, side, 1);
          if (!isPointInsideAnyBuilding(pos.lng, pos.lat, buildingBoxes)) {
            trees.push({
              lng: pos.lng,
              lat: pos.lat,
              isPalm: pos.lat >= -23 && pos.lat <= 23,
              scale: 0.8 + hashCoord(pos.lng, pos.lat) * 0.28,
            });
          }
        }
      }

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

      // Update NPCs (only when >= 15.85 to save CPU)
      if (zoom >= MIN_NPC_ZOOM - 0.15 && npcs.length > 0) {
        for (let i = 0; i < npcs.length; i++) {
          const npc = npcs[i];
          const seg = roads[npc.roadIdx];
          if (!seg) continue;

          npc.dist += npc.speed * npc.dir * dt;
          npc.walkPhase += dt * 7.5;

          if (npc.dist >= seg.totalDist || npc.dist <= 0) {
            const endCoord = npc.dist >= seg.totalDist ? seg.coords[seg.coords.length - 1] : seg.coords[0];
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
          const pos = sampleSegmentAtDist(activeSeg, npc.dist, npc.sideOffset, npc.dir);
          npc.lng = pos.lng;
          npc.lat = pos.lat;

          const pA = map.project([pos.lng, pos.lat]);
          const pB = map.project([pos.nextLng, pos.nextLat]);
          npc.headingRad = Math.atan2(pB.y - pA.y, pB.x - pA.x);
        }

        // Schedule 1 random NPC speech bubble every 6–10 seconds lasting 4 seconds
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

      // Update Vehicles (only when >= 15.35)
      if (zoom >= MIN_VEHICLE_ZOOM - 0.15 && vehicles.length > 0) {
        for (let i = 0; i < vehicles.length; i++) {
          const v = vehicles[i];
          const seg = roads[v.roadIdx];
          if (!seg) continue;

          const laneOffset = laneSign * (v.isMoto ? 1.85 : 2.35);

          // Lookahead collision check against buildings and other vehicles in same lane
          const lookaheadDist = clamp(v.dist + v.dir * (v.isMoto ? 9 : 13), 0, seg.totalDist);
          const ahead = sampleSegmentAtDist(seg, lookaheadDist, laneOffset, v.dir);
          let blocked = isPointInsideAnyBuilding(ahead.lng, ahead.lat, buildingBoxes);

          if (!blocked) {
            for (let j = 0; j < vehicles.length; j++) {
              if (i === j) continue;
              const other = vehicles[j];
              if (other.roadIdx === v.roadIdx && other.dir === v.dir) {
                const gap = (other.dist - v.dist) * v.dir;
                if (gap > 0 && gap < (v.isMoto ? 10 : 14)) {
                  blocked = true;
                  break;
                }
              }
            }
          }

          const targetSpeed = blocked ? 0 : v.baseSpeed;
          // Smooth braking / acceleration
          v.speed += (targetSpeed - v.speed) * Math.min(1, dt * 4.5);
          v.dist += v.speed * v.dir * dt;

          if (v.dist >= seg.totalDist || v.dist <= 0) {
            const endCoord = v.dist >= seg.totalDist ? seg.coords[seg.coords.length - 1] : seg.coords[0];
            const turn = pickConnectedRoad(v.roadIdx, endCoord, majorRoadIndices);
            if (turn) {
              v.roadIdx = turn.roadIdx;
              v.dir = turn.dir;
              v.dist = turn.dir === 1 ? 1.5 : roads[turn.roadIdx].totalDist - 1.5;
            } else {
              v.dir = v.dir === 1 ? -1 : 1;
              v.dist = clamp(v.dist, 0.5, seg.totalDist - 0.5);
            }
          }

          const activeSeg = roads[v.roadIdx];
          const pos = sampleSegmentAtDist(activeSeg, v.dist, laneOffset, v.dir);
          v.lng = pos.lng;
          v.lat = pos.lat;
          v.nextLng = pos.nextLng;
          v.nextLat = pos.nextLat;

          const pA = map.project([pos.lng, pos.lat]);
          const pB = map.project([pos.nextLng, pos.nextLat]);
          v.headingRad = Math.atan2(pB.y - pA.y, pB.x - pA.x);
        }
      }
    };

    const drawVehicle = (
      x: number,
      y: number,
      headingRad: number,
      scale: number,
      isMoto: boolean,
      color: string,
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(headingRad);
      ctx.scale(scale, scale);

      if (isMoto) {
        // Shadow
        ctx.fillStyle = 'rgba(15,23,42,0.22)';
        ctx.beginPath();
        ctx.ellipse(0, 2.5, 7, 3, 0, 0, Math.PI * 2);
        ctx.fill();

        // Wheels
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-7, -1.6, 3.6, 3.2);
        ctx.fillRect(3.4, -1.6, 3.6, 3.2);

        // Bike body
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(-5.5, -2.1, 11, 4.2, 2);
        ctx.fill();

        // Handlebar
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(3.2, -3.8);
        ctx.lineTo(3.2, 3.8);
        ctx.stroke();

        // Rider helmet
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(-0.5, 0, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      } else {
        // Soft ground shadow
        ctx.fillStyle = 'rgba(15,23,42,0.22)';
        ctx.beginPath();
        ctx.roundRect(-12, -5.5, 24, 13, 4);
        ctx.fill();

        // 4 wheels
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-9.5, -7.2, 5.2, 2.1);
        ctx.fillRect(4.3, -7.2, 5.2, 2.1);
        ctx.fillRect(-9.5, 5.1, 5.2, 2.1);
        ctx.fillRect(4.3, 5.1, 5.2, 2.1);

        // Rounded car body
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(-12, -6.2, 24, 12.4, 3.8);
        ctx.fill();
        ctx.strokeStyle = 'rgba(15,23,42,0.18)';
        ctx.lineWidth = 0.9;
        ctx.stroke();

        // Cabin windshield & rear glass
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.roundRect(-6.5, -4.6, 12.5, 9.2, 2.2);
        ctx.fill();

        // Bright cabin roof
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.beginPath();
        ctx.roundRect(-4.4, -3.7, 7.6, 7.4, 1.5);
        ctx.fill();

        // Headlights
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(10.8, -4.6, 1.4, 2.6);
        ctx.fillRect(10.8, 2.0, 1.4, 2.6);

        // Taillights
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(-12.2, -4.6, 1.2, 2.4);
        ctx.fillRect(-12.2, 2.2, 1.2, 2.4);
      }

      ctx.restore();
    };

    const drawNpc = (
      x: number,
      y: number,
      scale: number,
      walkPhase: number,
      shirtColor: string,
      hairColor: string,
    ) => {
      const bob = Math.abs(Math.sin(walkPhase)) * 1.8 * scale;
      const stride = Math.sin(walkPhase) * 2.2 * scale;

      ctx.save();
      ctx.translate(x, y);

      // Soft ground shadow
      ctx.fillStyle = 'rgba(15,23,42,0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 1.5 * scale, 4.8 * scale, 2.2 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tiny walking legs
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1.5, 2.2 * scale);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-1.4 * scale, -3.5 * scale);
      ctx.lineTo((-1.4 - stride * 0.4) * scale, 0.5 * scale);
      ctx.moveTo(1.4 * scale, -3.5 * scale);
      ctx.lineTo((1.4 + stride * 0.4) * scale, 0.5 * scale);
      ctx.stroke();

      // Body/shirt
      ctx.fillStyle = shirtColor;
      ctx.beginPath();
      ctx.roundRect(-3.6 * scale, -10.5 * scale - bob, 7.2 * scale, 7.5 * scale, 2.5 * scale);
      ctx.fill();

      // Head
      ctx.fillStyle = '#f8d5b8';
      ctx.beginPath();
      ctx.arc(0, -13.2 * scale - bob, 3.2 * scale, 0, Math.PI * 2);
      ctx.fill();

      // Hair cap
      ctx.fillStyle = hairColor;
      ctx.beginPath();
      ctx.arc(0, -14.1 * scale - bob, 3.1 * scale, Math.PI, Math.PI * 2);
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

      const bx = clamp(x - boxW / 2, 10, lastCanvasW - boxW - 10);
      const by = clamp(y - boxH - 22, 68, lastCanvasH - boxH - 110);

      // Shadow + white card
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

      // English subtitle translation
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

        const treeAlpha = smoothstep(MIN_TREE_ZOOM - 0.15, MIN_TREE_ZOOM + 0.25, zoom);
        const vehicleAlpha = smoothstep(MIN_VEHICLE_ZOOM - 0.15, MIN_VEHICLE_ZOOM + 0.2, zoom);
        const npcAlpha = smoothstep(MIN_NPC_ZOOM - 0.15, MIN_NPC_ZOOM + 0.2, zoom);

        const zoomFactor = Math.pow(2, clamp(zoom - 16, -1.5, 2.2) * 0.55);

        type RenderItem = {
          sortY: number;
          draw: () => void;
        };
        const items: RenderItem[] = [];

        // Queue Trees (max 80)
        if (treeAlpha > 0.01 && trees.length > 0) {
          for (let i = 0; i < trees.length; i++) {
            const t = trees[i];
            const p = map.project([t.lng, t.lat]);
            if (p.x < -50 || p.x > lastCanvasW + 50 || p.y < -60 || p.y > lastCanvasH + 60) continue;

            const perspective = 0.66 + clamp(p.y / Math.max(1, lastCanvasH), 0, 1) * 0.52;
            const s = t.scale * zoomFactor * perspective * 0.62;
            const sprite = t.isPalm ? sprites.palm : sprites.broadleaf;
            const drawW = sprite.width * s;
            const drawH = sprite.height * s;

            items.push({
              sortY: p.y,
              draw: () => {
                ctx.globalAlpha = treeAlpha;
                ctx.drawImage(sprite, p.x - drawW / 2, p.y - drawH * 0.89, drawW, drawH);
              },
            });
          }
        }

        // Queue Vehicles (max 10)
        if (vehicleAlpha > 0.01 && vehicles.length > 0) {
          for (let i = 0; i < vehicles.length; i++) {
            const v = vehicles[i];
            const p = map.project([v.lng, v.lat]);
            if (p.x < -40 || p.x > lastCanvasW + 40 || p.y < -40 || p.y > lastCanvasH + 40) continue;
            const perspective = 0.72 + clamp(p.y / Math.max(1, lastCanvasH), 0, 1) * 0.42;
            const vScale = zoomFactor * perspective * 0.86;
            items.push({
              sortY: p.y,
              draw: () => {
                ctx.globalAlpha = vehicleAlpha;
                drawVehicle(p.x, p.y, v.headingRad, vScale, v.isMoto, v.color);
              },
            });
          }
        }

        // Queue NPCs (max 12)
        let talkingBubbleCoords: { x: number; y: number; phrase: NpcPhrase } | null = null;
        if (npcAlpha > 0.01 && npcs.length > 0) {
          for (let i = 0; i < npcs.length; i++) {
            const n = npcs[i];
            const p = map.project([n.lng, n.lat]);
            if (p.x < -30 || p.x > lastCanvasW + 30 || p.y < -40 || p.y > lastCanvasH + 30) continue;
            const perspective = 0.75 + clamp(p.y / Math.max(1, lastCanvasH), 0, 1) * 0.36;
            const nScale = zoomFactor * perspective * 0.92;

            items.push({
              sortY: p.y,
              draw: () => {
                ctx.globalAlpha = npcAlpha;
                drawNpc(p.x, p.y, nScale, n.walkPhase, n.shirtColor, n.hairColor);
              },
            });

            if (activeBubble && activeBubble.npcIndex === i) {
              talkingBubbleCoords = { x: p.x, y: p.y - 6 * nScale, phrase: activeBubble.phrase };
            }
          }
        }

        // Depth-sort back to front
        items.sort((a, b) => a.sortY - b.sortY);
        for (let i = 0; i < items.length; i++) {
          items[i].draw();
        }
        ctx.globalAlpha = 1;

        // Render active chat bubble cleanly above everything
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

    // Initial scan if already zoomed into city level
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

  // Trigger quick re-scan when selected country changes (e.g. Jakarta vs Washington D.C.)
  useEffect(() => {
    if (!map) return;
    const onIdle = () => {
      // moveend fires after flyTo completes and rescans roads, traffic side, language, and trees automatically
    };
    map.once('idle', onIdle);
    return () => {
      map.off('idle', onIdle);
    };
  }, [map, selectedCountry]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 w-full h-full"
    />
  );
}
