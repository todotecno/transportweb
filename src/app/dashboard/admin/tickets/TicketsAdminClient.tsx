'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  estadoConfig,
  formatFecha,
  formatTrayecto,
  formatoNumero,
} from '../../aprobador/DashboardAprobadorClient';

export interface TicketLista {
  id: number;
  numero: number;
  origen: string;
  origenLat: number | null;
  origenLng: number | null;
  destino: string;
  destinoLat: number | null;
  destinoLng: number | null;
  fechaHora: string | Date;
  estado: 'PENDIENTE' | 'ACEPTADO' | 'DENEGADO';
  motivoRechazo: string | null;
  createdAt: string | Date;
  creador: { nombre: string; email: string };
  transportista: { nombre: string };
  aprobador: { nombre: string } | null;
}

export interface UsuarioFiltro {
  id: string;
  nombre: string;
  email: string;
}

export interface FiltrosTickets {
  estado: string;
  usuario: string;
  desde: string; // YYYY-MM-DD o ''
  hasta: string; // YYYY-MM-DD o ''
}

interface TicketsAdminClientProps {
  tickets: TicketLista[];
  total: number;
  totalPaginas: number;
  paginaActual: number;
  pageSize: number;
  usuarios: UsuarioFiltro[];
  filtros: FiltrosTickets;
}

/** Query string de los filtros activos (misma forma que la URL de la página) */
function construirQuery(filtros: FiltrosTickets, page?: number): string {
  const q = new URLSearchParams();
  if (filtros.estado) q.set('estado', filtros.estado);
  if (filtros.usuario) q.set('usuario', filtros.usuario);
  if (filtros.desde) q.set('desde', filtros.desde);
  if (filtros.hasta) q.set('hasta', filtros.hasta);
  if (page !== undefined && page > 1) q.set('page', String(page));
  return q.toString();
}

function construirUrl(filtros: FiltrosTickets, page?: number) {
  const qs = construirQuery(filtros, page);
  return qs ? `/dashboard/admin/tickets?${qs}` : '/dashboard/admin/tickets';
}

/** Mes actual en formato YYYY-MM, para pre-seleccionar el selector del export */
function mesActualLocal(): string {
  const a = new Date();
  return `${a.getFullYear()}-${String(a.getMonth() + 1).padStart(2, '0')}`;
}

/** Etiqueta legible de un mes YYYY-MM ("diciembre de 2026"), para el mensaje de éxito */
function mesEtiqueta(mes: string): string {
  const [anio, m] = mes.split('-');
  return new Date(`${anio}-${m}-01`).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
}

