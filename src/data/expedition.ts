import { getCurrencyFactor, roundPayNominal, roundWalletAmount } from './jobs';
import { getCountryWageIndex } from './countryEconomy';
import { getCareerTitleName } from './titles';
import { getExpeditionCitiesForCountry, type ExpeditionCity } from './expeditionCities';

export type ExpeditionVehicleId = 'pickup' | 'engkel' | 'besar' | 'trailer';

export interface ExpeditionVehicleDef {
  id: ExpeditionVehicleId;
  name: string;
  priceBnd: number;
  payMultiplier: number;
  capacityLabel: string;
  emoji: string;
}

export const EXPEDITION_VEHICLES: Record<ExpeditionVehicleId, ExpeditionVehicleDef> = {
  pickup: {
    id: 'pickup',
    name: 'Pickup',
    priceBnd: 800,
    payMultiplier: 1.0,
    capacityLabel: 'Kapasitas kecil',
    emoji: '🛻',
  },
  engkel: {
    id: 'engkel',
    name: 'Truk Engkel',
    priceBnd: 2500,
    payMultiplier: 1.6,
    capacityLabel: 'Kapasitas sedang',
    emoji: '🚚',
  },
  besar: {
    id: 'besar',
    name: 'Truk Besar',
    priceBnd: 7000,
    payMultiplier: 2.5,
    capacityLabel: 'Kapasitas besar',
    emoji: '🚛',
  },
  trailer: {
    id: 'trailer',
    name: 'Trailer',
    priceBnd: 18000,
    payMultiplier: 4.0,
    capacityLabel: 'Kapasitas berat',
    emoji: '🚜',
  },
};

export const EXPEDITION_VEHICLE_LIST: ExpeditionVehicleDef[] = [
  EXPEDITION_VEHICLES.pickup,
  EXPEDITION_VEHICLES.engkel,
  EXPEDITION_VEHICLES.besar,
  EXPEDITION_VEHICLES.trailer,
];

export const RENTAL_PICKUP_COST_BND = 0.45;
export const EXPEDITION_ORDER_BOARD_COUNT = 5;
export const EXPEDITION_BOARD_REFRESH_MS = 10 * 60 * 1000;
export const EXPEDITION_TIME_COMPRESSION = 12;
export const EXPEDITION_ENERGY_COST = 10;
export const EXPEDITION_CANCEL_PENALTY_RATE = 0.1;

export const EXPEDITION_CARGO_TYPES = [
  'Sembako',
  'Material Bangunan',
  'Hasil Pertanian',
  'Paket',
  'Perabot',
  'Bahan Bangunan',
  'Minuman Kemasan',
] as const;

export type ExpeditionCargoType = (typeof EXPEDITION_CARGO_TYPES)[number];

/** Ambang total order selesai untuk naik ke Lv.1..Lv.10 */
export const EXPEDITION_LEVEL_THRESHOLDS = [0, 5, 15, 30, 50, 80, 120, 180, 260, 400] as const;
export const EXPEDITION_MAX_LEVEL = 10;

export interface RoutePoint {
  lng: number;
  lat: number;
}

export interface ExpeditionOrder {
  orderId: string;
  boardWindow: number;
  cargo: string;
  fromCity: string;
  fromLng: number;
  fromLat: number;
  toCity: string;
  toLng: number;
  toLat: number;
  emptyKm: number;
  deliveryKm: number;
  estimatedDurationSec: number;
  payment: number;
  cost: number;
  net: number;
  vehicle: ExpeditionVehicleId;
  isRental: boolean;
}

export interface ActiveExpedition {
  orderId?: string;
  cargo: string;
  fromCity: string;
  toCity: string;
  emptyKm: number;
  deliveryKm: number;
  payment: number;
  cost: number;
  net: number;
  vehicle: ExpeditionVehicleId;
  isRental?: boolean;
  startedAt: number;
  durationSec: number;
  routePolyline: string;
  /** Decoded in-memory coordinates for rendering; NEVER written directly to Firestore. */
  route: RoutePoint[];
}

export type CloudExpeditionDoc = Omit<ActiveExpedition, 'route'>;

export function getExpeditionVehicleCostLocal(
  vehicleId: ExpeditionVehicleId,
  currencyCode: string,
): number {
  const factor = getCurrencyFactor(currencyCode);
  return Math.max(1, Math.round(EXPEDITION_VEHICLES[vehicleId].priceBnd * factor));
}

