import { getSesionActual } from '@/lib/auth';
import { esErrorDBNoDisponible, prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import DashboardAprobadorClient from './DashboardAprobadorClient';

/**
 * Tickets PENDIENTE de los usuarios cuyo grupo tiene a este usuario (o a
 * su delegado) como aprobador: GrupoAprobador con aprobadorId = usuario o
 * delegadoId = usuario.
 */
async function getTicketsPendientesRevisar(usuarioId: string) {
  const accesos = await prisma.grupoAprobador.findMany({
    where: {
      OR: [{ aprobadorId: usuarioId }, { delegadoId: usuarioId }],
    },
    select: { grupoId: true },
  });

  const grupoIds = accesos.map((a) => a.grupoId);
  if (grupoIds.length === 0) return [];

  return prisma.ticket.findMany({
    where: {
      estado: 'PENDIENTE',
      creador: { grupoId: { in: grupoIds } },
    },
    select: {
      id: true,
      numero: true,
      origen: true,
      origenLat: true,
      origenLng: true,
      destino: true,
      destinoLat: true,
      destinoLng: true,
      fechaHora: true,
      motivo: true,
      observaciones: true,
      estado: true,
      motivoRechazo: true,
      createdAt: true,
      updatedAt: true,
      creador: { select: { nombre: true, email: true, grupoId: true } },
      transportista: { select: { nombre: true, mail: true } },
      aprobador: { select: { nombre: true, email: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export default async function DashboardAprobadorPage() {
  const sesion = await getSesionActual();

  if (!sesion) {
    redirect('/dev-login');
  }

  // Solo APROBADOR y ADMIN usan este dashboard (el admin incluye las funciones de aprobador)
  if (sesion.rol !== 'APROBADOR' && sesion.rol !== 'ADMIN') {
    redirect('/dev-login');
  }

  let pendientes: Awaited<ReturnType<typeof getTicketsPendientesRevisar>> = [];

  try {
    pendientes = await getTicketsPendientesRevisar(sesion.id);
  } catch (error) {
    // DB no disponible: redirigir al login con aviso
    if (esErrorDBNoDisponible(error)) {
      redirect('/dev-login?error=db');
    }
    throw error;
  }

  return (
    <DashboardAprobadorClient
      initialPendientes={pendientes}
      usuarioNombre={sesion.nombre}
      usuarioRol={sesion.rol}
    />
  );
}
