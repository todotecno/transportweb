import { getSesionActual } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import DashboardAprobadorClient from './DashboardAprobadorClient';

async function getTransportistas() {
  return prisma.transportista.findMany({
    select: { id: true, nombre: true },
    orderBy: { nombre: 'asc' },
  });
}

/** Tickets propios del aprobador (pestaña "Mi transporte", como el dashboard normal) */
async function getTicketsPropios(creadorId: string) {
  return prisma.ticket.findMany({
    where: { creadorId },
    select: {
      id: true,
      numero: true,
      creadorId: true,
      transportistaId: true,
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
      aprobadorId: true,
      createdAt: true,
      updatedAt: true,
      transportista: { select: { nombre: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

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

  const [transportistas, ticketsPropios, pendientes] = await Promise.all([
    getTransportistas(),
    getTicketsPropios(sesion.id),
    getTicketsPendientesRevisar(sesion.id),
  ]);

  return (
    <DashboardAprobadorClient
      initialPendientes={pendientes}
      transportistas={transportistas}
      ticketsPropios={ticketsPropios}
      usuarioNombre={sesion.nombre}
      usuarioRol={sesion.rol}
    />
  );
}
