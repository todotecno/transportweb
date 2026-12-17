import { getSesionActual } from '@/lib/auth';
import { dashboardPorRol } from '@/lib/rutas';
import {
  getGrupos,
  getRangoMesActual,
  getTicketsPendientesRevisar,
  getTransportistas,
  getTransportistasAdmin,
  getTicketsUsuario,
  getUsuariosAdmin,
  getUsuariosConFacultadAprobacion,
} from '@/lib/dashboard';
import { getRangoMesActual as getRangoMesActualFromFechas } from '@/lib/fechas';
import { esErrorDBNoDisponible, prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import DashboardAprobadorClient from '../aprobador/DashboardAprobadorClient';

/**
 * Resumen del mes actual: cantidad de tickets ACEPTADO cuya fecha de viaje (fechaHora)
 * se encuentra entre el primer y el último día del mes (ambos inclusive).
 * Coincide con el criterio de la exportación mensual.
 */
async function getResumenMes() {
  const { inicioMes, finMes, etiquetaMes } = getRangoMesActualFromFechas();

  const totalAceptadosMes = await prisma.ticket.count({
    where: {
      estado: 'ACEPTADO',
      fechaHora: { gte: inicioMes, lte: finMes },
    },
  });

  return { totalAceptadosMes, etiquetaMes };
}

export default async function DashboardAdminPage() {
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

  // El panel de administración es exclusivo de ADMIN; los demás roles vuelven
  // a su dashboard correspondiente (defensa en profundidad: el proxy también).
  if (sesion.rol !== 'ADMIN') {
    redirect(dashboardPorRol(sesion.rol));
  }

  let pendientes: Awaited<ReturnType<typeof getTicketsPendientesRevisar>> = [];
  let transportistas: Awaited<ReturnType<typeof getTransportistas>> = [];
  let ticketsPropios: Awaited<ReturnType<typeof getTicketsUsuario>> = [];
  let resumenMes: Awaited<ReturnType<typeof getResumenMes>> = {
    totalAceptadosMes: 0,
    etiquetaMes: '',
  };
  let usuarios: Awaited<ReturnType<typeof getUsuariosAdmin>> = [];
  let grupos: Awaited<ReturnType<typeof getGrupos>> = [];
  let transportistasGestion: Awaited<ReturnType<typeof getTransportistasAdmin>> = [];
  let usuariosConFacultadGrupos: Awaited<ReturnType<typeof getUsuariosConFacultadAprobacion>> = [];

  try {
    [
      pendientes,
      transportistas,
      ticketsPropios,
      resumenMes,
      usuarios,
      grupos,
      transportistasGestion,
      usuariosConFacultadGrupos,
    ] = await Promise.all([
      getTicketsPendientesRevisar(sesion.id, 'ADMIN'),
      getTransportistas(),
      getTicketsUsuario(sesion.id),
      getResumenMes(),
      getUsuariosAdmin(),
      getGrupos(),
      getTransportistasAdmin(),
      getUsuariosConFacultadAprobacion(),
    ]);
  } catch (error) {
    // DB no disponible: redirigir al login con aviso
    if (esErrorDBNoDisponible(error)) {
      redirect('/dev-login?error=db');
    }
    throw error;
  }

  // Reúsa el dashboard de aprobador; solo el admin ve el resumen mensual y el
  // acceso a la lista completa de tickets (en pestaña nueva).
  return (
    <DashboardAprobadorClient
      initialPendientes={pendientes}
      initialTransportistas={transportistas}
      initialTicketsPropios={ticketsPropios}
      usuarioNombre={sesion.nombre}
      usuarioRol={sesion.rol}
      tituloPanel="Panel de Administración"
      totalAceptadosMes={resumenMes.totalAceptadosMes}
      etiquetaMes={resumenMes.etiquetaMes}
      // El listado se abre con ACEPTADO pre-seleccionado para el mes actual.
      verTodosTicketsUrl="/dashboard/admin/tickets?estado=ACEPTADO"
      initialUsuarios={usuarios}
      grupos={grupos}
      initialTransportistasGestion={transportistasGestion}
      usuariosConFacultadGrupos={usuariosConFacultadGrupos}
      usuarioActualId={sesion.id}
    />
  );
}
