import { useEffect, useRef, useState, useCallback } from 'react';
import * as maplibregl from 'maplibre-gl';
import { Compass, Minus, Plus, RotateCcw } from 'lucide-react';
import type { Country } from '../data/countries';

const OPENFREEMAP_LIBERTY_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const DEFAULT_CENTER: [number, number] = [108, 6];
const DEFAULT_ZOOM = 2;

// Vite pre-bundles maplibre-gl into .vite/deps/, breaking its default relative worker lookup.
if (typeof window !== 'undefined') {
  maplibregl.setWorkerUrl(new URL('/maplibre-gl-worker.js', window.location.origin).href);
}

interface WorldMapProps {
  selectedCountry: Country | null;
  resetTrigger: number;
  onMapInteract?: () => void;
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

function ensure3DBuildingsLayer(map: maplibregl.Map): void {
  const style = map.getStyle();
  if (!style || !style.layers) return;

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

  // Look for an existing building fill-extrusion layer in OpenFreeMap Liberty
  const existing3D = style.layers.find(
    (layer: maplibregl.LayerSpecification) =>
      layer.type === 'fill-extrusion' &&
      (('source-layer' in layer && layer['source-layer'] === 'building') ||
        layer.id.toLowerCase().includes('building')),
  );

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

  if (existing3D) {
    try {
      map.setLayerZoomRange(existing3D.id, 14.5, 24);
      map.setPaintProperty(existing3D.id, 'fill-extrusion-color', colorExpr);
      map.setPaintProperty(existing3D.id, 'fill-extrusion-height', heightExpr);
      map.setPaintProperty(existing3D.id, 'fill-extrusion-base', baseExpr);
      map.setPaintProperty(existing3D.id, 'fill-extrusion-opacity', 0.95);
      map.setPaintProperty(existing3D.id, 'fill-extrusion-vertical-gradient', true);
    } catch {
      // Fallback: leave style defaults intact if any expression is unsupported
    }
    return;
  }

  // Otherwise locate the vector source used for buildings (typically 'openmaptiles')
  const buildingFlatLayer = style.layers.find(
    (layer: maplibregl.LayerSpecification) =>
      'source-layer' in layer && layer['source-layer'] === 'building',
  );
  const sourceId =
    (buildingFlatLayer && 'source' in buildingFlatLayer && typeof buildingFlatLayer.source === 'string'
      ? buildingFlatLayer.source
      : undefined) ||
    (style.sources && 'openmaptiles' in style.sources ? 'openmaptiles' : undefined);

  if (!sourceId || map.getLayer('terranoova-buildings-3d')) return;

  const firstLabelId = findFirstSymbolLayerId(map);

  map.addLayer(
    {
      id: 'terranoova-buildings-3d',
      type: 'fill-extrusion',
      source: sourceId,
      'source-layer': 'building',
      minzoom: 14.5,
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
}

export function WorldMap({ selectedCountry, resetTrigger, onMapInteract }: WorldMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const isFirstResetRef = useRef(true);

  const [isLoading, setIsLoading] = useState(true);
  const [mapError, setMapError] = useState<string | null>(null);
  const [is3D, setIs3D] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(DEFAULT_ZOOM);
  const [bearing, setBearing] = useState(0);
  const [retryCount, setRetryCount] = useState(0);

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
      minZoom: 2,
      maxZoom: 18,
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

    mapRef.current = map;

    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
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

    map.flyTo({
      center: targetCenter,
      zoom: 13,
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
      map.easeTo({ pitch: 0, bearing: 0, duration: 500 });
    } else {
      map.easeTo({
        pitch: 50,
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
