'use client';

import { useState, FormEvent, ChangeEvent } from 'react';
import { Ticket, Transportista } from '@prisma/client';
import dynamic from 'next/dynamic';
import AddressAutocomplete from './AddressAutocomplete';
import DateTimeInput from './DateTimeInput';
import DashboardNav from '@/components/DashboardNav';

// MapPicker solo en cliente (Leaflet usa window)
const MapPicker = dynamic(() => import('./MapPicker'), { ssr: false });

interface DashboardUsuarioClientProps {
  initialTransportistas: Pick<Transportista, 'id' | 'nombre'>[];
  initialTickets: (Ticket & { transportista: { nombre: string }; numero: number })[];
  usuarioNombre: string;
  usuarioRol: 'NORMAL' | 'APROBADOR' | 'ADMIN';
}

type EstadoTicket = 'PENDIENTE' | 'ACEPTADO' | 'DENEGADO';

const estadoConfig: Record<EstadoTicket, { label: string; className: string }> = {
  PENDIENTE: { label: 'Pendiente', className: 'bg-amber-100 text-amber-800' },
  ACEPTADO: { label: 'Aceptado', className: 'bg-green-100 text-green-800' },
  DENEGADO: { label: 'Denegado', className: 'bg-red-100 text-red-800' },
};

interface FormData {
  transportistaId: string;
  origen: string;
  origenLat: number | null;
  origenLng: number | null;
  destino: string;
  destinoLat: number | null;
  destinoLng: number | null;
  fechaHora: string;
  motivo: string;
  observaciones: string;
}

