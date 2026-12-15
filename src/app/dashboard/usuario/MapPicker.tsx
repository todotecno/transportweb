'use client';

import { useState, useCallback } from 'react';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

// Fix para los iconos de Leaflet en Next.js
const DefaultIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

L.Marker.prototype.options.icon = DefaultIcon;

interface MapPickerProps {
  onSelect: (coords: { lat: number; lng: number; address: string }) => void;
  onClose: () => void;
  title: string;
}

function MapComponent({ onMapClick }: { onMapClick: (lat: number, lng: number, address: string) => void }) {
  useMapEvents({
    click(e: L.LeafletMouseEvent) {
      const { lat, lng } = e.latlng;
      // Reverse geocoding con Nominatim
      fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&accept-language=es`)
        .then(res => res.json())
        .then(data => {
          const address = data.display_name || `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
          onMapClick(lat, lng, address);
        })
        .catch(() => {
          onMapClick(lat, lng, `${lat.toFixed(6)}, ${lng.toFixed(6)}`);
        });
    },
  });

  return null;
}

function SearchControl({ onSearch }: { onSearch: (lat: number, lng: number, address: string) => void }) {
  const map = useMapEvents({});
  const [query, setQuery] = useState('');

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&accept-language=es&limit=5`
      );
      const data = await response.json();

      if (data.length > 0) {
        const result = data[0];
        const lat = parseFloat(result.lat);
        const lng = parseFloat(result.lon);
        const address = result.display_name;

        map.setView([lat, lng], 15);
        onSearch(lat, lng, address);
      }
    } catch (error) {
      console.error('Error en búsqueda:', error);
    }
  };

  return (
    <div className="leaflet-control leaflet-bar leaflet-control-custom" style={{ position: 'absolute', top: '10px', left: '10px', zIndex: 1000 }}>
      <form onSubmit={handleSearch} className="bg-white p-2 rounded shadow-lg flex gap-2">
        <input
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Buscar dirección..."
          className="px-3 py-1 border border-gray-300 rounded w-64 focus:outline-none focus:ring-2 focus:ring-blue-500"
          autoComplete="off"
        />
        <button type="submit" className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm">
          Buscar
        </button>
      </form>
    </div>
  );
}

export default function MapPicker({ onSelect, onClose, title }: MapPickerProps) {
  const [mapCenter, setMapCenter] = useState<[number, number]>([-34.6037, -58.3816]); // Buenos Aires por defecto
  const [zoom, setZoom] = useState(12);
  const [markerPosition, setMarkerPosition] = useState<[number, number] | null>(null);
  const [markerAddress, setMarkerAddress] = useState('');

  const handleMapClick = useCallback((lat: number, lng: number, address: string) => {
    setMarkerPosition([lat, lng]);
    setMarkerAddress(address);
  }, []);

  const handleSearchSelect = useCallback((lat: number, lng: number, address: string) => {
    setMapCenter([lat, lng]);
    setZoom(15);
    setMarkerPosition([lat, lng]);
    setMarkerAddress(address);
  }, []);

  const handleConfirm = () => {
    if (markerPosition && markerAddress) {
      onSelect({
        lat: markerPosition[0],
        lng: markerPosition[1],
        address: markerAddress,
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="map-modal-title">
      <div className="flex min-h-full items-center justify-center p-4">
        <div className="fixed inset-0 bg-black/50 transition-opacity" aria-hidden="true" onClick={onClose} />
        <div className="relative bg-white rounded-xl shadow-xl max-w-4xl w-full h-[80vh] flex flex-col">
          <div className="flex items-center justify-between p-4 border-b">
            <h3 id="map-modal-title" className="text-lg font-semibold text-gray-900">{title}</h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="text-gray-400 hover:text-gray-500 px-3 py-1 text-sm font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={!markerPosition}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium rounded-lg transition-colors"
              >
                Seleccionar
              </button>
            </div>
          </div>

          <div className="flex-1 relative">
            <MapContainer
              center={mapCenter}
              zoom={zoom}
              zoomControl={true}
              scrollWheelZoom={true}
              className="w-full h-full"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapComponent onMapClick={handleMapClick} />
              <SearchControl onSearch={handleSearchSelect} />
              {markerPosition && (
                <Marker position={markerPosition}>
                  <div className="bg-white p-1 rounded shadow">
                    <div className="text-xs max-w-xs truncate">{markerAddress}</div>
                  </div>
                </Marker>
              )}
            </MapContainer>
          </div>

          {markerPosition && (
            <div className="p-4 border-t bg-gray-50">
              <p className="text-sm font-medium text-gray-900">Dirección seleccionada:</p>
              <p className="text-sm text-gray-600 mt-1">{markerAddress}</p>
              <p className="text-xs text-gray-400 mt-1">
                Coordenadas: {markerPosition[0].toFixed(6)}, {markerPosition[1].toFixed(6)}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}