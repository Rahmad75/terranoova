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

function buildTruckMarkerElement(username: string): {
  root: HTMLDivElement;
  truckWrap: HTMLDivElement;
} {
  const root = document.createElement('div');
  root.style.cssText =
    'display:flex;flex-direction:column;align-items:center;gap:2px;pointer-events:none;user-select:none;';

  const label = document.createElement('div');
  label.textContent = username || 'Truk';
  label.style.cssText =
    'padding:2px 7px;border-radius:8px;background:rgba(255,255,255,0.96);border:1.5px solid #dc2626;color:#991b1b;font-size:10px;font-weight:800;line-height:1.2;white-space:nowrap;box-shadow:0 3px 10px rgba(15,23,42,0.18);font-family:"Plus Jakarta Sans",sans-serif;';

  const truckWrap = document.createElement('div');
  truckWrap.style.cssText =
    'width:30px;height:30px;border-radius:9999px;background:#dc2626;border:2.5px solid #ffffff;box-shadow:0 4px 12px rgba(220,38,38,0.45);display:flex;align-items:center;justify-content:center;color:#ffffff;transition:transform 0.25s linear;';
  truckWrap.innerHTML =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>';

  root.appendChild(label);
  root.appendChild(truckWrap);
  return { root, truckWrap };
}

export function ExpeditionMapLayer({
  map,
  trip,
  username,
  isFollowing,
  onAutoUnfollow,
}: ExpeditionMapLayerProps) {
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const truckIconRef = useRef<HTMLDivElement | null>(null);
  const isFollowingRef = useRef(isFollowing);
  isFollowingRef.current = isFollowing;
  const onAutoUnfollowRef = useRef(onAutoUnfollow);
  onAutoUnfollowRef.current = onAutoUnfollow;
  const tripRef = useRef(trip);
  tripRef.current = trip;
  const lastFlownTripKeyRef = useRef<string | null>(null);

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

  // Animate red truck marker along the route based on real elapsed time since startedAt
  useEffect(() => {
    const routePoints = trip ? getExpeditionRoutePoints(trip) : [];
    if (!map || !trip || routePoints.length < 2) {
      markerRef.current?.remove();
      markerRef.current = null;
      truckIconRef.current = null;
      return;
    }

    const { root, truckWrap } = buildTruckMarkerElement(username);
    truckIconRef.current = truckWrap;

    const initialPos = getExpeditionProgressState(trip, Date.now());
    const marker = new maplibregl.Marker({ element: root, anchor: 'center' })
      .setLngLat([initialPos.lng, initialPos.lat])
      .addTo(map);
    markerRef.current = marker;

    const updateTick = (easeCamera: boolean) => {
      const currentTrip = tripRef.current;
      if (!currentTrip || !markerRef.current) return;
      const pos = getExpeditionProgressState(currentTrip, Date.now());
      markerRef.current.setLngLat([pos.lng, pos.lat]);

      if (truckIconRef.current) {
        // Face slightly right/left smoothly instead of flipping upside down
        const flip = pos.bearingDeg > 180 ? 'scaleX(-1)' : 'scaleX(1)';
        truckIconRef.current.style.transform = flip;
      }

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

    updateTick(false);
    const interval = window.setInterval(() => {
      updateTick(false);
    }, 300);

    return () => {
      window.clearInterval(interval);
      marker.remove();
      markerRef.current = null;
      truckIconRef.current = null;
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
