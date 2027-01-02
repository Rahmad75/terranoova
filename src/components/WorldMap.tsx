import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import * as maplibregl from 'maplibre-gl';
import { Compass, Minus, Mountain, Plus, RotateCcw } from 'lucide-react';
import type { Country } from '../data/countries';
import { createFacadePatternImageData } from '../utils/citySprites';
import { CityLifeLayer } from './CityLifeLayer';
import { ExpeditionMapLayer } from './ExpeditionMapLayer';
import type { ActiveExpedition } from '../data/expedition';
 
import { getHouseLevelDef } from '../data/houseLevels';
import { resolveTappedBuildingArea } from '../utils/buildingAreaStitcher';
import {
  findMatchingPublicHouse,
  publicHouseToPlayerHouse,
  type PublicHouse,
} from '../utils/cloudPlayerService';
import { buildPlayerHouseScene, type PlayerHouseScene } from '../utils/houseGeometry';
import {
  buildMergedOsmBuildingGeoJson,
  fetchOsmNearbyBuildings,
  isOsmNearbyCached,
  OSM_NEARBY_RADIUS_M,
  type OsmBuildingFeatureCollection,
  type OsmNearbyBuilding,
} from '../utils/osmNearbyBuildings';
import type { PlayerHouse } from '../utils/playerStorage';
import { computeBuildingAreaM2, computeRingCentroid } from '../utils/polygonArea';
import type { TappedBuildingInfo } from './BuildingClaimPopup';

const OPENFREEMAP_LIBERTY_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const FACADE_IMAGE_ID = 'terranoova-facade';
const DEFAULT_CENTER: [number, number] = [108, 6];
const DEFAULT_ZOOM = 2;

const TERRAIN_SOURCE_ID = 'terranoova-terrain-dem';
const HILLSHADE_LAYER_ID = 'terranoova-terrain-hillshade';
const TERRAIN_PREF_KEY = 'terranoova_terrain_enabled_v1';
const AWS_TERRARIUM_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const TERRAIN_WORLD_EXAGGERATION = 1.4;
const TERRAIN_MID_EXAGGERATION = 1.15;
const TERRAIN_CITY_EXAGGERATION = 1.0;

const HILLSHADE_PAINT = {
  'hillshade-exaggeration': 0.15,
  'hillshade-shadow-color': 'rgba(138, 108, 82, 0.15)',
  'hillshade-highlight-color': 'rgba(255, 255, 255, 0)',
  'hillshade-accent-color': 'rgba(138, 108, 82, 0)',
  'hillshade-illumination-direction': 315,
  'hillshade-illumination-anchor': 'viewport',
} as const;

const HOUSE_YARD_SOURCE_ID = 'terranoova-player-house-yard-source';
const HOUSE_YARD_LAYER_ID = 'terranoova-player-house-yard';
const HOUSE_YARD_BORDER_SOURCE_ID = 'terranoova-player-house-yard-border-source';
const HOUSE_YARD_GLOW_LAYER_ID = 'terranoova-player-house-yard-glow';
const HOUSE_YARD_BORDER_LAYER_ID = 'terranoova-player-house-yard-border';
const HOUSE_PATH_SOURCE_ID = 'terranoova-player-house-path-source';
const HOUSE_PATH_LAYER_ID = 'terranoova-player-house-path';
const HOUSE_SOURCE_ID = 'terranoova-player-house-source';
const HOUSE_EXTRUSION_LAYER_ID = 'terranoova-player-house-extrusion';

const OTHER_YARD_SOURCE_ID = 'terranoova-other-houses-yard-source';
const OTHER_YARD_LAYER_ID = 'terranoova-other-houses-yard';
const OTHER_OUTLINE_SOURCE_ID = 'terranoova-other-houses-outline-source';
const OTHER_OUTLINE_GLOW_LAYER_ID = 'terranoova-other-houses-outline-glow';
const OTHER_OUTLINE_LAYER_ID = 'terranoova-other-houses-outline';
const OTHER_PATH_SOURCE_ID = 'terranoova-other-houses-path-source';
const OTHER_PATH_LAYER_ID = 'terranoova-other-houses-path';
const OTHER_EXTRUSION_SOURCE_ID = 'terranoova-other-houses-extrusion-source';
const OTHER_EXTRUSION_LAYER_ID = 'terranoova-other-houses-extrusion';

const OSM_NEARBY_WALLS_SOURCE_ID = 'terranoova-osm-nearby-walls-source';
const OSM_NEARBY_WALLS_LAYER_ID = 'terranoova-osm-nearby-walls';
const OSM_NEARBY_ROOFS_SOURCE_ID = 'terranoova-osm-nearby-roofs-source';
const OSM_NEARBY_ROOFS_LAYER_ID = 'terranoova-osm-nearby-roofs';

const TAPPED_SOURCE_ID = 'terranoova-tapped-building-source';
const TAPPED_FILL_LAYER_ID = 'terranoova-tapped-building-fill';
const TAPPED_LINE_LAYER_ID = 'terranoova-tapped-building-line';
const SUGGESTION_SOURCE_ID = 'terranoova-suggestion-source';
const SUGGESTION_FILL_LAYER_ID = 'terranoova-suggestion-fill';
const SUGGESTION_GLOW_LAYER_ID = 'terranoova-suggestion-glow';
const SUGGESTION_LINE_LAYER_ID = 'terranoova-suggestion-line';

export interface HighlightedSuggestionMap {
  rings: [number, number][][];
  lng: number;
  lat: number;
  label: string;
  flyTrigger: number;
}

// Vite pre-bundles maplibre-gl into .vite/deps/, breaking its default relative worker lookup.
if (typeof window !== 'undefined') {
  maplibregl.setWorkerUrl(new URL('/maplibre-gl-worker.js', window.location.origin).href);
}

interface WorldMapProps {
  selectedCountry: Country | null;
  resetTrigger: number;
  house?: PlayerHouse | null;
  otherHouses?: PublicHouse[];
  ktpUsername?: string | null;
  tappedBuildingRings?: [number, number][][] | null;
  highlightedSuggestion?: HighlightedSuggestionMap | null;
  flyToHouseTrigger?: number;
  onMapInteract?: () => void;
  onFlyEnd?: (country: Country) => void;
  onBuildingTap?: (info: TappedBuildingInfo) => void;
  onHouseLabelTap?: () => void;
  onOtherHouseTap?: (house: PublicHouse) => void;
  onMapReady?: (map: maplibregl.Map | null) => void;
  expeditionTrip?: ActiveExpedition | null;
  isFollowingTruck?: boolean;
  tripSpeed?: number;
  onAutoUnfollowTruck?: () => void;
}

function findFirstSymbolLayerId(map: maplibregl.Map): string | undefined {
  const layers = map.getStyle().layers ?? [];
  for (const layer of layers) {
    if (layer.type === 'symbol') {
      const layout = layer.layout as Record<string, unknown> | undefined;
      if (layout && layout['text-field']) {
        return layer.id;
      }
    }
  }
  return undefined;
}

