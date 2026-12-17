import { getSesionActual } from '@/lib/auth';
import { getTransportistasAdmin, getRangoMesActual, getTicketsMesActual } from '@/lib/dashboard';
import { esErrorDBNoDisponible, prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import DashboardManagementClient from './DashboardManagementClient';

export default async function DashboardManagementPage() {
  let sesion: Awaited<ReturnType<typeof getSesionActual>>;

  try {
    sesion = await getSesionActual();
  } catch (error) {
    if (esErrorDBNoDisponible(error)) {
      redirect('/dev-login?error=db');
    }
    throw error;
  }

  if (!sesion) {
    redirect('/dev-login');
  }

  // El panel de management es exclusivo de ADMINISTRACION
  if (sesion.rol !== 'ADMINISTRACION') {
    redirect(
      sesion.rol === 'ADMIN'
        ? '/dashboard/admin'
        : sesion.rol === 'APROBADOR'
        ? '/dashboard/aprobador'
        : '/dashboard/usuario',
    );
  }

  let transportistasGestion: Awaited<ReturnType<typeof getTransportistasAdmin>> = [];
  let ticketsMes: Awaited<ReturnType<typeof getTicketsMesActual>> = [];
  let etiquetaMes = '';

  try {
    const [transportistas, tickets, rango] = await Promise.all([
      getTransportistasAdmin(),
      getTicketsMesActual(),
      Promise.resolve(getRangoMesActual()),
    ]);
    transportistasGestion = transportistas;
    ticketsMes = tickets;
    etiquetaMes = rango.etiquetaMes;
  } catch (error) {
    if (esErrorDBNoDisponible(error)) {
      redirect('/dev-login?error=db');
    }
    throw error;
  }

  return (
    <DashboardManagementClient
      initialTransportistas={transportistasGestion}
      initialTicketsMes={ticketsMes}
      etiquetaMes={etiquetaMes}
      usuarioNombre={sesion.nombre}
      usuarioRol={sesion.rol}
    />
  );
}