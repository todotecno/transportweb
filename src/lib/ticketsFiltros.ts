import type { Prisma } from '@prisma/client';
import { APP_TIMEZONE } from '@/lib/fechas';

/**
 * Filtros de la lista de tickets del admin. El select y la validación de
 * filtros los comparte la página `/dashboard/admin/tickets`; la exportación
 * a Excel (`GET /api/tickets/export`) reutiliza el `SELECT_LISTADO` para que
 * el archivo tenga las mismas columnas que la tabla, pero exporta todos los
 * tickets sin aplicar filtros.
 */

export const ESTADOS_VALIDOS = ['PENDIENTE', 'ACEPTADO', 'DENEGADO'] as const;
export type EstadoValido = (typeof ESTADOS_VALIDOS)[number];

/**
 * Select de la lista "Ver todos los tickets": los campos que muestra la
 * tabla y su exportación a Excel.
 */
export const SELECT_LISTADO = {
  id: true,
  numero: true,
  origen: true,
  origenLat: true,
  origenLng: true,
  destino: true,
  destinoLat: true,
  destinoLng: true,
  fechaHora: true,
  estado: true,
  motivoRechazo: true,
  createdAt: true,
  creador: { select: { nombre: true, email: true } },
  transportista: { select: { nombre: true } },
  aprobador: { select: { nombre: true } },
} as const;

export type TicketListaRow = Prisma.TicketGetPayload<{ select: typeof SELECT_LISTADO }>;

const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;

function parsearParametro(sp: Record<string, string | string[] | undefined>, key: string): string | undefined {
  const v = sp[key];
  return typeof v === 'string' && v.trim() !== '' ? v : undefined;
}

export interface FiltrosValidados {
  estado: EstadoValido | undefined;
  usuarioId: string | undefined;
  /** Rango de fechas YYYY-MM-DD (se aplica sobre `fechaHora`) */
  desde: string | undefined;
  hasta: string | undefined;
  pagina: number;
}

/**
 * Valida los searchParams contra los filtros soportados. Los valores
 * desconocidos/inválidos se descartan en lugar de romper la consulta.
 * El rango de fecha se aplica sobre `fechaHora` (la fecha del ticket).
 */
export function validarFiltros(sp: Record<string, string | string[] | undefined>): FiltrosValidados {
  const estadoRaw = parsearParametro(sp, 'estado');
  const estado = ESTADOS_VALIDOS.includes(estadoRaw as EstadoValido)
    ? (estadoRaw as EstadoValido)
    : undefined;

  const usuarioId = parsearParametro(sp, 'usuario');

  // Las fechas se conservan como string YYYY-MM-DD validado: al ser la fuente
  // de verdad de la URL, los inputs del formulario las reusan sin pérdida.
  const desde = parsearParametro(sp, 'desde');
  const hasta = parsearParametro(sp, 'hasta');

  const pageRaw = parsearParametro(sp, 'page');
  const paginaNumerica = pageRaw ? parseInt(pageRaw, 10) : 1;
  const pagina = Number.isInteger(paginaNumerica) && paginaNumerica >= 1 ? paginaNumerica : 1;

  return {
    estado,
    usuarioId,
    desde: desde && RE_FECHA.test(desde) ? desde : undefined,
    hasta: hasta && RE_FECHA.test(hasta) ? hasta : undefined,
    pagina,
  };
}

/** Construye el where de Prisma a partir de los filtros validados */
export function whereDe(filtros: FiltrosValidados): Prisma.TicketWhereInput {
  const where: Prisma.TicketWhereInput = {};
  if (filtros.estado) where.estado = filtros.estado;
  if (filtros.usuarioId) where.creador = { id: filtros.usuarioId };
  if (filtros.desde || filtros.hasta) {
    where.fechaHora = {};
    // Hora local: el rango cubre de medianoche hasta fin de día
    // Usar APP_TIMEZONE para consistencia con el resumen mensual
    if (filtros.desde) {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: APP_TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(new Date(`${filtros.desde}T00:00:00`));
      const year = parseInt(parts.find((p) => p.type === 'year')!.value, 10);
      const month = parseInt(parts.find((p) => p.type === 'month')!.value, 10);
      const day = parseInt(parts.find((p) => p.type === 'day')!.value, 10);
      where.fechaHora.gte = new Date(Date.UTC(year, month - 1, day));
    }
    if (filtros.hasta) {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: APP_TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(new Date(`${filtros.hasta}T23:59:59.999`));
      const year = parseInt(parts.find((p) => p.type === 'year')!.value, 10);
      const month = parseInt(parts.find((p) => p.type === 'month')!.value, 10);
      const day = parseInt(parts.find((p) => p.type === 'day')!.value, 10);
      where.fechaHora.lte = new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999));
    }
  }
  return where;
}