function pointInRingLngLat(lng: number, lat: number, ring: [number, number][]): boolean {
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

function getOsmBuildingLayerIds(map: maplibregl.Map): string[] {
  const layers = map.getStyle().layers ?? [];
  const ids: string[] = [];
  for (const layer of layers) {
    if (
      layer.id.startsWith('terranoova-player-house-') ||
      layer.id.startsWith('terranoova-other-houses-') ||
      layer.id.startsWith('terranoova-osm-nearby-') ||
      layer.id.startsWith('terranoova-tapped-') ||
      layer.id.startsWith('terranoova-suggestion-')
    ) {
      continue;
    }
    const sourceLayer = 'source-layer' in layer ? String(layer['source-layer'] || '') : '';
    if (sourceLayer === 'building' || layer.id.startsWith('terranoova-buildings-')) {
      if (layer.type === 'fill' || layer.type === 'fill-extrusion' || layer.type === 'line') {
        ids.push(layer.id);
      }
    }
  }
  return ids;
}

function getAllBaseBuildingLayerIds(map: maplibregl.Map): string[] {
  const layers = map.getStyle().layers ?? [];
  const ids: string[] = [];
  for (const layer of layers) {
    if (
      layer.id.startsWith('terranoova-player-house-') ||
      layer.id.startsWith('terranoova-other-houses-') ||
      layer.id.startsWith('terranoova-osm-nearby-') ||
      layer.id.startsWith('terranoova-tapped-') ||
      layer.id.startsWith('terranoova-suggestion-')
    ) {
      continue;
    }
    const sourceLayer = 'source-layer' in layer ? String(layer['source-layer'] || '') : '';
    if (layer.id.toLowerCase().includes('building') || sourceLayer === 'building') {
      ids.push(layer.id);
    }
  }
  return ids;
}

function findLowestBuildingLayerId(map: maplibregl.Map): string | undefined {
  const layers = map.getStyle().layers ?? [];
  for (const layer of layers) {
    const sourceLayer = 'source-layer' in layer ? String(layer['source-layer'] || '') : '';
    if (
      layer.type === 'fill-extrusion' &&
      (sourceLayer === 'building' || layer.id.startsWith('terranoova-buildings-')) &&
      !layer.id.startsWith('terranoova-player-house-') &&
      !layer.id.startsWith('terranoova-other-houses-') &&
      !layer.id.startsWith('terranoova-osm-nearby-')
    ) {
      return layer.id;
    }
  }
  return undefined;
}

function findInsertBeforeForHouseExtrusion(map: maplibregl.Map): string | undefined {
  const layers = map.getStyle().layers ?? [];
  const cityLifeIdx = layers.findIndex((l) => l.id === 'terranoova-city-life-3d');
  if (cityLifeIdx !== -1) {
    return layers[cityLifeIdx].id;
  }
  const roofIdx = layers.findIndex((l) => l.id === 'terranoova-buildings-roof');
  if (roofIdx !== -1 && roofIdx + 1 < layers.length) {
    return layers[roofIdx + 1].id;
  }
  return findFirstSymbolLayerId(map);
}

function loadTerrainPreference(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem(TERRAIN_PREF_KEY);
    if (saved === '0' || saved === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

function saveTerrainPreference(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TERRAIN_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota/privacy errors
  }
}

function getTerrainExaggerationForZoom(zoom: number): number {
  // Smooth exaggeration curve (no sudden jumps):
  // - zoom <= 12: 1.4 (full mountains & valleys at country/world view)
  // - zoom 12..13: smoothstep 1.4 -> 1.15
  // - zoom 13..15: 1.15 (balanced city/valley relief)
  // - zoom 15..16: smoothstep 1.15 -> 1.0
  // - zoom >= 16: 1.0 (flat & neat for close city buildings and straight roofs)
  const smoothstep = (t: number) => t * t * (3 - 2 * t);
  if (zoom <= 12) return TERRAIN_WORLD_EXAGGERATION;
  if (zoom < 13) {
    const s = smoothstep(zoom - 12);
    return TERRAIN_WORLD_EXAGGERATION + (TERRAIN_MID_EXAGGERATION - TERRAIN_WORLD_EXAGGERATION) * s;
  }
  if (zoom <= 15) return TERRAIN_MID_EXAGGERATION;
  if (zoom < 16) {
    const s = smoothstep(zoom - 15);
    return TERRAIN_MID_EXAGGERATION + (TERRAIN_CITY_EXAGGERATION - TERRAIN_MID_EXAGGERATION) * s;
  }
  return TERRAIN_CITY_EXAGGERATION;
}

function findInsertBeforeForHillshade(map: maplibregl.Map): string | undefined {
  const layers = map.getStyle().layers ?? [];
  for (const layer of layers) {
    const sourceLayer = 'source-layer' in layer ? String(layer['source-layer'] || '') : '';
    if (
      sourceLayer === 'water' ||
      sourceLayer === 'waterway' ||
      sourceLayer === 'transportation' ||
      sourceLayer === 'transportation_name' ||
      sourceLayer === 'building' ||
      layer.id.startsWith('terranoova-road-') ||
      layer.id.startsWith('terranoova-buildings-') ||
      layer.id.startsWith('terranoova-player-house-') ||
      layer.id.startsWith('terranoova-other-houses-') ||
      layer.id.startsWith('terranoova-vehicles-') ||
      layer.id.startsWith('terranoova-trees-') ||
      layer.id.startsWith('terranoova-npcs-')
    ) {
      return layer.id;
    }
  }
  return findLowestBuildingLayerId(map) ?? findFirstSymbolLayerId(map);
}

function ensureTerrainAndHillshade(
  map: maplibregl.Map,
  terrainEnabled: boolean,
  hillshadeAllowed: boolean,
): number | null {
  if (!map.isStyleLoaded()) return null;

  // 1. Add free AWS Terrarium raster-dem source (no API key)
  if (!map.getSource(TERRAIN_SOURCE_ID)) {
    try {
      map.addSource(TERRAIN_SOURCE_ID, {
        type: 'raster-dem',
        tiles: [AWS_TERRARIUM_TILES],
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 15,
      });
    } catch {
      return null;
    }
  }

  // 2. Add ultra-subtle light-brown slope shadow hillshade (zero white highlight so land colors stay natural)
  const desiredVisibility = terrainEnabled && hillshadeAllowed ? 'visible' : 'none';
  if (!map.getLayer(HILLSHADE_LAYER_ID)) {
    try {
      const beforeId = findInsertBeforeForHillshade(map);
      map.addLayer(
        {
          id: HILLSHADE_LAYER_ID,
          type: 'hillshade',
          source: TERRAIN_SOURCE_ID,
          layout: {
            visibility: desiredVisibility,
          },
          paint: { ...HILLSHADE_PAINT },
        },
        beforeId,
      );
    } catch {
      // Continue enabling terrain even if hillshade fails on older GPUs
    }
  } else {
    try {
      map.setLayoutProperty(HILLSHADE_LAYER_ID, 'visibility', desiredVisibility);
      map.setPaintProperty(HILLSHADE_LAYER_ID, 'hillshade-exaggeration', HILLSHADE_PAINT['hillshade-exaggeration']);
      map.setPaintProperty(HILLSHADE_LAYER_ID, 'hillshade-shadow-color', HILLSHADE_PAINT['hillshade-shadow-color']);
      map.setPaintProperty(HILLSHADE_LAYER_ID, 'hillshade-highlight-color', HILLSHADE_PAINT['hillshade-highlight-color']);
      map.setPaintProperty(HILLSHADE_LAYER_ID, 'hillshade-accent-color', HILLSHADE_PAINT['hillshade-accent-color']);
    } catch {
      // ignore if style reloading
    }
  }

  // 3. Apply or remove 3D terrain mesh with zoom-interpolated exaggeration
  try {
    if (terrainEnabled) {
      const exag = Number(getTerrainExaggerationForZoom(map.getZoom()).toFixed(2));
      map.setTerrain({
        source: TERRAIN_SOURCE_ID,
        exaggeration: exag,
      });
      return exag;
    }
    map.setTerrain(null);
    return null;
  } catch {
    return null;
  }
}

function findInsertBeforeForHouseGround(map: maplibregl.Map): string | undefined {
  // Place yard & path above flat 2D building fills, below road labels / 3D extrusions
  const layers = map.getStyle().layers ?? [];
  const roadLabelIdx = layers.findIndex(
    (l) =>
      l.type === 'symbol' &&
      (('source-layer' in l && String(l['source-layer'] || '') === 'transportation_name') ||
        l.id.toLowerCase().includes('road_label') ||
        l.id.toLowerCase().includes('road-label')),
  );
  const base3dId = findLowestBuildingLayerId(map);
  if (roadLabelIdx !== -1 && base3dId) {
    const b3dIdx = layers.findIndex((l) => l.id === base3dId);
    return roadLabelIdx < b3dIdx ? layers[roadLabelIdx].id : base3dId;
  }
  return base3dId ?? findFirstSymbolLayerId(map);
}

function ensureFacadePattern(map: maplibregl.Map): void {
  if (map.hasImage(FACADE_IMAGE_ID)) return;
  const img = createFacadePatternImageData();
  if (!img) return;
  try {
    map.addImage(FACADE_IMAGE_ID, img, { pixelRatio: 1 });
  } catch {
    // Ignore if already registered during concurrent style reload
  }
}

function ensure3DBuildingsLayer(map: maplibregl.Map): void {
  const style = map.getStyle();
  if (!style || !style.layers) return;

  ensureFacadePattern(map);

  // Tune directional daylight so extruded 3D buildings catch crisp highlights & shadows
  try {
    map.setLight({
      anchor: 'viewport',
      color: '#fff9ef',
      intensity: 0.42,
      position: [1.35, 210, 42],
    });
  } catch {
    // Ignore if style doesn't accept light config
  }

  // Locate the vector source used for buildings (typically 'openmaptiles')
  const existing3D = style.layers.find(
    (layer: maplibregl.LayerSpecification) =>
      layer.type === 'fill-extrusion' &&
      !layer.id.startsWith('terranoova-buildings-') &&
      (('source-layer' in layer && layer['source-layer'] === 'building') ||
        layer.id.toLowerCase().includes('building')),
  );

  const buildingFlatLayer = style.layers.find(
    (layer: maplibregl.LayerSpecification) =>
      'source-layer' in layer && layer['source-layer'] === 'building',
  );

  const sourceId =
    (existing3D && 'source' in existing3D && typeof existing3D.source === 'string'
      ? existing3D.source
      : undefined) ||
    (buildingFlatLayer && 'source' in buildingFlatLayer && typeof buildingFlatLayer.source === 'string'
      ? buildingFlatLayer.source
      : undefined) ||
    (style.sources && 'openmaptiles' in style.sources ? 'openmaptiles' : undefined);

  const buildingHeight: maplibregl.ExpressionSpecification = [
    'coalesce',
    ['to-number', ['get', 'render_height']],
    ['to-number', ['get', 'height']],
    10,
  ];

  const buildingMinHeight: maplibregl.ExpressionSpecification = [
    'coalesce',
    ['to-number', ['get', 'render_min_height']],
    ['to-number', ['get', 'min_height']],
    0,
  ];

  const heightExpr: maplibregl.ExpressionSpecification = [
    'interpolate',
    ['linear'],
    ['zoom'],
    14.5,
    0,
    15.2,
    buildingHeight,
  ];

  const baseExpr: maplibregl.ExpressionSpecification = [
    'interpolate',
    ['linear'],
    ['zoom'],
    14.5,
    0,
    15.2,
    buildingMinHeight,
  ];

  const colorExpr: maplibregl.ExpressionSpecification = [
    'interpolate',
    ['linear'],
    buildingHeight,
    0,
    '#f3e5cf',
    20,
    '#f0c9a6',
    60,
    '#e8a87c',
    120,
    '#d98c6a',
    200,
    '#7fb5a8',
  ];

  // Solid color wall layer for zoom 14.5 .. 15.5
  if (existing3D && existing3D.id !== 'terranoova-buildings-textured' && existing3D.id !== 'terranoova-buildings-roof') {
    try {
      map.setLayerZoomRange(existing3D.id, 14.5, 15.5);
      map.setPaintProperty(existing3D.id, 'fill-extrusion-color', colorExpr);
      map.setPaintProperty(existing3D.id, 'fill-extrusion-height', heightExpr);
      map.setPaintProperty(existing3D.id, 'fill-extrusion-base', baseExpr);
      map.setPaintProperty(existing3D.id, 'fill-extrusion-opacity', 0.95);
      map.setPaintProperty(existing3D.id, 'fill-extrusion-vertical-gradient', true);
    } catch {
      // Leave defaults if style rejects a dynamic expression
    }
  } else if (sourceId && !map.getLayer('terranoova-buildings-solid')) {
    const firstLabelId = findFirstSymbolLayerId(map);
    try {
      map.addLayer(
        {
          id: 'terranoova-buildings-solid',
          type: 'fill-extrusion',
          source: sourceId,
          'source-layer': 'building',
          minzoom: 14.5,
          maxzoom: 15.5,
          filter: ['!=', ['get', 'hide_3d'], true],
          paint: {
            'fill-extrusion-color': colorExpr,
            'fill-extrusion-height': heightExpr,
            'fill-extrusion-base': baseExpr,
            'fill-extrusion-opacity': 0.95,
            'fill-extrusion-vertical-gradient': true,
          },
        },
        firstLabelId,
      );
    } catch {
      // Ignore if layer cannot be added
    }
  }

  if (!sourceId) return;
  const firstLabelId = findFirstSymbolLayerId(map);

  // Repeating cream & blue-slate window facade layer for zoom >= 15.5
  if (!map.getLayer('terranoova-buildings-textured')) {
    try {
      map.addLayer(
        {
          id: 'terranoova-buildings-textured',
          type: 'fill-extrusion',
          source: sourceId,
          'source-layer': 'building',
          minzoom: 15.5,
          filter: ['!=', ['get', 'hide_3d'], true],
          paint: {
            'fill-extrusion-pattern': FACADE_IMAGE_ID,
            'fill-extrusion-height': buildingHeight,
            'fill-extrusion-base': buildingMinHeight,
            'fill-extrusion-opacity': 0.95,
            'fill-extrusion-vertical-gradient': true,
          },
        },
        firstLabelId,
      );
    } catch {
      // Fallback: if fill-extrusion-pattern fails on an older GPU, keep solid colors
      if (existing3D) {
        try {
          map.setLayerZoomRange(existing3D.id, 14.5, 24);
        } catch {
          // ignore
        }
      }
    }
  }

  // Separate deterministic roof cap layer on top of each building (tall buildings: abu/krem only)
  if (!map.getLayer('terranoova-buildings-roof')) {
    const roofHash: maplibregl.ExpressionSpecification = [
      'abs',
      [
        'round',
        [
          '+',
          ['to-number', ['id'], 0],
          ['*', buildingHeight, 7],
        ],
      ],
    ];

    const roofColorExpr: maplibregl.ExpressionSpecification = [
      'case',
      ['>=', buildingHeight, 35],
      [
        'match',
        ['%', roofHash, 2],
        0,
        '#94a3b8', // abu
        '#e7d8c1', // krem
      ],
      [
        'match',
        ['%', roofHash, 4],
        0,
        '#8fbe8f', // hijau muda
        1,
        '#d47a52', // oranye bata
        2,
        '#94a3b8', // abu
        '#e7d8c1', // krem
      ],
    ];

    const roofBaseExpr: maplibregl.ExpressionSpecification = [
      'interpolate',
      ['linear'],
      ['zoom'],
      14.5,
      0,
      15.2,
      buildingHeight,
    ];

    const roofTopExpr: maplibregl.ExpressionSpecification = [
      'interpolate',
      ['linear'],
      ['zoom'],
      14.5,
      0.2,
      15.2,
      ['+', buildingHeight, 0.9],
    ];

    try {
      map.addLayer(
        {
          id: 'terranoova-buildings-roof',
          type: 'fill-extrusion',
          source: sourceId,
          'source-layer': 'building',
          minzoom: 14.5,
          filter: ['!=', ['get', 'hide_3d'], true],
          paint: {
            'fill-extrusion-color': roofColorExpr,
            'fill-extrusion-base': roofBaseExpr,
            'fill-extrusion-height': roofTopExpr,
            'fill-extrusion-opacity': 0.96,
          },
        },
        firstLabelId,
      );
    } catch {
      // Ignore if style rejects roof layer
    }
  }

  // Move street/road name labels BELOW the lowest 3D building layer so labels never draw on top of roofs
  const allLayers = map.getStyle().layers ?? [];
  const baseBuildingId =
    (existing3D && !existing3D.id.startsWith('terranoova-buildings-') ? existing3D.id : undefined) ||
    (map.getLayer('terranoova-buildings-solid') ? 'terranoova-buildings-solid' : undefined) ||
    (map.getLayer('terranoova-buildings-textured') ? 'terranoova-buildings-textured' : undefined) ||
    (map.getLayer('terranoova-buildings-roof') ? 'terranoova-buildings-roof' : undefined);

  let lowestRoadLabelId: string | undefined;

  if (baseBuildingId) {
    const roadLabelIds: string[] = [];
    for (const layer of allLayers) {
      if (layer.type !== 'symbol') continue;
      const sourceLayer = 'source-layer' in layer ? String(layer['source-layer'] || '') : '';
      const idLower = layer.id.toLowerCase();
      if (
        sourceLayer === 'transportation_name' ||
        idLower.includes('road_label') ||
        idLower.includes('road-label') ||
        idLower.includes('highway_name') ||
        idLower.includes('highway-name') ||
        idLower.includes('street_name')
      ) {
        roadLabelIds.push(layer.id);
      }
    }
    for (const labelId of roadLabelIds) {
      try {
        map.moveLayer(labelId, baseBuildingId);
      } catch {
        // Ignore if layer was removed concurrently
      }
    }
    lowestRoadLabelId = roadLabelIds[0];
  }

  // Widened stylized asphalt roads (casing + #8a8f98 asphalt + thin dashed white centerline)
  // Inserted ABOVE base map and BELOW street name labels and 3D buildings.
  if (sourceId && !map.getLayer('terranoova-road-asphalt')) {
    const insertBeforeRoads = lowestRoadLabelId ?? baseBuildingId;

    const surfaceRoadFilter: maplibregl.FilterSpecification = [
      'all',
      ['!=', ['get', 'brunnel'], 'tunnel'],
      ['match', ['get', 'class'], ['rail', 'transit', 'ferry', 'pier', 'aerialway', 'minor_construction', 'construction'], false, true],
    ];

    const centerLineFilter: maplibregl.FilterSpecification = [
      'all',
      ['!=', ['get', 'brunnel'], 'tunnel'],
      ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential'], true, false],
    ];

    try {
      // 1. Soft cream road edge casing (slightly slimmer major & city 2-lane roads; alleys stay narrow)
      map.addLayer(
        {
          id: 'terranoova-road-casing',
          type: 'line',
          source: sourceId,
          'source-layer': 'transportation',
          minzoom: 13.5,
          filter: surfaceRoadFilter,
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': '#f7f3eb',
            'line-width': [
              'interpolate',
              ['exponential', 2],
              ['zoom'],
              14, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], 8, ['tertiary', 'residential'], 6.5, 2.5],
              16, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], 18.5, ['tertiary', 'residential'], 14, 5.5],
              18, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], 44, ['tertiary', 'residential'], 33.5, 13],
              20, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], 92, ['tertiary', 'residential'], 70, 26],
            ],
          },
        },
        insertBeforeRoads,
      );

      // 2. Lighter soft-gray asphalt (#a6afb9) — balanced 2-lane width so roads don't dominate the bright map
      map.addLayer(
        {
          id: 'terranoova-road-asphalt',
          type: 'line',
          source: sourceId,
          'source-layer': 'transportation',
          minzoom: 13.5,
          filter: surfaceRoadFilter,
          layout: {
            'line-cap': 'round',
            'line-join': 'round',
          },
          paint: {
            'line-color': '#a6afb9',
            'line-width': [
              'interpolate',
              ['exponential', 2],
              ['zoom'],
              14, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], 6, ['tertiary', 'residential'], 4.5, 1.5],
              16, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], 15, ['tertiary', 'residential'], 11, 4],
              18, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], 38, ['tertiary', 'residential'], 28, 10],
              20, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], 80, ['tertiary', 'residential'], 60, 22],
            ],
          },
        },
        insertBeforeRoads,
      );

      // 3. Crisp dashed white centerline dividing both lanes on major & city roads
      map.addLayer(
        {
          id: 'terranoova-road-centerline',
          type: 'line',
          source: sourceId,
          'source-layer': 'transportation',
          minzoom: 14.8,
          filter: centerLineFilter,
          layout: {
            'line-cap': 'butt',
            'line-join': 'round',
          },
          paint: {
            'line-color': 'rgba(255, 255, 255, 0.94)',
            'line-dasharray': [2.8, 2.4],
            'line-width': [
              'interpolate',
              ['exponential', 2],
              ['zoom'],
              14.8, 0.7,
              16, 1.0,
              18, 2.0,
              20, 3.4,
            ],
          },
        },
        insertBeforeRoads,
      );
      // Ensure vehicle sprite layer always stays above asphalt and below street labels & 3D buildings
      if (map.getLayer('terranoova-vehicles-layer')) {
        map.moveLayer('terranoova-vehicles-layer', insertBeforeRoads);
      }
    } catch {
      // Ignore if style rejects road overlay layers
    }
  }
}

