/**
 * Mapea cada rol a su dashboard correspondiente.
 * Centralizado para evitar duplicación en proxy.ts, dev-login, ticket detail, etc.
 */
export type RolDashboard =
  | 'NORMAL'
  | 'APROBADOR'
  | 'ADMIN'
  | 'ADMINISTRACION';

const VALID_ROLES: ReadonlySet<RolDashboard> = new Set([
  'NORMAL',
  'APROBADOR',
  'ADMIN',
  'ADMINISTRACION',
]);

/** Type guard: verifica que un string sea un RolDashboard válido. */
export function esRolDashboard(rol: string): rol is RolDashboard {
  return VALID_ROLES.has(rol as RolDashboard);
}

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
    default: {
      // Exhaustiveness check: if a new role is added to the enum but not here,
      // this throws at runtime instead of returning undefined.
      const _exhaustive: never = rol;
      throw new Error(`Rol no soportado: ${_exhaustive}`);
    }
  }
}