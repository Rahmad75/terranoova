import type * as maplibregl from 'maplibre-gl';
import type { Country } from '../data/countries';
import {
  getHouseTier,
  HOUSE_CATEGORIES,
  MAX_CLAIMABLE_AREA_M2,
  type HouseCategoryId,
  type HouseTierInfo,
} from './playerStorage';
import { findMatchingPublicHouse, type PublicHouse } from './cloudPlayerService';
import { computeBuildingAreaM2 } from './polygonArea';

export interface HouseSuggestion {
  key: string;
  category: HouseCategoryId;
  categoryLabel: string;
  categoryBonusLabel: string;
  categoryIncomeBonusPct: number;
  upgradeDiscountPct: number;
  areaM2: number;
  tier: HouseTierInfo;
  distanceFromCenterM: number;
  cityName: string;
  lng: number;
  lat: number;
  footprintRing: [number, number][];
  highlightRings: [number, number][][];
  isSynthetic: boolean;
}

const EARTH_RADIUS_M = 6371000;

export function haversineMeters(
  lng1: number,
  lat1: number,
  lng2: number,
  lat2: number,
): number {
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistanceFromCenter(meters: number): string {
  if (meters < 1000) {
    return `${Math.max(10, Math.round(meters / 10) * 10)} m dari pusat kota`;
  }
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km dari pusat kota`;
}

function makeSyntheticFootprint(
  centerLng: number,
  centerLat: number,
  widthM: number,
  heightM: number,
): [number, number][] {
  const halfLat = (heightM / 2) / 111320;
  const halfLng = (widthM / 2) / (111320 * Math.max(0.2, Math.cos((centerLat * Math.PI) / 180)));
  return [
    [centerLng - halfLng, centerLat - halfLat],
    [centerLng + halfLng, centerLat - halfLat],
    [centerLng + halfLng, centerLat + halfLat],
    [centerLng - halfLng, centerLat + halfLat],
    [centerLng - halfLng, centerLat - halfLat],
  ];
}

function offsetLngLat(
  baseLng: number,
  baseLat: number,
  eastM: number,
  northM: number,
): [number, number] {
  const lat = baseLat + northM / 111320;
  const lng = baseLng + eastM / (111320 * Math.max(0.2, Math.cos((baseLat * Math.PI) / 180)));
  return [lng, lat];
}

function buildFallbackSuggestion(
  category: HouseCategoryId,
  capitalLng: number,
  capitalLat: number,
  cityName: string,
  saltOffset: number,
): HouseSuggestion {
  const cat = HOUSE_CATEGORIES[category];
  // Distinct neat offsets around capital so player always receives 3 guaranteed claimable cottages
  const angleBase =
    category === 'pusat_kota' ? 0.5 : category === 'dekat_air' ? 2.4 : 4.3;
  const angle = angleBase + saltOffset * 0.65;
  const distM =
    category === 'pusat_kota' ? 95 + (saltOffset % 3) * 35 : category === 'dekat_air' ? 240 + (saltOffset % 3) * 45 : 460 + (saltOffset % 3) * 60;
  const [lng, lat] = offsetLngLat(
    capitalLng,
    capitalLat,
    Math.cos(angle) * distM,
    Math.sin(angle) * distM,
  );
  const w = category === 'pusat_kota' ? 10 : category === 'dekat_air' ? 12 : 9.5;
  const h = category === 'pusat_kota' ? 9 : category === 'dekat_air' ? 11 : 9.5;
  const areaM2 = Math.round(w * h);
  const ring = makeSyntheticFootprint(lng, lat, w, h);

  return {
    key: `syn:${category}:${lng.toFixed(5)},${lat.toFixed(5)}`,
    category,
    categoryLabel: cat.label,
    categoryBonusLabel: cat.shortBonus,
    categoryIncomeBonusPct: cat.incomeBonusPct,
    upgradeDiscountPct: cat.upgradeDiscountPct,
    areaM2,
    tier: getHouseTier(areaM2),
    distanceFromCenterM: distM,
    cityName,
    lng,
    lat,
    footprintRing: ring,
    highlightRings: [ring],
    isSynthetic: true,
  };
}

interface ScannedCandidate {
  key: string;
  areaM2: number;
  centroid: [number, number];
  ring: [number, number][];
  distCenterM: number;
  distWaterM: number;
}

function collectWaterSamplePoints(
  features: maplibregl.MapGeoJSONFeature[],
): [number, number][] {
  const pts: [number, number][] = [];
  const stepMax = 280;

  const pushCoord = (coord: unknown) => {
    if (pts.length >= stepMax) return;
    if (Array.isArray(coord) && typeof coord[0] === 'number' && typeof coord[1] === 'number') {
      pts.push([coord[0], coord[1]]);
    }
  };

  for (let i = 0; i < features.length && pts.length < stepMax; i++) {
    const f = features[i];
    if (f.sourceLayer !== 'water' && f.sourceLayer !== 'waterway') continue;
    const g = f.geometry;
    if (!g) continue;

    if (g.type === 'Point') {
      pushCoord(g.coordinates);
    } else if (g.type === 'LineString') {
      const step = Math.max(1, Math.floor(g.coordinates.length / 6));
      for (let k = 0; k < g.coordinates.length; k += step) pushCoord(g.coordinates[k]);
    } else if (g.type === 'MultiLineString') {
      for (const line of g.coordinates) {
        const step = Math.max(1, Math.floor(line.length / 4));
        for (let k = 0; k < line.length; k += step) pushCoord(line[k]);
      }
    } else if (g.type === 'Polygon') {
      const outer = g.coordinates[0];
      if (!outer) continue;
      const step = Math.max(1, Math.floor(outer.length / 8));
      for (let k = 0; k < outer.length; k += step) pushCoord(outer[k]);
    } else if (g.type === 'MultiPolygon') {
      for (const poly of g.coordinates) {
        const outer = poly[0];
        if (!outer) continue;
        const step = Math.max(1, Math.floor(outer.length / 4));
        for (let k = 0; k < outer.length; k += step) pushCoord(outer[k]);
      }
    }
  }
  return pts;
}

function toSuggestion(
  cand: ScannedCandidate,
  category: HouseCategoryId,
  cityName: string,
): HouseSuggestion {
  const cat = HOUSE_CATEGORIES[category];
  return {
    key: cand.key,
    category,
    categoryLabel: cat.label,
    categoryBonusLabel: cat.shortBonus,
    categoryIncomeBonusPct: cat.incomeBonusPct,
    upgradeDiscountPct: cat.upgradeDiscountPct,
    areaM2: cand.areaM2,
    tier: getHouseTier(cand.areaM2),
    distanceFromCenterM: cand.distCenterM,
    cityName,
    lng: cand.centroid[0],
    lat: cand.centroid[1],
    footprintRing: cand.ring,
    highlightRings: [cand.ring],
    isSynthetic: false,
  };
}

/**
 * Pure selection logic (exported for unit tests) picking 3 distinct eligible buildings:
 * Dekat Pusat Kota, Dekat Air, and Pinggiran Tenang.
 */
export function selectThreeSuggestions(
  candidates: ScannedCandidate[],
  capitalLng: number,
  capitalLat: number,
  cityName: string,
  excludedKeys: Set<string>,
  saltOffset = 0,
): HouseSuggestion[] {
  const fresh = candidates.filter((c) => !excludedKeys.has(c.key));
  const pool = fresh.length >= 3 ? fresh : candidates;

  const used = new Set<string>();
  const pick = (ordered: ScannedCandidate[]): ScannedCandidate | null => {
    for (let i = 0; i < ordered.length; i++) {
      if (!used.has(ordered[i].key)) {
        used.add(ordered[i].key);
        return ordered[i];
      }
    }
    return null;
  };

  // 1. Dekat Pusat Kota: closest eligible building to capital center
  const byCenter = [...pool].sort((a, b) => a.distCenterM - b.distCenterM);
  const pickCenter = pick(byCenter);

  // 2. Dekat Air: closest eligible building to river/coast/lake (or mid-distance if no water found)
  const hasWater = pool.some((c) => Number.isFinite(c.distWaterM));
  const byWater = hasWater
    ? [...pool].sort((a, b) => a.distWaterM - b.distWaterM)
    : [...pool].sort(
        (a, b) => Math.abs(a.distCenterM - 350) - Math.abs(b.distCenterM - 350),
      );
  const pickWater = pick(byWater);

  // 3. Pinggiran Tenang: farthest eligible building from capital center
  const byOutskirt = [...pool].sort((a, b) => b.distCenterM - a.distCenterM);
  const pickOutskirt = pick(byOutskirt);

  const sCenter = pickCenter
    ? toSuggestion(pickCenter, 'pusat_kota', cityName)
    : buildFallbackSuggestion('pusat_kota', capitalLng, capitalLat, cityName, saltOffset);

  const sWater = pickWater
    ? toSuggestion(pickWater, 'dekat_air', cityName)
    : buildFallbackSuggestion('dekat_air', capitalLng, capitalLat, cityName, saltOffset);

  const sOutskirt = pickOutskirt
    ? toSuggestion(pickOutskirt, 'pinggiran_tenang', cityName)
    : buildFallbackSuggestion('pinggiran_tenang', capitalLng, capitalLat, cityName, saltOffset);

  return [sCenter, sWater, sOutskirt];
}

/**
 * Wait gently for the map camera to land on the citizenship capital and tiles to settle,
 * then scan rendered & source building/water features to produce 3 guaranteed suggestions.
 */
export async function scanCapitalHouseSuggestions(
  map: maplibregl.Map | null,
  country: Country,
  excludedKeys: string[],
  saltOffset = 0,
  claimedHouses: PublicHouse[] = [],
): Promise<HouseSuggestion[]> {
  const capitalLng = country.capitalInfo?.latlng
    ? country.capitalInfo.latlng[1]
    : country.center[0];
  const capitalLat = country.capitalInfo?.latlng
    ? country.capitalInfo.latlng[0]
    : country.center[1];
  const cityName = country.capital || country.name;
  const excludedSet = new Set(excludedKeys);

  if (!map || !map.isStyleLoaded()) {
    return selectThreeSuggestions([], capitalLng, capitalLat, cityName, excludedSet, saltOffset);
  }

  // Ensure map is positioned at the citizenship capital at building zoom before scanning
  const curCenter = map.getCenter();
  const distFromCap = haversineMeters(curCenter.lng, curCenter.lat, capitalLng, capitalLat);
  if (distFromCap > 2500 || map.getZoom() < 14.3 || map.getZoom() > 17.5) {
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      const timeout = window.setTimeout(finish, 2600);
      map.once('moveend', () => {
        window.setTimeout(() => {
          window.clearTimeout(timeout);
          finish();
        }, 420);
      });
      map.flyTo({
        center: [capitalLng, capitalLat],
        zoom: 15.2,
        pitch: 0,
        bearing: 0,
        duration: 1200,
        essential: true,
      });
    });
  }

  let renderedFeats: maplibregl.MapGeoJSONFeature[] = [];
  try {
    renderedFeats = map.queryRenderedFeatures();
  } catch {
    renderedFeats = [];
  }

  const waterPts = collectWaterSamplePoints(renderedFeats);

  // Pull both rendered and loaded source buildings for rich candidate pool
  const buildingFeats: Array<maplibregl.MapGeoJSONFeature | maplibregl.GeoJSONFeature> = [];
  try {
    const srcFeats = map.querySourceFeatures('openmaptiles', { sourceLayer: 'building' });
    for (let i = 0; i < srcFeats.length; i++) buildingFeats.push(srcFeats[i]);
  } catch {
    // ignore if source name differs
  }
  for (let i = 0; i < renderedFeats.length; i++) {
    if (renderedFeats[i].sourceLayer === 'building') buildingFeats.push(renderedFeats[i]);
  }

  const seen = new Set<string>();
  const candidates: ScannedCandidate[] = [];

  for (let i = 0; i < buildingFeats.length && candidates.length < 420; i++) {
    const f = buildingFeats[i];
    if (!f.geometry || (f.geometry.type !== 'Polygon' && f.geometry.type !== 'MultiPolygon')) {
      continue;
    }
    const parsed = computeBuildingAreaM2(f.geometry);
    if (!parsed) continue;
    // Eligible buildings: 1000 m² or smaller (skip tiny sub-12m² slivers if possible)
    if (parsed.areaM2 < 12 || parsed.areaM2 > MAX_CLAIMABLE_AREA_M2) continue;

    const distCenterM = haversineMeters(
      parsed.centroid[0],
      parsed.centroid[1],
      capitalLng,
      capitalLat,
    );
    // Keep within reasonable capital metro radius (~4.5 km)
    if (distCenterM > 4500) continue;

    // Never suggest a building already claimed by another player
    if (
      claimedHouses.length > 0 &&
      findMatchingPublicHouse(
        claimedHouses,
        parsed.centroid[0],
        parsed.centroid[1],
        parsed.centroid,
      )
    ) {
      continue;
    }

    const key = `${parsed.centroid[0].toFixed(5)},${parsed.centroid[1].toFixed(5)},${Math.round(parsed.areaM2)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    let distWaterM = Infinity;
    for (let w = 0; w < waterPts.length; w++) {
      const dw = haversineMeters(
        parsed.centroid[0],
        parsed.centroid[1],
        waterPts[w][0],
        waterPts[w][1],
      );
      if (dw < distWaterM) distWaterM = dw;
    }

    candidates.push({
      key,
      areaM2: parsed.areaM2,
      centroid: parsed.centroid,
      ring: parsed.outerRing,
      distCenterM,
      distWaterM,
    });
  }

  return selectThreeSuggestions(
    candidates,
    capitalLng,
    capitalLat,
    cityName,
    excludedSet,
    saltOffset,
  );
}