export default function DashboardUsuarioClient({
  initialTransportistas,
  initialTickets,
  usuarioNombre,
  usuarioRol,
}: DashboardUsuarioClientProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [tickets, setTickets] = useState(initialTickets);
  const [formData, setFormData] = useState<FormData>({
    transportistaId: '',
    origen: '',
    origenLat: null,
    origenLng: null,
    destino: '',
    destinoLat: null,
    destinoLng: null,
    fechaHora: '',
    motivo: '',
    observaciones: '',
  });
  const [errors, setErrors] = useState<Partial<FormData>>({});
  const [mapMode, setMapMode] = useState<'origen' | 'destino' | null>(null);

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name as keyof typeof errors]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const handleAddressSelect = (
    field: 'origen' | 'destino',
    address: string,
    lat: number,
    lng: number
  ) => {
    setFormData((prev) => ({
      ...prev,
      [field]: address,
      [`${field}Lat`]: lat,
      [`${field}Lng`]: lng,
    }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleAddressManualChange = (field: 'origen' | 'destino', value: string) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
      [`${field}Lat`]: null,
      [`${field}Lng`]: null,
    }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const validateForm = (): boolean => {
    const newErrors: Partial<FormData> = {};
    if (!formData.transportistaId)
      newErrors.transportistaId = 'Selecciona una empresa de transporte';
    if (!formData.origen.trim()) newErrors.origen = 'El origen es obligatorio';
    if (!formData.destino.trim()) newErrors.destino = 'El destino es obligatorio';
    if (!formData.fechaHora) newErrors.fechaHora = 'La fecha y hora son obligatorias';
    if (!formData.motivo.trim()) newErrors.motivo = 'El motivo es obligatorio';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
        credentials: 'include',
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Error al crear el ticket');
      }

      const nuevoTicket = await response.json();
      setTickets((prev) => [nuevoTicket, ...prev]);
      setIsModalOpen(false);
      setFormData({
        transportistaId: '',
        origen: '',
        origenLat: null,
        origenLng: null,
        destino: '',
        destinoLat: null,
        destinoLng: null,
        fechaHora: '',
        motivo: '',
        observaciones: '',
      });
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Error al crear el ticket');
    } finally {
      setIsSubmitting(false);
    }
  };

  const openMapPicker = (mode: 'origen' | 'destino') => {
    setMapMode(mode);
  };

  const handleMapSelect = (coords: { lat: number; lng: number; address: string }) => {
    if (mapMode) {
      handleAddressSelect(mapMode, coords.address, coords.lat, coords.lng);
    }
    setMapMode(null);
  };

  const formatFecha = (fecha: string | Date) => {
    return new Date(fecha).toLocaleString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatTrayecto = (origen: string, destino: string) => {
    return `${origen} → ${destino}`;
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      {usuarioRol === 'APROBADOR' || usuarioRol === 'ADMIN' ? (
        <DashboardNav usuarioNombre={usuarioNombre} usuarioRol={usuarioRol} />
      ) : (
        <header className="border-b bg-white shadow-sm">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex h-16 items-center justify-between">
              <div className="flex items-center gap-4">
                <h1 className="text-xl font-bold text-gray-900">TransportWeb</h1>
                <span className="text-sm text-gray-500">/ Dashboard Usuario</span>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-sm text-gray-600">
                  {usuarioNombre} <span className="text-gray-400">({usuarioRol})</span>
                </span>
                <a href="/dev-login" className="text-sm text-gray-500 hover:text-gray-700">
                  Cambiar usuario
                </a>
              </div>
            </div>
          </div>
        </header>
      )}

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-2xl font-bold text-gray-900">Mis Tickets</h2>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white transition-colors hover:bg-blue-700"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 4v16m8-8H4"
              />
            </svg>
            Requerir Transporte
          </button>
        </div>

        {/* Tickets Table */}
        <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
          {tickets.length === 0 ? (
            <div className="p-12 text-center">
              <svg
                className="mx-auto h-12 w-12 text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"
                />
              </svg>
              <h3 className="mt-2 text-sm font-medium text-gray-900">No tienes tickets</h3>
              <p className="mt-1 text-sm text-gray-500">
                Haz clic en "Requerir Transporte" para crear tu primer ticket.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                      N° Ticket
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                      Trayecto
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                      Fecha / Hora
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                      Empresa
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                      Estado
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 bg-white">
                  {tickets.map((ticket) => (
                    <tr key={ticket.id} className="hover:bg-gray-50">
                      <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-gray-900">
                        #{ticket.numero.toString().padStart(6, '0')}
                      </td>
                      <td className="max-w-xs truncate px-6 py-4 text-sm text-gray-600">
                        {formatTrayecto(ticket.origen, ticket.destino)}
                      </td>
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                        {formatFecha(ticket.fechaHora)}
                      </td>
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                        {ticket.transportista.nombre}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${estadoConfig[ticket.estado].className}`}
                        >
                          {estadoConfig[ticket.estado].label}
                        </span>
                        {ticket.estado === 'DENEGADO' && ticket.motivoRechazo && (
                          <p className="mt-1 max-w-xs text-xs text-red-600">
                            Motivo: {ticket.motivoRechazo}
                          </p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* Modal - Requerir Transporte */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
        >
          <div className="flex min-h-full items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-black/50 transition-opacity"
              aria-hidden="true"
              onClick={() => setIsModalOpen(false)}
            />
            <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-xl">
              <div className="flex items-center justify-between border-b p-4">
                <h3 id="modal-title" className="text-lg font-semibold text-gray-900">
                  Requerir Transporte
                </h3>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="text-gray-400 hover:text-gray-500"
                >
                  <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4 p-4">
                {/* Empresa de Transporte */}
                <div>
                  <label
                    htmlFor="transportistaId"
                    className="mb-1 block text-sm font-medium text-gray-700"
                  >
                    Empresa de Transporte <span className="text-red-500">*</span>
                  </label>
                  <select
                    id="transportistaId"
                    name="transportistaId"
                    value={formData.transportistaId}
                    onChange={handleChange}
                    className={`w-full rounded-lg border bg-white px-3 py-2 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 ${errors.transportistaId ? 'border-red-500' : 'border-gray-300'}`}
                  >
                    <option value="">Selecciona una empresa</option>
                    {initialTransportistas.map((t) => (
                      <option key={t.id} value={t.id} className="bg-white text-gray-900">
                        {t.nombre}
                      </option>
                    ))}
                  </select>
                  {errors.transportistaId && (
                    <p className="mt-1 text-sm text-red-600">{errors.transportistaId}</p>
                  )}
                </div>

                {/* Origen con autocompletado y mapa */}
                <AddressAutocomplete
                  label="Origen"
                  required
                  value={formData.origen}
                  onChange={(value) =>
                    handleChange({
                      target: { name: 'origen', value },
                    } as ChangeEvent<HTMLInputElement>)
                  }
                  onManualChange={(value) => handleAddressManualChange('origen', value)}
                  onSelect={(address, lat, lng) => handleAddressSelect('origen', address, lat, lng)}
                  placeholder="Escribe una dirección o usa el mapa"
                  error={errors.origen}
                />

                <div className="mt-2">
                  <button
                    type="button"
                    onClick={() => openMapPicker('origen')}
                    className="whitespace-nowrap rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-200"
                  >
                    🗺️ Seleccionar en mapa
                  </button>
                  {formData.origenLat && formData.origenLng && (
                    <p className="mt-1 text-xs text-gray-500">
                      Coordenadas: {Number(formData.origenLat).toFixed(6)},{' '}
                      {Number(formData.origenLng).toFixed(6)}
                    </p>
                  )}
                </div>

                {/* Destino con autocompletado y mapa */}
                <AddressAutocomplete
                  label="Destino"
                  required
                  value={formData.destino}
                  onChange={(value) =>
                    handleChange({
                      target: { name: 'destino', value },
                    } as ChangeEvent<HTMLInputElement>)
                  }
                  onManualChange={(value) => handleAddressManualChange('destino', value)}
                  onSelect={(address, lat, lng) =>
                    handleAddressSelect('destino', address, lat, lng)
                  }
                  placeholder="Escribe una dirección o usa el mapa"
                  error={errors.destino}
                />

                <div className="mt-2">
                  <button
                    type="button"
                    onClick={() => openMapPicker('destino')}
                    className="whitespace-nowrap rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-200"
                  >
                    🗺️ Seleccionar en mapa
                  </button>
                  {formData.destinoLat && formData.destinoLng && (
                    <p className="mt-1 text-xs text-gray-500">
                      Coordenadas: {Number(formData.destinoLat).toFixed(6)},{' '}
                      {Number(formData.destinoLng).toFixed(6)}
                    </p>
                  )}
                </div>

                {/* Fecha/Hora con selector Día / Mes / Año y 24h */}
                <DateTimeInput
                  label="Fecha y Hora"
                  required
                  value={formData.fechaHora}
                  onChange={(val) => {
                    setFormData((prev) => ({ ...prev, fechaHora: val }));
                    if (errors.fechaHora) {
                      setErrors((prev) => ({ ...prev, fechaHora: undefined }));
                    }
                  }}
                  error={errors.fechaHora}
                />

                {/* Motivo */}
                <div>
                  <label htmlFor="motivo" className="mb-1 block text-sm font-medium text-gray-700">
                    Motivo <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="motivo"
                    name="motivo"
                    value={formData.motivo}
                    onChange={handleChange}
                    rows={3}
                    placeholder="Describe el motivo del traslado"
                    className={`w-full rounded-lg border bg-white px-3 py-2 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 ${errors.motivo ? 'border-red-500' : 'border-gray-300'}`}
                  />
                  {errors.motivo && <p className="mt-1 text-sm text-red-600">{errors.motivo}</p>}
                </div>

                {/* Observaciones (opcional) */}
                <div>
                  <label
                    htmlFor="observaciones"
                    className="mb-1 block text-sm font-medium text-gray-700"
                  >
                    Observaciones (opcional)
                  </label>
                  <textarea
                    id="observaciones"
                    name="observaciones"
                    value={formData.observaciones}
                    onChange={handleChange}
                    rows={2}
                    placeholder="Información adicional..."
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Botones */}
                <div className="flex justify-end gap-3 border-t pt-4">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="rounded-lg bg-gray-100 px-4 py-2 font-medium text-gray-700 transition-colors hover:bg-gray-200"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white transition-colors hover:bg-blue-700 disabled:bg-blue-400"
                  >
                    {isSubmitting ? 'Creando...' : 'Crear Ticket'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Map Picker Modal */}
      {mapMode && (
        <MapPicker
          onSelect={handleMapSelect}
          onClose={() => setMapMode(null)}
          title={mapMode === 'origen' ? 'Seleccionar Origen' : 'Seleccionar Destino'}
        />
      )}
    </div>
  );
}
