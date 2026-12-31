import { useEffect, useRef, useState, useCallback } from 'react';
import * as maplibregl from 'maplibre-gl';
import { Compass, Minus, Plus, RotateCcw } from 'lucide-react';
import type { Country } from '../data/countries';
import { createFacadePatternImageData } from '../utils/citySprites';
import { CityLifeLayer } from './CityLifeLayer';

import { getHouseLevelDef } from '../data/houseLevels';
import { resolveTappedBuildingArea } from '../utils/buildingAreaStitcher';
import type { PlayerHouse } from '../utils/playerStorage';
import { scaleRingFromCentroid } from '../utils/polygonArea';
import type { TappedBuildingInfo } from './BuildingClaimPopup';

const OPENFREEMAP_LIBERTY_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const FACADE_IMAGE_ID = 'terranoova-facade';
const DEFAULT_CENTER: [number, number] = [108, 6];
const DEFAULT_ZOOM = 2;

const HOUSE_SOURCE_ID = 'terranoova-player-house-source';
const HOUSE_WALLS_LAYER_ID = 'terranoova-player-house-walls';
const HOUSE_TIER_LAYER_ID = 'terranoova-player-house-tier';
const HOUSE_ROOF_LAYER_ID = 'terranoova-player-house-roof';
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
  ktpUsername?: string | null;
  tappedBuildingRings?: [number, number][][] | null;
  highlightedSuggestion?: HighlightedSuggestionMap | null;
  flyToHouseTrigger?: number;
  onMapInteract?: () => void;
  onFlyEnd?: (country: Country) => void;
  onBuildingTap?: (info: TappedBuildingInfo) => void;
  onHouseLabelTap?: () => void;
  onMapReady?: (map: maplibregl.Map | null) => void;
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
      // 1. Cream-white road edge casing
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
            'line-color': '#f5efe4',
            'line-width': [
              'interpolate',
              ['exponential', 2],
              ['zoom'],
              14, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], 7, ['tertiary', 'residential'], 5, 2.5],
              16, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], 15, ['tertiary', 'residential'], 11, 5.5],
              18, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], 36, ['tertiary', 'residential'], 25, 13],
              20, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], 74, ['tertiary', 'residential'], 52, 26],
            ],
          },
        },
        insertBeforeRoads,
      );

      // 2. Warm gray asphalt (#8a8f98) — exact zoom-interpolated widths per road class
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
            'line-color': '#8a8f98',
            'line-width': [
              'interpolate',
              ['exponential', 2],
              ['zoom'],
              14, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], 5, ['tertiary', 'residential'], 3, 1.5],
              16, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], 12, ['tertiary', 'residential'], 8, 4],
              18, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], 30, ['tertiary', 'residential'], 20, 10],
              20, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], 64, ['tertiary', 'residential'], 44, 22],
            ],
          },
        },
        insertBeforeRoads,
      );

      // 3. Thin dashed white centerline
      map.addLayer(
        {
          id: 'terranoova-road-centerline',
          type: 'line',
          source: sourceId,
          'source-layer': 'transportation',
          minzoom: 15.5,
          filter: centerLineFilter,
          layout: {
            'line-cap': 'butt',
            'line-join': 'round',
          },
          paint: {
            'line-color': 'rgba(255, 255, 255, 0.88)',
            'line-dasharray': [2.2, 2.2],
            'line-width': [
              'interpolate',
              ['exponential', 2],
              ['zoom'],
              15.5, 0.8,
              18, 1.6,
              20, 2.6,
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
  ktpUsername = null,
  tappedBuildingRings = null,
  highlightedSuggestion = null,
  flyToHouseTrigger = 0,
  onMapInteract,
  onFlyEnd,
  onBuildingTap,
  onHouseLabelTap,
  onMapReady,
}: WorldMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const houseMarkerRef = useRef<maplibregl.Marker | null>(null);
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
  const onMapReadyRef = useRef(onMapReady);
  onMapReadyRef.current = onMapReady;
  const houseRef = useRef(house);
  houseRef.current = house;
  const selectedCountryRef = useRef(selectedCountry);
  selectedCountryRef.current = selectedCountry;

  const [isLoading, setIsLoading] = useState(true);
  const [mapError, setMapError] = useState<string | null>(null);
  const [is3D, setIs3D] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(DEFAULT_ZOOM);
  const [bearing, setBearing] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const [mapInstance, setMapInstance] = useState<maplibregl.Map | null>(null);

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
      setIsLoading(false);
      setMapError(null);
    });

    map.on('style.load', () => {
      ensure3DBuildingsLayer(map);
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
      if (!onBuildingTapRef.current) return;
      if (map.getZoom() < 14.0) return;

      const stitched = resolveTappedBuildingArea(map, e.point, e.lngLat);
      if (!stitched) return;

      // Best-effort local city/town name from already-rendered place labels (zero API fetch!)
      let cityName = selectedCountryRef.current?.capital ?? '';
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
      } catch {
        // fallback to capital name
      }

      onBuildingTapRef.current({
        areaM2: stitched.areaM2,
        footprintRing: stitched.footprintRing,
        highlightRings: stitched.highlightRings,
        centroid: stitched.centroid,
        cityName,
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

    forced2DRef.current = false;
    map.flyTo({
      center: [h.lng, h.lat],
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

  // Render evolving 3D player house model + "Rumah [username]" marker on the map
  useEffect(() => {
    const map = mapInstance;
    if (!map) return;

    houseMarkerRef.current?.remove();
    houseMarkerRef.current = null;

    const syncHouse = () => {
      if (!map.isStyleLoaded()) return;

      if (!house) {
        const src = map.getSource(HOUSE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
        src?.setData({ type: 'FeatureCollection', features: [] });
        return;
      }

      const def = getHouseLevelDef(house.level);
      const centroid: [number, number] = [house.lng, house.lat];
      const baseRing = scaleRingFromCentroid(house.footprintRing, centroid, def.scale);
      const tierRing = scaleRingFromCentroid(house.footprintRing, centroid, def.scale * 0.68);
      const roofRing = scaleRingFromCentroid(
        house.footprintRing,
        centroid,
        def.scale * (def.hasUpperTier ? 0.72 : 1.1),
      );

      const features: Array<{
        type: 'Feature';
        properties: { part: string; color: string; base: number; height: number };
        geometry: { type: 'Polygon'; coordinates: [number, number][][] };
      }> = [
        {
          type: 'Feature',
          properties: {
            part: 'wall',
            color: def.wallColor,
            base: 0,
            height: def.wallHeightM,
          },
          geometry: { type: 'Polygon', coordinates: [baseRing] },
        },
        {
          type: 'Feature',
          properties: {
            part: 'roof',
            color: def.roofColor,
            base: def.hasUpperTier ? def.wallHeightM + def.wallHeightM * 0.36 : def.wallHeightM,
            height:
              (def.hasUpperTier ? def.wallHeightM + def.wallHeightM * 0.36 : def.wallHeightM) +
              def.roofHeightM,
          },
          geometry: { type: 'Polygon', coordinates: [roofRing] },
        },
      ];

      if (def.hasUpperTier) {
        features.push({
          type: 'Feature',
          properties: {
            part: 'tier',
            color: def.trimColor,
            base: def.wallHeightM,
            height: def.wallHeightM + def.wallHeightM * 0.36,
          },
          geometry: { type: 'Polygon', coordinates: [tierRing] },
        });
      }

      const data = { type: 'FeatureCollection' as const, features };
      const existing = map.getSource(HOUSE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (existing) {
        existing.setData(data);
      } else {
        try {
          map.addSource(HOUSE_SOURCE_ID, { type: 'geojson', data });
          map.addLayer({
            id: HOUSE_WALLS_LAYER_ID,
            type: 'fill-extrusion',
            source: HOUSE_SOURCE_ID,
            filter: ['==', ['get', 'part'], 'wall'],
            minzoom: 13,
            paint: {
              'fill-extrusion-color': ['get', 'color'],
              'fill-extrusion-base': ['get', 'base'],
              'fill-extrusion-height': ['get', 'height'],
              'fill-extrusion-opacity': 0.98,
            },
          });
          map.addLayer({
            id: HOUSE_TIER_LAYER_ID,
            type: 'fill-extrusion',
            source: HOUSE_SOURCE_ID,
            filter: ['==', ['get', 'part'], 'tier'],
            minzoom: 13,
            paint: {
              'fill-extrusion-color': ['get', 'color'],
              'fill-extrusion-base': ['get', 'base'],
              'fill-extrusion-height': ['get', 'height'],
              'fill-extrusion-opacity': 0.98,
            },
          });
          map.addLayer({
            id: HOUSE_ROOF_LAYER_ID,
            type: 'fill-extrusion',
            source: HOUSE_SOURCE_ID,
            filter: ['==', ['get', 'part'], 'roof'],
            minzoom: 13,
            paint: {
              'fill-extrusion-color': ['get', 'color'],
              'fill-extrusion-base': ['get', 'base'],
              'fill-extrusion-height': ['get', 'height'],
              'fill-extrusion-opacity': 0.98,
            },
          });
        } catch {
          // Ignore if style reloading
        }
      }
    };

    if (map.isStyleLoaded()) {
      syncHouse();
    } else {
      map.once('load', syncHouse);
    }
    map.on('style.load', syncHouse);

    if (house) {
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
      stem.style.cssText = 'width:2px;height:12px;background:#059669;opacity:0.85;pointer-events:none;';

      labelEl.appendChild(pill);
      labelEl.appendChild(stem);

      houseMarkerRef.current = new maplibregl.Marker({
        element: labelEl,
        anchor: 'bottom',
      })
        .setLngLat([house.lng, house.lat])
        .addTo(map);
    }

    return () => {
      map.off('style.load', syncHouse);
      houseMarkerRef.current?.remove();
      houseMarkerRef.current = null;
    };
  }, [mapInstance, house, ktpUsername]);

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
      <CityLifeLayer map={mapInstance} selectedCountry={selectedCountry} />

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
