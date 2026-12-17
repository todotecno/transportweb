import { getSesionActual } from '@/lib/auth';
import { getTicketsPendientesRevisar, getTransportistas, getTicketsUsuario, getUsuariosConFacultadAprobacion } from '@/lib/dashboard';
import { esErrorDBNoDisponible, prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import DashboardAprobadorClient, { GrupoConDelegado, UsuarioConFacultad } from './DashboardAprobadorClient';
import { dashboardPorRol } from '@/lib/rutas';
import { Rol } from '@prisma/client';

type RolAprobacion = Exclude<Rol, 'NORMAL' | 'ADMINISTRACION'>;

export interface GrupoAdmin {
  id: string;
  nombre: string;
}

export interface UsuarioAdmin {
  id: string;
  nombre: string;
  email: string;
  rol: Rol;
  grupoId: string | null;
}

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

  // Solo APROBADOR y ADMIN usan este dashboard; ADMIN también ve su
  // bandeja de tickets y tiene acceso a la gestión completa.
  // Otros roles van a su dashboard correspondiente.
  if (sesion.rol !== 'APROBADOR' && sesion.rol !== 'ADMIN') {
    redirect(dashboardPorRol(sesion.rol));
  }

  let pendientes: Awaited<ReturnType<typeof getTicketsPendientesRevisar>> = [];
  let transportistas: Awaited<ReturnType<typeof getTransportistas>> = [];
  let ticketsPropios: Awaited<ReturnType<typeof getTicketsUsuario>> = [];
  let misGruposConDelegado: GrupoConDelegado[] = [];
  let usuariosConFacultad: UsuarioConFacultad[] = [];

  try {
    // Cargar datos para el dashboard de aprobador
    const [
      pendientesRes,
      transportistasRes,
      ticketsPropiosRes,
      gruposRes,
      usuariosRes,
    ] = await Promise.all([
      getTicketsPendientesRevisar(sesion.id, sesion.rol),
      getTransportistas(),
      getTicketsUsuario(sesion.id),
      prisma.grupoAprobador.findMany({
        where: { aprobadorId: sesion.id },
        include: {
          grupo: { select: { id: true, nombre: true } },
          delegado: { select: { id: true, nombre: true, email: true, rol: true } },
        },
        orderBy: { grupo: { nombre: 'asc' } },
      }),
      getUsuariosConFacultadAprobacion(),
    ]);
    pendientes = pendientesRes;
    transportistas = transportistasRes;
    ticketsPropios = ticketsPropiosRes;
    misGruposConDelegado = gruposRes.map((g) => ({
      id: g.grupo.id,
      nombre: g.grupo.nombre,
      delegado: g.delegado
        ? { id: g.delegado.id, nombre: g.delegado.nombre, email: g.delegado.email, rol: g.delegado.rol as RolAprobacion }
        : null,
    }));
    usuariosConFacultad = usuariosRes;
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
      misGruposConDelegado={misGruposConDelegado}
      usuariosConFacultad={usuariosConFacultad}
      usuariosConFacultadGrupos={usuariosConFacultad}
      usuarioActualId={sesion.id}
    />
  );
}