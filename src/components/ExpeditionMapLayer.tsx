import { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import {
  getExpeditionProgressState,
  getExpeditionRoutePoints,
  type ActiveExpedition,
} from '../data/expedition';

const ROUTE_SOURCE_ID = 'terranoova-expedition-route-source';
const ROUTE_CASING_LAYER_ID = 'terranoova-expedition-route-casing';
const ROUTE_LINE_LAYER_ID = 'terranoova-expedition-route-line';
const ROUTE_ENDPOINT_SOURCE_ID = 'terranoova-expedition-endpoints-source';
const ROUTE_ENDPOINT_LAYER_ID = 'terranoova-expedition-endpoints';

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
 * Offsets a geographic point slightly to the LEFT of the travel bearing so the truck
 * travels cleanly in the left lane of two-lane roads without modifying route data.
 */
function offsetLeftOfBearing(
  lng: number,
  lat: number,
  bearingDeg: number,
  offsetMeters: number,
): [number, number] {
  if (offsetMeters <= 0.01) return [lng, lat];
  const leftRad = ((bearingDeg - 90) * Math.PI) / 180;
  const dx = Math.sin(leftRad) * offsetMeters;
  const dy = Math.cos(leftRad) * offsetMeters;
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  return [lng + dx / (111320 * cosLat), lat + dy / 110540];
}

function getTruckLaneOffsetForZoom(zoom: number): number {
  if (zoom < 13.8) return 0;
  if (zoom >= 15.5) return 2.35;
  const t = (zoom - 13.8) / (15.5 - 13.8);
  return 2.35 * t;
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

  // Draw orange route polyline and endpoint dots
  useEffect(() => {
    if (!map) return;

    const syncRoute = () => {
      const routePoints = trip ? getExpeditionRoutePoints(trip) : [];
      if (!trip || routePoints.length < 2) {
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
        const existingSrc = map.getSource(ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
        if (existingSrc) {
          existingSrc.setData(lineGeoJson);
        } else {
          map.addSource(ROUTE_SOURCE_ID, { type: 'geojson', data: lineGeoJson });
          map.addLayer({
            id: ROUTE_CASING_LAYER_ID,
            type: 'line',
            source: ROUTE_SOURCE_ID,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#ffffff',
              'line-width': 8,
              'line-opacity': 0.85,
            },
          });
          map.addLayer({
            id: ROUTE_LINE_LAYER_ID,
            type: 'line',
            source: ROUTE_SOURCE_ID,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': '#f97316',
              'line-width': 4.5,
              'line-opacity': 0.96,
            },
          });
        }

        const existingEnd = map.getSource(ROUTE_ENDPOINT_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
        if (existingEnd) {
          existingEnd.setData(endpointsGeoJson);
        } else {
          map.addSource(ROUTE_ENDPOINT_SOURCE_ID, { type: 'geojson', data: endpointsGeoJson });
          map.addLayer({
            id: ROUTE_ENDPOINT_LAYER_ID,
            type: 'circle',
            source: ROUTE_ENDPOINT_SOURCE_ID,
            paint: {
              'circle-radius': 6,
              'circle-color': ['match', ['get', 'kind'], 'from', '#10b981', '#dc2626'],
              'circle-stroke-width': 2.5,
              'circle-stroke-color': '#ffffff',
            },
          });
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

    return () => {
      map.off('load', syncRoute);
      map.off('style.load', syncRoute);
      map.off('styledata', ensureRouteSynced);
      removeRouteLayers(map);
    };
  }, [map, trip]);

  // Animate upright red truck marker along left lane of the route without restarting active orders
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
      const pos = getExpeditionProgressState(currentTrip, effectiveNow);
      const laneOffsetM = getTruckLaneOffsetForZoom(map.getZoom());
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

    const pos = getExpeditionProgressState(trip, Date.now());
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
