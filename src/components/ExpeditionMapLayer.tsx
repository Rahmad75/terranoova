import { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import {
  fetchExactDisplayRoutePoints,
  getExpeditionProgressState,
  getExpeditionRoutePoints,
  haversineKm,
  type ActiveExpedition,
  type RoutePoint,
} from '../data/expedition';

const ROUTE_SOURCE_ID = 'terranoova-expedition-route-source';
const ROUTE_CASING_LAYER_ID = 'terranoova-expedition-route-casing';
const ROUTE_LINE_LAYER_ID = 'terranoova-expedition-route-line';
const ROUTE_ENDPOINT_SOURCE_ID = 'terranoova-expedition-endpoints-source';
const ROUTE_ENDPOINT_LAYER_ID = 'terranoova-expedition-endpoints';

// Geographic meter lane offsets (capped strictly in meters on the ground, never screen pixels)
const MAX_TRUCK_OFFSET_MAJOR_M = 1.6;
const MAX_TRUCK_OFFSET_CITY_M = 1.2;
const MAX_TRUCK_OFFSET_NARROW_M = 0.15;

interface ExpeditionMapLayerProps {
  map: maplibregl.Map | null;
  trip: ActiveExpedition | null;
  username: string;
  isFollowing: boolean;
  speedMultiplier?: number;
  onAutoUnfollow: () => void;
}

function removeRouteLayers(map: maplibregl.Map) {
  for (const id of [ROUTE_LINE_LAYER_ID, ROUTE_CASING_LAYER_ID, ROUTE_ENDPOINT_LAYER_ID]) {
    if (map.getLayer(id)) {
      try {
        map.removeLayer(id);
      } catch {
        // ignore
      }
    }
  }
  for (const src of [ROUTE_SOURCE_ID, ROUTE_ENDPOINT_SOURCE_ID]) {
    if (map.getSource(src)) {
      try {
        map.removeSource(src);
      } catch {
        // ignore
      }
    }
  }
}

/**
 * Find the layer ID right above road asphalt/centerline and strictly below
 * vehicles, trees, NPCs, street labels, and 3D buildings so the route lies flat on the road.
 */
function findRouteBeforeLayerId(map: maplibregl.Map): string | undefined {
  const layers = map.getStyle().layers ?? [];
  const preferredOrder = [
    'terranoova-road-markings-layer',
    'terranoova-vehicles-layer',
    'terranoova-trees-layer',
    'terranoova-npcs-layer',
    'terranoova-player-house-extrusion',
  ];
  for (const id of preferredOrder) {
    if (layers.some((l) => l.id === id)) return id;
  }

  const osm3d = layers.find(
    (l) =>
      l.type === 'fill-extrusion' &&
      (('source-layer' in l && String(l['source-layer'] || '') === 'building') ||
        l.id.startsWith('terranoova-buildings-')),
  );
  if (osm3d) return osm3d.id;

  const roadLabel = layers.find(
    (l) =>
      l.type === 'symbol' &&
      (('source-layer' in l && String(l['source-layer'] || '') === 'transportation_name') ||
        l.id.toLowerCase().includes('road_label') ||
        l.id.toLowerCase().includes('road-label')),
  );
  return roadLabel?.id;
}

/**
 * Offsets a geographic point slightly to the LEFT of travel bearing in real-world meters.
 * Always strictly clamped in meters (never pixel-scaled) so zooming in never exaggerates drift.
 */
function offsetLeftOfBearing(
  lng: number,
  lat: number,
  bearingDeg: number,
  offsetMeters: number,
): [number, number] {
  const safeOffset = Math.max(0, Math.min(MAX_TRUCK_OFFSET_MAJOR_M, offsetMeters));
  if (safeOffset <= 0.05) return [lng, lat];
  const leftRad = ((bearingDeg - 90) * Math.PI) / 180;
  const dx = Math.sin(leftRad) * safeOffset;
  const dy = Math.cos(leftRad) * safeOffset;
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  return [lng + dx / (111320 * cosLat), lat + dy / 110540];
}

/**
 * Returns geographic-meter left-lane offset matched to the actual road class beneath the truck.
 * Narrow alleys and service streets shrink to nearly zero so the truck stays inside the asphalt.
 */
function getTruckLaneOffsetMeters(map: maplibregl.Map, lng: number, lat: number): number {
  const zoom = map.getZoom();
  if (zoom < 14.5) return 0;

  try {
    if (map.getLayer('terranoova-road-asphalt')) {
      const pt = map.project([lng, lat]);
      const hit = map.queryRenderedFeatures(
        [
          [pt.x - 10, pt.y - 10],
          [pt.x + 10, pt.y + 10],
        ],
        { layers: ['terranoova-road-asphalt'] },
      );
      if (hit.length > 0) {
        const cls = String((hit[0].properties as Record<string, unknown> | undefined)?.class || '');
        if (cls === 'motorway' || cls === 'trunk' || cls === 'primary' || cls === 'secondary') {
          return MAX_TRUCK_OFFSET_MAJOR_M;
        }
        if (cls === 'tertiary' || cls === 'residential') {
          return MAX_TRUCK_OFFSET_CITY_M;
        }
        // Narrow streets / service / living_street / alleys stay nearly centered on asphalt
        return MAX_TRUCK_OFFSET_NARROW_M;
      }
    }
  } catch {
    // ignore transient query error during style transitions
  }
  return MAX_TRUCK_OFFSET_CITY_M;
}

function buildTruckMarkerElement(username: string): {
  root: HTMLDivElement;
  truckWrap: HTMLDivElement;
} {
  const root = document.createElement('div');
  root.style.cssText =
    'display:flex;flex-direction:column;align-items:center;gap:3px;pointer-events:none;user-select:none;z-index:5;will-change:transform;';

  const label = document.createElement('div');
  label.textContent = username || 'Truk';
  label.style.cssText =
    'padding:2px 8px;border-radius:8px;background:rgba(255,255,255,0.97);border:1.5px solid #dc2626;color:#991b1b;font-size:10px;font-weight:800;line-height:1.2;white-space:nowrap;box-shadow:0 3px 10px rgba(15,23,42,0.2);font-family:"Plus Jakarta Sans",sans-serif;flex-shrink:0;';

  const truckWrap = document.createElement('div');
  truckWrap.style.cssText =
    'width:32px;height:32px;min-width:32px;min-height:32px;aspect-ratio:1/1;flex-shrink:0;border-radius:9999px;background:#dc2626;border:2.5px solid #ffffff;box-shadow:0 4px 14px rgba(220,38,38,0.45);display:flex;align-items:center;justify-content:center;color:#ffffff;';
  truckWrap.innerHTML =
    '<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex-shrink:0;"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>';

  root.appendChild(label);
  root.appendChild(truckWrap);
  return { root, truckWrap };
}

export function ExpeditionMapLayer({
  map,
  trip,
  username,
  isFollowing,
  speedMultiplier = 1,
  onAutoUnfollow,
}: ExpeditionMapLayerProps) {
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const labelRef = useRef<HTMLDivElement | null>(null);
  const isFollowingRef = useRef(isFollowing);
  isFollowingRef.current = isFollowing;
  const speedRef = useRef(speedMultiplier);
  speedRef.current = speedMultiplier;
  const onAutoUnfollowRef = useRef(onAutoUnfollow);
  onAutoUnfollowRef.current = onAutoUnfollow;
  const tripRef = useRef(trip);
  tripRef.current = trip;
  const lastFlownTripKeyRef = useRef<string | null>(null);
  const displayRouteRef = useRef<{ tripKey: string; points: RoutePoint[] | null }>({
    tripKey: '',
    points: null,
  });
  const visualClockRef = useRef<{ tripKey: string; elapsedMs: number; lastTickMs: number }>({
    tripKey: '',
    elapsedMs: 0,
    lastTickMs: 0,
  });

  // Release camera lock automatically when player drags the map manually
  useEffect(() => {
    if (!map) return;
    const handleDragStart = (e: { originalEvent?: Event }) => {
      if (e.originalEvent && isFollowingRef.current) {
        onAutoUnfollowRef.current();
      }
    };
    map.on('dragstart', handleDragStart);
    return () => {
      map.off('dragstart', handleDragStart);
    };
  }, [map]);

  // Draw ONE crisp orange route line flat on top of asphalt, upgraded in-memory to full OSRM road geometry
  useEffect(() => {
    if (!map) return;
    let cancelled = false;

    const getActiveDisplayPoints = (currentTrip: ActiveExpedition): RoutePoint[] => {
      const tripKey = `${currentTrip.orderId ?? ''}-${currentTrip.startedAt}`;
      if (
        displayRouteRef.current.tripKey === tripKey &&
        displayRouteRef.current.points &&
        displayRouteRef.current.points.length >= 2
      ) {
        return displayRouteRef.current.points;
      }
      return getExpeditionRoutePoints(currentTrip);
    };

    const syncRoute = () => {
      const currentTrip = tripRef.current;
      const routePoints = currentTrip ? getActiveDisplayPoints(currentTrip) : [];
      if (!currentTrip || routePoints.length < 2) {
        removeRouteLayers(map);
        return;
      }

      const coordinates = routePoints.map((pt) => [pt.lng, pt.lat]);
      const lineGeoJson = {
        type: 'FeatureCollection' as const,
        features: [
          {
            type: 'Feature' as const,
            properties: {},
            geometry: {
              type: 'LineString' as const,
              coordinates,
            },
          },
        ],
      };

      const startPt = routePoints[0];
      const endPt = routePoints[routePoints.length - 1];
      const endpointsGeoJson = {
        type: 'FeatureCollection' as const,
        features: [
          {
            type: 'Feature' as const,
            properties: { kind: 'from' },
            geometry: { type: 'Point' as const, coordinates: [startPt.lng, startPt.lat] },
          },
          {
            type: 'Feature' as const,
            properties: { kind: 'to' },
            geometry: { type: 'Point' as const, coordinates: [endPt.lng, endPt.lat] },
          },
        ],
      };

      try {
        // Ensure legacy white casing layer is always removed so only ONE orange line renders
        if (map.getLayer(ROUTE_CASING_LAYER_ID)) {
          map.removeLayer(ROUTE_CASING_LAYER_ID);
        }

        const beforeId = findRouteBeforeLayerId(map);

        const existingSrc = map.getSource(ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
        if (existingSrc) {
          existingSrc.setData(lineGeoJson);
        } else {
          map.addSource(ROUTE_SOURCE_ID, { type: 'geojson', data: lineGeoJson });
          map.addLayer(
            {
              id: ROUTE_LINE_LAYER_ID,
              type: 'line',
              source: ROUTE_SOURCE_ID,
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: {
                'line-color': '#f97316',
                'line-width': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  8, 2.5,
                  12, 3.2,
                  16, 3.8,
                  18, 4.6,
                  20, 5.5,
                ],
                'line-opacity': 0.92,
              },
            },
            beforeId,
          );
        }

        const existingEnd = map.getSource(ROUTE_ENDPOINT_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
        if (existingEnd) {
          existingEnd.setData(endpointsGeoJson);
        } else {
          map.addSource(ROUTE_ENDPOINT_SOURCE_ID, { type: 'geojson', data: endpointsGeoJson });
          map.addLayer(
            {
              id: ROUTE_ENDPOINT_LAYER_ID,
              type: 'circle',
              source: ROUTE_ENDPOINT_SOURCE_ID,
              paint: {
                'circle-radius': 5.5,
                'circle-color': ['match', ['get', 'kind'], 'from', '#10b981', '#dc2626'],
                'circle-stroke-width': 2,
                'circle-stroke-color': '#ffffff',
              },
            },
            beforeId,
          );
        }

        // Keep route strictly flat on asphalt below vehicles, trees, NPCs, labels, and 3D buildings
        if (beforeId) {
          if (map.getLayer(ROUTE_LINE_LAYER_ID)) map.moveLayer(ROUTE_LINE_LAYER_ID, beforeId);
          if (map.getLayer(ROUTE_ENDPOINT_LAYER_ID)) map.moveLayer(ROUTE_ENDPOINT_LAYER_ID, beforeId);
        }
      } catch {
        // Style might still be reloading
      }
    };

    const ensureRouteSynced = () => {
      if (!map.getSource(ROUTE_SOURCE_ID) || !map.getLayer(ROUTE_LINE_LAYER_ID)) {
        syncRoute();
      }
    };

    if (map.isStyleLoaded() || map.loaded()) {
      syncRoute();
    } else {
      map.once('load', syncRoute);
    }
    map.on('style.load', syncRoute);
    map.on('styledata', ensureRouteSynced);

    // Fetch a single full-resolution OSRM road line in-memory for the active trip (no Firestore writes!)
    if (trip) {
      const tripKey = `${trip.orderId ?? ''}-${trip.startedAt}`;
      const rawPoints = getExpeditionRoutePoints(trip);
      if (
        displayRouteRef.current.tripKey !== tripKey &&
        rawPoints.length >= 2
      ) {
        const startPt = rawPoints[0];
        const endPt = rawPoints[rawPoints.length - 1];
        displayRouteRef.current = { tripKey, points: null };
        if (haversineKm(startPt.lng, startPt.lat, endPt.lng, endPt.lat) >= 0.05) {
          void fetchExactDisplayRoutePoints(startPt, endPt).then((exactPts) => {
            if (cancelled || !exactPts || exactPts.length < 2) return;
            displayRouteRef.current = { tripKey, points: exactPts };
            syncRoute();
          });
        }
      }
    } else {
      displayRouteRef.current = { tripKey: '', points: null };
    }

    return () => {
      cancelled = true;
      map.off('load', syncRoute);
      map.off('style.load', syncRoute);
      map.off('styledata', ensureRouteSynced);
      removeRouteLayers(map);
    };
  }, [map, trip]);

  // Animate upright red truck marker along the exact road line with capped geographic left-lane offset
  useEffect(() => {
    const routePoints = trip ? getExpeditionRoutePoints(trip) : [];
    if (!map || !trip || routePoints.length < 2) {
      markerRef.current?.remove();
      markerRef.current = null;
      labelRef.current = null;
      return;
    }

    const tripKey = `${trip.orderId ?? ''}-${trip.startedAt}`;
    const nowInit = Date.now();
    if (visualClockRef.current.tripKey !== tripKey) {
      visualClockRef.current = {
        tripKey,
        elapsedMs: Math.max(0, nowInit - trip.startedAt),
        lastTickMs: nowInit,
      };
    } else {
      visualClockRef.current.lastTickMs = nowInit;
    }

    const { root } = buildTruckMarkerElement(username);
    labelRef.current = root.firstChild as HTMLDivElement | null;

    const getDisplayPosition = (currentTrip: ActiveExpedition) => {
      const now = Date.now();
      const totalMs = Math.max(1000, currentTrip.durationSec * 1000);
      const realElapsed = Math.max(0, now - currentTrip.startedAt);
      const clk = visualClockRef.current;
      const dt = Math.max(0, Math.min(5000, now - clk.lastTickMs));
      clk.lastTickMs = now;
      const mult = Math.max(1, speedRef.current || 1);
      if (mult <= 1) {
        clk.elapsedMs = realElapsed;
      } else {
        clk.elapsedMs = Math.min(totalMs, Math.max(realElapsed, clk.elapsedMs + dt * mult));
      }
      const effectiveNow = Math.min(
        currentTrip.startedAt + totalMs,
        currentTrip.startedAt + clk.elapsedMs,
      );
      const activeKey = `${currentTrip.orderId ?? ''}-${currentTrip.startedAt}`;
      const overridePts =
        displayRouteRef.current.tripKey === activeKey ? displayRouteRef.current.points : null;
      const pos = getExpeditionProgressState(currentTrip, effectiveNow, overridePts);
      const laneOffsetM = getTruckLaneOffsetMeters(map, pos.lng, pos.lat);
      const [lng, lat] = offsetLeftOfBearing(pos.lng, pos.lat, pos.bearingDeg, laneOffsetM);
      return { ...pos, lng, lat };
    };

    const initialPos = getDisplayPosition(trip);
    // Explicitly enforce viewport alignment so the truck & label stay upright facing the camera (never squashed or tilted)
    const marker = new maplibregl.Marker({
      element: root,
      anchor: 'bottom',
      pitchAlignment: 'viewport',
      rotationAlignment: 'viewport',
    })
      .setLngLat([initialPos.lng, initialPos.lat])
      .addTo(map);
    markerRef.current = marker;

    const updateTick = (easeCamera: boolean) => {
      const currentTrip = tripRef.current;
      if (!currentTrip || !markerRef.current) return;
      const pos = getDisplayPosition(currentTrip);
      markerRef.current.setLngLat([pos.lng, pos.lat]);

      if (isFollowingRef.current) {
        if (easeCamera) {
          map.easeTo({
            center: [pos.lng, pos.lat],
            pitch: 46,
            zoom: Math.max(map.getZoom(), 11.5),
            duration: 600,
          });
        } else {
          map.jumpTo({ center: [pos.lng, pos.lat] });
        }
      }
    };

    const handleZoomReposition = () => updateTick(false);
    map.on('zoom', handleZoomReposition);

    updateTick(false);
    const interval = window.setInterval(() => {
      updateTick(false);
    }, 250);

    return () => {
      window.clearInterval(interval);
      map.off('zoom', handleZoomReposition);
      marker.remove();
      markerRef.current = null;
      labelRef.current = null;
    };
  }, [map, trip, username]);

  // Fly camera to truck once when a trip appears/reloads or when user enables "Ikuti Truk"
  useEffect(() => {
    if (!map || !trip) {
      lastFlownTripKeyRef.current = null;
      return;
    }
    const tripKey = `${trip.orderId ?? ''}-${trip.startedAt}`;
    const isNewTrip = lastFlownTripKeyRef.current !== tripKey;
    if (!isFollowing && !isNewTrip) return;

    const overridePts =
      displayRouteRef.current.tripKey === tripKey ? displayRouteRef.current.points : null;
    const pos = getExpeditionProgressState(trip, Date.now(), overridePts);
    if (!Number.isFinite(pos.lng) || !Number.isFinite(pos.lat) || (pos.lng === 0 && pos.lat === 0)) {
      return;
    }
    lastFlownTripKeyRef.current = tripKey;
    map.flyTo({
      center: [pos.lng, pos.lat],
      pitch: 46,
      zoom: Math.max(map.getZoom(), 11.8),
      duration: 900,
      essential: true,
    });
  }, [map, trip, isFollowing]);

  return null;
}
