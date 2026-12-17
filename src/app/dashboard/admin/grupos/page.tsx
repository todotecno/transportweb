import { getSesionActual } from '@/lib/auth';
import { getGrupos, getUsuariosConFacultadAprobacion } from '@/lib/dashboard';
import { esErrorDBNoDisponible } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import GruposAprobadoresClient from './GruposAprobadoresClient';

export default async function GruposPage() {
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

  // Solo ADMIN puede gestionar aprobadores por grupo
  if (sesion.rol !== 'ADMIN') {
    redirect(sesion.rol === 'APROBADOR' ? '/dashboard/aprobador' : '/dashboard/usuario');
  }

  let grupos: Awaited<ReturnType<typeof getGrupos>> = [];
  let usuariosConFacultad: Awaited<ReturnType<typeof getUsuariosConFacultadAprobacion>> = [];

  try {
    [grupos, usuariosConFacultad] = await Promise.all([
      getGrupos(),
      getUsuariosConFacultadAprobacion(),
    ]);
  } catch (error) {
    if (esErrorDBNoDisponible(error)) {
      redirect('/dev-login?error=db');
    }
    throw error;
  }

  return (
    <GruposAprobadoresClient
      grupos={grupos}
      usuariosConFacultad={usuariosConFacultad}
    />
  );
}