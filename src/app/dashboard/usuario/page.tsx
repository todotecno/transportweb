import { getSesionActual } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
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
    include: {
      transportista: { select: { nombre: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export default async function DashboardUsuarioPage() {
  const sesion = await getSesionActual();

  if (!sesion) {
    redirect('/dev-login');
  }

  // NORMAL, APROBADOR y ADMIN pueden acceder (el dashboard admin incluye funciones de usuario)
  if (sesion.rol !== 'NORMAL' && sesion.rol !== 'APROBADOR' && sesion.rol !== 'ADMIN') {
    redirect('/dev-login');
  }

  const [transportistas, tickets] = await Promise.all([
    getTransportistas(),
    getTicketsUsuario(sesion.id),
  ]);

  return (
    <DashboardUsuarioClient
      initialTransportistas={transportistas}
      initialTickets={tickets}
      usuarioNombre={sesion.nombre}
      usuarioRol={sesion.rol}
    />
  );
}