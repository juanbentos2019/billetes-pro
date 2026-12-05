'use client';

import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { nombresPaisesCompleto } from '@/lib/map-utils';
import { coordenadasPaises, nombresPaises, codigosPaises } from '@/lib/constants';

if (typeof window !== 'undefined') {
  delete (L.Icon.Default.prototype as any)._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
    iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
    shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  });
}

interface Props {
  paisesConBilletes: string[];
  onPaisSeleccionado: (pais: string) => void;
  paisSeleccionado: string;
  onPaisDobleClick?: (pais: string) => void;
}

const PAISES_PEQUENOS = [
  "Bahamas", "Hong Kong", "Singapur", "Cabo Verde", "Comoros",
  "Malta", "Chipre", "Luxemburgo", "Jamaica", "Trinidad y Tobago",
  "PuertoRico", "Belice", "Islas Malvinas", "Fiji", "Vanuatu",
  "Islas Salomon", "Nueva Caledonia", "Brunei", "Qatar", "Kuwait",
  "Djibouti", "Esuatini", "Lesoto", "Gambia", "TimorOriental"
];

const CONTINENTES = [
  { id: 'mundo', label: '🌍 Mundo', lat: 20, lng: 0, zoom: null as number | null },
  { id: 'america', label: 'América', lat: 10, lng: -75, zoom: 3 },
  { id: 'europa', label: 'Europa', lat: 51, lng: 12, zoom: 4 },
  { id: 'asia', label: 'Asia', lat: 32, lng: 92, zoom: 3 },
  { id: 'africa', label: 'África', lat: 4, lng: 20, zoom: 3 },
  { id: 'oceania', label: 'Oceanía', lat: -22, lng: 142, zoom: 4 },
];

function escapeHtml(text: string) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildTooltipHtml(paisKey: string, tieneBilletes: boolean) {
  const nombre = escapeHtml(nombresPaises[paisKey] || paisKey);
  const code = codigosPaises[paisKey];
  const flagImg = code
    ? `<img src="https://flagcdn.com/w20/${code.toLowerCase()}.png" alt="" style="width:18px;height:13px;border-radius:2px;object-fit:cover;flex-shrink:0;" />`
    : '';
  const statusBadge = tieneBilletes
    ? ''
    : `<span style="font-size:11px;color:#94a3b8;margin-left:4px;">(Sin billetes aún)</span>`;

  return `<div style="display:flex;align-items:center;gap:6px;font-weight:600;font-size:12px;">${flagImg}<span>${nombre}</span>${statusBadge}</div>`;
}

function getFeatureStyle(feature: any, paisSeleccionado: string, paisesSet: Set<string>) {
  const countryName = feature?.properties?.name;
  const paisEspanol = nombresPaisesCompleto[countryName] || countryName;
  const esSeleccionado = paisEspanol === paisSeleccionado;

  if (esSeleccionado) return { fillColor: '#f59e0b', weight: 2, color: '#fef3c7', fillOpacity: 0.75 };
  if (paisesSet.has(paisEspanol)) return { fillColor: '#10b981', weight: 1, color: '#34d399', fillOpacity: 0.45 };
  return { fillColor: '#334155', weight: 0.8, color: '#475569', fillOpacity: 0.35 };
}

