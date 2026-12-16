import { getSesionActual } from '@/lib/auth';
import { getTicketsPendientesRevisar, getTransportistas, getTicketsUsuario } from '@/lib/dashboard';
import { esErrorDBNoDisponible } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import DashboardAprobadorClient from './DashboardAprobadorClient';

export default async function DashboardAprobadorPage() {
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

  // Solo APROBADOR y ADMIN usan este dashboard (el admin incluye las funciones de aprobador)
  if (sesion.rol !== 'APROBADOR' && sesion.rol !== 'ADMIN') {
    redirect('/dev-login');
  }

  let pendientes: Awaited<ReturnType<typeof getTicketsPendientesRevisar>> = [];
  let transportistas: Awaited<ReturnType<typeof getTransportistas>> = [];
  let ticketsPropios: Awaited<ReturnType<typeof getTicketsUsuario>> = [];

  try {
    [pendientes, transportistas, ticketsPropios] = await Promise.all([
      getTicketsPendientesRevisar(sesion.id, sesion.rol),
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
    <DashboardAprobadorClient
      initialPendientes={pendientes}
      initialTransportistas={transportistas}
      initialTicketsPropios={ticketsPropios}
      usuarioNombre={sesion.nombre}
      usuarioRol={sesion.rol}
    />
  );
}