export function getExpeditionRentalCostLocal(currencyCode: string): number {
  const factor = getCurrencyFactor(currencyCode);
  return roundPayNominal(RENTAL_PICKUP_COST_BND * factor, currencyCode);
}

export function getExpeditionLevelFromOrders(totalOrders: number): number {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalOrders) ? totalOrders : 0));
  let lvl = 1;
  for (let i = 0; i < EXPEDITION_LEVEL_THRESHOLDS.length; i++) {
    if (safe >= EXPEDITION_LEVEL_THRESHOLDS[i]) {
      lvl = i + 1;
    }
  }
  return Math.min(EXPEDITION_MAX_LEVEL, lvl);
}

export function getExpeditionNextLevelAt(level: number): number | null {
  if (level >= EXPEDITION_MAX_LEVEL) return null;
  return EXPEDITION_LEVEL_THRESHOLDS[Math.max(1, level)] ?? null;
}

export function getExpeditionTitleLabel(totalOrders: number): string {
  const lvl = getExpeditionLevelFromOrders(totalOrders);
  const rank = getCareerTitleName(lvl);
  return `${rank} Sopir Ekspedisi`;
}

export function calculateExpeditionFinance(params: {
  emptyKm: number;
  deliveryKm: number;
  vehicleId: ExpeditionVehicleId;
  isRental: boolean;
  currencyCode: string;
  countryCode?: string;
}): { payment: number; cost: number; net: number } {
  const { emptyKm, deliveryKm, vehicleId, isRental, currencyCode, countryCode } = params;
  const factor = getCurrencyFactor(currencyCode);
  const multiplier = EXPEDITION_VEHICLES[vehicleId].payMultiplier;
  const wageIndex = countryCode ? getCountryWageIndex(countryCode) : 1;

  // Bayaran ekspedisi dikali indeks upah negara tempat kegiatan dilakukan. Kurs hanya dikali sekali lewat factor.
  const paymentBnd = (deliveryKm * 0.036 + 0.9) * multiplier * wageIndex;
  const costBnd = (emptyKm + deliveryKm) * 0.015 + (isRental ? RENTAL_PICKUP_COST_BND : 0);

  const payment = roundPayNominal(paymentBnd * factor, currencyCode);
  const cost = roundPayNominal(costBnd * factor, currencyCode);
  const rawNet = payment - cost;
  const net =
    rawNet >= 0
      ? roundWalletAmount(rawNet, currencyCode)
      : -roundWalletAmount(Math.abs(rawNet), currencyCode);
  return { payment, cost, net };
}

