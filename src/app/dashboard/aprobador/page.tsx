import { getSesionActual } from '@/lib/auth';
import { getTicketsPendientesRevisar, getTransportistas, getTicketsUsuario, getUsuariosConFacultadAprobacion, getUsuariosAdmin, getGrupos, getRangoMesActual, getTransportistasAdmin } from '@/lib/dashboard';
import { esErrorDBNoDisponible, prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import DashboardAprobadorClient, { GrupoConDelegado, UsuarioConFacultad } from './DashboardAprobadorClient';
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

  // Solo APROBADOR y ADMIN usan este dashboard (el admin incluye las funciones de aprobador)
  if (sesion.rol !== 'APROBADOR' && sesion.rol !== 'ADMIN') {
    redirect('/dev-login');
  }

  let pendientes: Awaited<ReturnType<typeof getTicketsPendientesRevisar>> = [];
  let transportistas: Awaited<ReturnType<typeof getTransportistas>> = [];
  let ticketsPropios: Awaited<ReturnType<typeof getTicketsUsuario>> = [];
  let misGruposConDelegado: GrupoConDelegado[] = [];
  let usuariosConFacultad: UsuarioConFacultad[] = [];
  let grupos: GrupoAdmin[] = [];
  let usuarios: UsuarioAdmin[] = [];
  let transportistasGestion: Awaited<ReturnType<typeof getTransportistasAdmin>> = [];
  let totalAceptadosMes: number = 0;
  let etiquetaMes: string = '';
  let verTodosTicketsUrl: string | undefined;

  // Helper to compute monthly summary (extracted from admin page.tsx)
  async function getResumenMes() {
    const { inicioMes, finMes } = getRangoMesActual();
    const etiquetaMes = finMes.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
    
    const totalAceptadosMes = await prisma.ticket.count({
      where: {
        estado: 'ACEPTADO',
        fechaHora: { gte: inicioMes, lte: finMes },
      },
    });
    
    return { totalAceptadosMes, etiquetaMes };
  }

  try {
    // Para APROBADOR: traer sus grupos como titular con delegado actual
    // Para ADMIN: no necesita delegación (tiene panel completo en /dashboard/admin)
    if (sesion.rol === 'APROBADOR') {
      const [pendientesRes, transportistasRes, ticketsPropiosRes, gruposRes, usuariosRes] = await Promise.all([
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
    } else {
      // ADMIN: cargar datos para el panel admin completo
      const [
        pendientesRes,
        transportistasRes,
        ticketsPropiosRes,
        resumen,
        usuariosRes,
        gruposRes,
        usuariosFacultadRes,
        transportistasGestionRes,
      ] = await Promise.all([
        getTicketsPendientesRevisar(sesion.id, 'ADMIN'),
        getTransportistas(),
        getTicketsUsuario(sesion.id),
        getResumenMes(),
        getUsuariosAdmin(),
        getGrupos(),
        getUsuariosConFacultadAprobacion(),
        getTransportistasAdmin(),
      ]);
      pendientes = pendientesRes;
      transportistas = transportistasRes;
      ticketsPropios = ticketsPropiosRes;
      totalAceptadosMes = resumen.totalAceptadosMes;
      etiquetaMes = resumen.etiquetaMes;
      usuarios = usuariosRes;
      grupos = gruposRes;
      usuariosConFacultad = usuariosFacultadRes;
      transportistasGestion = transportistasGestionRes;
      
      // Set default verTodosTicketsUrl for admins
      verTodosTicketsUrl = '/dashboard/admin/tickets?estado=ACEPTADO';
    }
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
      tituloPanel={sesion.rol === 'ADMIN' ? 'Panel de Administración' : undefined}
      totalAceptadosMes={sesion.rol === 'ADMIN' ? totalAceptadosMes : undefined}
      etiquetaMes={sesion.rol === 'ADMIN' ? etiquetaMes : undefined}
      verTodosTicketsUrl={verTodosTicketsUrl}
      initialUsuarios={sesion.rol === 'ADMIN' ? usuarios : undefined}
      grupos={sesion.rol === 'ADMIN' ? grupos : undefined}
      initialTransportistasGestion={sesion.rol === 'ADMIN' ? transportistasGestion : undefined}
      misGruposConDelegado={sesion.rol === 'APROBADOR' ? misGruposConDelegado : []}
      usuariosConFacultad={usuariosConFacultad}
    />
  );
}
