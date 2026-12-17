import { prisma } from '@/lib/prisma';
import { Rol } from '@prisma/client';

type RolAprobacion = Exclude<Rol, 'NORMAL' | 'ADMINISTRACION'>;

/**
 * Select compartido de los dashboards de revisión (aprobador y admin):
 * los mismos campos para las dos bandejas, y las mismas relaciones.
 */
export const SELECT_TICKET_REVISAR = {
  id: true,
  numero: true,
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
  createdAt: true,
  updatedAt: true,
  creador: { select: { nombre: true, email: true, grupoId: true } },
  transportista: { select: { nombre: true, mail: true } },
  aprobador: { select: { nombre: true, email: true } },
} as const;

/**
 * Tickets PENDIENTE a revisar según el rol:
 * - ADMIN: la bandeja completa (incluye tickets de usuarios SIN grupo, que no
 *   están asignados a ningún aprobador).
 * - APROBADOR: tickets de usuarios cuyo grupo lo tenga (a él o a su delegado)
 *   como aprobador: GrupoAprobador con aprobadorId = usuario o
 *   delegadoId = usuario.
 */
export async function getTicketsPendientesRevisar(usuarioId: string, rol: 'APROBADOR' | 'ADMIN') {
  if (rol === 'ADMIN') {
    return prisma.ticket.findMany({
      where: { estado: 'PENDIENTE' },
      select: SELECT_TICKET_REVISAR,
      orderBy: { createdAt: 'desc' },
    });
  }

  const accesos = await prisma.grupoAprobador.findMany({
    where: {
      OR: [{ aprobadorId: usuarioId }, { delegadoId: usuarioId }],
    },
    select: { grupoId: true },
  });

  const grupoIds = accesos.map((a) => a.grupoId);
  if (grupoIds.length === 0) return [];

  return prisma.ticket.findMany({
    where: {
      estado: 'PENDIENTE',
      creador: { grupoId: { in: grupoIds } },
    },
    select: SELECT_TICKET_REVISAR,
    orderBy: { createdAt: 'desc' },
  });
}

/** Transportistas para el selector del modal "Requerir Transporte" */
export async function getTransportistas() {
  return prisma.transportista.findMany({
    select: { id: true, nombre: true },
    orderBy: { nombre: 'asc' },
  });
}

/** Todos los usuarios con su grupo asignado (tabla de usuarios del admin) */
export async function getUsuariosAdmin() {
  return prisma.usuario.findMany({
    select: {
      id: true,
      nombre: true,
      email: true,
      rol: true,
      grupoId: true,
    },
    orderBy: { nombre: 'asc' },
  });
}

/** Grupos disponibles para asignar a usuarios (tabla de usuarios del admin) */
export async function getGrupos() {
  return prisma.grupo.findMany({
    select: { id: true, nombre: true },
    orderBy: { nombre: 'asc' },
  });
}

/** Transportistas completos para la gestión de transportistas del admin */
export async function getTransportistasAdmin() {
  return prisma.transportista.findMany({ orderBy: { nombre: 'asc' } });
}

/** Usuarios con facultad de aprobación (APROBADOR o ADMIN) para selectors de delegación */
export async function getUsuariosConFacultadAprobacion() {
  return prisma.usuario.findMany({
    where: { rol: { in: ['APROBADOR', 'ADMIN'] } },
    select: { id: true, nombre: true, email: true, rol: true },
    orderBy: { nombre: 'asc' },
  }) as Promise<Array<{ id: string; nombre: string; email: string; rol: RolAprobacion }>>;
}

/**
 * Rango de un mes específico (hora local): primer día 00:00:00.000 a
 * último día 23:59:59.999. `mes` va de 1 a 12.
 */
export function getRangoMes(anio: number, mes: number) {
  const inicioMes = new Date(anio, mes - 1, 1, 0, 0, 0, 0);
  // Día 0 del mes siguiente = último día del mes; se cubre hasta 23:59:59.999
  const finMes = new Date(anio, mes, 0, 23, 59, 59, 999);
  return { inicioMes, finMes };
}

/**
 * Rango del mes actual (hora local). Lo usa el resumen mensual del
 * dashboard admin para contar tickets ACEPTADO por fecha de creación.
 */
export function getRangoMesActual() {
  const ahora = new Date();
  const { inicioMes, finMes } = getRangoMes(ahora.getFullYear(), ahora.getMonth() + 1);
  // Capitalize first letter of month for consistency
  const mesStr = ahora.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
  const etiquetaMes = mesStr.charAt(0).toUpperCase() + mesStr.slice(1);
  return { inicioMes, finMes, etiquetaMes };
}

/** Tickets creados por el usuario actual (para la pestaña "Mi transporte") */
export async function getTicketsUsuario(creadorId: string) {
  return prisma.ticket.findMany({
    where: { creadorId },
    select: {
      id: true,
      numero: true,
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
      createdAt: true,
      updatedAt: true,
      transportista: { select: { nombre: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

/** Select para la tabla de tickets del mes (misma info que la exportación admin) */
export const SELECT_TICKETS_MES = {
  id: true,
  numero: true,
  origen: true,
  destino: true,
  fechaHora: true,
  estado: true,
  createdAt: true,
  creador: { select: { nombre: true, email: true } },
  transportista: { select: { nombre: true } },
  aprobador: { select: { nombre: true } },
} as const;

/**
 * Todos los tickets del mes actual (por fecha del viaje = fechaHora), igual que
 * el criterio del resumen mensual pero sin filtrar por estado ACEPTADO.
 * Lo usa el dashboard de ADMINISTRACION.
 */
export async function getTicketsMesActual() {
  const { inicioMes, finMes } = getRangoMesActual();
  return prisma.ticket.findMany({
    where: {
      fechaHora: { gte: inicioMes, lte: finMes },
    },
    select: SELECT_TICKETS_MES,
    orderBy: { fechaHora: 'desc' },
  });
}