export function formatSignedWalletAmount(amount: number, currencyCode: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const code = (currencyCode || 'USD').toUpperCase();
  const absRaw = Math.abs(safe);
  const hasFraction = Math.abs(absRaw - Math.round(absRaw)) > 0.001;
  const abs = hasFraction
    ? (Math.round(absRaw * 100) / 100).toLocaleString('id-ID', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : Math.round(absRaw).toLocaleString('id-ID');
  if (safe < -0.001) return `-${abs} ${code}`;
  if (safe > 0.001) return `+${abs} ${code}`;
  return `0 ${code}`;
}

export function formatDurationShort(totalSec: number): string {
  const safe = Math.max(0, Math.ceil(Number.isFinite(totalSec) ? totalSec : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}j ${mins}m`;
  }
  if (mins > 0) {
    return `${mins}m ${String(secs).padStart(2, '0')}d`;
  }
  return `${secs}d`;
}

export function haversineKm(lng1: number, lat1: number, lng2: number, lat2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getBoardWindowIndex(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / EXPEDITION_BOARD_REFRESH_MS);
}

export function getBoardRefreshRemainingMs(nowMs: number = Date.now()): number {
  const windowEnd = (getBoardWindowIndex(nowMs) + 1) * EXPEDITION_BOARD_REFRESH_MS;
  return Math.max(0, windowEnd - nowMs);
}

export function generateExpeditionOrders(params: {
  countryCode: string;
  currencyCode: string;
  garageLng: number;
  garageLat: number;
  ownedVehicle: ExpeditionVehicleId | null;
  nowMs?: number;
}): ExpeditionOrder[] {
  const {
    countryCode,
    currencyCode,
    garageLng,
    garageLat,
    ownedVehicle,
    nowMs = Date.now(),
  } = params;

  const cities = getExpeditionCitiesForCountry(countryCode);
  const boardWindow = getBoardWindowIndex(nowMs);
  const activeVehicle: ExpeditionVehicleId = ownedVehicle ?? 'pickup';
  const isRental = ownedVehicle === null;

  const rng = seededRandom(hashString(`${countryCode}:${boardWindow}:${Math.round(garageLat * 100)}:${Math.round(garageLng * 100)}`));

  const pairs: Array<[ExpeditionCity, ExpeditionCity]> = [];
  for (let i = 0; i < cities.length; i++) {
    for (let j = 0; j < cities.length; j++) {
      if (i === j) continue;
      pairs.push([cities[i], cities[j]]);
    }
  }

  // Deterministic Fisher-Yates shuffle
  for (let i = pairs.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
  }

  const chosen = pairs.slice(0, Math.min(EXPEDITION_ORDER_BOARD_COUNT, pairs.length));
  return chosen.map(([from, to], idx) => {
    const cargo = EXPEDITION_CARGO_TYPES[Math.floor(rng() * EXPEDITION_CARGO_TYPES.length)];
    // Estimasi jarak jalan (~1.26x garis lurus sebelum diambil lewat OSRM)
    const emptyRaw = haversineKm(garageLng, garageLat, from.lng, from.lat) * 1.22;
    const deliveryRaw = haversineKm(from.lng, from.lat, to.lng, to.lat) * 1.28;
    const emptyKm = Math.round(emptyRaw * 10) / 10;
    const deliveryKm = Math.max(1.5, Math.round(deliveryRaw * 10) / 10);

    // Estimasi waktu jalan asli ~62 km/jam lalu dipadatkan 12x
    const estimatedRealSec = (deliveryKm / 62) * 3600;
    const estimatedDurationSec = Math.max(15, Math.round(estimatedRealSec / EXPEDITION_TIME_COMPRESSION));

    const finance = calculateExpeditionFinance({
      emptyKm,
      deliveryKm,
      vehicleId: activeVehicle,
      isRental,
      currencyCode,
      countryCode,
    });

    return {
      orderId: `exp-${countryCode.toUpperCase()}-${boardWindow}-${idx}`,
      boardWindow,
      cargo,
      fromCity: from.name,
      fromLng: from.lng,
      fromLat: from.lat,
      toCity: to.name,
      toLng: to.lng,
      toLat: to.lat,
      emptyKm,
      deliveryKm,
      estimatedDurationSec,
      payment: finance.payment,
      cost: finance.cost,
      net: finance.net,
      vehicle: activeVehicle,
      isRental,
    };
  });
}

const OSRM_TIMEOUT_MS = 8000;
const MAX_POLYLINE_LENGTH = 25000;

function encodeSignedNumber(num: number): string {
  let sgnNum = num < 0 ? ~(num << 1) : num << 1;
  let encoded = '';
  while (sgnNum >= 0x20) {
    encoded += String.fromCharCode((0x20 | (sgnNum & 0x1f)) + 63);
    sgnNum >>= 5;
  }
  encoded += String.fromCharCode(sgnNum + 63);
  return encoded;
}

/** Standard Google/OSRM Encoded Polyline Algorithm (precision 1e5, [lat, lng] order). */
export function encodePolyline(points: RoutePoint[]): string {
  let encoded = '';
  let prevLat = 0;
  let prevLng = 0;
  for (const pt of points) {
    const lat = Math.round(Math.max(-90, Math.min(90, pt.lat)) * 1e5);
    const lng = Math.round(Math.max(-180, Math.min(180, pt.lng)) * 1e5);
    encoded += encodeSignedNumber(lat - prevLat);
    encoded += encodeSignedNumber(lng - prevLng);
    prevLat = lat;
    prevLng = lng;
  }
  return encoded;
}

/** Decode standard Google/OSRM encoded polyline string (precision 1e5) into RoutePoint[]. */
export function decodePolyline(encoded: string): RoutePoint[] {
  if (!encoded || typeof encoded !== 'string') return [];
  const points: RoutePoint[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  const len = encoded.length;

  while (index < len) {
    let shift = 0;
    let result = 0;
    let byte = 0;
    do {
      if (index >= len) return points;
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    const dLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    shift = 0;
    result = 0;
    do {
      if (index >= len) return points;
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    const dLng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dLng;

    const ptLat = lat / 1e5;
    const ptLng = lng / 1e5;
    if (Number.isFinite(ptLat) && Number.isFinite(ptLng) && ptLat >= -90 && ptLat <= 90 && ptLng >= -180 && ptLng <= 180) {
      points.push({
        lng: Number(ptLng.toFixed(5)),
        lat: Number(ptLat.toFixed(5)),
      });
    }
  }
  return points;
}

function buildStraightSegment(
  fromLng: number,
  fromLat: number,
  toLng: number,
  toLat: number,
  steps = 12,
): RoutePoint[] {
  const pts: RoutePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push({
      lng: Number((fromLng + (toLng - fromLng) * t).toFixed(5)),
      lat: Number((fromLat + (toLat - fromLat) * t).toFixed(5)),
    });
  }
  return pts;
}

function buildGaragePickupDeliveryFallback(
  garageLng: number,
  garageLat: number,
  fromLng: number,
  fromLat: number,
  toLng: number,
  toLat: number,
): RoutePoint[] {
  const leg1Dist = haversineKm(garageLng, garageLat, fromLng, fromLat);
  const leg2 = buildStraightSegment(fromLng, fromLat, toLng, toLat, 16);
  if (leg1Dist < 0.05) {
    return leg2;
  }
  const leg1 = buildStraightSegment(garageLng, garageLat, fromLng, fromLat, 8);
  return [...leg1, ...leg2.slice(1)];
}

function downsamplePoints(rawPoints: RoutePoint[], maxPoints = 180): RoutePoint[] {
  if (rawPoints.length <= maxPoints) return rawPoints;
  const sampled: RoutePoint[] = [];
  const step = (rawPoints.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints - 1; i++) {
    sampled.push(rawPoints[Math.floor(i * step)]);
  }
  sampled.push(rawPoints[rawPoints.length - 1]);
  return sampled;
}

function mergeRoutesAvoidingDuplicateJoin(first: RoutePoint[], second: RoutePoint[]): RoutePoint[] {
  if (first.length === 0) return second;
  if (second.length === 0) return first;
  const lastA = first[first.length - 1];
  const firstB = second[0];
  if (haversineKm(lastA.lng, lastA.lat, firstB.lng, firstB.lat) < 0.02) {
    return [...first, ...second.slice(1)];
  }
  return [...first, ...second];
}

function ensureCompactPolyline(points: RoutePoint[]): { route: RoutePoint[]; routePolyline: string } {
  let working = points;
  let poly = encodePolyline(working);
  if (poly.length > MAX_POLYLINE_LENGTH) {
    working = downsamplePoints(working, 180);
    poly = encodePolyline(working);
  }
  if (poly.length > MAX_POLYLINE_LENGTH) {
    working = downsamplePoints(working, 80);
    poly = encodePolyline(working);
  }
  return { route: working, routePolyline: poly };
}

async function fetchOsrmSegment(
  fromLng: number,
  fromLat: number,
  toLng: number,
  toLat: number,
  timeoutMs = OSRM_TIMEOUT_MS,
): Promise<{ distanceKm: number; durationSec: number; points: RoutePoint[] } | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=polyline`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      code?: string;
      routes?: Array<{
        distance?: number;
        duration?: number;
        geometry?: string;
      }>;
    };
    if (data.code !== 'Ok' || !data.routes?.length) return null;
    const route = data.routes[0];
    if (typeof route.geometry !== 'string' || route.geometry.length < 2) return null;
    const points = decodePolyline(route.geometry);
    if (points.length < 2) return null;
    const distanceKm = Math.max(0.1, (route.distance ?? 0) / 1000);
    const durationSec = Math.max(60, route.duration ?? 60);
    return { distanceKm, durationSec, points };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Fetches a single full-resolution OSRM driving line strictly for visual display on the map
 * (does not alter Firestore trip data, startedAt, durationSec, distance, or payout).
 */
export async function fetchExactDisplayRoutePoints(
  start: RoutePoint,
  end: RoutePoint,
): Promise<RoutePoint[] | null> {
  const res = await fetchOsrmSegment(start.lng, start.lat, end.lng, end.lat, OSRM_TIMEOUT_MS);
  if (!res || res.points.length < 2) return null;
  return res.points;
}

export async function resolveExpeditionRoute(params: {
  order: ExpeditionOrder;
  garageLng: number;
  garageLat: number;
  currencyCode: string;
  countryCode?: string;
}): Promise<{
  route: RoutePoint[];
  routePolyline: string;
  emptyKm: number;
  deliveryKm: number;
  durationSec: number;
  payment: number;
  cost: number;
  net: number;
  usedFallback: boolean;
}> {
  const { order, garageLng, garageLat, currencyCode, countryCode } = params;
  const garageToPickupKm = haversineKm(garageLng, garageLat, order.fromLng, order.fromLat);

  const [emptyRes, deliveryRes] = await Promise.all([
    garageToPickupKm < 0.3
      ? Promise.resolve({ distanceKm: 0, durationSec: 0, points: [] as RoutePoint[] })
      : fetchOsrmSegment(garageLng, garageLat, order.fromLng, order.fromLat, OSRM_TIMEOUT_MS),
    fetchOsrmSegment(order.fromLng, order.fromLat, order.toLng, order.toLat, OSRM_TIMEOUT_MS),
  ]);

  const emptyKm = emptyRes
    ? Math.round(emptyRes.distanceKm * 10) / 10
    : order.emptyKm;

  let deliveryKm = order.deliveryKm;
  let realDurationSec = (deliveryKm / 62) * 3600;
  let rawRoute: RoutePoint[];
  let usedFallback = false;

  if (deliveryRes) {
    deliveryKm = Math.max(1, Math.round(deliveryRes.distanceKm * 10) / 10);
    realDurationSec = deliveryRes.durationSec;
    if (emptyRes && emptyRes.points.length >= 2) {
      rawRoute = mergeRoutesAvoidingDuplicateJoin(emptyRes.points, deliveryRes.points);
    } else if (garageToPickupKm >= 0.3) {
      const straightEmpty = buildStraightSegment(garageLng, garageLat, order.fromLng, order.fromLat, 6);
      rawRoute = mergeRoutesAvoidingDuplicateJoin(straightEmpty, deliveryRes.points);
    } else {
      rawRoute = deliveryRes.points;
    }
  } else {
    usedFallback = true;
    deliveryKm = Math.max(
      1,
      Math.round(haversineKm(order.fromLng, order.fromLat, order.toLng, order.toLat) * 10) / 10,
    );
    realDurationSec = (deliveryKm / 62) * 3600;
    rawRoute = buildGaragePickupDeliveryFallback(
      garageLng,
      garageLat,
      order.fromLng,
      order.fromLat,
      order.toLng,
      order.toLat,
    );
  }

  const { route, routePolyline } = ensureCompactPolyline(rawRoute);
  const durationSec = Math.max(15, Math.round(realDurationSec / EXPEDITION_TIME_COMPRESSION));
  const finance = calculateExpeditionFinance({
    emptyKm,
    deliveryKm,
    vehicleId: order.vehicle,
    isRental: order.isRental,
    currencyCode,
    countryCode,
  });

  return {
    route,
    routePolyline,
    emptyKm,
    deliveryKm,
    durationSec,
    payment: finance.payment,
    cost: finance.cost,
    net: finance.net,
    usedFallback,
  };
}

export interface ExpeditionPositionState {
  progress: number; // 0..1
  lng: number;
  lat: number;
  bearingDeg: number;
  remainingKm: number;
  remainingMs: number;
  isFinished: boolean;
}

function computeBearingDeg(lng1: number, lat1: number, lng2: number, lat2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLng = toRad(lng2 - lng1);
  const y = Math.sin(dLng) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function getExpeditionProgressState(
  trip: ActiveExpedition,
  nowMs: number = Date.now(),
  overridePoints?: RoutePoint[] | null,
): ExpeditionPositionState {
  const totalMs = Math.max(1000, trip.durationSec * 1000);
  const elapsedMs = Math.max(0, nowMs - trip.startedAt);
  const progress = Math.min(1, elapsedMs / totalMs);
  const remainingMs = Math.max(0, totalMs - elapsedMs);
  const remainingKm = Math.max(0, Math.round(trip.deliveryKm * (1 - progress) * 10) / 10);
  const isFinished = progress >= 1;

  const pts =
    overridePoints && overridePoints.length >= 2
      ? overridePoints
      : getExpeditionRoutePoints(trip);
  if (!pts || pts.length === 0) {
    return { progress, lng: 0, lat: 0, bearingDeg: 0, remainingKm, remainingMs, isFinished };
  }
  if (pts.length === 1) {
    return {
      progress,
      lng: pts[0].lng,
      lat: pts[0].lat,
      bearingDeg: 0,
      remainingKm,
      remainingMs,
      isFinished,
    };
  }

  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const len = haversineKm(pts[i].lng, pts[i].lat, pts[i + 1].lng, pts[i + 1].lat);
    segLengths.push(len);
    totalLen += len;
  }

  if (totalLen <= 0 || progress >= 1) {
    const last = pts[pts.length - 1];
    const prev = pts[pts.length - 2];
    return {
      progress,
      lng: last.lng,
      lat: last.lat,
      bearingDeg: computeBearingDeg(prev.lng, prev.lat, last.lng, last.lat),
      remainingKm,
      remainingMs,
      isFinished,
    };
  }

  const targetDist = totalLen * progress;
  let acc = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const len = segLengths[i];
    if (acc + len >= targetDist || i === segLengths.length - 1) {
      const localT = len > 0 ? Math.max(0, Math.min(1, (targetDist - acc) / len)) : 0;
      const p1 = pts[i];
      const p2 = pts[i + 1];
      return {
        progress,
        lng: p1.lng + (p2.lng - p1.lng) * localT,
        lat: p1.lat + (p2.lat - p1.lat) * localT,
        bearingDeg: computeBearingDeg(p1.lng, p1.lat, p2.lng, p2.lat),
        remainingKm,
        remainingMs,
        isFinished,
      };
    }
    acc += len;
  }

  const last = pts[pts.length - 1];
  return { progress, lng: last.lng, lat: last.lat, bearingDeg: 0, remainingKm, remainingMs, isFinished };
}

export function sanitizeExpeditionVehicle(raw: unknown): ExpeditionVehicleId | null {
  if (typeof raw !== 'string') return null;
  if (raw === 'pickup' || raw === 'engkel' || raw === 'besar' || raw === 'trailer') {
    return raw;
  }
  return null;
}

function parseRoutePointsFromArray(rawList: unknown): RoutePoint[] {
  if (!Array.isArray(rawList)) return [];
  const route: RoutePoint[] = [];
  for (const pt of rawList) {
    if (Array.isArray(pt) && pt.length >= 2) {
      const lng = Number(pt[0]);
      const lat = Number(pt[1]);
      if (Number.isFinite(lng) && Number.isFinite(lat)) {
        route.push({
          lng: Math.max(-180, Math.min(180, lng)),
          lat: Math.max(-90, Math.min(90, lat)),
        });
      }
    } else if (
      pt &&
      typeof pt === 'object' &&
      typeof (pt as RoutePoint).lng === 'number' &&
      Number.isFinite((pt as RoutePoint).lng) &&
      typeof (pt as RoutePoint).lat === 'number' &&
      Number.isFinite((pt as RoutePoint).lat)
    ) {
      route.push({
        lng: Math.max(-180, Math.min(180, (pt as RoutePoint).lng)),
        lat: Math.max(-90, Math.min(90, (pt as RoutePoint).lat)),
      });
    }
    if (route.length >= 400) break;
  }
  return route;
}

export function getExpeditionRoutePoints(trip: ActiveExpedition): RoutePoint[] {
  if (Array.isArray(trip.route) && trip.route.length >= 2) {
    return trip.route;
  }
  if (typeof trip.routePolyline === 'string' && trip.routePolyline.length >= 2) {
    return decodePolyline(trip.routePolyline);
  }
  return [];
}

/** Build flat Firestore payload using single-string routePolyline (never nested arrays). */
export function serializeExpeditionForFirestore(trip: ActiveExpedition): CloudExpeditionDoc {
  const sourcePoints = getExpeditionRoutePoints(trip);
  const compact =
    typeof trip.routePolyline === 'string' &&
    trip.routePolyline.length >= 2 &&
    trip.routePolyline.length <= MAX_POLYLINE_LENGTH
      ? trip.routePolyline
      : ensureCompactPolyline(sourcePoints).routePolyline;

  const docData: CloudExpeditionDoc = {
    ...(typeof trip.orderId === 'string' && trip.orderId.trim().length > 0
      ? { orderId: trip.orderId.trim().slice(0, 120) }
      : {}),
    cargo: (trip.cargo || 'Paket').trim().slice(0, 80) || 'Paket',
    fromCity: (trip.fromCity || '-').trim().slice(0, 100) || '-',
    toCity: (trip.toCity || '-').trim().slice(0, 100) || '-',
    emptyKm: Math.max(0, Math.min(50000, Number.isFinite(trip.emptyKm) ? trip.emptyKm : 0)),
    deliveryKm: Math.max(0.1, Math.min(50000, Number.isFinite(trip.deliveryKm) ? trip.deliveryKm : 1)),
    payment: Math.max(0, Math.min(1000000000000, Math.round((Number.isFinite(trip.payment) ? trip.payment : 0) * 100) / 100)),
    cost: Math.max(0, Math.min(1000000000000, Math.round((Number.isFinite(trip.cost) ? trip.cost : 0) * 100) / 100)),
    net: Math.max(-1000000000000, Math.min(1000000000000, Math.round((Number.isFinite(trip.net) ? trip.net : 0) * 100) / 100)),
    vehicle: trip.vehicle,
    isRental: Boolean(trip.isRental),
    startedAt: Math.floor(Math.max(0, Number.isFinite(trip.startedAt) ? trip.startedAt : Date.now())),
    durationSec: Math.max(10, Math.min(604800, Math.round(Number.isFinite(trip.durationSec) ? trip.durationSec : 15))),
    routePolyline: compact,
  };
  return docData;
}

export function sanitizeActiveExpedition(raw: unknown): ActiveExpedition | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const vehicle = sanitizeExpeditionVehicle(r.vehicle);
  if (
    !vehicle ||
    typeof r.cargo !== 'string' ||
    typeof r.fromCity !== 'string' ||
    typeof r.toCity !== 'string' ||
    typeof r.emptyKm !== 'number' ||
    !Number.isFinite(r.emptyKm) ||
    typeof r.deliveryKm !== 'number' ||
    !Number.isFinite(r.deliveryKm) ||
    typeof r.payment !== 'number' ||
    !Number.isFinite(r.payment) ||
    typeof r.cost !== 'number' ||
    !Number.isFinite(r.cost) ||
    typeof r.net !== 'number' ||
    !Number.isFinite(r.net) ||
    typeof r.startedAt !== 'number' ||
    !Number.isFinite(r.startedAt) ||
    typeof r.durationSec !== 'number' ||
    !Number.isFinite(r.durationSec)
  ) {
    return null;
  }

  let route: RoutePoint[] = [];
  let routePolyline = '';

  if (typeof r.routePolyline === 'string' && r.routePolyline.length >= 2) {
    route = decodePolyline(r.routePolyline);
    routePolyline = r.routePolyline;
  } else if (typeof r.routeJson === 'string' && r.routeJson.length >= 4) {
    try {
      const parsed = JSON.parse(r.routeJson);
      route = parseRoutePointsFromArray(parsed);
      if (route.length >= 2) {
        routePolyline = ensureCompactPolyline(route).routePolyline;
      }
    } catch {
      route = [];
    }
  } else if (Array.isArray(r.route)) {
    route = parseRoutePointsFromArray(r.route);
    if (route.length >= 2) {
      routePolyline = ensureCompactPolyline(route).routePolyline;
    }
  }

  if (route.length < 2 || routePolyline.length < 2) return null;

  return {
    ...(typeof r.orderId === 'string' && r.orderId.length > 0 ? { orderId: r.orderId } : {}),
    cargo: r.cargo,
    fromCity: r.fromCity,
    toCity: r.toCity,
    emptyKm: Math.max(0, r.emptyKm),
    deliveryKm: Math.max(0.1, r.deliveryKm),
    payment: Math.round(r.payment * 100) / 100,
    cost: Math.round(r.cost * 100) / 100,
    net: Math.round(r.net * 100) / 100,
    vehicle,
    isRental: typeof r.isRental === 'boolean' ? r.isRental : false,
    startedAt: Math.floor(r.startedAt),
    durationSec: Math.max(10, Math.round(r.durationSec)),
    routePolyline,
    route,
  };
}
