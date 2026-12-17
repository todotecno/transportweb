import { getSesionActual } from '@/lib/auth';
import { esErrorDBNoDisponible, prisma } from '@/lib/prisma';
import { SELECT_LISTADO, TicketListaRow, validarFiltros, whereDe } from '@/lib/ticketsFiltros';
import { redirect } from 'next/navigation';
import TicketsAdminClient from './TicketsAdminClient';

/** Filas por página de la lista de tickets del admin */
const PAGE_SIZE = 10;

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
