'use client';

import { useState, useEffect } from 'react';
import DashboardNav from '@/components/DashboardNav';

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
  usuarioNombre: string;
  usuarioRol: 'APROBADOR' | 'ADMIN';
}

const formatFecha = (fecha: string | Date) => {
  return new Date(fecha).toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

/** Clases del badge de estado según el estado del ticket */
const claseBadgeEstado = (estado: TicketRevisar['estado']) => {
  switch (estado) {
    case 'ACEPTADO':
      return 'bg-green-100 text-green-800';
    case 'DENEGADO':
      return 'bg-red-100 text-red-800';
    default:
      return 'bg-amber-100 text-amber-800';
  }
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
  usuarioNombre,
  usuarioRol,
}: DashboardAprobadorClientProps) {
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
  ): Promise<{ ok: boolean; mailOk?: boolean }> => {
    setExito(null);
    setEnviando(true);
    try {
      const response = await fetch(`/api/tickets/${ticket.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'include',
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        // 409 = ticket ya resuelto por otro aprobador: lo retiramos de la lista
        if (response.status === 409) {
          setTicketsPendientes((prev) => prev.filter((t) => t.id !== ticket.id));
        }
        throw new Error(
          data?.message ||
            `Error al resolver el ticket #${formatoNumero(ticket.numero)} (HTTP ${response.status})`
        );
      }

      // El ticket ya no está pendiente: se retira de la lista
      setTicketsPendientes((prev) => prev.filter((t) => t.id !== ticket.id));
      return { ok: true, mailOk: data?.mailOk };
    } catch (error) {
      // El fallo se comunica al llamador (que evita el mensaje de éxito y
      // conserva los modales abiertos) y se alerta al usuario
      alert(error instanceof Error ? error.message : 'Error al resolver el ticket');
      return { ok: false };
    } finally {
      setEnviando(false);
    }
  };

  const aceptar = async (ticket: TicketRevisar) => {
    const result = await resolverTicket(ticket, { estado: 'ACEPTADO' });
    if (result.ok) {
      let msg = `Ticket #${formatoNumero(ticket.numero)} aceptado. La resolución quedó registrada.`;
      if (result.mailOk === false) {
        msg += ' (Advertencia: no se pudo enviar la notificación por mail)';
      }
      setExito(msg);
    }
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

  const confirmarRechazo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rechazoTicket) return;

    if (!motivoRechazo.trim()) {
      setMotivoError('El motivo del rechazo es obligatorio');
      return;
    }

    const ticket = rechazoTicket;
    const result = await resolverTicket(ticket, {
      estado: 'DENEGADO',
      motivoRechazo: motivoRechazo.trim(),
    });
    if (result.ok) {
      cerrarRechazo();
      let msg = `Ticket #${formatoNumero(ticket.numero)} rechazado. El motivo quedó registrado en el ticket.`;
      if (result.mailOk === false) {
        msg += ' (Advertencia: no se pudo enviar la notificación por mail)';
      }
      setExito(msg);
    }
    // Si falló: el modal y el motivo escrito permanecen intactos para reintentar
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Navbar compartida */}
      <DashboardNav usuarioNombre={usuarioNombre} usuarioRol={usuarioRol} />

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {exito && (
          <div className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
            {exito}
          </div>
        )}

        {/* Pestaña Revisión */}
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
                    <span
                      className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${claseBadgeEstado(detalleTicket.estado)}`}
                    >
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
                  quedará registrado en el ticket y visible en su historial.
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
