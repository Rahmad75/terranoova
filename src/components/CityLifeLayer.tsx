import { useEffect, useRef } from 'react';
import type * as maplibregl from 'maplibre-gl';
import type { Country } from '../data/countries';
import {
  getCountryLanguage,
  isLeftHandTraffic,
  NPC_PHRASES,
  type NpcPhrase,
} from '../data/cityLifeData';
import { createAllVehicleSprites, createTreeSprites } from '../utils/citySprites';
import type { PlayerHouseScene } from '../utils/houseGeometry';

// Hard performance caps
const MAX_TREES = 80;
const MIN_TARGET_TREES = 40;
const MAX_NPCS = 12;
const MAX_VEHICLES = 10; // 8 cars + 2 motorcycles
const MAX_BUILDING_POLYS = 2500;

// Real-world dimensions in METERS
const EARTH_CIRCUMFERENCE_M = 40075016.686;
const NPC_HEIGHT_M = 1.7;
const NPC_VISUAL_SCALE = 1.4; // 1.4x visual readability boost (still smaller than houses)
const VEHICLE_LANE_OFFSET_M = 1.4; // Exact 1.4m perpendicular lane offset in world meters
const TREE_BROADLEAF_HEIGHT_M = 6.0;
const TREE_PALM_HEIGHT_M = 8.0;

// Zoom visibility thresholds
const MIN_TREE_ZOOM = 15;
const MIN_VEHICLE_ZOOM = 15.5;
const MIN_NPC_ZOOM = 16;
const SCAN_MIN_ZOOM = 14.8;

const CUSTOM_LAYER_ID = 'terranoova-city-life-3d';
const VEHICLE_SOURCE_ID = 'terranoova-vehicles-source';
const VEHICLE_LAYER_ID = 'terranoova-vehicles-layer';

const NPC_SHIRT_COLORS: [number, number, number][] = [
  [0.051, 0.580, 0.533], // #0d9488
  [0.882, 0.114, 0.282], // #e11d48
  [0.145, 0.388, 0.922], // #2563eb
  [0.851, 0.467, 0.024], // #d97706
  [0.486, 0.227, 0.929], // #7c3aed
  [0.020, 0.588, 0.412], // #059669
  [0.918, 0.345, 0.047], // #ea580c
  [0.278, 0.333, 0.412], // #475569
];
const NPC_HAIR_COLORS: [number, number, number][] = [
  [0.231, 0.141, 0.086],
  [0.118, 0.161, 0.231],
  [0.357, 0.227, 0.141],
];

type LngLat = [number, number];
type RGB = [number, number, number];

interface RoadSegment {
  coords: LngLat[];
  cumDist: number[];
  totalDist: number;
  isMajor: boolean;
  roadHalfWidthM: number;
  midCoord: LngLat;
  onScreen: boolean;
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
  lng: number;
  lat: number;
  isPalm: boolean;
  scaleVar: number;
}

interface NpcEntity {
  roadIdx: number;
  dist: number;
  dir: 1 | -1;
  speed: number;
  sideOffsetM: number;
  shirtRgb: RGB;
  hairRgb: RGB;
  walkPhase: number;
  lng: number;
  lat: number;
  headingMercRad: number;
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
  bearingDeg: number; // Compass degrees 0=N, 90=E, 180=S, 270=W
}

interface ActiveBubble {
  npcIndex: number;
  phrase: NpcPhrase;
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

function lngLatToMercator(lng: number, lat: number, altitudeM = 0): [number, number, number] {
  const x = (180 + lng) / 360;
  const clampedLat = clamp(lat, -85.051129, 85.051129);
  const sinLat = Math.sin((clampedLat * Math.PI) / 180);
  const y = 0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI);
  const mScale = 1 / (EARTH_CIRCUMFERENCE_M * Math.cos((clampedLat * Math.PI) / 180));
  return [x, y, altitudeM * mScale];
}