export default function TicketsAdminClient({
  tickets,
  total,
  totalPaginas,
  paginaActual,
  pageSize,
  usuarios,
  filtros,
}: TicketsAdminClientProps) {
  const router = useRouter();
  // La URL es la fuente de verdad de los filtros. Al cambiar los filtros, la
  // página de servidor pasa una `key` distinta (ver AdminTicketsPage) y este
  // componente se remonta, reiniciando el formulario con los filtros activos.
  const [form, setForm] = useState<FiltrosTickets>(filtros);
  const [exportandoExcel, setExportandoExcel] = useState(false);
  const [exitoExport, setExitoExport] = useState<string | null>(null);
  const [errorExport, setErrorExport] = useState<string | null>(null);
  // Desplegable de exportación: "todos los tickets" o un mes elegido (por
  // fecha del viaje), pre-seleccionado en el mes actual.
  const [menuExportAbierto, setMenuExportAbierto] = useState(false);
  const [mesExport, setMesExport] = useState(mesActualLocal);

  useEffect(() => {
    if (exitoExport) {
      const t = setTimeout(() => setExitoExport(null), 5000);
      return () => clearTimeout(t);
    }
  }, [exitoExport]);

  useEffect(() => {
    if (errorExport) {
      const t = setTimeout(() => setErrorExport(null), 5000);
      return () => clearTimeout(t);
    }
  }, [errorExport]);

  // Descarga el .xlsx con el alcance elegido:
  // - sin mes: TODOS los tickets (sin filtros ni paginación);
  // - con mes: solo los tickets cuyo viaje (fechaHora) cae en ese mes.
  // El total exportado lo avisa el servidor vía X-Export-Total.
  const exportarExcel = async (mes?: string) => {
    setExportandoExcel(true);
    setExitoExport(null);
    try {
      const qs = mes ? `?mes=${encodeURIComponent(mes)}` : '';
      const res = await fetch(`/api/tickets/export${qs}`, { credentials: 'include' });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        if (res.status === 401 || res.status === 503) {
          setErrorExport('Sesión no válida o base de datos no disponible. Verifica tu conexión y reintenta.');
          return;
        }
        throw new Error(data?.message || `No se pudo exportar el Excel (HTTP ${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement('a');
      enlace.href = url;
      const disposition = res.headers.get('Content-Disposition') ?? '';
      const coincidencia = disposition.match(/filename="?([^";]+)"?/);
      enlace.download = coincidencia?.[1] ?? 'tickets.xlsx';
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      URL.revokeObjectURL(url);
      const totalExportados = res.headers.get('X-Export-Total');
      setExitoExport(
        mes
          ? `Excel descargado: tickets de ${mesEtiqueta(mes)} (por fecha del viaje)${totalExportados ? ` (${totalExportados})` : ''}.`
          : `Excel descargado: todos los tickets${totalExportados ? ` (${totalExportados})` : ''}.`
      );
    } catch (e) {
      setErrorExport(e instanceof Error ? e.message : 'Error al exportar el Excel');
    } finally {
      setExportandoExcel(false);
      if (errorExport) {
        setTimeout(() => setErrorExport(null), 5000);
      }
    }
  };

  const hayFiltros = filtros.estado || filtros.usuario || filtros.desde || filtros.hasta;
  const inicio = total === 0 ? 0 : (paginaActual - 1) * pageSize + 1;
  const fin = Math.min(paginaActual * pageSize, total);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const qs = construirQuery(form);
    router.push(qs ? `/dashboard/admin/tickets?${qs}` : '/dashboard/admin/tickets');
  };

  const opcionesUsuario = useMemo(
    () =>
      usuarios.map((u) => ({
        value: u.id,
        label: `${u.nombre} (${u.email})`,
      })),
    [usuarios],
  );

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="mb-6">
        <div className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-2 shadow-sm">
          <div className="flex items-center gap-3">
            <Link href="/dashboard/admin" className="text-sm font-medium text-blue-600 hover:text-blue-800">
              ← Panel de administración
            </Link>
            <span className="text-base font-semibold text-gray-900">Todos los tickets</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-600">{total} tickets{hayFiltros ? ' (filtrados)' : ''}</span>
            <Link href="/dev-login" className="text-sm text-gray-500 hover:text-gray-700">
              Cambiar usuario
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Filtros */}
        <form
          onSubmit={handleSubmit}
          className="mb-6 grid grid-cols-1 gap-3 rounded-xl border bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5"
        >
          <div>
            <label htmlFor="filtro-estado" className="mb-1 block text-xs font-medium uppercase tracking-wide text-gray-500">
              Estado
            </label>
            <select
              id="filtro-estado"
              value={form.estado}
              onChange={(e) => setForm((p) => ({ ...p, estado: e.target.value }))}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Todos</option>
              <option value="PENDIENTE">Pendiente</option>
              <option value="ACEPTADO">Aceptado</option>
              <option value="DENEGADO">Denegado</option>
            </select>
          </div>
          <div>
            <label htmlFor="filtro-usuario" className="mb-1 block text-xs font-medium uppercase tracking-wide text-gray-500">
              Usuario
            </label>
            <select
              id="filtro-usuario"
              value={form.usuario}
              onChange={(e) => setForm((p) => ({ ...p, usuario: e.target.value }))}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Todos</option>
              {opcionesUsuario.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="filtro-desde" className="mb-1 block text-xs font-medium uppercase tracking-wide text-gray-500">
              Fecha desde
            </label>
            <input
              id="filtro-desde"
              type="date"
              value={form.desde}
              onChange={(e) => setForm((p) => ({ ...p, desde: e.target.value }))}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label htmlFor="filtro-hasta" className="mb-1 block text-xs font-medium uppercase tracking-wide text-gray-500">
              Fecha hasta
            </label>
            <input
              id="filtro-hasta"
              type="date"
              value={form.hasta}
              onChange={(e) => setForm((p) => ({ ...p, hasta: e.target.value }))}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              Filtrar
            </button>
            {hayFiltros && (
              <Link
                href="/dashboard/admin/tickets"
                className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200"
              >
                Limpiar
              </Link>
            )}
          </div>
        </form>

        {/* Exportar en Excel: todos los tickets, o un mes elegido (por fecha del viaje) */}
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            {errorExport && <p className="text-sm text-red-700">{errorExport}</p>}
            {exitoExport && <p className="text-sm text-green-700">{exitoExport}</p>}
          </div>
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuExportAbierto((p) => !p)}
              disabled={exportandoExcel}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V4" />
              </svg>
              {exportandoExcel ? 'Exportando...' : 'Exportar en Excel'}
              <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {menuExportAbierto && !exportandoExcel && (
              <>
                {/* Cerrar al hacer clic afuera */}
                <div className="fixed inset-0 z-10" onClick={() => setMenuExportAbierto(false)} />
                <div className="absolute right-0 z-20 mt-2 w-72 rounded-xl border border-gray-200 bg-white p-4 shadow-lg">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Alcance del export</p>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuExportAbierto(false);
                      void exportarExcel();
                    }}
                    className="mt-2 w-full rounded-lg bg-gray-100 px-3 py-2 text-left text-sm font-medium text-gray-800 hover:bg-gray-200"
                  >
                    Todos los tickets (todo el historial)
                  </button>

                  <div className="mt-4">
                    <label htmlFor="export-mes" className="block text-xs font-medium uppercase tracking-wide text-gray-500">
                      Mes de los tickets (por fecha del viaje)
                    </label>
                    <input
                      id="export-mes"
                      type="month"
                      value={mesExport}
                      onChange={(e) => setMesExport(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="button"
                      disabled={!mesExport}
                      onClick={() => {
                        setMenuExportAbierto(false);
                        void exportarExcel(mesExport);
                      }}
                      className="mt-2 w-full rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Exportar ese mes
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Tabla paginada */}
        <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
          {tickets.length === 0 ? (
            <div className="p-12 text-center">
              <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <h3 className="mt-2 text-sm font-medium text-gray-900">No hay tickets</h3>
              <p className="mt-1 text-sm text-gray-500">
                {hayFiltros ? 'No hay tickets que coincidan con los filtros seleccionados.' : 'Aún no se crearon tickets.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">N° Ticket</th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Usuario</th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Trayecto</th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Creado</th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Fecha / Hora</th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Empresa</th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Aprobador</th>
                    <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 bg-white">
                  {tickets.map((t) => {
                    return (
                      <tr key={t.id} className="hover:bg-gray-50">
                        <td className="whitespace-nowrap px-6 py-4 text-sm">
                          <Link
                            href={`/tickets/${t.numero}`}
                            className="font-medium text-blue-600 hover:text-blue-800 hover:underline"
                          >
                            #{formatoNumero(t.numero)}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">{t.creador.nombre}</td>
                        <td className="max-w-xs truncate px-6 py-4 text-sm text-gray-600">
                          {formatTrayecto(t.origen, t.destino)}
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600" title="Fecha de creación del ticket">
                          {formatFecha(t.createdAt)}
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600" title="Fecha del viaje">
                          {formatFecha(t.fechaHora)}
                        </td>
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">{t.transportista.nombre}</td>
                        <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">{t.aprobador?.nombre ?? '—'}</td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${estadoConfig[t.estado].className}`}>
                            {estadoConfig[t.estado].label}
                          </span>
                          {t.estado === 'DENEGADO' && t.motivoRechazo && (
                            <p className="mt-1 max-w-xs text-xs text-red-600">Motivo: {t.motivoRechazo}</p>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Paginación */}
          {total > 0 && (
            <div className="flex items-center justify-between border-t border-gray-200 px-4 py-3">
              <p className="text-sm text-gray-600">
                Mostrando {inicio}–{fin} de {total} tickets
              </p>
              <div className="flex items-center gap-2">
                {paginaActual > 1 ? (
                  <Link
                    href={construirUrl(filtros, paginaActual - 1)}
                    className="rounded-lg bg-gray-100 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-200"
                  >
                    ← Anterior
                  </Link>
                ) : (
                  <span className="rounded-lg bg-gray-50 px-3 py-1.5 text-sm font-medium text-gray-300">← Anterior</span>
                )}
                <span className="text-sm text-gray-600">
                  Página {paginaActual} de {totalPaginas}
                </span>
                {paginaActual < totalPaginas ? (
                  <Link
                    href={construirUrl(filtros, paginaActual + 1)}
                    className="rounded-lg bg-gray-100 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-200"
                  >
                    Siguiente →
                  </Link>
                ) : (
                  <span className="rounded-lg bg-gray-50 px-3 py-1.5 text-sm font-medium text-gray-300">Siguiente →</span>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
