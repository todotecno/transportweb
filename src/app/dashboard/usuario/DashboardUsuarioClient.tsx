'use client';

import { useState, FormEvent, ChangeEvent } from 'react';
import { Ticket, Transportista } from '@prisma/client';
import MapPicker from './MapPicker';

interface DashboardUsuarioClientProps {
  initialTransportistas: Pick<Transportista, 'id' | 'nombre'>[];
  initialTickets: (Ticket & { transportista: { nombre: string } })[];
  usuarioNombre: string;
  usuarioRol: 'NORMAL' | 'APROBADOR';
}

type EstadoTicket = 'PENDIENTE' | 'ACEPTADO' | 'DENEGADO';

const estadoConfig: Record<EstadoTicket, { label: string; className: string }> = {
  PENDIENTE: { label: 'Pendiente', className: 'bg-amber-100 text-amber-800' },
  ACEPTADO: { label: 'Aceptado', className: 'bg-green-100 text-green-800' },
  DENEGADO: { label: 'Denegado', className: 'bg-red-100 text-red-800' },
};

export default function DashboardUsuarioClient({
  initialTransportistas,
  initialTickets,
  usuarioNombre,
  usuarioRol,
}: DashboardUsuarioClientProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [tickets, setTickets] = useState(initialTickets);
  const [formData, setFormData] = useState({
    transportistaId: '',
    origen: '',
    destino: '',
    fechaHora: '',
    motivo: '',
    observaciones: '',
  });
  const [errors, setErrors] = useState<Partial<typeof formData>>({});
  const [mapMode, setMapMode] = useState<'origen' | 'destino' | null>(null);

  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name as keyof typeof errors]) {
      setErrors(prev => ({ ...prev, [name]: undefined }));
    }
  };

  const validateForm = (): boolean => {
    const newErrors: Partial<typeof formData> = {};
    if (!formData.transportistaId) newErrors.transportistaId = 'Selecciona una empresa de transporte';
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
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Error al crear el ticket');
      }

      const nuevoTicket = await response.json();
      setTickets(prev => [nuevoTicket, ...prev]);
      setIsModalOpen(false);
      setFormData({
        transportistaId: '',
        origen: '',
        destino: '',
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
      setFormData(prev => ({ ...prev, [mapMode]: coords.address }));
      setErrors(prev => ({ ...prev, [mapMode]: undefined }));
    }
    setMapMode(null);
  };

  const formatFecha = (fecha: string | Date) => {
    return new Date(fecha).toLocaleString('es-ES', {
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
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <h1 className="text-xl font-bold text-gray-900">TransportWeb</h1>
              <span className="text-sm text-gray-500">/ Dashboard Usuario</span>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">
                {usuarioNombre} <span className="text-gray-400">({usuarioRol})</span>
              </span>
              <a
                href="/dev-login"
                className="text-sm text-gray-500 hover:text-gray-700"
              >
                Cambiar usuario
              </a>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-2xl font-bold text-gray-900">Mis Tickets</h2>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition-colors flex items-center gap-2"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Requerir Transporte
          </button>
        </div>

        {/* Tickets Table */}
        <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
          {tickets.length === 0 ? (
            <div className="p-12 text-center">
              <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
              <h3 className="mt-2 text-sm font-medium text-gray-900">No tienes tickets</h3>
              <p className="mt-1 text-sm text-gray-500">Haz clic en "Requerir Transporte" para crear tu primer ticket.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">N° Ticket</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Trayecto</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Fecha / Hora</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Empresa</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Estado</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {tickets.map(ticket => (
                    <tr key={ticket.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        #{ticket.id.toString().padStart(6, '0')}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600 max-w-xs truncate">
                        {formatTrayecto(ticket.origen, ticket.destino)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                        {formatFecha(ticket.fechaHora)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                        {ticket.transportista.nombre}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${estadoConfig[ticket.estado].className}`}>
                          {estadoConfig[ticket.estado].label}
                        </span>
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
        <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div className="flex min-h-full items-center justify-center p-4">
            <div className="fixed inset-0 bg-black/50 transition-opacity" aria-hidden="true" onClick={() => setIsModalOpen(false)} />
            <div className="relative bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between p-4 border-b">
                <h3 id="modal-title" className="text-lg font-semibold text-gray-900">Requerir Transporte</h3>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="text-gray-400 hover:text-gray-500"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-4 space-y-4">
                {/* Empresa de Transporte */}
                <div>
                  <label htmlFor="transportistaId" className="block text-sm font-medium text-gray-700 mb-1">
                    Empresa de Transporte <span className="text-red-500">*</span>
                  </label>
                  <select
                    id="transportistaId"
                    name="transportistaId"
                    value={formData.transportistaId}
                    onChange={handleChange}
                    className={`w-full px-3 py-2 border rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${errors.transportistaId ? 'border-red-500' : 'border-gray-300'}`}
                  >
                    <option value="">Selecciona una empresa</option>
                    {initialTransportistas.map(t => (
                      <option key={t.id} value={t.id}>{t.nombre}</option>
                    ))}
                  </select>
                  {errors.transportistaId && <p className="mt-1 text-sm text-red-600">{errors.transportistaId}</p>}
                </div>

                {/* Origen con mapa */}
                <div>
                  <label htmlFor="origen" className="block text-sm font-medium text-gray-700 mb-1">
                    Origen <span className="text-red-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      id="origen"
                      name="origen"
                      value={formData.origen}
                      onChange={handleChange}
                      placeholder="Escribe o selecciona en el mapa"
                      className={`flex-1 px-3 py-2 border rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${errors.origen ? 'border-red-500' : 'border-gray-300'}`}
                    />
                    <button
                      type="button"
                      onClick={() => openMapPicker('origen')}
                      className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-lg transition-colors whitespace-nowrap"
                    >
                      🗺️ Mapa
                    </button>
                  </div>
                  {errors.origen && <p className="mt-1 text-sm text-red-600">{errors.origen}</p>}
                </div>

                {/* Destino con mapa */}
                <div>
                  <label htmlFor="destino" className="block text-sm font-medium text-gray-700 mb-1">
                    Destino <span className="text-red-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      id="destino"
                      name="destino"
                      value={formData.destino}
                      onChange={handleChange}
                      placeholder="Escribe o selecciona en el mapa"
                      className={`flex-1 px-3 py-2 border rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${errors.destino ? 'border-red-500' : 'border-gray-300'}`}
                    />
                    <button
                      type="button"
                      onClick={() => openMapPicker('destino')}
                      className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-lg transition-colors whitespace-nowrap"
                    >
                      🗺️ Mapa
                    </button>
                  </div>
                  {errors.destino && <p className="mt-1 text-sm text-red-600">{errors.destino}</p>}
                </div>

                {/* Fecha/Hora */}
                <div>
                  <label htmlFor="fechaHora" className="block text-sm font-medium text-gray-700 mb-1">
                    Fecha y Hora <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    id="fechaHora"
                    name="fechaHora"
                    value={formData.fechaHora}
                    onChange={handleChange}
                    className={`w-full px-3 py-2 border rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${errors.fechaHora ? 'border-red-500' : 'border-gray-300'}`}
                  />
                  {errors.fechaHora && <p className="mt-1 text-sm text-red-600">{errors.fechaHora}</p>}
                </div>

                {/* Motivo */}
                <div>
                  <label htmlFor="motivo" className="block text-sm font-medium text-gray-700 mb-1">
                    Motivo <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="motivo"
                    name="motivo"
                    value={formData.motivo}
                    onChange={handleChange}
                    rows={3}
                    placeholder="Describe el motivo del traslado"
                    className={`w-full px-3 py-2 border rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${errors.motivo ? 'border-red-500' : 'border-gray-300'}`}
                  />
                  {errors.motivo && <p className="mt-1 text-sm text-red-600">{errors.motivo}</p>}
                </div>

                {/* Observaciones (opcional) */}
                <div>
                  <label htmlFor="observaciones" className="block text-sm font-medium text-gray-700 mb-1">
                    Observaciones (opcional)
                  </label>
                  <textarea
                    id="observaciones"
                    name="observaciones"
                    value={formData.observaciones}
                    onChange={handleChange}
                    rows={2}
                    placeholder="Información adicional..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                {/* Botones */}
                <div className="flex justify-end gap-3 pt-4 border-t">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-lg transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium rounded-lg transition-colors"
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