export function WorldMap({
  selectedCountry,
  resetTrigger,
  house = null,
  otherHouses = [],
  ktpUsername = null,
  tappedBuildingRings = null,
  highlightedSuggestion = null,
  flyToHouseTrigger = 0,
  onMapInteract,
  onFlyEnd,
  onBuildingTap,
  onHouseLabelTap,
  onOtherHouseTap,
  onMapReady,
  expeditionTrip = null,
  isFollowingTruck = false,
  tripSpeed = 1,
  onAutoUnfollowTruck,
}: WorldMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const houseMarkerRef = useRef<maplibregl.Marker | null>(null);
  const otherHouseMarkersRef = useRef<maplibregl.Marker[]>([]);
  const suggestionMarkerRef = useRef<maplibregl.Marker | null>(null);
  const isFirstResetRef = useRef(true);
  const isFirstHouseFlyRef = useRef(true);
  const forced2DRef = useRef(false);
  const onFlyEndRef = useRef(onFlyEnd);
  onFlyEndRef.current = onFlyEnd;
  const onBuildingTapRef = useRef(onBuildingTap);
  onBuildingTapRef.current = onBuildingTap;
  const onHouseLabelTapRef = useRef(onHouseLabelTap);
  onHouseLabelTapRef.current = onHouseLabelTap;
  const onOtherHouseTapRef = useRef(onOtherHouseTap);
  onOtherHouseTapRef.current = onOtherHouseTap;
  const onMapReadyRef = useRef(onMapReady);
  onMapReadyRef.current = onMapReady;
  const houseRef = useRef(house);
  houseRef.current = house;
  const otherHousesRef = useRef<PublicHouse[]>(otherHouses);
  otherHousesRef.current = otherHouses;
  const selectedCountryRef = useRef(selectedCountry);
  selectedCountryRef.current = selectedCountry;
  const originalBuildingFiltersRef = useRef<Map<string, maplibregl.FilterSpecification | null>>(new Map());
  const hiddenOsmMatchRef = useRef<{
    lotKey: string;
    filterSignature: string;
    featureIds: (string | number)[];
    osmIds: (string | number)[];
  }>({
    lotKey: '',
    filterSignature: '',
    featureIds: [],
    osmIds: [],
  });

  const houseScene = useMemo<PlayerHouseScene | null>(
    () => (house ? buildPlayerHouseScene(house) : null),
    [house],
  );
  const houseSceneRef = useRef<PlayerHouseScene | null>(houseScene);
  houseSceneRef.current = houseScene;

  const otherHouseScenes = useMemo<Array<{ house: PublicHouse; scene: PlayerHouseScene }>>(
    () =>
      otherHouses.map((h) => ({
        house: h,
        scene: buildPlayerHouseScene(publicHouseToPlayerHouse(h)),
      })),
    [otherHouses],
  );
  const otherHouseScenesRef = useRef(otherHouseScenes);
  otherHouseScenesRef.current = otherHouseScenes;

  const [isLoading, setIsLoading] = useState(true);
  const [mapError, setMapError] = useState<string | null>(null);
  const [is3D, setIs3D] = useState(false);
  const [terrainEnabled, setTerrainEnabled] = useState<boolean>(() => loadTerrainPreference());
  const [zoomLevel, setZoomLevel] = useState(DEFAULT_ZOOM);
  const [bearing, setBearing] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const [mapInstance, setMapInstance] = useState<maplibregl.Map | null>(null);

  const terrainEnabledRef = useRef(terrainEnabled);
  terrainEnabledRef.current = terrainEnabled;
  const hillshadeDisabledForPerfRef = useRef(false);
  const lastTerrainExagRef = useRef<number | null>(null);
  const [nearbyOsmBuildings, setNearbyOsmBuildings] = useState<OsmNearbyBuilding[] | null>(null);
  const [nearbyOsmLoading, setNearbyOsmLoading] = useState(false);
  const savedBaseBuildingVisibilityRef = useRef<Map<string, 'visible' | 'none'>>(new Map());
  const lastLoggedNearbyCountRef = useRef<string | null>(null);
  const lastPushedNearbyWallsRef = useRef<OsmBuildingFeatureCollection | null>(null);
  const lastPushedNearbyRoofsRef = useRef<OsmBuildingFeatureCollection | null>(null);

  // Initialize MapLibre GL JS map
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    setIsLoading(true);
    setMapError(null);

    const map = new maplibregl.Map({
      container,
      style: OPENFREEMAP_LIBERTY_STYLE,
      center: DEFAULT_CENTER,
      zoom: window.innerWidth >= 768 ? 2.1 : DEFAULT_ZOOM,
      minZoom: 1.5,
      maxZoom: 20,
      pitch: 0,
      maxPitch: 68,
      bearing: 0,
      attributionControl: false,
      dragRotate: true,
      touchZoomRotate: true,
      touchPitch: true,
      cooperativeGestures: false,
    });

    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
      }),
      'bottom-right',
    );

    map.on('styleimagemissing', (e: { id: string }) => {
      if (e.id === FACADE_IMAGE_ID) {
        ensureFacadePattern(map);
      }
    });

    map.on('load', () => {
      ensure3DBuildingsLayer(map);
      lastTerrainExagRef.current = ensureTerrainAndHillshade(
        map,
        terrainEnabledRef.current,
        !hillshadeDisabledForPerfRef.current,
      );
      setIsLoading(false);
      setMapError(null);
    });

    map.on('style.load', () => {
      ensure3DBuildingsLayer(map);
      lastTerrainExagRef.current = ensureTerrainAndHillshade(
        map,
        terrainEnabledRef.current,
        !hillshadeDisabledForPerfRef.current,
      );
    });

    map.on('error', (event: maplibregl.ErrorEvent) => {
      // Only show fatal error state when initial style cannot load at all
      if (!map.isStyleLoaded() && event?.error) {
        setMapError('Peta tidak dapat dimuat saat ini. Periksa koneksi internet Anda.');
        setIsLoading(false);
      }
    });

    map.on('zoom', () => {
      const z = map.getZoom();
      setZoomLevel(z);
      if (markerRef.current) {
        const el = markerRef.current.getElement();
        el.style.opacity = z <= 10 ? '1' : '0';
        el.style.visibility = z <= 10 ? 'visible' : 'hidden';
      }

      // Smoothly transition terrain exaggeration: 1.4 (<13) -> 1.15 (13-15) -> 1.0 (>=16)
      if (terrainEnabledRef.current && map.isStyleLoaded() && map.getSource(TERRAIN_SOURCE_ID)) {
        const nextExag = Number(getTerrainExaggerationForZoom(z).toFixed(2));
        if (
          lastTerrainExagRef.current === null ||
          Math.abs(nextExag - lastTerrainExagRef.current) >= 0.01
        ) {
          try {
            map.setTerrain({ source: TERRAIN_SOURCE_ID, exaggeration: nextExag });
            lastTerrainExagRef.current = nextExag;
          } catch {
            // ignore if style mid-reload
          }
        }
      }

      // Smoothly tilt up toward 60° between zoom 18 and 20 unless user explicitly forced 2D
      if (!forced2DRef.current && z >= 18) {
        const t = Math.min(1, Math.max(0, (z - 18) / 2));
        const currentPitch = map.getPitch();
        const targetPitch = Math.max(currentPitch, 50 + t * 10);
        if (Math.abs(targetPitch - currentPitch) > 0.25) {
          map.setPitch(Math.min(60, targetPitch));
        }
      }
    });

    map.on('pitch', () => {
      setIs3D(map.getPitch() >= 18);
    });

    map.on('rotate', () => {
      setBearing(map.getBearing());
    });

    map.on('dragstart', () => {
      onMapInteract?.();
    });

    map.on('click', (e: maplibregl.MapMouseEvent) => {
      if (map.getZoom() < 13.5) return;

      const list = otherHousesRef.current;

      // 1. Check direct click on another player's house outline, yard, or 3D model first
      if (list.length > 0 && onOtherHouseTapRef.current) {
        const hitLayers = [
          OTHER_OUTLINE_LAYER_ID,
          OTHER_OUTLINE_GLOW_LAYER_ID,
          OTHER_EXTRUSION_LAYER_ID,
          OTHER_YARD_LAYER_ID,
          OTHER_PATH_LAYER_ID,
        ].filter((id) => Boolean(map.getLayer(id)));

        if (hitLayers.length > 0) {
          try {
            const bbox: [maplibregl.PointLike, maplibregl.PointLike] = [
              [e.point.x - 6, e.point.y - 6],
              [e.point.x + 6, e.point.y + 6],
            ];
            const otherFeats = map.queryRenderedFeatures(bbox, { layers: hitLayers });
            if (otherFeats.length > 0) {
              const uid = String(
                (otherFeats[0].properties as Record<string, unknown> | undefined)?.ownerUid ?? '',
              );
              const matched = list.find((h) => h.ownerUid === uid);
              if (matched) {
                onOtherHouseTapRef.current(matched);
                return;
              }
            }
          } catch {
            // fallback to geometric check below
          }
        }

        const directGeoMatch = findMatchingPublicHouse(list, e.lngLat.lng, e.lngLat.lat);
        if (directGeoMatch) {
          onOtherHouseTapRef.current(directGeoMatch);
          return;
        }
      }

      if (!onBuildingTapRef.current) return;
      if (map.getZoom() < 14.0) return;

      const stitched = resolveTappedBuildingArea(map, e.point, e.lngLat);
      if (!stitched) return;

      // Even in claim/hunting mode, another player's building MUST open their owner panel
      if (list.length > 0) {
        const matchedOther = findMatchingPublicHouse(
          list,
          e.lngLat.lng,
          e.lngLat.lat,
          stitched.centroid,
        );
        if (matchedOther) {
          onOtherHouseTapRef.current?.(matchedOther);
          return;
        }
      }

      // Best-effort local city/town name and street address from already-rendered labels (zero API fetch!)
      let cityName = selectedCountryRef.current?.capital ?? '';
      let streetAddress: string | undefined;
      try {
        const placeFeats = map.queryRenderedFeatures({
          filter: [
            'in',
            ['get', 'class'],
            ['literal', ['city', 'town', 'village', 'suburb']],
          ],
        });
        for (const pf of placeFeats) {
          const props = (pf.properties || {}) as Record<string, unknown>;
          const nm = String(props['name:id'] || props['name:en'] || props['name'] || '').trim();
          if (nm) {
            cityName = nm;
            break;
          }
        }

        const roadBox: [maplibregl.PointLike, maplibregl.PointLike] = [
          [e.point.x - 56, e.point.y - 56],
          [e.point.x + 56, e.point.y + 56],
        ];
        const roadFeats = map.queryRenderedFeatures(roadBox, {
          filter: ['has', 'name'],
        });
        for (const rf of roadFeats) {
          if (rf.sourceLayer !== 'transportation_name') continue;
          const props = (rf.properties || {}) as Record<string, unknown>;
          const roadName = String(props['name:id'] || props['name:en'] || props['name'] || '').trim();
          if (roadName) {
            streetAddress = roadName;
            break;
          }
        }
      } catch {
        // fallback to capital name
      }

      onBuildingTapRef.current({
        areaM2: stitched.areaM2,
        footprintRing: stitched.footprintRing,
        highlightRings: stitched.highlightRings,
        centroid: stitched.centroid,
        cityName,
        streetAddress,
      });
    });

    mapRef.current = map;
    setMapInstance(map);
    onMapReadyRef.current?.(map);

    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
      houseMarkerRef.current?.remove();
      houseMarkerRef.current = null;
      otherHouseMarkersRef.current.forEach((m) => m.remove());
      otherHouseMarkersRef.current = [];
      suggestionMarkerRef.current?.remove();
      suggestionMarkerRef.current = null;
      setMapInstance(null);
      onMapReadyRef.current?.(null);
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryCount]);

  // Fly to selected country's capital and place clean pin marker (visible only at zoom <= 10)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markerRef.current?.remove();
    markerRef.current = null;

    if (!selectedCountry) return;

    const targetCenter: [number, number] = selectedCountry.capitalInfo?.latlng
      ? [selectedCountry.capitalInfo.latlng[1], selectedCountry.capitalInfo.latlng[0]]
      : selectedCountry.center;

    forced2DRef.current = false;
    let cancelled = false;
    let fired = false;
    const fireLanded = () => {
      if (cancelled || fired) return;
      fired = true;
      onFlyEndRef.current?.(selectedCountry);
    };

    const handleMoveEnd = () => {
      fireLanded();
    };
    map.once('moveend', handleMoveEnd);

    // Safety fallback in case moveend is skipped when already at exact capital coords
    const fallbackTimer = window.setTimeout(fireLanded, 3700);

    map.flyTo({
      center: targetCenter,
      zoom: 13.5,
      pitch: 50,
      bearing: -20,
      duration: 3500,
      essential: true,
    });

    const el = document.createElement('div');
    el.className = 'terranoova-country-marker';
    const isVisible = map.getZoom() <= 10;
    el.style.cssText = `position:relative;display:flex;align-items:center;justify-content:center;pointer-events:none;transition:opacity 0.25s ease, visibility 0.25s ease;opacity:${isVisible ? '1' : '0'};visibility:${isVisible ? 'visible' : 'hidden'};`;

    const pulse = document.createElement('span');
    pulse.className = 'animate-pin-pulse';
    pulse.style.cssText =
      'position:absolute;width:44px;height:44px;border-radius:9999px;background:rgba(13,148,136,0.32);';

    const badge = document.createElement('div');
    badge.style.cssText =
      'position:relative;display:flex;align-items:center;gap:6px;padding:5px 10px;border-radius:9999px;background:rgba(255,255,255,0.96);box-shadow:0 6px 20px rgba(15,23,42,0.18);border:1.5px solid #0d9488;white-space:nowrap;';

    const flagSpan = document.createElement('span');
    flagSpan.textContent = selectedCountry.flag;
    flagSpan.style.cssText = 'font-size:15px;line-height:1;';

    const nameSpan = document.createElement('span');
    nameSpan.textContent = selectedCountry.name;
    nameSpan.style.cssText =
      'font-size:12px;font-weight:700;color:#0f172a;letter-spacing:-0.01em;font-family:"Plus Jakarta Sans",sans-serif;';

    badge.appendChild(flagSpan);
    badge.appendChild(nameSpan);
    el.appendChild(pulse);
    el.appendChild(badge);

    markerRef.current = new maplibregl.Marker({ element: el, anchor: 'center' })
      .setLngLat(targetCenter)
      .addTo(map);

    return () => {
      cancelled = true;
      window.clearTimeout(fallbackTimer);
      map.off('moveend', handleMoveEnd);
    };
  }, [selectedCountry]);

  // Reset camera back to full world view
  useEffect(() => {
    if (isFirstResetRef.current) {
      isFirstResetRef.current = false;
      return;
    }
    const map = mapRef.current;
    if (!map) return;

    markerRef.current?.remove();
    markerRef.current = null;

    map.flyTo({
      center: DEFAULT_CENTER,
      zoom: window.innerWidth >= 768 ? 2.1 : DEFAULT_ZOOM,
      pitch: 0,
      bearing: 0,
      duration: 1200,
      essential: true,
    });
  }, [resetTrigger]);

  // Fly directly to the player's claimed house when requested from Menu Rumah
  useEffect(() => {
    if (isFirstHouseFlyRef.current) {
      isFirstHouseFlyRef.current = false;
      return;
    }
    const map = mapRef.current;
    const h = houseRef.current;
    if (!map || !h) return;

    const targetCenter =
      houseSceneRef.current?.center ??
      (Array.isArray(h.footprintRing) && h.footprintRing.length >= 3
        ? computeRingCentroid(h.footprintRing)
        : [h.lng, h.lat]);

    forced2DRef.current = false;
    map.flyTo({
      center: targetCenter,
      zoom: 18.6,
      pitch: 52,
      bearing: -20,
      duration: 2400,
      essential: true,
    });
  }, [flyToHouseTrigger]);

  // Highlight ONLY the single building (including any stitched tile fragments) tapped while hunting
  useEffect(() => {
    const map = mapInstance;
    if (!map) return;

    const syncHighlight = () => {
      if (!map.isStyleLoaded()) return;
      const data = {
        type: 'FeatureCollection' as const,
        features:
          tappedBuildingRings && tappedBuildingRings.length > 0
            ? tappedBuildingRings.map((ring) => ({
                type: 'Feature' as const,
                properties: {},
                geometry: {
                  type: 'Polygon' as const,
                  coordinates: [ring],
                },
              }))
            : [],
      };

      const existing = map.getSource(TAPPED_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (existing) {
        existing.setData(data);
        return;
      }

      if (!tappedBuildingRings || tappedBuildingRings.length === 0) return;
      try {
        map.addSource(TAPPED_SOURCE_ID, { type: 'geojson', data });
        map.addLayer({
          id: TAPPED_FILL_LAYER_ID,
          type: 'fill',
          source: TAPPED_SOURCE_ID,
          paint: {
            'fill-color': '#10b981',
            'fill-opacity': 0.28,
          },
        });
        map.addLayer({
          id: TAPPED_LINE_LAYER_ID,
          type: 'line',
          source: TAPPED_SOURCE_ID,
          paint: {
            'line-color': '#059669',
            'line-width': 3,
          },
        });
      } catch {
        // Ignore if style reloading
      }
    };

    if (map.isStyleLoaded()) {
      syncHighlight();
    } else {
      map.once('load', syncHighlight);
    }
    map.on('style.load', syncHighlight);
    return () => {
      map.off('style.load', syncHighlight);
    };
  }, [mapInstance, tappedBuildingRings]);

  // Glowing highlight + floating pulsing beacon + flyTo when viewing a suggested house
  useEffect(() => {
    const map = mapInstance;
    if (!map) return;

    suggestionMarkerRef.current?.remove();
    suggestionMarkerRef.current = null;

    const syncSuggestion = () => {
      if (!map.isStyleLoaded()) return;
      const data = {
        type: 'FeatureCollection' as const,
        features:
          highlightedSuggestion && highlightedSuggestion.rings.length > 0
            ? highlightedSuggestion.rings.map((ring) => ({
                type: 'Feature' as const,
                properties: {},
                geometry: {
                  type: 'Polygon' as const,
                  coordinates: [ring],
                },
              }))
            : [],
      };

      const existing = map.getSource(SUGGESTION_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (existing) {
        existing.setData(data);
        return;
      }

      if (!highlightedSuggestion || highlightedSuggestion.rings.length === 0) return;
      try {
        map.addSource(SUGGESTION_SOURCE_ID, { type: 'geojson', data });
        map.addLayer({
          id: SUGGESTION_FILL_LAYER_ID,
          type: 'fill',
          source: SUGGESTION_SOURCE_ID,
          paint: {
            'fill-color': '#facc15',
            'fill-opacity': 0.42,
          },
        });
        map.addLayer({
          id: SUGGESTION_GLOW_LAYER_ID,
          type: 'line',
          source: SUGGESTION_SOURCE_ID,
          paint: {
            'line-color': '#f59e0b',
            'line-width': 10,
            'line-opacity': 0.45,
            'line-blur': 4,
          },
        });
        map.addLayer({
          id: SUGGESTION_LINE_LAYER_ID,
          type: 'line',
          source: SUGGESTION_SOURCE_ID,
          paint: {
            'line-color': '#fef08a',
            'line-width': 3.5,
          },
        });
      } catch {
        // ignore if style reloading
      }
    };

    if (map.isStyleLoaded()) {
      syncSuggestion();
    } else {
      map.once('load', syncSuggestion);
    }
    map.on('style.load', syncSuggestion);

    if (highlightedSuggestion) {
      forced2DRef.current = false;
      map.flyTo({
        center: [highlightedSuggestion.lng, highlightedSuggestion.lat],
        zoom: 18.2,
        pitch: 52,
        bearing: -20,
        duration: 1800,
        essential: true,
      });

      const el = document.createElement('div');
      el.style.cssText =
        'position:relative;display:flex;flex-direction:column;align-items:center;pointer-events:none;transform:translateY(-10px);';

      const pulse = document.createElement('span');
      pulse.className = 'animate-pin-pulse';
      pulse.style.cssText =
        'position:absolute;bottom:0;width:44px;height:44px;border-radius:9999px;background:rgba(250,204,21,0.55);';

      const badge = document.createElement('div');
      badge.style.cssText =
        'position:relative;padding:4px 10px;border-radius:9999px;background:linear-gradient(90deg,#f59e0b,#eab308);color:#451a03;font-size:11px;font-weight:800;border:2px solid #fffbeb;box-shadow:0 6px 18px rgba(245,158,11,0.45);white-space:nowrap;font-family:"Plus Jakarta Sans",sans-serif;';
      badge.textContent = highlightedSuggestion.label;

      const stem = document.createElement('div');
      stem.style.cssText = 'position:relative;width:2px;height:14px;background:#f59e0b;';

      el.appendChild(pulse);
      el.appendChild(badge);
      el.appendChild(stem);

      suggestionMarkerRef.current = new maplibregl.Marker({
        element: el,
        anchor: 'bottom',
      })
        .setLngLat([highlightedSuggestion.lng, highlightedSuggestion.lat])
        .addTo(map);
    }

    return () => {
      map.off('style.load', syncSuggestion);
      suggestionMarkerRef.current?.remove();
      suggestionMarkerRef.current = null;
    };
  }, [mapInstance, highlightedSuggestion]);

  // Hide matching original OSM building(s) for BOTH own house and other players' houses,
  // render procedural yard + fence + walkway + house model + glowing green/light-blue outlines,
  // and position clickable labels/icons above centroids.
  useEffect(() => {
    const map = mapInstance;
    if (!map) return;

    houseMarkerRef.current?.remove();
    houseMarkerRef.current = null;
    otherHouseMarkersRef.current.forEach((m) => m.remove());
    otherHouseMarkersRef.current = [];

    const ownLotKey = houseScene
      ? `own:${houseScene.center[0].toFixed(6)},${houseScene.center[1].toFixed(6)},${Math.round(houseScene.lotAreaM2)}`
      : '';
    const otherLotKey = otherHouseScenes
      .map(
        ({ house: oh, scene }) =>
          `${oh.ownerUid}:${oh.level}:${scene.center[0].toFixed(5)},${scene.center[1].toFixed(5)}`,
      )
      .join(';');
    const lotKey = `${ownLotKey}|${otherLotKey}`;

    if (hiddenOsmMatchRef.current.lotKey !== lotKey) {
      hiddenOsmMatchRef.current = {
        lotKey,
        filterSignature: '',
        featureIds: [],
        osmIds: [],
      };
    }

    const allScenes: PlayerHouseScene[] = [];
    if (houseScene) allScenes.push(houseScene);
    for (let i = 0; i < otherHouseScenes.length; i++) {
      allScenes.push(otherHouseScenes[i].scene);
    }

    const captureOriginalFilters = () => {
      const osmLayerIds = getOsmBuildingLayerIds(map);
      for (const layerId of osmLayerIds) {
        if (!originalBuildingFiltersRef.current.has(layerId)) {
          try {
            const current = map.getFilter(layerId) as maplibregl.FilterSpecification | undefined;
            originalBuildingFiltersRef.current.set(layerId, current ?? null);
          } catch {
            originalBuildingFiltersRef.current.set(layerId, null);
          }
        }
      }
      return osmLayerIds;
    };

    const restoreOriginalBuildingFilters = () => {
      originalBuildingFiltersRef.current.forEach((origFilter, layerId) => {
        if (!map.getLayer(layerId)) return;
        try {
          map.setFilter(layerId, origFilter ?? null);
        } catch {
          // ignore if style reloading
        }
      });
    };

    const applyOsmBuildingExclusion = (force = false) => {
      if (!map.isStyleLoaded()) return;

      if (allScenes.length === 0) {
        restoreOriginalBuildingFilters();
        return;
      }

      const osmLayerIds = captureOriginalFilters();
      if (osmLayerIds.length === 0) return;

      const featIdSet = new Set<string | number>(hiddenOsmMatchRef.current.featureIds);
      const osmIdSet = new Set<string | number>(hiddenOsmMatchRef.current.osmIds);

      if (map.getZoom() >= 13.5) {
        try {
          const candidates = map.queryRenderedFeatures({ layers: osmLayerIds });
          for (let i = 0; i < candidates.length; i++) {
            const feat = candidates[i];
            if (!feat.geometry || (feat.geometry.type !== 'Polygon' && feat.geometry.type !== 'MultiPolygon')) {
              continue;
            }
            const parsed = computeBuildingAreaM2(feat.geometry);
            if (!parsed) continue;

            let matched = false;
            for (let s = 0; s < allScenes.length; s++) {
              const sc = allScenes[s];
              if (pointInRingLngLat(parsed.centroid[0], parsed.centroid[1], sc.lotRing)) {
                matched = true;
                break;
              }
              if (parsed.outerRing.length >= 3) {
                let insideVerts = 0;
                const totalVerts =
                  parsed.outerRing.length > 1 &&
                  parsed.outerRing[0][0] === parsed.outerRing[parsed.outerRing.length - 1][0] &&
                  parsed.outerRing[0][1] === parsed.outerRing[parsed.outerRing.length - 1][1]
                    ? parsed.outerRing.length - 1
                    : parsed.outerRing.length;
                for (let v = 0; v < totalVerts; v++) {
                  if (pointInRingLngLat(parsed.outerRing[v][0], parsed.outerRing[v][1], sc.paddedLotRing)) {
                    insideVerts++;
                  }
                }
                if (
                  totalVerts > 0 &&
                  insideVerts / totalVerts >= 0.6 &&
                  parsed.areaM2 >= sc.lotAreaM2 * 0.15 &&
                  parsed.areaM2 <= sc.lotAreaM2 * 3.5
                ) {
                  matched = true;
                  break;
                }
              }
            }

            if (matched) {
              if (
                (typeof feat.id === 'number' && Number.isFinite(feat.id)) ||
                (typeof feat.id === 'string' && feat.id.trim().length > 0)
              ) {
                featIdSet.add(feat.id);
              }
              const props = (feat.properties || {}) as Record<string, unknown>;
              const rawOsmId = props.osm_id;
              if (
                (typeof rawOsmId === 'number' && Number.isFinite(rawOsmId)) ||
                (typeof rawOsmId === 'string' && rawOsmId.trim().length > 0)
              ) {
                osmIdSet.add(rawOsmId);
              }
            }
          }
        } catch {
          // Safe ignore during style rebuild
        }
      }

      const featureIds = Array.from(featIdSet);
      const osmIds = Array.from(osmIdSet);
      const sig = `${lotKey}|${featureIds.join(',')}|${osmIds.join(',')}|${osmLayerIds.length}`;
      if (!force && sig === hiddenOsmMatchRef.current.filterSignature) {
        return;
      }

      hiddenOsmMatchRef.current = {
        lotKey,
        filterSignature: sig,
        featureIds,
        osmIds,
      };

      const filterToExpression = (
        f: maplibregl.FilterSpecification,
      ): maplibregl.ExpressionSpecification => {
        if (!Array.isArray(f) || f.length === 0) return f as maplibregl.ExpressionSpecification;
        const op = f[0];
        if (op === 'all' || op === 'any') {
          return [
            op,
            ...(f.slice(1) as maplibregl.FilterSpecification[]).map(filterToExpression),
          ] as maplibregl.ExpressionSpecification;
        }
        if (op === 'none') {
          return [
            '!',
            [
              'any',
              ...(f.slice(1) as maplibregl.FilterSpecification[]).map(filterToExpression),
            ],
          ] as maplibregl.ExpressionSpecification;
        }
        if (op === 'has' && f.length === 2 && typeof f[1] === 'string') {
          return ['has', f[1]];
        }
        if (op === '!has' && f.length === 2 && typeof f[1] === 'string') {
          return ['!', ['has', f[1]]];
        }
        if (
          (op === '==' || op === '!=' || op === '<' || op === '<=' || op === '>' || op === '>=') &&
          f.length === 3 &&
          typeof f[1] === 'string'
        ) {
          return [op, ['get', f[1]], f[2]] as maplibregl.ExpressionSpecification;
        }
        if ((op === 'in' || op === '!in') && f.length >= 2 && typeof f[1] === 'string') {
          const vals = f.slice(2);
          const inExpr = ['in', ['get', f[1]], ['literal', vals]] as maplibregl.ExpressionSpecification;
          return op === '!in' ? (['!', inExpr] as maplibregl.ExpressionSpecification) : inExpr;
        }
        return f as maplibregl.ExpressionSpecification;
      };

      const withinClauses: maplibregl.ExpressionSpecification[] = allScenes.map((sc) => [
        '!',
        [
          'within',
          {
            type: 'Polygon',
            coordinates: [sc.paddedLotRing],
          },
        ],
      ]);

      const idClauses: maplibregl.ExpressionSpecification[] = [];
      for (const fid of featureIds) {
        idClauses.push(['!=', ['id'], fid]);
      }
      for (const oid of osmIds) {
        idClauses.push(['!=', ['get', 'osm_id'], oid]);
      }

      for (const layerId of osmLayerIds) {
        const origFilter = originalBuildingFiltersRef.current.get(layerId) ?? null;
        const origExpr = origFilter ? filterToExpression(origFilter) : null;
        const clausesWithWithin: maplibregl.ExpressionSpecification[] = [];
        if (origExpr) clausesWithWithin.push(origExpr);
        clausesWithWithin.push(...withinClauses, ...idClauses);

        const combinedFilter: maplibregl.FilterSpecification =
          clausesWithWithin.length === 1
            ? clausesWithWithin[0]
            : (['all', ...clausesWithWithin] as maplibregl.ExpressionSpecification);

        try {
          map.setFilter(layerId, combinedFilter);
        } catch {
          if (idClauses.length > 0) {
            const fallbackClauses: maplibregl.ExpressionSpecification[] = [];
            if (origExpr) fallbackClauses.push(origExpr);
            fallbackClauses.push(...idClauses);
            const fallbackFilter: maplibregl.FilterSpecification =
              fallbackClauses.length === 1
                ? fallbackClauses[0]
                : (['all', ...fallbackClauses] as maplibregl.ExpressionSpecification);
            try {
              map.setFilter(layerId, fallbackFilter);
            } catch {
              // ignore
            }
          }
        }
      }
    };

    const syncHouses = (forceFilter = false) => {
      if (!map.isStyleLoaded()) return;

      const emptyFc = { type: 'FeatureCollection' as const, features: [] };
      const beforeGroundId = findInsertBeforeForHouseGround(map);
      const beforeExtrusionId = findInsertBeforeForHouseExtrusion(map);

      // ---- 1. OWN HOUSE (with softly glowing GREEN footprint outline) ----
      if (!houseScene) {
        (map.getSource(HOUSE_YARD_SOURCE_ID) as maplibregl.GeoJSONSource | undefined)?.setData(emptyFc);
        (map.getSource(HOUSE_YARD_BORDER_SOURCE_ID) as maplibregl.GeoJSONSource | undefined)?.setData(emptyFc);
        (map.getSource(HOUSE_PATH_SOURCE_ID) as maplibregl.GeoJSONSource | undefined)?.setData(emptyFc);
        (map.getSource(HOUSE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined)?.setData(emptyFc);
      } else {
        const yardData = { type: 'FeatureCollection' as const, features: houseScene.yardFeatures };
        const yardBorderData = {
          type: 'FeatureCollection' as const,
          features: houseScene.yardBorderFeatures,
        };
        const pathData = { type: 'FeatureCollection' as const, features: houseScene.pathFeatures };
        const extrusionData = {
          type: 'FeatureCollection' as const,
          features: houseScene.extrusionFeatures,
        };

        try {
          const existingYard = map.getSource(HOUSE_YARD_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
          if (existingYard) {
            existingYard.setData(yardData);
          } else {
            map.addSource(HOUSE_YARD_SOURCE_ID, { type: 'geojson', data: yardData });
            map.addLayer(
              {
                id: HOUSE_YARD_LAYER_ID,
                type: 'fill',
                source: HOUSE_YARD_SOURCE_ID,
                minzoom: 13,
                paint: {
                  'fill-color': ['get', 'color'],
                  'fill-opacity': 0.96,
                },
              },
              beforeGroundId,
            );
          }

          const existingBorder = map.getSource(HOUSE_YARD_BORDER_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
          if (existingBorder) {
            existingBorder.setData(yardBorderData);
          } else {
            map.addSource(HOUSE_YARD_BORDER_SOURCE_ID, { type: 'geojson', data: yardBorderData });
            map.addLayer(
              {
                id: HOUSE_YARD_GLOW_LAYER_ID,
                type: 'line',
                source: HOUSE_YARD_BORDER_SOURCE_ID,
                minzoom: 13,
                paint: {
                  'line-color': '#10b981',
                  'line-width': 7.5,
                  'line-opacity': 0.36,
                  'line-blur': 3,
                },
              },
              beforeGroundId,
            );
            map.addLayer(
              {
                id: HOUSE_YARD_BORDER_LAYER_ID,
                type: 'line',
                source: HOUSE_YARD_BORDER_SOURCE_ID,
                minzoom: 13,
                paint: {
                  'line-color': '#059669',
                  'line-width': 2.5,
                  'line-opacity': 0.96,
                },
              },
              beforeGroundId,
            );
          }

          const existingPath = map.getSource(HOUSE_PATH_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
          if (existingPath) {
            existingPath.setData(pathData);
          } else {
            map.addSource(HOUSE_PATH_SOURCE_ID, { type: 'geojson', data: pathData });
            map.addLayer(
              {
                id: HOUSE_PATH_LAYER_ID,
                type: 'fill',
                source: HOUSE_PATH_SOURCE_ID,
                minzoom: 14,
                paint: {
                  'fill-color': ['get', 'color'],
                  'fill-opacity': 0.98,
                },
              },
              beforeGroundId,
            );
          }

          const existingModel = map.getSource(HOUSE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
          if (existingModel) {
            existingModel.setData(extrusionData);
          } else {
            map.addSource(HOUSE_SOURCE_ID, { type: 'geojson', data: extrusionData });
            map.addLayer(
              {
                id: HOUSE_EXTRUSION_LAYER_ID,
                type: 'fill-extrusion',
                source: HOUSE_SOURCE_ID,
                minzoom: 13,
                paint: {
                  'fill-extrusion-color': ['get', 'color'],
                  'fill-extrusion-base': ['get', 'base'],
                  'fill-extrusion-height': ['get', 'height'],
                  'fill-extrusion-opacity': 0.99,
                  'fill-extrusion-vertical-gradient': true,
                },
              },
              beforeExtrusionId,
            );
          }

          if (map.getLayer(HOUSE_EXTRUSION_LAYER_ID) && map.getLayer('terranoova-city-life-3d')) {
            map.moveLayer(HOUSE_EXTRUSION_LAYER_ID, 'terranoova-city-life-3d');
          }
        } catch {
          // Ignore if style reloading
        }
      }

      // ---- 2. OTHER PLAYERS' HOUSES (with softly glowing LIGHT-BLUE outline) ----
      const otherYardFeats = otherHouseScenes.flatMap(({ house: oh, scene }) =>
        scene.yardFeatures.map((f) => ({
          ...f,
          properties: { ...f.properties, ownerUid: oh.ownerUid },
        })),
      );
      const otherOutlineFeats = otherHouseScenes.flatMap(({ house: oh, scene }) =>
        scene.yardBorderFeatures.map((f) => ({
          ...f,
          properties: { ...f.properties, ownerUid: oh.ownerUid },
        })),
      );
      const otherPathFeats = otherHouseScenes.flatMap(({ house: oh, scene }) =>
        scene.pathFeatures.map((f) => ({
          ...f,
          properties: { ...f.properties, ownerUid: oh.ownerUid },
        })),
      );
      const otherExtrusionFeats = otherHouseScenes.flatMap(({ house: oh, scene }) =>
        scene.extrusionFeatures.map((f) => ({
          ...f,
          properties: { ...f.properties, ownerUid: oh.ownerUid },
        })),
      );

      const otherYardData = { type: 'FeatureCollection' as const, features: otherYardFeats };
      const otherOutlineData = { type: 'FeatureCollection' as const, features: otherOutlineFeats };
      const otherPathData = { type: 'FeatureCollection' as const, features: otherPathFeats };
      const otherExtrusionData = {
        type: 'FeatureCollection' as const,
        features: otherExtrusionFeats,
      };

      try {
        const existingOtherYard = map.getSource(OTHER_YARD_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
        if (existingOtherYard) {
          existingOtherYard.setData(otherYardData);
        } else if (otherYardFeats.length > 0) {
          map.addSource(OTHER_YARD_SOURCE_ID, { type: 'geojson', data: otherYardData });
          map.addLayer(
            {
              id: OTHER_YARD_LAYER_ID,
              type: 'fill',
              source: OTHER_YARD_SOURCE_ID,
              minzoom: 13,
              paint: {
                'fill-color': ['get', 'color'],
                'fill-opacity': 0.94,
              },
            },
            beforeGroundId,
          );
        }

        const existingOtherOutline = map.getSource(OTHER_OUTLINE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
        if (existingOtherOutline) {
          existingOtherOutline.setData(otherOutlineData);
        } else if (otherOutlineFeats.length > 0) {
          map.addSource(OTHER_OUTLINE_SOURCE_ID, { type: 'geojson', data: otherOutlineData });
          map.addLayer(
            {
              id: OTHER_OUTLINE_GLOW_LAYER_ID,
              type: 'line',
              source: OTHER_OUTLINE_SOURCE_ID,
              minzoom: 13,
              paint: {
                'line-color': '#38bdf8',
                'line-width': 8,
                'line-opacity': 0.42,
                'line-blur': 3.5,
              },
            },
            beforeGroundId,
          );
          map.addLayer(
            {
              id: OTHER_OUTLINE_LAYER_ID,
              type: 'line',
              source: OTHER_OUTLINE_SOURCE_ID,
              minzoom: 13,
              paint: {
                'line-color': '#0ea5e9',
                'line-width': 2.6,
                'line-opacity': 0.96,
              },
            },
            beforeGroundId,
          );
        }

        const existingOtherPath = map.getSource(OTHER_PATH_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
        if (existingOtherPath) {
          existingOtherPath.setData(otherPathData);
        } else if (otherPathFeats.length > 0) {
          map.addSource(OTHER_PATH_SOURCE_ID, { type: 'geojson', data: otherPathData });
          map.addLayer(
            {
              id: OTHER_PATH_LAYER_ID,
              type: 'fill',
              source: OTHER_PATH_SOURCE_ID,
              minzoom: 14,
              paint: {
                'fill-color': ['get', 'color'],
                'fill-opacity': 0.96,
              },
            },
            beforeGroundId,
          );
        }

        const existingOtherModel = map.getSource(OTHER_EXTRUSION_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
        if (existingOtherModel) {
          existingOtherModel.setData(otherExtrusionData);
        } else if (otherExtrusionFeats.length > 0) {
          map.addSource(OTHER_EXTRUSION_SOURCE_ID, { type: 'geojson', data: otherExtrusionData });
          map.addLayer(
            {
              id: OTHER_EXTRUSION_LAYER_ID,
              type: 'fill-extrusion',
              source: OTHER_EXTRUSION_SOURCE_ID,
              minzoom: 13,
              paint: {
                'fill-extrusion-color': ['get', 'color'],
                'fill-extrusion-base': ['get', 'base'],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-opacity': 0.98,
                'fill-extrusion-vertical-gradient': true,
              },
            },
            beforeExtrusionId,
          );
        }
      } catch {
        // Ignore if style reloading
      }

      if (allScenes.length === 0) {
        restoreOriginalBuildingFilters();
      } else {
        applyOsmBuildingExclusion(forceFilter);
      }
    };

    const handleStyleReload = () => {
      originalBuildingFiltersRef.current.clear();
      hiddenOsmMatchRef.current.filterSignature = '';
      syncHouses(true);
    };

    let excludeTimer: number | null = null;
    const scheduleExclusionCheck = () => {
      if (allScenes.length === 0) return;
      if (excludeTimer !== null) window.clearTimeout(excludeTimer);
      excludeTimer = window.setTimeout(() => {
        excludeTimer = null;
        applyOsmBuildingExclusion(false);
      }, 180);
    };

    if (map.isStyleLoaded()) {
      syncHouses(true);
    } else {
      map.once('load', () => syncHouses(true));
    }
    map.on('style.load', handleStyleReload);
    map.on('moveend', scheduleExclusionCheck);
    map.on('idle', scheduleExclusionCheck);

    // Own house floating clickable marker
    if (house && houseScene) {
      const def = getHouseLevelDef(house.level);
      const labelEl = document.createElement('div');
      labelEl.style.cssText =
        'pointer-events:none;display:flex;flex-direction:column;align-items:center;transform:translateY(-8px);';

      const pill = document.createElement('button');
      pill.type = 'button';
      pill.setAttribute('aria-label', `Rumah ${ktpUsername || 'Player'} Lv.${house.level}`);
      pill.style.cssText =
        'pointer-events:auto;cursor:pointer;display:inline-flex;align-items:center;gap:5px;padding:6px 11px;border-radius:9999px;background:rgba(255,255,255,0.97);border:1.5px solid #059669;box-shadow:0 5px 16px rgba(15,23,42,0.18);white-space:nowrap;font-family:"Plus Jakarta Sans",sans-serif;transition:transform 0.15s ease;';
      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        onHouseLabelTapRef.current?.();
      });

      const dot = document.createElement('span');
      dot.style.cssText = `width:8px;height:8px;border-radius:9999px;background:${def.roofColor};display:inline-block;flex-shrink:0;`;

      const txt = document.createElement('span');
      txt.textContent = `Rumah ${ktpUsername || 'Player'}`;
      txt.style.cssText = 'font-size:11px;font-weight:800;color:#064e3b;';

      const lvl = document.createElement('span');
      lvl.textContent = `Lv.${house.level}`;
      lvl.style.cssText =
        'font-size:9.5px;font-weight:800;color:#047857;background:#d1fae5;padding:1px 5px;border-radius:9999px;';

      pill.appendChild(dot);
      pill.appendChild(txt);
      pill.appendChild(lvl);

      const stem = document.createElement('div');
      stem.style.cssText = 'width:2px;height:14px;background:#059669;opacity:0.85;pointer-events:none;';

      labelEl.appendChild(pill);
      labelEl.appendChild(stem);

      houseMarkerRef.current = new maplibregl.Marker({
        element: labelEl,
        anchor: 'bottom',
      })
        .setLngLat(houseScene.center)
        .addTo(map);
    }

    // Other players' floating clickable house icons above their models
    otherHouseScenes.forEach(({ house: oh, scene }) => {
      const wrap = document.createElement('div');
      wrap.style.cssText =
        'pointer-events:none;display:flex;flex-direction:column;align-items:center;transform:translateY(-8px);';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('aria-label', `Rumah milik ${oh.ownerUsername} Lv.${oh.level}`);
      btn.style.cssText =
        'pointer-events:auto;cursor:pointer;display:inline-flex;align-items:center;gap:4px;padding:5px 8px;border-radius:9999px;background:rgba(255,255,255,0.96);border:1.5px solid #38bdf8;box-shadow:0 4px 14px rgba(14,165,233,0.28);white-space:nowrap;font-family:"Plus Jakarta Sans",sans-serif;transition:transform 0.15s ease;';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onOtherHouseTapRef.current?.(oh);
      });

      const iconWrap = document.createElement('span');
      iconWrap.style.cssText =
        'display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:9999px;background:#e0f2fe;color:#0284c7;flex-shrink:0;';
      iconWrap.innerHTML =
        '<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';

      const ownerTxt = document.createElement('span');
      ownerTxt.textContent = oh.ownerUsername;
      ownerTxt.style.cssText = 'font-size:10.5px;font-weight:800;color:#0c4a6e;';

      const lvl = document.createElement('span');
      lvl.textContent = `Lv.${oh.level}`;
      lvl.style.cssText =
        'font-size:9px;font-weight:800;color:#0369a1;background:#e0f2fe;padding:1px 4px;border-radius:9999px;';

      btn.appendChild(iconWrap);
      btn.appendChild(ownerTxt);
      btn.appendChild(lvl);

      const stem = document.createElement('div');
      stem.style.cssText = 'width:2px;height:11px;background:#38bdf8;opacity:0.9;pointer-events:none;';

      wrap.appendChild(btn);
      wrap.appendChild(stem);

      const mk = new maplibregl.Marker({
        element: wrap,
        anchor: 'bottom',
      })
        .setLngLat(scene.center)
        .addTo(map);
      otherHouseMarkersRef.current.push(mk);
    });

    return () => {
      if (excludeTimer !== null) window.clearTimeout(excludeTimer);
      map.off('style.load', handleStyleReload);
      map.off('moveend', scheduleExclusionCheck);
      map.off('idle', scheduleExclusionCheck);
      houseMarkerRef.current?.remove();
      houseMarkerRef.current = null;
      otherHouseMarkersRef.current.forEach((m) => m.remove());
      otherHouseMarkersRef.current = [];
    };
  }, [mapInstance, house, houseScene, otherHouseScenes, ktpUsername]);

  // Fetch Overpass OSM buildings (radius 300m, way["building"]) once per session when 3D Tanah is ON
  const nearbyHouseLat = house?.lat ?? null;
  const nearbyHouseLng = house?.lng ?? null;
  useEffect(() => {
    if (!terrainEnabled || nearbyHouseLat === null || nearbyHouseLng === null) {
      setNearbyOsmLoading(false);
      return;
    }
    let cancelled = false;
    if (!isOsmNearbyCached(nearbyHouseLat, nearbyHouseLng)) {
      setNearbyOsmLoading(true);
    }
    void fetchOsmNearbyBuildings(nearbyHouseLat, nearbyHouseLng).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        setNearbyOsmBuildings(result.buildings);
      } else {
        setNearbyOsmBuildings(null);
      }
      setNearbyOsmLoading(false);
    });
    return () => {
      cancelled = true;
      setNearbyOsmLoading(false);
    };
  }, [terrainEnabled, nearbyHouseLat, nearbyHouseLng]);

  const nearbyOsmMerged = useMemo(() => {
    if (!nearbyOsmBuildings || nearbyOsmBuildings.length === 0 || !house) return null;
    const excludeRings: [number, number][][] = [];
    if (houseScene?.lotRing) {
      excludeRings.push(houseScene.lotRing);
    } else if (house.footprintRing?.length >= 3) {
      excludeRings.push(house.footprintRing);
    }
    for (let i = 0; i < otherHouseScenes.length; i++) {
      excludeRings.push(otherHouseScenes[i].scene.lotRing);
    }
    return buildMergedOsmBuildingGeoJson(nearbyOsmBuildings, excludeRings);
  }, [nearbyOsmBuildings, house, houseScene, otherHouseScenes]);

  // Render merged pastel 3D OSM buildings & hide default building layers ONLY AFTER pastel layers are drawn
  useEffect(() => {
    const map = mapInstance;
    if (!map) return;

    const restoreBaseBuildings = () => {
      savedBaseBuildingVisibilityRef.current.forEach((origVis, layerId) => {
        if (!map.getLayer(layerId)) return;
        try {
          map.setLayoutProperty(layerId, 'visibility', origVis);
        } catch {
          // ignore if style is reloading
        }
      });
      savedBaseBuildingVisibilityRef.current.clear();
    };

    const syncNearbyLayers = () => {
      if (!map.isStyleLoaded()) return;

      const isVisible = Boolean(
        terrainEnabled && nearbyOsmMerged && nearbyOsmMerged.buildingCount > 0,
      );
      const emptyMultiFc: OsmBuildingFeatureCollection = {
        type: 'FeatureCollection',
        features: [],
      };
      const wallsData = isVisible && nearbyOsmMerged ? nearbyOsmMerged.walls : emptyMultiFc;
      const roofsData = isVisible && nearbyOsmMerged ? nearbyOsmMerged.roofs : emptyMultiFc;
      const visibility: 'visible' | 'none' = isVisible ? 'visible' : 'none';

      const styleLayers = map.getStyle().layers ?? [];
      const treesIdx = styleLayers.findIndex((l) => l.id === 'terranoova-trees-layer');
      const npcsIdx = styleLayers.findIndex((l) => l.id === 'terranoova-npcs-layer');
      let lowerLifeIdx = -1;
      if (treesIdx !== -1 && npcsIdx !== -1) lowerLifeIdx = Math.min(treesIdx, npcsIdx);
      else if (treesIdx !== -1) lowerLifeIdx = treesIdx;
      else if (npcsIdx !== -1) lowerLifeIdx = npcsIdx;
      const lowerLifeId = lowerLifeIdx !== -1 ? styleLayers[lowerLifeIdx].id : undefined;

      const beforeId =
        lowerLifeId ||
        (map.getLayer(HOUSE_EXTRUSION_LAYER_ID) ? HOUSE_EXTRUSION_LAYER_ID : undefined) ||
        (map.getLayer(OTHER_EXTRUSION_LAYER_ID) ? OTHER_EXTRUSION_LAYER_ID : undefined) ||
        (map.getLayer('terranoova-city-life-3d') ? 'terranoova-city-life-3d' : undefined) ||
        findFirstSymbolLayerId(map);

      let pastelDrawnSuccessfully = false;

      try {
        // 1. Add/update pastel walls & roofs FIRST
        const existingWallsSrc = map.getSource(OSM_NEARBY_WALLS_SOURCE_ID) as
          | maplibregl.GeoJSONSource
          | undefined;
        if (existingWallsSrc) {
          if (lastPushedNearbyWallsRef.current !== wallsData) {
            existingWallsSrc.setData(wallsData);
            lastPushedNearbyWallsRef.current = wallsData;
          }
        } else if (isVisible) {
          map.addSource(OSM_NEARBY_WALLS_SOURCE_ID, {
            type: 'geojson',
            data: wallsData,
          });
          lastPushedNearbyWallsRef.current = wallsData;
          map.addLayer(
            {
              id: OSM_NEARBY_WALLS_LAYER_ID,
              type: 'fill-extrusion',
              source: OSM_NEARBY_WALLS_SOURCE_ID,
              minzoom: 13,
              layout: { visibility },
              paint: {
                'fill-extrusion-color': ['get', 'color'],
                'fill-extrusion-base': ['get', 'base'],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-opacity': 0.99,
                'fill-extrusion-vertical-gradient': true,
              },
            },
            beforeId,
          );
        }

        const existingRoofsSrc = map.getSource(OSM_NEARBY_ROOFS_SOURCE_ID) as
          | maplibregl.GeoJSONSource
          | undefined;
        if (existingRoofsSrc) {
          if (lastPushedNearbyRoofsRef.current !== roofsData) {
            existingRoofsSrc.setData(roofsData);
            lastPushedNearbyRoofsRef.current = roofsData;
          }
        } else if (isVisible) {
          map.addSource(OSM_NEARBY_ROOFS_SOURCE_ID, {
            type: 'geojson',
            data: roofsData,
          });
          lastPushedNearbyRoofsRef.current = roofsData;
          map.addLayer(
            {
              id: OSM_NEARBY_ROOFS_LAYER_ID,
              type: 'fill-extrusion',
              source: OSM_NEARBY_ROOFS_SOURCE_ID,
              minzoom: 13,
              layout: { visibility },
              paint: {
                'fill-extrusion-color': ['get', 'color'],
                'fill-extrusion-base': ['get', 'base'],
                'fill-extrusion-height': ['get', 'height'],
                'fill-extrusion-opacity': 1,
                'fill-extrusion-vertical-gradient': false,
              },
            },
            beforeId,
          );
        }

        if (map.getLayer(OSM_NEARBY_WALLS_LAYER_ID)) {
          const curVis = map.getLayoutProperty(OSM_NEARBY_WALLS_LAYER_ID, 'visibility');
          if (curVis !== visibility) {
            map.setLayoutProperty(OSM_NEARBY_WALLS_LAYER_ID, 'visibility', visibility);
          }
        }
        if (map.getLayer(OSM_NEARBY_ROOFS_LAYER_ID)) {
          const curVis = map.getLayoutProperty(OSM_NEARBY_ROOFS_LAYER_ID, 'visibility');
          if (curVis !== visibility) {
            map.setLayoutProperty(OSM_NEARBY_ROOFS_LAYER_ID, 'visibility', visibility);
          }
        }
        if (isVisible && lowerLifeId) {
          const curLayers = map.getStyle().layers ?? [];
          const wallIdx = curLayers.findIndex((l) => l.id === OSM_NEARBY_WALLS_LAYER_ID);
          const roofIdx = curLayers.findIndex((l) => l.id === OSM_NEARBY_ROOFS_LAYER_ID);
          const lifeIdx = curLayers.findIndex((l) => l.id === lowerLifeId);
          const needsMove =
            lifeIdx !== -1 &&
            ((wallIdx !== -1 && wallIdx > lifeIdx) ||
              (roofIdx !== -1 && roofIdx > lifeIdx) ||
              (wallIdx !== -1 && roofIdx !== -1 && wallIdx > roofIdx));
          if (needsMove) {
            if (wallIdx !== -1) map.moveLayer(OSM_NEARBY_WALLS_LAYER_ID, lowerLifeId);
            if (roofIdx !== -1) map.moveLayer(OSM_NEARBY_ROOFS_LAYER_ID, lowerLifeId);
          }
        }

        pastelDrawnSuccessfully = Boolean(
          isVisible &&
            map.getLayer(OSM_NEARBY_WALLS_LAYER_ID) &&
            map.getLayer(OSM_NEARBY_ROOFS_LAYER_ID),
        );
      } catch {
        pastelDrawnSuccessfully = false;
      }

      // 2. Hide default base building layers ONLY AFTER pastel layers are confirmed drawn
      if (pastelDrawnSuccessfully) {
        const baseBuildingLayerIds = getAllBaseBuildingLayerIds(map);
        const hiddenIds: string[] = [];
        for (let i = 0; i < baseBuildingLayerIds.length; i++) {
          const layerId = baseBuildingLayerIds[i];
          if (!savedBaseBuildingVisibilityRef.current.has(layerId)) {
            try {
              const cur = map.getLayoutProperty(layerId, 'visibility');
              savedBaseBuildingVisibilityRef.current.set(
                layerId,
                cur === 'none' ? 'none' : 'visible',
              );
            } catch {
              savedBaseBuildingVisibilityRef.current.set(layerId, 'visible');
            }
          }
          try {
            map.setLayoutProperty(layerId, 'visibility', 'none');
            hiddenIds.push(layerId);
          } catch {
            // ignore if style is reloading
          }
        }
        if (hiddenIds.length > 0 && house) {
          const logKey = `${house.lat.toFixed(4)},${house.lng.toFixed(4)}:${nearbyOsmMerged?.buildingCount ?? 0}:hidden=${hiddenIds.join(',')}`;
          if (lastLoggedNearbyCountRef.current !== logKey) {
            lastLoggedNearbyCountRef.current = logKey;
            console.info(
              `[Terranoova OSM 3D] ${nearbyOsmMerged?.buildingCount ?? 0} bangunan pastel digambar (radius ${OSM_NEARBY_RADIUS_M}m); layer bawaan disembunyikan: ${hiddenIds.join(', ')}`,
            );
          }
        }
      } else {
        restoreBaseBuildings();
      }
    };

    syncNearbyLayers();
    map.on('style.load', syncNearbyLayers);
    map.on('idle', syncNearbyLayers);
    return () => {
      map.off('style.load', syncNearbyLayers);
      map.off('idle', syncNearbyLayers);
    };
  }, [mapInstance, terrainEnabled, nearbyOsmMerged, house]);

  // Sync terrain & hillshade whenever player toggles "3D Tanah"
  useEffect(() => {
    const map = mapInstance;
    if (!map) return;
    if (!map.isStyleLoaded()) return;
    lastTerrainExagRef.current = ensureTerrainAndHillshade(
      map,
      terrainEnabled,
      !hillshadeDisabledForPerfRef.current,
    );
  }, [mapInstance, terrainEnabled]);

  // Mobile FPS guard: if rolling FPS drops low while panning/zooming, disable hillshade FIRST (keep terrain ON)
  useEffect(() => {
    const map = mapInstance;
    if (!map || !terrainEnabled) return;

    let rafId: number | null = null;
    let frameCount = 0;
    let windowStart = 0;
    let lastTick = 0;
    let lowFpsStreak = 0;

    const stopMonitor = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      frameCount = 0;
      windowStart = 0;
      lastTick = 0;
    };

    const tick = (now: number) => {
      if (hillshadeDisabledForPerfRef.current || !terrainEnabledRef.current) {
        stopMonitor();
        return;
      }
      if (windowStart === 0) {
        windowStart = now;
        lastTick = now;
      } else {
        const dt = now - lastTick;
        lastTick = now;
        // Skip paused/background tab spikes
        if (dt > 0 && dt < 250) {
          frameCount++;
        } else {
          windowStart = now;
          frameCount = 0;
        }
      }

      const elapsed = now - windowStart;
      if (elapsed >= 1800 && frameCount >= 12) {
        const avgFps = (frameCount * 1000) / elapsed;
        if (avgFps < 26) {
          lowFpsStreak++;
          if (lowFpsStreak >= 2) {
            hillshadeDisabledForPerfRef.current = true;
            if (map.getLayer(HILLSHADE_LAYER_ID)) {
              try {
                map.setLayoutProperty(HILLSHADE_LAYER_ID, 'visibility', 'none');
              } catch {
                // ignore
              }
            }
            stopMonitor();
            return;
          }
        } else {
          lowFpsStreak = 0;
        }
        windowStart = now;
        frameCount = 0;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const onMoveStart = () => {
      if (hillshadeDisabledForPerfRef.current || !terrainEnabledRef.current) return;
      if (rafId === null) {
        frameCount = 0;
        windowStart = 0;
        lastTick = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onMoveEnd = () => {
      stopMonitor();
    };

    map.on('movestart', onMoveStart);
    map.on('moveend', onMoveEnd);
    return () => {
      stopMonitor();
      map.off('movestart', onMoveStart);
      map.off('moveend', onMoveEnd);
    };
  }, [mapInstance, terrainEnabled]);

  const handleZoomIn = useCallback(() => {
    mapRef.current?.zoomIn({ duration: 280 });
  }, []);

  const handleZoomOut = useCallback(() => {
    mapRef.current?.zoomOut({ duration: 280 });
  }, []);

  const handleToggle3D = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    if (map.getPitch() >= 18) {
      forced2DRef.current = true;
      map.easeTo({ pitch: 0, bearing: 0, duration: 500 });
    } else {
      forced2DRef.current = false;
      const z = map.getZoom();
      const targetPitch = z >= 18 ? Math.min(60, 50 + ((z - 18) / 2) * 10) : 50;
      map.easeTo({
        pitch: targetPitch,
        duration: 600,
      });
    }
  }, []);

  const handleToggleTerrain = useCallback(() => {
    setTerrainEnabled((prev) => {
      const next = !prev;
      saveTerrainPreference(next);
      if (next) {
        hillshadeDisabledForPerfRef.current = false;
      }
      return next;
    });
  }, []);

  const handleResetNorth = useCallback(() => {
    mapRef.current?.easeTo({ bearing: 0, duration: 350 });
  }, []);

  const handleRetry = useCallback(() => {
    setRetryCount((prev) => prev + 1);
  }, []);

  const isStreetLevel = zoomLevel >= 14.5;

  return (
    <div className="relative w-full h-full bg-[#dceef8]">
      <div ref={containerRef} className="w-full h-full" />
      <CityLifeLayer
        map={mapInstance}
        selectedCountry={selectedCountry}
        playerHouseScene={houseScene}
      />
      <ExpeditionMapLayer
        map={mapInstance}
        trip={expeditionTrip}
        username={ktpUsername || 'Player'}
        isFollowing={isFollowingTruck}
        speedMultiplier={tripSpeed}
        onAutoUnfollow={() => onAutoUnfollowTruck?.()}
      />

      {/* Right-side floating map controls */}
      <div className="fixed right-3 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-2">
        <div className="flex flex-col bg-white/92 backdrop-blur-md rounded-2xl shadow-[0_6px_22px_rgba(15,23,42,0.12)] border border-white/80 overflow-hidden">
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Perbesar peta"
            className="w-10 h-10 flex items-center justify-center text-slate-700 hover:bg-teal-50 hover:text-teal-700 active:bg-teal-100 transition-colors cursor-pointer"
          >
            <Plus className="w-5 h-5" strokeWidth={2.2} />
          </button>
          <div className="h-px bg-slate-200/70 mx-2" />
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Perkecil peta"
            className="w-10 h-10 flex items-center justify-center text-slate-700 hover:bg-teal-50 hover:text-teal-700 active:bg-teal-100 transition-colors cursor-pointer"
          >
            <Minus className="w-5 h-5" strokeWidth={2.2} />
          </button>
        </div>

        <button
          type="button"
          onClick={handleToggle3D}
          aria-label={is3D ? 'Ubah ke tampilan datar 2D' : 'Ubah ke tampilan miring 3D'}
          className={`w-10 h-10 rounded-2xl flex items-center justify-center text-xs font-extrabold tracking-tight shadow-[0_6px_22px_rgba(15,23,42,0.12)] border transition-colors cursor-pointer ${
            is3D
              ? 'bg-teal-600 text-white border-teal-500'
              : isStreetLevel
                ? 'bg-white/96 text-teal-700 border-teal-300 ring-2 ring-teal-500/20'
                : 'bg-white/92 text-slate-700 border-white/80 hover:bg-teal-50 hover:text-teal-700'
          }`}
        >
          {is3D ? '2D' : '3D'}
        </button>

        <button
          type="button"
          onClick={handleToggleTerrain}
          aria-pressed={terrainEnabled}
          aria-label={terrainEnabled ? 'Matikan terrain 3D tanah' : 'Nyalakan terrain 3D tanah'}
          title="3D Tanah"
          className={`w-10 py-1.5 rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[8.5px] leading-none font-extrabold tracking-tight shadow-[0_6px_22px_rgba(15,23,42,0.12)] border transition-colors cursor-pointer ${
            terrainEnabled
              ? 'bg-amber-50/96 text-amber-900 border-amber-300'
              : 'bg-white/92 text-slate-500 border-white/80 hover:bg-slate-50 hover:text-slate-700'
          }`}
        >
          <Mountain
            className={`w-3.5 h-3.5 ${terrainEnabled ? 'text-amber-700' : 'text-slate-400'}`}
            strokeWidth={2.2}
          />
          <span>3D</span>
          <span>Tanah</span>
        </button>

        {Math.abs(bearing) > 2 && (
          <button
            type="button"
            onClick={handleResetNorth}
            aria-label="Luruskan ke arah utara"
            className="w-10 h-10 rounded-2xl bg-white/92 backdrop-blur-md flex items-center justify-center text-slate-700 shadow-[0_6px_22px_rgba(15,23,42,0.12)] border border-white/80 hover:bg-teal-50 hover:text-teal-700 transition-colors cursor-pointer"
          >
            <Compass
              className="w-5 h-5 text-teal-600 transition-transform"
              style={{ transform: `rotate(${-bearing}deg)` }}
            />
          </button>
        )}
      </div>

      {/* Compact loading indicator while Overpass pastel buildings are loading */}
      {terrainEnabled && nearbyOsmLoading && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-3 bottom-[calc(88px+env(safe-area-inset-bottom,0px))] z-20 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/92 backdrop-blur-md border border-white/80 shadow-[0_6px_20px_rgba(15,23,42,0.12)] text-[11px] font-semibold text-slate-700 pointer-events-none"
        >
          <div className="w-3.5 h-3.5 rounded-full border-2 border-teal-200 border-t-teal-600 animate-spin shrink-0" />
          <span>Memuat bangunan…</span>
        </div>
      )}

      {/* Subtle loading veil while initial map style loads */}
      {isLoading && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#e6f3fb]/85 backdrop-blur-[2px] pointer-events-none transition-opacity duration-300">
          <div className="flex items-center gap-3 px-5 py-3 rounded-2xl bg-white/95 shadow-[0_8px_28px_rgba(15,23,42,0.10)] border border-white">
            <div className="w-5 h-5 rounded-full border-2 border-teal-200 border-t-teal-600 animate-spin" />
            <span className="text-sm font-semibold text-slate-800">Memuat peta Terranoova…</span>
          </div>
        </div>
      )}

      {/* Error state if map tiles fail to load */}
      {mapError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#e6f3fb]/95 px-6">
          <div className="max-w-xs w-full bg-white rounded-3xl p-6 shadow-[0_12px_36px_rgba(15,23,42,0.12)] border border-slate-100 text-center">
            <p className="text-base font-bold text-slate-900">Peta belum termuat</p>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{mapError}</p>
            <button
              type="button"
              onClick={handleRetry}
              className="mt-4 inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Muat ulang
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
