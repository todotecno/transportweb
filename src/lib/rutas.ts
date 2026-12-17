/**
 * Mapea cada rol a su dashboard correspondiente.
 * Centralizado para evitar duplicación en proxy.ts, dev-login, ticket detail, etc.
 */
export type RolDashboard =
  | 'NORMAL'
  | 'APROBADOR'
  | 'ADMIN'
  | 'ADMINISTRACION';

export function dashboardPorRol(rol: RolDashboard): string {
  switch (rol) {
    case 'NORMAL':
      return '/dashboard/usuario';
    case 'APROBADOR':
      return '/dashboard/aprobador';
    case 'ADMIN':
      return '/dashboard/admin';
    case 'ADMINISTRACION':
      return '/dashboard/management';
  }
}