'use client';

import { useState, useEffect } from 'react';
import { Ticket } from '@prisma/client';
import DashboardUsuarioClient from '../usuario/DashboardUsuarioClient';

// Shape de los tickets pendientes a revisar (select del server component)
export interface TicketRevisar {
  id: number;
  numero: number;
  origen: string;
  origenLat: number | null;
  origenLng: number | null;
  destino: string;
  destinoLat: number | null;
  destinoLng: number | null;
  fechaHora: string | Date;
  motivo: string;
  observaciones: string | null;
  estado: 'PENDIENTE' | 'ACEPTADO' | 'DENEGADO';
  motivoRechazo: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
  creador: { nombre: string; email: string; grupoId: string | null };
  transportista: { nombre: string; mail: string };
  aprobador: { nombre: string; email: string } | null;
}

interface DashboardAprobadorClientProps {
  initialPendientes: TicketRevisar[];
  transportistas: { id: string; nombre: string }[];
  ticketsPropios: (Ticket & { transportista: { nombre: string }; numero: number })[];
  usuarioNombre: string;
  usuarioRol: 'APROBADOR' | 'ADMIN';
}

type Taba = 'revision' | 'transporte';

const formatFecha = (fecha: string | Date) => {
  return new Date(fecha).toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatTrayecto = (origen: string, destino: string) => `${origen} → ${destino}`;

const formatoNumero = (numero: number) => numero.toString().padStart(6, '0');

/** Fila de etiqueta + valor para el modal de detalle */
function Fila({ etiqueta, valor }: { etiqueta: string; valor: React.ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-2 border-b border-gray-100 py-2 last:border-0">
      <dt className="text-sm font-medium text-gray-500">{etiqueta}</dt>
      <dd className="col-span-2 break-words text-sm text-gray-900">{valor}</dd>
    </div>
  );
}

export default function DashboardAprobadorClient({
  initialPendientes,
  transportistas,
  ticketsPropios,
  usuarioNombre,
  usuarioRol,
}: DashboardAprobadorClientProps) {
  const [taba, setTaba] = useState<Taba>('revision');
  const [ticketsPendientes, setTicketsPendientes] = useState(initialPendientes);
  const [detalleTicket, setDetalleTicket] = useState<TicketRevisar | null>(null);
  const [rechazoTicket, setRechazoTicket] = useState<TicketRevisar | null>(null);
  const [motivoRechazo, setMotivoRechazo] = useState('');
  const [motivoError, setMotivoError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [exito, setExito] = useState<string | null>(null);

  // Auto-ocultar el banner de éxito
  useEffect(() => {
    if (!exito) return;
    const timer = setTimeout(() => setExito(null), 5000);
    return () => clearTimeout(timer);
  }, [exito]);

  const resolverTicket = async (
    ticket: TicketRevisar,
    payload: { estado: 'ACEPTADO' | 'DENEGADO'; motivoRechazo?: string }
  ) => {
    setExito(null);
    setEnviando(true);
    try {
      const response = await fetch(`/api/tickets/${ticket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'include',
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(
          error.message || `Error al resolver el ticket #${formatoNumero(ticket.numero)}`
        );
      }

      // El ticket ya no está pendiente: se retira de la lista
      setTicketsPendientes((prev) => prev.filter((t) => t.id !== ticket.id));
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Error al resolver el ticket');
    } finally {
      setEnviando(false);
    }
  };

  const aceptar = (ticket: TicketRevisar) => {
    resolverTicket(ticket, { estado: 'ACEPTADO' }).then(() => {
      setExito(
        `Ticket #${formatoNumero(ticket.numero)} aceptado. Se envió el mail a ${ticket.transportista.nombre}.`
      );
    });
  };

  const abrirRechazo = (ticket: TicketRevisar) => {
    setRechazoTicket(ticket);
    setMotivoRechazo('');
    setMotivoError(null);
  };

  const cerrarRechazo = () => {
    setRechazoTicket(null);
    setMotivoRechazo('');
    setMotivoError(null);
  };

  const confirmarRechazo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rechazoTicket) return;

    if (!motivoRechazo.trim()) {
      setMotivoError('El motivo del rechazo es obligatorio');
      return;
    }

    const ticket = rechazoTicket;
    resolverTicket(ticket, {
      estado: 'DENEGADO',
      motivoRechazo: motivoRechazo.trim(),
    }).then(() => {
      cerrarRechazo();
      setExito(`Ticket #${formatoNumero(ticket.numero)} rechazado.`);
    });
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="border-b bg-white shadow-sm">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <div className="flex items-center gap-4">
              <h1 className="text-xl font-bold text-gray-900">TransportWeb</h1>
              <span className="text-sm text-gray-500">/ Dashboard Aprobador</span>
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

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {exito && (
          <div className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
            {exito}
          </div>
        )}

        {/* Pestañas */}
        <div className="mb-6 flex border-b border-gray-200">
          <button
            type="button"
            onClick={() => setTaba('revision')}
            className={`-mb-px border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
              taba === 'revision'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
            }`}
          >
            Revisión
            {ticketsPendientes.length > 0 && (
              <span className="ml-2 inline-flex items-center justify-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                {ticketsPendientes.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTaba('transporte')}
            className={`-mb-px border-b-2 px-4 py-3 text-sm font-medium transition-colors ${
              taba === 'transporte'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
            }`}
          >
            Mi transporte
          </button>
        </div>

        {/* Pestaña Revisión */}
        {taba === 'revision' && (
          <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
            {ticketsPendientes.length === 0 ? (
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
                    d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                <h3 className="mt-2 text-sm font-medium text-gray-900">
                  No hay tickets pendientes de revisión
                </h3>
                <p className="mt-1 text-sm text-gray-500">
                  Los tickets pendientes de los usuarios de tus grupos aparecerán acá.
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
                        Usuario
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
                      <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 bg-white">
                    {ticketsPendientes.map((ticket) => (
                      <tr key={ticket.id} className="hover:bg-gray-50">
                        <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-gray-900">
                          #{formatoNumero(ticket.numero)}
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                          {ticket.creador.nombre}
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
                        <td className="whitespace-nowrap px-6 py-4 text-sm">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setDetalleTicket(ticket)}
                              className="rounded-lg bg-gray-100 px-3 py-1.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-200"
                            >
                              Ver detalle
                            </button>
                            <button
                              type="button"
                              disabled={enviando}
                              onClick={() => aceptar(ticket)}
                              className="rounded-lg bg-green-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-green-700 disabled:opacity-50"
                            >
                              Aceptar
                            </button>
                            <button
                              type="button"
                              disabled={enviando}
                              onClick={() => abrirRechazo(ticket)}
                              className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
                            >
                              Rechazar
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Pestaña Mi transporte (componente del Checkpoint 3) */}
        {taba === 'transporte' && (
          <DashboardUsuarioClient
            embedded
            initialTransportistas={transportistas}
            initialTickets={ticketsPropios}
            usuarioNombre={usuarioNombre}
            usuarioRol={usuarioRol}
          />
        )}
      </main>

      {/* Modal - Detalle del ticket */}
      {detalleTicket && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="detalle-ticket-title"
        >
          <div className="flex min-h-full items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-black/50 transition-opacity"
              aria-hidden="true"
              onClick={() => setDetalleTicket(null)}
            />
            <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-xl">
              <div className="flex items-center justify-between border-b p-4">
                <h3 id="detalle-ticket-title" className="text-lg font-semibold text-gray-900">
                  Ticket #{formatoNumero(detalleTicket.numero)}
                </h3>
                <button
                  type="button"
                  onClick={() => setDetalleTicket(null)}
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

              <dl className="p-4">
                <Fila
                  etiqueta="Estado"
                  valor={
                    <span className="inline-flex rounded-full bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-800">
                      {detalleTicket.estado}
                    </span>
                  }
                />
                <Fila
                  etiqueta="Usuario"
                  valor={`${detalleTicket.creador.nombre} (${detalleTicket.creador.email})`}
                />
                <Fila
                  etiqueta="Empresa"
                  valor={`${detalleTicket.transportista.nombre} (${detalleTicket.transportista.mail})`}
                />
                <Fila
                  etiqueta="Origen"
                  valor={
                    <>
                      {detalleTicket.origen}
                      {detalleTicket.origenLat !== null && detalleTicket.origenLng !== null && (
                        <span className="block text-xs text-gray-500">
                          {Number(detalleTicket.origenLat).toFixed(6)},{' '}
                          {Number(detalleTicket.origenLng).toFixed(6)}
                        </span>
                      )}
                    </>
                  }
                />
                <Fila
                  etiqueta="Destino"
                  valor={
                    <>
                      {detalleTicket.destino}
                      {detalleTicket.destinoLat !== null && detalleTicket.destinoLng !== null && (
                        <span className="block text-xs text-gray-500">
                          {Number(detalleTicket.destinoLat).toFixed(6)},{' '}
                          {Number(detalleTicket.destinoLng).toFixed(6)}
                        </span>
                      )}
                    </>
                  }
                />
                <Fila etiqueta="Fecha / Hora" valor={formatFecha(detalleTicket.fechaHora)} />
                <Fila etiqueta="Motivo" valor={detalleTicket.motivo} />
                <Fila
                  etiqueta="Observaciones"
                  valor={detalleTicket.observaciones ?? <span className="text-gray-400">—</span>}
                />
                <Fila
                  etiqueta="Motivo de rechazo"
                  valor={
                    detalleTicket.motivoRechazo ? (
                      <span className="text-red-700">{detalleTicket.motivoRechazo}</span>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )
                  }
                />
                <Fila
                  etiqueta="Aprobador"
                  valor={
                    detalleTicket.aprobador
                      ? `${detalleTicket.aprobador.nombre} (${detalleTicket.aprobador.email})`
                      : 'Sin asignar'
                  }
                />
                <Fila etiqueta="Creado" valor={formatFecha(detalleTicket.createdAt)} />
                <Fila
                  etiqueta="Última actualización"
                  valor={formatFecha(detalleTicket.updatedAt)}
                />
              </dl>

              <div className="flex justify-end gap-3 border-t p-4">
                <button
                  type="button"
                  onClick={() => setDetalleTicket(null)}
                  className="rounded-lg bg-gray-100 px-4 py-2 font-medium text-gray-700 transition-colors hover:bg-gray-200"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  disabled={enviando}
                  onClick={() => {
                    const ticket = detalleTicket;
                    setDetalleTicket(null);
                    aceptar(ticket);
                  }}
                  className="rounded-lg bg-green-600 px-4 py-2 font-medium text-white transition-colors hover:bg-green-700 disabled:opacity-50"
                >
                  Aceptar
                </button>
                <button
                  type="button"
                  disabled={enviando}
                  onClick={() => {
                    const ticket = detalleTicket;
                    setDetalleTicket(null);
                    abrirRechazo(ticket);
                  }}
                  className="rounded-lg bg-red-600 px-4 py-2 font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
                >
                  Rechazar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal - Rechazo con motivo obligatorio */}
      {rechazoTicket && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rechazo-ticket-title"
        >
          <div className="flex min-h-full items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-black/50 transition-opacity"
              aria-hidden="true"
              onClick={cerrarRechazo}
            />
            <div className="relative w-full max-w-md rounded-xl bg-white shadow-xl">
              <div className="flex items-center justify-between border-b p-4">
                <h3 id="rechazo-ticket-title" className="text-lg font-semibold text-gray-900">
                  Rechazar ticket #{formatoNumero(rechazoTicket.numero)}
                </h3>
                <button
                  type="button"
                  onClick={cerrarRechazo}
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

              <form onSubmit={confirmarRechazo} className="space-y-4 p-4">
                <p className="text-sm text-gray-600">
                  El usuario {rechazoTicket.creador.nombre} no podrá usar este transporte. El motivo
                  se le notificará por mail.
                </p>

                <div>
                  <label
                    htmlFor="motivoRechazo"
                    className="mb-1 block text-sm font-medium text-gray-700"
                  >
                    Motivo del rechazo <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="motivoRechazo"
                    value={motivoRechazo}
                    onChange={(e) => {
                      setMotivoRechazo(e.target.value);
                      if (motivoError) setMotivoError(null);
                    }}
                    rows={3}
                    placeholder="Describe por qué se rechaza el ticket"
                    required
                    autoFocus
                    className={`w-full rounded-lg border bg-white px-3 py-2 text-gray-900 shadow-sm focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500 ${
                      motivoError ? 'border-red-500' : 'border-gray-300'
                    }`}
                  />
                  {motivoError && <p className="mt-1 text-sm text-red-600">{motivoError}</p>}
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={cerrarRechazo}
                    className="rounded-lg bg-gray-100 px-4 py-2 font-medium text-gray-700 transition-colors hover:bg-gray-200"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={enviando}
                    className="rounded-lg bg-red-600 px-4 py-2 font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
                  >
                    {enviando ? 'Rechazando...' : 'Rechazar'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
