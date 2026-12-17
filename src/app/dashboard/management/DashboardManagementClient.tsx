'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import TransportistasAdminClient, {
  TransportistaAdmin,
} from '../admin/transportistas/TransportistasAdminClient';

export interface TicketMes {
  id: number;
  numero: number;
  origen: string;
  destino: string;
  fechaHora: string | Date;
  estado: 'PENDIENTE' | 'ACEPTADO' | 'DENEGADO';
  createdAt: string | Date;
  creador: { nombre: string; email: string };
  transportista: { nombre: string };
  aprobador: { nombre: string } | null;
}

interface DashboardManagementClientProps {
  initialTransportistas: TransportistaAdmin[];
  initialTicketsMes: TicketMes[];
  etiquetaMes: string;
  usuarioNombre: string;
  usuarioRol: 'ADMINISTRACION';
}

const estadoConfig: Record<TicketMes['estado'], { label: string; className: string }> = {
  PENDIENTE: { label: 'Pendiente', className: 'bg-amber-100 text-amber-800' },
  ACEPTADO: { label: 'Aceptado', className: 'bg-green-100 text-green-800' },
  DENEGADO: { label: 'Denegado', className: 'bg-red-100 text-red-800' },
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

const formatoNumero = (numero: number) => numero.toString().padStart(6, '0');

const formatFechaHoraExcel = (fecha: string | Date) => {
  const d = new Date(fecha);
  const pad2 = (n: number) => n.toString().padStart(2, '0');
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

export default function DashboardManagementClient({
  initialTransportistas,
  initialTicketsMes,
  etiquetaMes,
  usuarioNombre,
  usuarioRol,
}: DashboardManagementClientProps) {
  const [transportistas, setTransportistas] = useState(initialTransportistas);
  const [ticketsMes, setTicketsMes] = useState(initialTicketsMes);
  const [exportando, setExportando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    if (aviso) {
      const t = setTimeout(() => setAviso(null), 5000);
      return () => clearTimeout(t);
    }
  }, [aviso]);

  const handleExportarExcel = async () => {
    setExportando(true);
    try {
      // Obtener el mes actual en formato YYYY-MM
      const ahora = new Date();
      const mesParam = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`;
      const res = await fetch(`/api/tickets/export?mes=${mesParam}`, {
        credentials: 'include',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        if (res.status === 401 || res.status === 503) {
          alert('Sesión no válida o base de datos no disponible. Verifica tu conexión y reintenta.');
          setExportando(false);
          return;
        }
        throw new Error(data?.message || `Error al exportar (HTTP ${res.status})`);
      }
      const blob = await res.blob();
      const total = res.headers.get('X-Export-Total') || '0';
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tickets-mes-${mesParam}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      setAviso(`Exportados ${total} tickets del mes ${etiquetaMes}.`);
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Error al exportar a Excel');
    } finally {
      setExportando(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="mb-6">
        <div className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-2 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="text-base font-semibold text-gray-900">Panel de Management</span>
            <Link
              href="/dashboard/admin"
              className="rounded-lg bg-purple-100 px-3 py-1 text-xs font-medium text-purple-700 hover:bg-purple-200"
            >
              Panel de Administración
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-600">
              {usuarioNombre} <span className="text-gray-400">({usuarioRol})</span>
            </span>
            <Link href="/dev-login" className="text-sm text-gray-500 hover:text-gray-700">
              Cambiar usuario
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {aviso && (
          <div className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
            {aviso}
          </div>
        )}

        {/* Sección 1: ABM de Transportistas */}
        <section className="mb-8">
          <h2 className="mb-4 text-2xl font-bold text-gray-900">Transportistas</h2>
          <TransportistasAdminClient transportistas={transportistas} />
        </section>

        {/* Sección 2: Tickets del mes actual + Exportar a Excel */}
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-2xl font-bold text-gray-900">
              Tickets del mes{etiquetaMes ? ` — ${etiquetaMes}` : ''}
            </h2>
            <button
              onClick={handleExportarExcel}
              disabled={exportando || ticketsMes.length === 0}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                />
              </svg>
              {exportando ? 'Exportando...' : 'Exportar a Excel'}
            </button>
          </div>
          <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
            {ticketsMes.length === 0 ? (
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
                <h3 className="mt-2 text-sm font-medium text-gray-900">No hay tickets este mes</h3>
                <p className="mt-1 text-sm text-gray-500">
                  Los tickets cuyo viaje cae en el mes actual aparecerán aquí.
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
                      <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                        Estado
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                        Aprobador
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                        Creado
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 bg-white">
                    {ticketsMes.map((t) => (
                      <tr key={t.id} className="hover:bg-gray-50">
                        <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-gray-900">
                          #{formatoNumero(t.numero)}
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                          {t.creador.nombre} ({t.creador.email})
                        </td>
                        <td className="max-w-xs truncate px-6 py-4 text-sm text-gray-600">
                          {t.origen} → {t.destino}
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                          {formatFecha(t.fechaHora)}
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                          {t.transportista.nombre}
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${estadoConfig[t.estado].className}`}>
                            {estadoConfig[t.estado].label}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                          {t.aprobador?.nombre ?? '—'}
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                          {formatFecha(t.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}