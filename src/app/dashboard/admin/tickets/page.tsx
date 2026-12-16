import { getSesionActual } from '@/lib/auth';
import { esErrorDBNoDisponible, prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';
import { redirect } from 'next/navigation';
import TicketsAdminClient from './TicketsAdminClient';

/** Filas por página de la lista de tickets del admin */
const PAGE_SIZE = 10;

const ESTADOS_VALIDOS = ['PENDIENTE', 'ACEPTADO', 'DENEGADO'] as const;
type EstadoValido = (typeof ESTADOS_VALIDOS)[number];

/**
 * Select de la lista "Ver todos los tickets": los campos que muestra la
 * tabla. `distancia` es una columna calculada prevista a futuro (p. ej.
 * distanciaKm sobre el modelo Ticket); mientras no exista, la tabla la
 * muestra como placeholder.
 */
const SELECT_LISTADO = {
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

type TicketListaRow = Prisma.TicketGetPayload<{ select: typeof SELECT_LISTADO }>;

const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;

function parsearParametro(sp: Record<string, string | string[] | undefined>, key: string): string | undefined {
  const v = sp[key];
  return typeof v === 'string' && v.trim() !== '' ? v : undefined;
}

interface FiltrosValidados {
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
function validarFiltros(sp: Record<string, string | string[] | undefined>): FiltrosValidados {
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
function whereDe(filtros: FiltrosValidados): Prisma.TicketWhereInput {
  const where: Prisma.TicketWhereInput = {};
  if (filtros.estado) where.estado = filtros.estado;
  if (filtros.usuarioId) where.creador = { id: filtros.usuarioId };
  if (filtros.desde || filtros.hasta) {
    where.fechaHora = {};
    // Hora local: el rango cubre de medianoche hasta fin de día
    if (filtros.desde) where.fechaHora.gte = new Date(`${filtros.desde}T00:00:00`);
    if (filtros.hasta) where.fechaHora.lte = new Date(`${filtros.hasta}T23:59:59.999`);
  }
  return where;
}

async function getUsuariosParaFiltro() {
  return prisma.usuario.findMany({
    select: { id: true, nombre: true, email: true },
    orderBy: { nombre: 'asc' },
  });
}

export default async function AdminTicketsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let sesion: Awaited<ReturnType<typeof getSesionActual>>;

  try {
    sesion = await getSesionActual();
  } catch (error) {
    // DB no disponible: redirigir al login con aviso
    if (esErrorDBNoDisponible(error)) {
      redirect('/dev-login?error=db');
    }
    throw error;
  }

  if (!sesion) {
    redirect('/dev-login');
  }

  // Lista de tickets es exclusiva de ADMIN (defensa en profundidad: el proxy)
  if (sesion.rol !== 'ADMIN') {
    redirect(sesion.rol === 'APROBADOR' ? '/dashboard/aprobador' : '/dashboard/usuario');
  }

  const filtros = validarFiltros(await searchParams);
  const where = whereDe(filtros);

  let tickets: TicketListaRow[] = [];
  let total = 0;
  let usuarios: Awaited<ReturnType<typeof getUsuariosParaFiltro>> = [];

  try {
    [tickets, total, usuarios] = await Promise.all([
      prisma.ticket.findMany({
        where,
        select: SELECT_LISTADO,
        orderBy: { createdAt: 'desc' },
        skip: (filtros.pagina - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      prisma.ticket.count({ where }),
      getUsuariosParaFiltro(),
    ]);
  } catch (error) {
    // DB no disponible: redirigir al login con aviso
    if (esErrorDBNoDisponible(error)) {
      redirect('/dev-login?error=db');
    }
    throw error;
  }

  const totalPaginas = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const paginaFinal = Math.min(filtros.pagina, totalPaginas);

  // Si la página pedida superó al total (p. ej. tras borrar tickets o
  // filtrar), volver a la última conservando los filtros.
  if (paginaFinal !== filtros.pagina) {
    const q = new URLSearchParams();
    if (filtros.estado) q.set('estado', filtros.estado);
    if (filtros.usuarioId) q.set('usuario', filtros.usuarioId);
    if (filtros.desde) q.set('desde', filtros.desde);
    if (filtros.hasta) q.set('hasta', filtros.hasta);
    q.set('page', String(paginaFinal));
    redirect(`/dashboard/admin/tickets?${q.toString()}`);
  }

  // La `key` cambia cuando cambian los filtros activos (no la página): al
  // navegar por filtros, "Limpiar" o con atrás/adelante, el cliente se
  // remonta y su formulario se re-inicializa con los filtros de la URL.
  const keyFiltros = [
    filtros.estado ?? '',
    filtros.usuarioId ?? '',
    filtros.desde ?? '',
    filtros.hasta ?? '',
  ].join('|');

  return (
    <TicketsAdminClient
      key={keyFiltros}
      tickets={tickets}
      total={total}
      totalPaginas={totalPaginas}
      paginaActual={paginaFinal}
      pageSize={PAGE_SIZE}
      usuarios={usuarios}
      filtros={{
        estado: filtros.estado ?? '',
        usuario: filtros.usuarioId ?? '',
        desde: filtros.desde ?? '',
        hasta: filtros.hasta ?? '',
      }}
    />
  );
}