function mercatorScalePerMeter(lat: number): number {
  const clampedLat = clamp(lat, -85.051129, 85.051129);
  return 1 / (EARTH_CIRCUMFERENCE_M * Math.cos((clampedLat * Math.PI) / 180));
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

    const insideOuter = pointInRing(lng, lat, b.outer);
    if (insideOuter) {
      // Respect building courtyard holes (courtyards are outside the solid walls)
      let inHole = false;
      for (let h = 0; h < b.holes.length; h++) {
        if (pointInRing(lng, lat, b.holes[h])) {
          inHole = true;
          break;
        }
      }
      if (!inHole) return true;
    }

    // Small safety margin near exterior walls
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

// ---------- Lightweight WebGL Shaders & Mesh Builders ----------

const COLOR_VERT = `
  uniform mat4 u_matrix;
  attribute vec3 a_pos;
  attribute vec4 a_color;
  varying vec4 v_color;
  void main() {
    gl_Position = u_matrix * vec4(a_pos, 1.0);
    v_color = a_color;
  }
`;

const COLOR_FRAG = `
  precision mediump float;
  varying vec4 v_color;
  void main() {
    gl_FragColor = v_color;
  }
`;

const SPRITE_VERT = `
  uniform mat4 u_matrix;
  attribute vec3 a_pos;
  attribute vec2 a_uv;
  varying vec2 v_uv;
  void main() {
    gl_Position = u_matrix * vec4(a_pos, 1.0);
    v_uv = a_uv;
  }
`;

const SPRITE_FRAG = `
  precision mediump float;
  uniform sampler2D u_tex;
  uniform float u_alpha;
  varying vec2 v_uv;
  void main() {
    vec4 tex = texture2D(u_tex, v_uv);
    if (tex.a < 0.25) discard;
    gl_FragColor = vec4(tex.rgb, tex.a * u_alpha);
  }
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(
  gl: WebGLRenderingContext,
  vertSrc: string,
  fragSrc: string,
): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!vs || !fs) return null;
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function createCanvasTexture(
  gl: WebGLRenderingContext,
  source: HTMLCanvasElement,
): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.bindTexture(gl.TEXTURE_2D, null);
  return tex;
}

/**
 * Appends a shaded 3D box (6 faces, or 5 skipping bottom) aligned along
 * headingRad in Mercator space: x=mx, y=my, z=mz. Each vertex = [x,y,z,r,g,b,a].
 */
function pushBox(
  out: number[],
  cx: number,
  cy: number,
  mScale: number,
  cosH: number,
  sinH: number,
  localCx: number,
  localCy: number,
  lenM: number,
  widM: number,
  zMinM: number,
  zMaxM: number,
  rgb: RGB,
  alpha: number,
) {
  const hl = lenM * 0.5;
  const hw = widM * 0.5;

  const toWorld = (lx: number, ly: number, lz: number): [number, number, number] => {
    const px = localCx + lx;
    const py = localCy + ly;
    return [
      cx + (px * cosH - py * sinH) * mScale,
      cy + (px * sinH + py * cosH) * mScale,
      lz * mScale,
    ];
  };

  const p0 = toWorld(-hl, -hw, zMinM);
  const p1 = toWorld(hl, -hw, zMinM);
  const p2 = toWorld(hl, hw, zMinM);
  const p3 = toWorld(-hl, hw, zMinM);

  const p4 = toWorld(-hl, -hw, zMaxM);
  const p5 = toWorld(hl, -hw, zMaxM);
  const p6 = toWorld(hl, hw, zMaxM);
  const p7 = toWorld(-hl, hw, zMaxM);

  const pushQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    shade: number,
  ) => {
    const r = Math.min(1, rgb[0] * shade);
    const g = Math.min(1, rgb[1] * shade);
    const bl = Math.min(1, rgb[2] * shade);
    out.push(
      a[0], a[1], a[2], r, g, bl, alpha,
      b[0], b[1], b[2], r, g, bl, alpha,
      c[0], c[1], c[2], r, g, bl, alpha,
      a[0], a[1], a[2], r, g, bl, alpha,
      c[0], c[1], c[2], r, g, bl, alpha,
      d[0], d[1], d[2], r, g, bl, alpha,
    );
  };

  // Top (brightest sunlit)
  pushQuad(p4, p5, p6, p7, 1.04);
  // Front (+X)
  pushQuad(p1, p2, p6, p5, 0.90);
  // Back (-X)
  pushQuad(p3, p0, p4, p7, 0.78);
  // Side (+Y)
  pushQuad(p2, p3, p7, p6, 0.84);
  // Side (-Y)
  pushQuad(p0, p1, p5, p4, 0.93);
}

function pushShadowQuad(
  out: number[],
  cx: number,
  cy: number,
  mScale: number,
  cosH: number,
  sinH: number,
  lenM: number,
  widM: number,
  zM: number,
  alpha: number,
) {
  const hl = lenM * 0.5;
  const hw = widM * 0.5;
  const pt = (lx: number, ly: number): [number, number, number] => [
    cx + (lx * cosH - ly * sinH) * mScale,
    cy + (lx * sinH + ly * cosH) * mScale,
    zM * mScale,
  ];
  const a = pt(-hl, -hw);
  const b = pt(hl, -hw);
  const c = pt(hl, hw);
  const d = pt(-hl, hw);
  const r = 0.06;
  const g = 0.09;
  const bl = 0.16;
  out.push(
    a[0], a[1], a[2], r, g, bl, alpha,
    b[0], b[1], b[2], r, g, bl, alpha,
    c[0], c[1], c[2], r, g, bl, alpha,
    a[0], a[1], a[2], r, g, bl, alpha,
    c[0], c[1], c[2], r, g, bl, alpha,
    d[0], d[1], d[2], r, g, bl, alpha,
  );
}

function pushBillboardQuad(
  out: number[],
  cx: number,
  cy: number,
  mScale: number,
  rightX: number,
  rightY: number,
  widthM: number,
  heightM: number,
) {
  const hw = widthM * 0.5 * mScale;
  const h = heightM * mScale;
  const lx = cx - rightX * hw;
  const ly = cy - rightY * hw;
  const rx = cx + rightX * hw;
  const ry = cy + rightY * hw;

  // Vertex: [x, y, z, u, v]
  out.push(
    lx, ly, 0, 0, 1,
    rx, ry, 0, 1, 1,
    rx, ry, h, 1, 0,
    lx, ly, 0, 0, 1,
    rx, ry, h, 1, 0,
    lx, ly, h, 0, 0,
  );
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

    const treeSprites = createTreeSprites();

    let roads: RoadSegment[] = [];
    let majorRoadIndices: number[] = [];
    let walkRoadIndices: number[] = [];
    let osmBuildings: BuildingFootprint[] = [];
    let buildings: BuildingFootprint[] = []; // osmBuildings + player house lot (for NPCs & vehicles)
    let houseModelFootprint: BuildingFootprint | null = null;
    let housePathFootprint: BuildingFootprint | null = null;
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
    let lastRawBuildingFeatCount = 0;

    const rebuildCombinedBuildings = () => {
      const ex = getHouseExclusionFootprints(houseSceneRef.current);
      houseModelFootprint = ex.model;
      housePathFootprint = ex.path;
      buildings = ex.lot ? [...osmBuildings, ex.lot] : [...osmBuildings];
    };

    const isBlockedForTree = (lng: number, lat: number): boolean => {
      // Strictly never inside any OSM building roof/wall (1.5m buffer)
      if (isPointInsideBuilding(lng, lat, osmBuildings, 1.5)) return true;
      // Strictly never on the player house model or walls (1.8m buffer)
      if (houseModelFootprint && isPointInsideBuilding(lng, lat, [houseModelFootprint], 1.8)) {
        return true;
      }
      // Keep front walkway & stepping stones clear (0.8m buffer)
      if (housePathFootprint && isPointInsideBuilding(lng, lat, [housePathFootprint], 0.8)) {
        return true;
      }
      return false;
    };

    // Cached dynamic WebGL vertex arrays (built per frame, uploaded cleanly in custom layer render)
    const colorVerts: number[] = [];
    const broadleafVerts: number[] = [];
    const palmVerts: number[] = [];
    let activeTreeAlpha = 0;

    // WebGL handles owned by the MapLibre custom layer
    let colorProgram: WebGLProgram | null = null;
    let spriteProgram: WebGLProgram | null = null;
    let colorBuffer: WebGLBuffer | null = null;
    let spriteBuffer: WebGLBuffer | null = null;
    let broadleafTex: WebGLTexture | null = null;
    let palmTex: WebGLTexture | null = null;

    const resizeBubbleCanvas = () => {
      const parent = bubbleCanvas.parentElement;
      const w = parent ? parent.clientWidth : window.innerWidth;
      const h = parent ? parent.clientHeight : window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      if (w !== lastCanvasW || h !== lastCanvasH) {
        lastCanvasW = w;
        lastCanvasH = h;
        bubbleCanvas.width = Math.max(1, Math.round(w * dpr));
        bubbleCanvas.height = Math.max(1, Math.round(h * dpr));
        bubbleCanvas.style.width = `${w}px`;
        bubbleCanvas.style.height = `${h}px`;
        bubbleCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    const pickConnectedRoad = (
      currentIdx: number,
      endCoord: LngLat,
      allowedIndices: number[],
      laneOffsetM: number,
      checkBuildings: boolean,
      marginM: number,
      thresholdMeters = 16,
    ): { roadIdx: number; dir: 1 | -1 } | null => {
      const options: { roadIdx: number; dir: 1 | -1; d: number }[] = [];
      for (let i = 0; i < allowedIndices.length; i++) {
        const idx = allowedIndices[i];
        if (idx === currentIdx) continue;
        const seg = roads[idx];
        const dStart = distMeters(endCoord, seg.coords[0]);
        if (dStart < thresholdMeters) {
          if (
            !checkBuildings ||
            !isPointInsideBuilding(
              sampleSegmentAtDist(seg, 2.5, laneOffsetM, 1).lng,
              sampleSegmentAtDist(seg, 2.5, laneOffsetM, 1).lat,
              buildings,
              marginM,
            )
          ) {
            options.push({ roadIdx: idx, dir: 1, d: dStart });
          }
        } else {
          const dEnd = distMeters(endCoord, seg.coords[seg.coords.length - 1]);
          if (dEnd < thresholdMeters) {
            const pCheck = sampleSegmentAtDist(seg, Math.max(0, seg.totalDist - 2.5), laneOffsetM, -1);
            if (!checkBuildings || !isPointInsideBuilding(pCheck.lng, pCheck.lat, buildings, marginM)) {
              options.push({ roadIdx: idx, dir: -1, d: dEnd });
            }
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
      const vehicleClasses = new Set(['primary', 'secondary', 'tertiary', 'residential']);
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
      const exactLaneOffsetM = laneSign * VEHICLE_LANE_OFFSET_M;
      const bounds = map.getBounds();

      // Filter road candidates so spawning strictly avoids buildings
      const cleanVehicleRoads = majorRoadIndices.filter((idx) => {
        const seg = roads[idx];
        return (
          seg &&
          !segmentIntersectsBuildings(seg, exactLaneOffsetM, 1, buildings, 0.4)
        );
      });
      const vehiclePool = cleanVehicleRoads.length > 0 ? cleanVehicleRoads : majorRoadIndices;

      // --- Spawn 12 well-spread NPCs strictly outside every building polygon ---
      const npcRoads = pickSpreadRoadIndices(roads, walkRoadIndices, MAX_NPCS * 2, bounds, 4, 3);
      const nextNpcs: NpcEntity[] = [];

      for (let i = 0; i < npcRoads.length && nextNpcs.length < MAX_NPCS; i++) {
        const roadIdx = npcRoads[i];
        const seg = roads[roadIdx];
        if (!seg) continue;

        const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
        const preferredSide = i % 2 === 0 ? 1 : -1;
        let placed = false;

        // Try multiple distances & both sidewalk sides so NPC never spawns inside a building
        for (const frac of [0.35, 0.65, 0.2, 0.8, 0.5]) {
          if (placed) break;
          for (const sideSign of [preferredSide, -preferredSide]) {
            const dist = frac * seg.totalDist;
            const sideOffsetM = sideSign * (seg.roadHalfWidthM + 0.85);
            const pos = sampleSegmentAtDist(seg, dist, sideOffsetM, dir);
            if (!isPointInsideBuilding(pos.lng, pos.lat, buildings, 0.55)) {
              const pA = lngLatToMercator(pos.lng, pos.lat);
              const pB = lngLatToMercator(pos.nextLng, pos.nextLat);
              nextNpcs.push({
                roadIdx,
                dist,
                dir,
                speed: 1.15 + Math.random() * 0.45,
                sideOffsetM,
                shirtRgb: NPC_SHIRT_COLORS[nextNpcs.length % NPC_SHIRT_COLORS.length],
                hairRgb: NPC_HAIR_COLORS[nextNpcs.length % NPC_HAIR_COLORS.length],
                walkPhase: Math.random() * Math.PI * 2,
                lng: pos.lng,
                lat: pos.lat,
                headingMercRad: Math.atan2(pB[1] - pA[1], pB[0] - pA[0]),
              });
              placed = true;
              break;
            }
          }
        }
      }
      npcs = nextNpcs;
      activeBubble = null;
      nextBubbleAt = performance.now() + 2600 + Math.random() * 2600;

      // --- Spawn 10 Vehicles (8 cars + 2 motorcycles) strictly outside buildings on exact 1.4m lane ---
      const vehRoads = pickSpreadRoadIndices(roads, vehiclePool, MAX_VEHICLES * 2, bounds, 4, 3);
      const nextVehicles: VehicleEntity[] = [];

      for (let i = 0; i < vehRoads.length && nextVehicles.length < MAX_VEHICLES; i++) {
        const isMoto = nextVehicles.length >= MAX_VEHICLES - 2;
        const roadIdx = vehRoads[i];
        const seg = roads[roadIdx];
        if (!seg) continue;

        const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
        let placed = false;

        for (const frac of [0.3, 0.65, 0.15, 0.85, 0.5]) {
          const dist = frac * seg.totalDist;
          const pos = sampleSegmentAtDist(seg, dist, exactLaneOffsetM, dir);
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
            placed = true;
            break;
          }
        }
        if (!placed) continue;
      }
      vehicles = nextVehicles;
    };

    const scanViewportFeatures = (force = false) => {
      if (isDisposed || !map.isStyleLoaded()) return;
      const z = map.getZoom();
      if (z < SCAN_MIN_ZOOM) {
        trees = [];
        roads = [];
        majorRoadIndices = [];
        walkRoadIndices = [];
        npcs = [];
        vehicles = [];
        osmBuildings = [];
        buildings = [];
        activeBubble = null;
        return;
      }

      const center = map.getCenter();
      const centerKey = `${center.lng.toFixed(3)},${center.lat.toFixed(3)},${z.toFixed(1)}`;
      if (!force && centerKey === lastScanCenterKey && (trees.length > 0 || roads.length > 0)) {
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
            return sl === 'building' || l.id.startsWith('terranoova-buildings-');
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
      const foundTrees: TreeEntity[] = [];
      const parkPolys: number[][][] = [];
      const seenTreeKeys = new Set<string>();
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

      // Extract ALL OSM buildings first via dedicated query so roads/labels never crowd out buildings
      const buildingSource = dedicatedBuildingFeats.length > 0 ? dedicatedBuildingFeats : allFeatures;
      for (let i = 0; i < buildingSource.length && foundBuildings.length < MAX_BUILDING_POLYS; i++) {
        const feat = buildingSource[i];
        if (!feat.geometry) continue;
        const sourceLayer = feat.sourceLayer || '';
        if (dedicatedBuildingFeats.length === 0 && sourceLayer !== 'building') continue;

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

        if (
          parkPolys.length < 60 &&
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
              if (r && r.length >= 3 && parkPolys.length < 60) {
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

      // Re-validate any natural=tree point features strictly against OSM roofs, player house model/path & roads
      const verifiedTrees: TreeEntity[] = [];
      for (const t of foundTrees) {
        if (!isBlockedForTree(t.lng, t.lat) && !isPointOnAnyRoad(t.lng, t.lat, roads, 0.9)) {
          verifiedTrees.push(t);
        }
      }
      foundTrees.length = 0;
      foundTrees.push(...verifiedTrees);

      const bounds = map.getBounds();

      const tryAddTree = (lng: number, lat: number, minGapM = 12): boolean => {
        if (foundTrees.length >= MAX_TREES) return false;
        if (!bounds.contains([lng, lat])) return false;
        // STRICT: never inside any OSM building roof/wall, never on player house model/walkway, never on road asphalt
        if (isBlockedForTree(lng, lat)) return false;
        if (isPointOnAnyRoad(lng, lat, roads, 1.0)) return false;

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

      // Pass 1: Real green areas (parks, forests, grass, yards)
      for (let p = 0; p < parkPolys.length && foundTrees.length < MAX_TREES; p++) {
        const ring = parkPolys[p];
        const fp = buildFootprint([ring]);
        if (!fp) continue;

        const minLng = Math.max(fp.minLng, bounds.getWest());
        const maxLng = Math.min(fp.maxLng, bounds.getEast());
        const minLat = Math.max(fp.minLat, bounds.getSouth());
        const maxLat = Math.min(fp.maxLat, bounds.getNorth());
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

      // Pass 2: Roadside trees outside asphalt & outside building footprints
      const streetCandidates = walkRoadIndices.length > 0 ? walkRoadIndices : majorRoadIndices;
      if (streetCandidates.length > 0 && foundTrees.length < MAX_TREES) {
        const target = Math.min(MAX_TREES, Math.max(MIN_TARGET_TREES, 62));
        for (let pass = 0; pass < 3 && foundTrees.length < target; pass++) {
          for (let i = 0; i < streetCandidates.length && foundTrees.length < target; i++) {
            const seg = roads[streetCandidates[i]];
            if (!seg || !seg.onScreen) continue;
            const dist = seg.totalDist * (0.2 + pass * 0.3);
            if (dist > seg.totalDist - 4) continue;
            const side = (i + pass) % 2 === 0 ? 1 : -1;
            const offsetM = side * (seg.roadHalfWidthM + 2.4 + (pass % 2) * 0.6);
            const pos = sampleSegmentAtDist(seg, dist, offsetM, 1);
            tryAddTree(pos.lng, pos.lat, 15);
          }
        }
      }

      // Pass 3: Safe open-space yards/gaps if still under 40
      if (foundTrees.length < MIN_TARGET_TREES) {
        const west = bounds.getWest();
        const east = bounds.getEast();
        const south = bounds.getSouth();
        const north = bounds.getNorth();
        for (let attempt = 0; attempt < 300 && foundTrees.length < MIN_TARGET_TREES; attempt++) {
          const u = hashCoord(attempt * 1.37, center.lng * 10);
          const v = hashCoord(attempt * 2.13, center.lat * 10);
          const lng = west + (east - west) * (0.06 + u * 0.88);
          const lat = south + (north - south) * (0.06 + v * 0.88);
          tryAddTree(lng, lat, 12);
        }
      }

      trees = foundTrees.slice(0, MAX_TREES);
      spawnEntities();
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
            return sl === 'building' || l.id.startsWith('terranoova-buildings-');
          })
          .map((l) => l.id);
        if (bLayers.length === 0) return;
        const currentCount = map.queryRenderedFeatures({ layers: bLayers }).length;
        // If new building tiles streamed in after zoom/flyTo, rescan so no tree ever stays on a roof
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

    onHouseSceneUpdatedRef.current = () => {
      rebuildCombinedBuildings();
      if (trees.length > 0) {
        trees = trees.filter((t) => !isBlockedForTree(t.lng, t.lat));
      }
      // Respawn any NPC or vehicle caught inside the newly claimed/updated house lot
      const isLeft = isLeftHandTraffic(countryRef.current?.code);
      const exactLaneOffsetM = (isLeft ? -1 : 1) * VEHICLE_LANE_OFFSET_M;
      for (const npc of npcs) {
        if (isPointInsideBuilding(npc.lng, npc.lat, buildings, 0.5)) {
          respawnNpc(npc);
        }
      }
      for (const v of vehicles) {
        if (isPointInsideBuilding(v.lng, v.lat, buildings, 0.4)) {
          respawnVehicle(v, exactLaneOffsetM);
        }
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
        const sideOffsetM = (Math.random() < 0.5 ? 1 : -1) * (seg.roadHalfWidthM + 0.85);
        const pos = sampleSegmentAtDist(seg, dist, sideOffsetM, dir);
        if (!isPointInsideBuilding(pos.lng, pos.lat, buildings, 0.55)) {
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

    const respawnVehicle = (v: VehicleEntity, exactLaneOffsetM: number) => {
      const visible = majorRoadIndices.filter((idx) => roads[idx]?.onScreen);
      const pool = visible.length > 0 ? visible : majorRoadIndices;
      if (pool.length === 0) return;

      for (let attempt = 0; attempt < 24; attempt++) {
        const nextIdx = pool[Math.floor(Math.random() * pool.length)];
        const nextSeg = roads[nextIdx];
        if (!nextSeg) continue;
        const nextDir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
        const dist = nextDir === 1 ? 2.0 : Math.max(2.0, nextSeg.totalDist - 2.0);
        const pos = sampleSegmentAtDist(nextSeg, dist, exactLaneOffsetM, nextDir);
        const ahead = sampleSegmentAtDist(
          nextSeg,
          clamp(dist + nextDir * 6, 0, nextSeg.totalDist),
          exactLaneOffsetM,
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

    const updateSimulation = (now: number, dt: number, zoom: number) => {
      const countryCode = countryRef.current?.code;
      const isLeft = isLeftHandTraffic(countryCode);
      const laneSign = isLeft ? -1 : 1;
      const exactLaneOffsetM = laneSign * VEHICLE_LANE_OFFSET_M;

      // Update NPCs (zoom >= 16) — turn around or respawn before intersecting any building
      if (zoom >= MIN_NPC_ZOOM - 0.15 && npcs.length > 0) {
        for (let i = 0; i < npcs.length; i++) {
          const npc = npcs[i];
          const seg = roads[npc.roadIdx];
          if (!seg) {
            respawnNpc(npc);
            continue;
          }

          const nextDist = npc.dist + npc.speed * npc.dir * dt;
          const aheadDist = clamp(nextDist + npc.dir * 2.2, 0, seg.totalDist);
          const aheadPos = sampleSegmentAtDist(seg, aheadDist, npc.sideOffsetM, npc.dir);

          if (isPointInsideBuilding(aheadPos.lng, aheadPos.lat, buildings, 0.45)) {
            // Check opposite direction on same sidewalk
            const oppositeDir: 1 | -1 = npc.dir === 1 ? -1 : 1;
            const oppPos = sampleSegmentAtDist(
              seg,
              clamp(npc.dist + oppositeDir * 2.2, 0, seg.totalDist),
              npc.sideOffsetM,
              oppositeDir,
            );
            if (!isPointInsideBuilding(oppPos.lng, oppPos.lat, buildings, 0.45)) {
              npc.dir = oppositeDir;
            } else {
              respawnNpc(npc);
              continue;
            }
          } else {
            npc.dist = nextDist;
          }

          npc.walkPhase += dt * 7.5;

          if (npc.dist >= seg.totalDist || npc.dist <= 0) {
            const endCoord =
              npc.dist >= seg.totalDist ? seg.coords[seg.coords.length - 1] : seg.coords[0];
            const turn = pickConnectedRoad(
              npc.roadIdx,
              endCoord,
              walkRoadIndices,
              npc.sideOffsetM,
              true,
              0.5,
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
          if (isPointInsideBuilding(pos.lng, pos.lat, buildings, 0.35)) {
            respawnNpc(npc);
            continue;
          }
          npc.lng = pos.lng;
          npc.lat = pos.lat;

          const pA = lngLatToMercator(pos.lng, pos.lat);
          const pB = lngLatToMercator(pos.nextLng, pos.nextLat);
          npc.headingMercRad = Math.atan2(pB[1] - pA[1], pB[0] - pA[0]);
        }

        // Schedule 1 random NPC speech bubble every 6–10s lasting 4s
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

      // Update Vehicles (zoom >= 15.5) — fade out before entering ANY building polygon or dead-end
      if (zoom >= MIN_VEHICLE_ZOOM - 0.15 && vehicles.length > 0) {
        for (let i = 0; i < vehicles.length; i++) {
          const v = vehicles[i];
          const seg = roads[v.roadIdx];
          if (!seg) {
            respawnVehicle(v, exactLaneOffsetM);
            continue;
          }

          if (v.fadeState === 'in') {
            v.alpha = Math.min(1, v.alpha + dt * 2.4);
            if (v.alpha >= 1) v.fadeState = 'active';
          } else if (v.fadeState === 'out') {
            v.alpha = Math.max(0, v.alpha - dt * 3.0);
            v.speed = Math.max(0, v.speed - dt * 10);
            if (v.alpha <= 0.01) {
              respawnVehicle(v, exactLaneOffsetM);
              continue;
            }
          }

          if (v.fadeState !== 'out') {
            // Check lookahead points for building intersection so vehicle NEVER climbs roofs or enters walls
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
              // Spacing ahead in exact same lane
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
          const pos = sampleSegmentAtDist(activeSeg, v.dist, exactLaneOffsetM, v.dir);
          const aheadDist = clamp(v.dist + v.dir * 3.5, 0, activeSeg.totalDist);
          const aheadPos =
            Math.abs(aheadDist - v.dist) >= 0.6
              ? sampleSegmentAtDist(activeSeg, aheadDist, exactLaneOffsetM, v.dir)
              : { lng: pos.nextLng, lat: pos.nextLat };

          v.lng = pos.lng;
          v.lat = pos.lat;

          // Compute exact compass bearing (0° = North, 90° = East, 180° = South, 270° = West)
          const dLng = (aheadPos.lng - pos.lng) * Math.cos((pos.lat * Math.PI) / 180);
          const dLat = aheadPos.lat - pos.lat;
          const targetBearing = ((Math.atan2(dLng, dLat) * 180) / Math.PI + 360) % 360;

          if (!v.hasBearing) {
            v.bearingDeg = targetBearing;
            v.hasBearing = true;
          } else {
            // Shortest angular wrap-around across 359° <-> 0°
            const delta = ((targetBearing - v.bearingDeg + 540) % 360) - 180;
            v.bearingDeg = (v.bearingDeg + delta * Math.min(1, dt * 10) + 360) % 360;
          }
        }
      }
    };

    const rebuildMeshes = (zoom: number) => {
      colorVerts.length = 0;
      broadleafVerts.length = 0;
      palmVerts.length = 0;

      const treeAlpha = smoothstep(MIN_TREE_ZOOM - 0.15, MIN_TREE_ZOOM + 0.25, zoom);
      const npcAlpha = smoothstep(MIN_NPC_ZOOM - 0.15, MIN_NPC_ZOOM + 0.2, zoom);
      activeTreeAlpha = treeAlpha;

      // Horizontal right vector facing the camera (bearing rotation) for 3D tree billboards
      const bearingRad = (map.getBearing() * Math.PI) / 180;
      const rightX = Math.cos(bearingRad);
      const rightY = Math.sin(bearingRad);

      // Trees (real-world 6m broadleaf / 8m palm, anchored at z=0 in Mercator space)
      if (treeAlpha > 0.01 && trees.length > 0) {
        for (let i = 0; i < trees.length; i++) {
          const t = trees[i];
          const [mx, my] = lngLatToMercator(t.lng, t.lat);
          const mScale = mercatorScalePerMeter(t.lat);
          const hM = (t.isPalm ? TREE_PALM_HEIGHT_M : TREE_BROADLEAF_HEIGHT_M) * t.scaleVar;
          const aspect = t.isPalm ? 64 / 88 : 64 / 80;
          const wM = hM * aspect;
          pushBillboardQuad(
            t.isPalm ? palmVerts : broadleafVerts,
            mx,
            my,
            mScale,
            rightX,
            rightY,
            wM,
            hM,
          );
        }
      }

      // NPCs (3D stylized walking pedestrians, 1.7m * 1.4 = 2.38m height, depth-tested against buildings!)
      if (npcAlpha > 0.01 && npcs.length > 0) {
        for (let i = 0; i < npcs.length; i++) {
          const n = npcs[i];
          const [mx, my] = lngLatToMercator(n.lng, n.lat);
          const mScale = mercatorScalePerMeter(n.lat);
          const cosH = Math.cos(n.headingMercRad);
          const sinH = Math.sin(n.headingMercRad);

          const h = NPC_HEIGHT_M * NPC_VISUAL_SCALE;
          const swing = Math.sin(n.walkPhase) * 0.18;
          const bob = Math.abs(Math.sin(n.walkPhase)) * 0.08;

          pushShadowQuad(colorVerts, mx, my, mScale, cosH, sinH, 0.65, 0.55, 0.03, 0.24 * npcAlpha);
          pushBox(colorVerts, mx, my, mScale, cosH, sinH, swing, -0.14, 0.24, 0.22, 0.0, h * 0.38, [0.16, 0.22, 0.30], npcAlpha);
          pushBox(colorVerts, mx, my, mScale, cosH, sinH, -swing, 0.14, 0.24, 0.22, 0.0, h * 0.38, [0.16, 0.22, 0.30], npcAlpha);
          pushBox(colorVerts, mx, my, mScale, cosH, sinH, 0, 0, 0.42, 0.62, h * 0.38 + bob, h * 0.72 + bob, n.shirtRgb, npcAlpha);
          pushBox(colorVerts, mx, my, mScale, cosH, sinH, 0, 0, 0.42, 0.42, h * 0.72 + bob, h * 0.91 + bob, [0.97, 0.84, 0.72], npcAlpha);
          pushBox(colorVerts, mx, my, mScale, cosH, sinH, 0, 0, 0.44, 0.44, h * 0.91 + bob, h + bob, n.hairRgb, npcAlpha);
        }
      }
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

    const drawSpeechBubble = (x: number, y: number, phrase: NpcPhrase, alpha: number) => {
      bubbleCtx.save();
      bubbleCtx.globalAlpha = alpha;

      const maxBubbleW = Math.min(220, lastCanvasW - 36);
      const padX = 11;
      const padY = 8;

      bubbleCtx.font = '700 11.5px "Plus Jakarta Sans", sans-serif';
      const localLines = wrapTextLines(bubbleCtx, phrase.local, maxBubbleW - padX * 2, 2);

      bubbleCtx.font = '500 9.5px "Plus Jakarta Sans", sans-serif';
      const enLines = wrapTextLines(bubbleCtx, phrase.en, maxBubbleW - padX * 2, 2);

      let widest = 0;
      bubbleCtx.font = '700 11.5px "Plus Jakarta Sans", sans-serif';
      for (const l of localLines) widest = Math.max(widest, bubbleCtx.measureText(l).width);
      bubbleCtx.font = '500 9.5px "Plus Jakarta Sans", sans-serif';
      for (const l of enLines) widest = Math.max(widest, bubbleCtx.measureText(l).width);

      const boxW = Math.min(maxBubbleW, Math.max(96, widest + padX * 2));
      const boxH = padY * 2 + localLines.length * 14 + enLines.length * 12 + 3;

      const bx = clamp(x - boxW / 2, 8, lastCanvasW - boxW - 8);
      const by = clamp(y - boxH - 10, 62, lastCanvasH - boxH - 104);

      bubbleCtx.shadowColor = 'rgba(15, 23, 42, 0.16)';
      bubbleCtx.shadowBlur = 12;
      bubbleCtx.shadowOffsetY = 4;
      bubbleCtx.fillStyle = 'rgba(255, 255, 255, 0.97)';
      bubbleCtx.beginPath();
      bubbleCtx.roundRect(bx, by, boxW, boxH, 12);
      bubbleCtx.fill();
      bubbleCtx.shadowBlur = 0;
      bubbleCtx.shadowOffsetY = 0;

      bubbleCtx.strokeStyle = 'rgba(13, 148, 136, 0.35)';
      bubbleCtx.lineWidth = 1;
      bubbleCtx.stroke();

      const tipX = clamp(x, bx + 14, bx + boxW - 14);
      bubbleCtx.fillStyle = 'rgba(255, 255, 255, 0.97)';
      bubbleCtx.beginPath();
      bubbleCtx.moveTo(tipX - 5, by + boxH - 0.5);
      bubbleCtx.lineTo(tipX + 5, by + boxH - 0.5);
      bubbleCtx.lineTo(tipX, by + boxH + 6);
      bubbleCtx.closePath();
      bubbleCtx.fill();

      bubbleCtx.textBaseline = 'top';
      bubbleCtx.textAlign = 'left';
      bubbleCtx.font = '700 11.5px "Plus Jakarta Sans", sans-serif';
      bubbleCtx.fillStyle = '#0f172a';
      let cursorY = by + padY;
      for (const line of localLines) {
        bubbleCtx.fillText(line, bx + padX, cursorY);
        cursorY += 14;
      }

      cursorY += 3;
      bubbleCtx.font = '500 9.5px "Plus Jakarta Sans", sans-serif';
      bubbleCtx.fillStyle = '#64748b';
      for (const line of enLines) {
        bubbleCtx.fillText(line, bx + padX, cursorY);
        cursorY += 12;
      }

      bubbleCtx.restore();
    };

    // MapLibre 3D Custom Layer — shares MapLibre's real WebGL depth buffer with 3D buildings!
    const customLayer: maplibregl.CustomLayerInterface = {
      id: CUSTOM_LAYER_ID,
      type: 'custom',
      renderingMode: '3d',
      onAdd(_m, gl) {
        colorProgram = createProgram(gl, COLOR_VERT, COLOR_FRAG);
        spriteProgram = createProgram(gl, SPRITE_VERT, SPRITE_FRAG);
        colorBuffer = gl.createBuffer();
        spriteBuffer = gl.createBuffer();
        broadleafTex = createCanvasTexture(gl, treeSprites.broadleaf);
        palmTex = createCanvasTexture(gl, treeSprites.palm);
      },
      render(gl, options) {
        if (colorVerts.length === 0 && broadleafVerts.length === 0 && palmVerts.length === 0) {
          return;
        }

        const matrix = options.defaultProjectionData?.mainMatrix ?? options.modelViewProjectionMatrix;
        if (!matrix) return;

        // Enable real WebGL depth testing against buildings WITHOUT overriding MapLibre's depthRange
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.depthMask(true);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.disable(gl.CULL_FACE);

        // 1. Draw 3D NPCs (single draw call!)
        if (colorProgram && colorBuffer && colorVerts.length > 0) {
          gl.useProgram(colorProgram);
          const uMatrix = gl.getUniformLocation(colorProgram, 'u_matrix');
          const aPos = gl.getAttribLocation(colorProgram, 'a_pos');
          const aColor = gl.getAttribLocation(colorProgram, 'a_color');

          gl.uniformMatrix4fv(uMatrix, false, matrix);
          gl.bindBuffer(gl.ARRAY_BUFFER, colorBuffer);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(colorVerts), gl.DYNAMIC_DRAW);

          const stride = 7 * 4;
          gl.enableVertexAttribArray(aPos);
          gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, stride, 0);
          gl.enableVertexAttribArray(aColor);
          gl.vertexAttribPointer(aColor, 4, gl.FLOAT, false, stride, 3 * 4);

          gl.drawArrays(gl.TRIANGLES, 0, colorVerts.length / 7);

          gl.disableVertexAttribArray(aPos);
          gl.disableVertexAttribArray(aColor);
        }

        // 2. Draw 3D camera-facing tree & palm billboards (depth-tested + alpha discard!)
        if (spriteProgram && spriteBuffer && activeTreeAlpha > 0.01) {
          gl.useProgram(spriteProgram);
          const uMatrix = gl.getUniformLocation(spriteProgram, 'u_matrix');
          const uTex = gl.getUniformLocation(spriteProgram, 'u_tex');
          const uAlpha = gl.getUniformLocation(spriteProgram, 'u_alpha');
          const aPos = gl.getAttribLocation(spriteProgram, 'a_pos');
          const aUv = gl.getAttribLocation(spriteProgram, 'a_uv');

          gl.uniformMatrix4fv(uMatrix, false, matrix);
          gl.uniform1f(uAlpha, activeTreeAlpha);
          gl.uniform1i(uTex, 0);
          gl.activeTexture(gl.TEXTURE0);

          const stride = 5 * 4;
          gl.bindBuffer(gl.ARRAY_BUFFER, spriteBuffer);
          gl.enableVertexAttribArray(aPos);
          gl.enableVertexAttribArray(aUv);

          if (broadleafTex && broadleafVerts.length > 0) {
            gl.bindTexture(gl.TEXTURE_2D, broadleafTex);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(broadleafVerts), gl.DYNAMIC_DRAW);
            gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, stride, 0);
            gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, stride, 3 * 4);
            gl.drawArrays(gl.TRIANGLES, 0, broadleafVerts.length / 5);
          }

          if (palmTex && palmVerts.length > 0) {
            gl.bindTexture(gl.TEXTURE_2D, palmTex);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(palmVerts), gl.DYNAMIC_DRAW);
            gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, stride, 0);
            gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, stride, 3 * 4);
            gl.drawArrays(gl.TRIANGLES, 0, palmVerts.length / 5);
          }

          gl.bindTexture(gl.TEXTURE_2D, null);
          gl.disableVertexAttribArray(aPos);
          gl.disableVertexAttribArray(aUv);
        }
      },
      onRemove(_m, gl) {
        if (colorBuffer) gl.deleteBuffer(colorBuffer);
        if (spriteBuffer) gl.deleteBuffer(spriteBuffer);
        if (broadleafTex) gl.deleteTexture(broadleafTex);
        if (palmTex) gl.deleteTexture(palmTex);
        if (colorProgram) gl.deleteProgram(colorProgram);
        if (spriteProgram) gl.deleteProgram(spriteProgram);
        colorBuffer = null;
        spriteBuffer = null;
        broadleafTex = null;
        palmTex = null;
        colorProgram = null;
        spriteProgram = null;
      },
    };

    const ensureVehicleSymbolLayerAttached = () => {
      if (isDisposed || !map.isStyleLoaded()) return;

      // Register crisp 2D top-down car & motorcycle sprites once per style
      const sprites = createAllVehicleSprites();
      for (const s of sprites) {
        if (!map.hasImage(s.id)) {
          try {
            map.addImage(s.id, { width: s.width, height: s.height, data: s.data }, { pixelRatio: 1 });
          } catch {
            // ignore duplicate registration race
          }
        }
      }

      if (!map.getSource(VEHICLE_SOURCE_ID)) {
        try {
          map.addSource(VEHICLE_SOURCE_ID, {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          });
        } catch {
          return;
        }
      }

      if (!map.getLayer(VEHICLE_LAYER_ID)) {
        // Place strictly ABOVE asphalt road layers and BELOW street labels & 3D buildings!
        const layers = map.getStyle().layers ?? [];
        const centerlineIdx = layers.findIndex((l) => l.id === 'terranoova-road-centerline');
        const beforeLayer =
          centerlineIdx !== -1 && centerlineIdx + 1 < layers.length
            ? layers[centerlineIdx + 1]
            : layers.find(
                (l) =>
                  l.id.startsWith('terranoova-buildings-') ||
                  (l.type === 'fill-extrusion' && l.id.toLowerCase().includes('building')) ||
                  (l.type === 'symbol' &&
                    'source-layer' in l &&
                    String(l['source-layer'] || '') === 'transportation_name'),
              );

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
                // Car body width inside 64px canvas = 44px -> equals 40% of residential asphalt width at every zoom!
                // z14: 0.40*3/44=0.027 | z16: 0.40*8/44=0.073 | z18: 0.40*20/44=0.182 | z20: 0.40*44/44=0.400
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
            beforeLayer?.id,
          );
        } catch {
          // ignore if style is mid-reload
        }
      }
    };

    const ensureCustomLayerAttached = () => {
      if (isDisposed || !map.isStyleLoaded()) return;
      if (map.getLayer(CUSTOM_LAYER_ID)) return;

      // Insert right AFTER terranoova-player-house-extrusion (or terranoova-buildings-roof)
      // so all 3D buildings AND the player's house populate the depth buffer FIRST!
      const layers = map.getStyle().layers ?? [];
      let beforeId: string | undefined;
      const houseExtIdx = layers.findIndex((l) => l.id === 'terranoova-player-house-extrusion');
      const roofIdx = layers.findIndex((l) => l.id === 'terranoova-buildings-roof');
      const anchorIdx = houseExtIdx !== -1 ? houseExtIdx : roofIdx;
      if (anchorIdx !== -1 && anchorIdx + 1 < layers.length) {
        beforeId = layers[anchorIdx + 1].id;
      } else {
        const firstSymbol = layers.find((l) => l.type === 'symbol');
        if (firstSymbol) beforeId = firstSymbol.id;
      }

      try {
        map.addLayer(customLayer, beforeId);
      } catch {
        try {
          map.addLayer(customLayer);
        } catch {
          // Ignore if style is currently rebuilding
        }
      }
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
        ensureVehicleSymbolLayerAttached();
        ensureCustomLayerAttached();
        updateSimulation(now, dt, zoom);
        rebuildMeshes(zoom);
        syncVehiclesGeoJSON(zoom);
        map.triggerRepaint();

        // Render ONLY the active NPC speech bubble on the tiny 2D canvas overlay
        if (activeBubble && zoom >= MIN_NPC_ZOOM && npcs[activeBubble.npcIndex]) {
          const npc = npcs[activeBubble.npcIndex];
          const p = map.project([npc.lng, npc.lat]);
          const latRad = (npc.lat * Math.PI) / 180;
          const ppm =
            (512 * Math.pow(2, zoom)) / (EARTH_CIRCUMFERENCE_M * Math.max(0.2, Math.cos(latRad)));
          const remaining = activeBubble.expiresAt - now;
          const fadeOut = remaining < 350 ? clamp(remaining / 350, 0, 1) : 1;
          const elapsed = 4000 - remaining;
          const fadeIn = elapsed < 220 ? clamp(elapsed / 220, 0, 1) : 1;
          const npcAlpha = smoothstep(MIN_NPC_ZOOM - 0.15, MIN_NPC_ZOOM + 0.2, zoom);

          drawSpeechBubble(
            p.x,
            p.y - NPC_HEIGHT_M * NPC_VISUAL_SCALE * ppm,
            activeBubble.phrase,
            Math.min(fadeIn, fadeOut) * npcAlpha,
          );
        }
      } else if (colorVerts.length > 0 || broadleafVerts.length > 0 || palmVerts.length > 0) {
        colorVerts.length = 0;
        broadleafVerts.length = 0;
        palmVerts.length = 0;
        syncVehiclesGeoJSON(zoom);
        map.triggerRepaint();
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
      ensureVehicleSymbolLayerAttached();
      ensureCustomLayerAttached();
      scanViewportFeatures();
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
        if (map.getLayer(VEHICLE_LAYER_ID)) map.removeLayer(VEHICLE_LAYER_ID);
        if (map.getSource(VEHICLE_SOURCE_ID)) map.removeSource(VEHICLE_SOURCE_ID);
        if (map.getLayer(CUSTOM_LAYER_ID)) map.removeLayer(CUSTOM_LAYER_ID);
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