export default function MapaMundial({ paisesConBilletes, onPaisSeleccionado, paisSeleccionado, onPaisDobleClick }: Props) {
  const mapRef = useRef<L.Map | null>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const geojsonLayerRef = useRef<L.GeoJSON | null>(null);
  const onPaisSeleccionadoRef = useRef(onPaisSeleccionado);
  const onPaisDobleClickRef = useRef(onPaisDobleClick);
  const paisSeleccionadoRef = useRef(paisSeleccionado);
  const paisesSetRef = useRef<Set<string>>(new Set(paisesConBilletes));
  const [regionActiva, setRegionActiva] = useState<string>('mundo');
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [touchDragEnabled, setTouchDragEnabled] = useState(false);

  useEffect(() => {
    onPaisSeleccionadoRef.current = onPaisSeleccionado;
  }, [onPaisSeleccionado]);

  useEffect(() => {
    onPaisDobleClickRef.current = onPaisDobleClick;
  }, [onPaisDobleClick]);

  useEffect(() => {
    paisSeleccionadoRef.current = paisSeleccionado;
  }, [paisSeleccionado]);

  // Inicializar mapa, cargar GeoJSON y limpiar al desmontar
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const coarsePointer = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
    setIsTouchDevice(coarsePointer);

    const bounds = L.latLngBounds(L.latLng(-90, -180), L.latLng(90, 180));
    const map = L.map(mapContainerRef.current, {
      maxBounds: bounds,
      maxBoundsViscosity: 1.0,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      dragging: !coarsePointer,
      maxZoom: 8,
    });

    // En móvil con drag desactivado, permitir scroll vertical fluido de la página
    if (coarsePointer && mapContainerRef.current) {
      mapContainerRef.current.style.touchAction = 'pan-y';
    }

    // Evitar trampa de scroll en desktop: habilitar zoom con rueda solo tras interactuar con el mapa
    map.on('click', () => {
      if (!coarsePointer) {
        map.scrollWheelZoom.enable();
      }
    });
    map.on('mouseout', () => {
      map.scrollWheelZoom.disable();
    });

    const minZoom = map.getBoundsZoom(bounds, true);
    map.setMinZoom(minZoom);
    map.setView([20, 0], minZoom);
    mapRef.current = map;

    const controller = new AbortController();

    fetch('/data/world.geojson', { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error('Error al cargar world.geojson');
        return res.json();
      })
      .then((data) => {
        if (!mapRef.current) return;

        geojsonLayerRef.current = L.geoJSON(data, {
          style: (feature) => getFeatureStyle(feature, paisSeleccionadoRef.current, paisesSetRef.current),
          onEachFeature: (feature, layer) => {
            const countryName = feature.properties.name;
            const paisEspanol = nombresPaisesCompleto[countryName] || countryName;
            const tieneBilletes = paisesSetRef.current.has(paisEspanol);

            if (!coarsePointer) {
              layer.bindTooltip(buildTooltipHtml(paisEspanol, tieneBilletes), {
                sticky: true,
                direction: 'top',
                offset: [0, -8],
              });
            }

            if (tieneBilletes) {
              layer.on({
                click: () => {
                  onPaisSeleccionadoRef.current(paisEspanol);
                },
                dblclick: () => {
                  onPaisSeleccionadoRef.current(paisEspanol);
                  onPaisDobleClickRef.current?.(paisEspanol);
                },
                mouseover: () => {
                  if (mapRef.current) {
                    mapRef.current.getContainer().style.cursor = 'pointer';
                  }
                  const pathLayer = layer as L.Path;
                  if (paisEspanol !== paisSeleccionadoRef.current) {
                    pathLayer.setStyle({
                      fillColor: '#10b981',
                      weight: 2,
                      color: '#a7f3d0',
                      fillOpacity: 0.75,
                    });
                  }
                  pathLayer.bringToFront();
                },
                mouseout: () => {
                  if (mapRef.current) {
                    mapRef.current.getContainer().style.cursor = '';
                  }
                  (layer as L.Path).setStyle(getFeatureStyle(feature, paisSeleccionadoRef.current, paisesSetRef.current));
                }
              });
            }
          }
        }).addTo(mapRef.current);

        PAISES_PEQUENOS.forEach((pais) => {
          const coords = coordenadasPaises[pais];
          if (coords && mapRef.current) {
            const circleMarker = L.circleMarker([coords.lat, coords.lng], {
              radius: coarsePointer ? 9 : 7,
              fillColor: "#f59e0b",
              color: "#fff",
              weight: 1.5,
              opacity: 1,
              fillOpacity: 0.9,
              pane: 'markerPane'
            }).addTo(mapRef.current);

            circleMarker.on({
              click: () => {
                onPaisSeleccionadoRef.current(pais);
              },
              dblclick: () => {
                onPaisSeleccionadoRef.current(pais);
                onPaisDobleClickRef.current?.(pais);
              },
              mouseover: () => {
                if (mapRef.current) {
                  mapRef.current.getContainer().style.cursor = 'pointer';
                }
                circleMarker.setStyle({ radius: 9.5, weight: 2.5, fillOpacity: 1 });
              },
              mouseout: () => {
                if (mapRef.current) {
                  mapRef.current.getContainer().style.cursor = '';
                }
                circleMarker.setStyle({ radius: coarsePointer ? 9 : 7, weight: 1.5, fillOpacity: 0.9 });
              }
            });
            if (!coarsePointer) {
              circleMarker.bindTooltip(buildTooltipHtml(pais, true), {
                direction: 'top',
                offset: [0, -8],
              });
            }
          }
        });

        if (paisSeleccionadoRef.current && mapRef.current) {
          const coords = coordenadasPaises[paisSeleccionadoRef.current];
          if (coords) {
            mapRef.current.flyTo([coords.lat, coords.lng], coords.zoom, { animate: true, duration: 1.2 });
          }
        }
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') {
          console.error('Error cargando mapa mundial:', err);
        }
      });

    return () => {
      controller.abort();
      geojsonLayerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Sincronizar modo arrastre en dispositivos táctiles
  useEffect(() => {
    const map = mapRef.current;
    const container = mapContainerRef.current;
    if (!map || !container || !isTouchDevice) return;

    if (touchDragEnabled) {
      map.dragging.enable();
      container.style.touchAction = 'none';
    } else {
      map.dragging.disable();
      container.style.touchAction = 'pan-y';
    }
  }, [touchDragEnabled, isTouchDevice]);

  // Efecto para manejar el estilo y el vuelo del mapa
  useEffect(() => {
    const map = mapRef.current;
    const layer = geojsonLayerRef.current;
    if (!map || !layer) return;

    layer.setStyle((feature) => getFeatureStyle(feature, paisSeleccionado, paisesSetRef.current));

    if (paisSeleccionado) {
      const coords = coordenadasPaises[paisSeleccionado];
      if (coords) {
        map.flyTo([coords.lat, coords.lng], coords.zoom, { animate: true, duration: 1.5 });
      }
    } else {
      const minZoom = map.getBoundsZoom(map.options.maxBounds!, true);
      map.flyTo([20, 0], minZoom, { animate: true, duration: 1.5 });
    }
  }, [paisSeleccionado]);

  const handleResetView = () => {
    setRegionActiva('mundo');
    setTouchDragEnabled(false);
    onPaisSeleccionadoRef.current('');
    const map = mapRef.current;
    if (map && map.options.maxBounds) {
      map.scrollWheelZoom.disable();
      const minZoom = map.getBoundsZoom(map.options.maxBounds, true);
      map.flyTo([20, 0], minZoom, { animate: true, duration: 1.2 });
    }
  };

  const handleSelectRegion = (region: (typeof CONTINENTES)[number]) => {
    setRegionActiva(region.id);
    const map = mapRef.current;
    if (!map) return;

    if (region.id === 'mundo') {
      handleResetView();
      return;
    }

    map.flyTo([region.lat, region.lng], region.zoom ?? 3, { animate: true, duration: 1.2 });
  };

  return (
    <div className="space-y-3">
      {/* Barra compacta de accesos rápidos por continente */}
      <div
        role="toolbar"
        aria-label="Accesos rápidos por continente"
        className="flex flex-wrap items-center justify-center gap-2"
      >
        {CONTINENTES.map((region) => {
          const isActive = regionActiva === region.id;
          return (
            <button
              key={region.id}
              type="button"
              onClick={() => handleSelectRegion(region)}
              className={`px-3 sm:px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold border transition-colors ${
                isActive
                  ? 'bg-primary text-white border-primary shadow-md shadow-primary/30'
                  : 'bg-slate-800/90 text-slate-300 border-slate-700 hover:bg-slate-700 hover:text-white'
              }`}
            >
              {region.label}
            </button>
          );
        })}
      </div>

      <div className="relative">
        <div
          ref={mapContainerRef}
          id="mapa-mundial"
          className="h-[380px] sm:h-[500px] lg:h-[600px] w-full rounded-lg shadow-lg z-0 bg-slate-900"
        />

        {/* Botón ver mundo y toggle táctil para evitar trampa de scroll */}
        <div className="absolute bottom-3 left-3 z-[400] flex flex-col items-start gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetView}
              aria-label="Restablecer vista del mapa mundial"
              title="Ver mapa completo y deseleccionar país"
              className="flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 bg-slate-800/90 hover:bg-slate-700 text-white text-xs sm:text-sm font-semibold rounded-lg border border-slate-600/80 shadow-lg backdrop-blur-sm transition-colors"
            >
              <span aria-hidden="true">🌍</span>
              <span>Ver mundo</span>
            </button>

            {isTouchDevice && (
              <button
                type="button"
                onClick={() => setTouchDragEnabled((prev) => !prev)}
                aria-pressed={touchDragEnabled}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border shadow-lg backdrop-blur-sm transition-colors ${
                  touchDragEnabled
                    ? 'bg-amber-500 text-slate-950 border-amber-300'
                    : 'bg-slate-800/90 text-slate-200 border-slate-600/80'
                }`}
              >
                <span aria-hidden="true">{touchDragEnabled ? '🔓' : '✋'}</span>
                <span>{touchDragEnabled ? 'Scrollear página' : 'Mover mapa'}</span>
              </button>
            )}
          </div>

          {/* Leyenda en escritorio dentro del mapa */}
          <div
            aria-label="Leyenda del mapa"
            className="hidden sm:flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2 bg-slate-900/85 border border-slate-700/80 rounded-lg shadow-lg backdrop-blur-sm text-xs text-slate-200"
          >
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-emerald-500/80 border border-emerald-300" />
              Disponible
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-amber-500/90 border border-amber-200" />
              Seleccionado
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-amber-500 border border-white" />
              Islas / territorios
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-slate-700 border border-slate-500" />
              Sin billetes
            </span>
          </div>
        </div>
      </div>

      {/* Leyenda compacta debajo del mapa en móvil para no tapar países */}
      <div
        aria-label="Leyenda del mapa"
        className="flex sm:hidden flex-wrap items-center justify-center gap-x-3 gap-y-1.5 px-3 py-2 bg-slate-800/70 border border-slate-700/70 rounded-lg text-[11px] text-slate-300"
      >
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/80 border border-emerald-300" />
          Disponible
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/90 border border-amber-200" />
          Seleccionado
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500 border border-white" />
          Islas
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2.5 h-2.5 rounded-sm bg-slate-700 border border-slate-500" />
          Sin billetes
        </span>
      </div>
    </div>
  );
}
