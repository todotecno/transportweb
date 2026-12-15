import { getSesionActual } from '@/lib/auth';
import { esErrorDBNoDisponible, prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import DashboardUsuarioClient from './DashboardUsuarioClient';

async function getTransportistas() {
  return prisma.transportista.findMany({
    select: { id: true, nombre: true },
    orderBy: { nombre: 'asc' },
  });
}

async function getTicketsUsuario(creadorId: string) {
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

export default async function DashboardUsuarioPage() {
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

  // NORMAL, APROBADOR y ADMIN pueden acceder (el dashboard admin incluye funciones de usuario)
  if (sesion.rol !== 'NORMAL' && sesion.rol !== 'APROBADOR' && sesion.rol !== 'ADMIN') {
    redirect('/dev-login');
  }

  let transportistas: { id: string; nombre: string }[] = [];
  let tickets: Awaited<ReturnType<typeof getTicketsUsuario>> = [];

  try {
    [transportistas, tickets] = await Promise.all([
      getTransportistas(),
      getTicketsUsuario(sesion.id),
    ]);
  } catch (error) {
    // DB no disponible: redirigir al login con aviso
    if (esErrorDBNoDisponible(error)) {
      redirect('/dev-login?error=db');
    }
    throw error;
  }

  return (
    <DashboardUsuarioClient
      initialTransportistas={transportistas}
      initialTickets={tickets}
      usuarioNombre={sesion.nombre}
      usuarioRol={sesion.rol}
    />
  );
}