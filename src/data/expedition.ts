import { getCurrencyFactor } from './jobs';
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

export const RENTAL_PICKUP_COST_BND = 40;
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
  route: RoutePoint[];
}

export function getExpeditionVehicleCostLocal(
  vehicleId: ExpeditionVehicleId,
  currencyCode: string,
): number {
  const factor = getCurrencyFactor(currencyCode);
  return Math.max(1, Math.round(EXPEDITION_VEHICLES[vehicleId].priceBnd * factor));
}

export function getExpeditionRentalCostLocal(currencyCode: string): number {
  const factor = getCurrencyFactor(currencyCode);
  return Math.max(1, Math.round(RENTAL_PICKUP_COST_BND * factor));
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
}): { payment: number; cost: number; net: number } {
  const { emptyKm, deliveryKm, vehicleId, isRental, currencyCode } = params;
  const factor = getCurrencyFactor(currencyCode);
  const multiplier = EXPEDITION_VEHICLES[vehicleId].payMultiplier;

  const paymentBnd = (deliveryKm * 1.2 + 30) * multiplier;
  const costBnd = (emptyKm + deliveryKm) * 0.55 + (isRental ? RENTAL_PICKUP_COST_BND : 0);

  const payment = Math.round(paymentBnd * factor);
  const cost = Math.round(costBnd * factor);
  const net = payment - cost;
  return { payment, cost, net };
}

export function formatSignedWalletAmount(amount: number, currencyCode: string): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const code = (currencyCode || 'USD').toUpperCase();
  const abs = Math.abs(safe).toLocaleString('id-ID');
  if (safe < 0) return `-${abs} ${code}`;
  if (safe > 0) return `+${abs} ${code}`;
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

function buildStraightFallbackRoute(
  fromLng: number,
  fromLat: number,
  toLng: number,
  toLat: number,
  steps = 24,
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

function downsampleRoute(rawCoords: Array<[number, number]>, maxPoints = 160): RoutePoint[] {
  if (rawCoords.length <= maxPoints) {
    return rawCoords.map(([lng, lat]) => ({
      lng: Number(lng.toFixed(5)),
      lat: Number(lat.toFixed(5)),
    }));
  }
  const sampled: RoutePoint[] = [];
  const step = (rawCoords.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints - 1; i++) {
    const [lng, lat] = rawCoords[Math.floor(i * step)];
    sampled.push({
      lng: Number(lng.toFixed(5)),
      lat: Number(lat.toFixed(5)),
    });
  }
  const last = rawCoords[rawCoords.length - 1];
  sampled.push({
    lng: Number(last[0].toFixed(5)),
    lat: Number(last[1].toFixed(5)),
  });
  return sampled;
}

async function fetchOsrmSegment(
  fromLng: number,
  fromLat: number,
  toLng: number,
  toLat: number,
  timeoutMs = 5500,
): Promise<{ distanceKm: number; durationSec: number; coords: Array<[number, number]> } | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      code?: string;
      routes?: Array<{
        distance?: number;
        duration?: number;
        geometry?: { coordinates?: Array<[number, number]> };
      }>;
    };
    if (data.code !== 'Ok' || !data.routes?.length) return null;
    const route = data.routes[0];
    const coords = route.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) return null;
    const distanceKm = Math.max(0.1, (route.distance ?? 0) / 1000);
    const durationSec = Math.max(60, route.duration ?? 60);
    return { distanceKm, durationSec, coords };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function resolveExpeditionRoute(params: {
  order: ExpeditionOrder;
  garageLng: number;
  garageLat: number;
  currencyCode: string;
}): Promise<{
  route: RoutePoint[];
  emptyKm: number;
  deliveryKm: number;
  durationSec: number;
  payment: number;
  cost: number;
  net: number;
  usedFallback: boolean;
}> {
  const { order, garageLng, garageLat, currencyCode } = params;

  const [emptyRes, deliveryRes] = await Promise.all([
    haversineKm(garageLng, garageLat, order.fromLng, order.fromLat) < 0.3
      ? Promise.resolve({ distanceKm: 0, durationSec: 0, coords: [] as Array<[number, number]> })
      : fetchOsrmSegment(garageLng, garageLat, order.fromLng, order.fromLat, 4500),
    fetchOsrmSegment(order.fromLng, order.fromLat, order.toLng, order.toLat, 6000),
  ]);

  const emptyKm = emptyRes
    ? Math.round(emptyRes.distanceKm * 10) / 10
    : order.emptyKm;

  let deliveryKm = order.deliveryKm;
  let realDurationSec = (deliveryKm / 62) * 3600;
  let route: RoutePoint[];
  let usedFallback = false;

  if (deliveryRes) {
    deliveryKm = Math.max(1, Math.round(deliveryRes.distanceKm * 10) / 10);
    realDurationSec = deliveryRes.durationSec;
    route = downsampleRoute(deliveryRes.coords, 160);
  } else {
    usedFallback = true;
    deliveryKm = Math.max(1, Math.round(haversineKm(order.fromLng, order.fromLat, order.toLng, order.toLat) * 10) / 10);
    realDurationSec = (deliveryKm / 62) * 3600;
    route = buildStraightFallbackRoute(order.fromLng, order.fromLat, order.toLng, order.toLat, 24);
  }

  const durationSec = Math.max(15, Math.round(realDurationSec / EXPEDITION_TIME_COMPRESSION));
  const finance = calculateExpeditionFinance({
    emptyKm,
    deliveryKm,
    vehicleId: order.vehicle,
    isRental: order.isRental,
    currencyCode,
  });

  return {
    route,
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
): ExpeditionPositionState {
  const totalMs = Math.max(1000, trip.durationSec * 1000);
  const elapsedMs = Math.max(0, nowMs - trip.startedAt);
  const progress = Math.min(1, elapsedMs / totalMs);
  const remainingMs = Math.max(0, totalMs - elapsedMs);
  const remainingKm = Math.max(0, Math.round(trip.deliveryKm * (1 - progress) * 10) / 10);
  const isFinished = progress >= 1;

  const pts = trip.route;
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
    !Number.isFinite(r.durationSec) ||
    !Array.isArray(r.route) ||
    r.route.length < 2
  ) {
    return null;
  }

  const route: RoutePoint[] = [];
  for (const pt of r.route) {
    if (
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
    if (route.length >= 200) break;
  }
  if (route.length < 2) return null;

  return {
    ...(typeof r.orderId === 'string' && r.orderId.length > 0 ? { orderId: r.orderId } : {}),
    cargo: r.cargo,
    fromCity: r.fromCity,
    toCity: r.toCity,
    emptyKm: Math.max(0, r.emptyKm),
    deliveryKm: Math.max(0.1, r.deliveryKm),
    payment: Math.round(r.payment),
    cost: Math.round(r.cost),
    net: Math.round(r.net),
    vehicle,
    isRental: typeof r.isRental === 'boolean' ? r.isRental : false,
    startedAt: Math.floor(r.startedAt),
    durationSec: Math.max(15, Math.round(r.durationSec)),
    route,
  };
}
