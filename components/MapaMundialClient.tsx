'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { nombresPaisesCompleto, paisesConBilletes } from '@/lib/map-utils';
import { coordenadasPaises } from '@/lib/constants';

if (typeof window !== 'undefined') {
  delete (L.Icon.Default.prototype as any)._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
    iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
    shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  });
}

interface Props {
  onPaisSeleccionado: (pais: string) => void;
  paisSeleccionado: string;
}

const PAISES_PEQUENOS = ["Bahamas", "Hong Kong", "Singapur", "Cabo Verde", "Comoros"];

function getFeatureStyle(feature: any, paisSeleccionado: string) {
  const countryName = feature?.properties?.name;
  const paisEspanol = nombresPaisesCompleto[countryName] || countryName;
  const esSeleccionado = paisEspanol === paisSeleccionado;

  if (esSeleccionado) return { fillColor: '#f59e0b', weight: 2, color: 'white', fillOpacity: 0.8 };
  if (paisesConBilletes.includes(paisEspanol)) return { fillColor: '#10b981', weight: 1, color: '#4f46e5', fillOpacity: 0.5 };
  return { fillColor: '#6366f1', weight: 1, color: '#4f46e5', fillOpacity: 0.3 };
}

export default function MapaMundial({ onPaisSeleccionado, paisSeleccionado }: Props) {
  const mapRef = useRef<L.Map | null>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const geojsonLayerRef = useRef<L.GeoJSON | null>(null);
  const onPaisSeleccionadoRef = useRef(onPaisSeleccionado);
  const paisSeleccionadoRef = useRef(paisSeleccionado);

  useEffect(() => {
    onPaisSeleccionadoRef.current = onPaisSeleccionado;
  }, [onPaisSeleccionado]);

  useEffect(() => {
    paisSeleccionadoRef.current = paisSeleccionado;
  }, [paisSeleccionado]);

  // Inicializar mapa, cargar GeoJSON y limpiar al desmontar
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const bounds = L.latLngBounds(L.latLng(-90, -180), L.latLng(90, 180));
    const map = L.map(mapContainerRef.current, {
      maxBounds: bounds,
      maxBoundsViscosity: 1.0,
    });

    const minZoom = map.getBoundsZoom(bounds, true);
    map.setMinZoom(minZoom);
    map.setView([20, 0], minZoom);
    mapRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      noWrap: true,
    }).addTo(map);

    const controller = new AbortController();

    fetch('/data/world.geojson', { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error('Error al cargar world.geojson');
        return res.json();
      })
      .then((data) => {
        if (!mapRef.current) return;

        geojsonLayerRef.current = L.geoJSON(data, {
          style: (feature) => getFeatureStyle(feature, paisSeleccionadoRef.current),
          onEachFeature: (feature, layer) => {
            const countryName = feature.properties.name;
            const paisEspanol = nombresPaisesCompleto[countryName] || countryName;
            const tieneBilletes = paisesConBilletes.includes(paisEspanol);

            layer.bindTooltip(paisEspanol);

            if (tieneBilletes) {
              layer.on({
                click: () => {
                  onPaisSeleccionadoRef.current(paisEspanol);
                },
                mouseover: () => {
                  if (mapRef.current) {
                    mapRef.current.getContainer().style.cursor = 'pointer';
                  }
                },
                mouseout: () => {
                  if (mapRef.current) {
                    mapRef.current.getContainer().style.cursor = '';
                  }
                }
              });
            }
          }
        }).addTo(mapRef.current);

        PAISES_PEQUENOS.forEach((pais) => {
          const coords = coordenadasPaises[pais];
          if (coords && mapRef.current) {
            const circleMarker = L.circleMarker([coords.lat, coords.lng], {
              radius: 8,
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
              mouseover: () => {
                if (mapRef.current) {
                  mapRef.current.getContainer().style.cursor = 'pointer';
                }
              },
              mouseout: () => {
                if (mapRef.current) {
                  mapRef.current.getContainer().style.cursor = '';
                }
              }
            });
            circleMarker.bindTooltip(pais);
          }
        });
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

  // Efecto para manejar el estilo y el vuelo del mapa
  useEffect(() => {
    const map = mapRef.current;
    const layer = geojsonLayerRef.current;
    if (!map || !layer) return;

    layer.setStyle((feature) => getFeatureStyle(feature, paisSeleccionado));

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

  return (
    <div
      ref={mapContainerRef}
      id="mapa-mundial"
      className="h-[600px] w-full rounded-lg shadow-lg z-0"
    />
  );
}
