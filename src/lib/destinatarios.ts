import { prisma } from '@/lib/prisma';

export interface Destinatario {
  id: string;
  nombre: string;
  email: string;
}

export interface DestinatariosTicket {
  // Primary approver (who gets notified by default)
  aprobador: Destinatario | null;
  // Delegate (if any, different from titular)
  delegado: Destinatario | null;
  // All unique titulares in the group (for mail notifications)
  todosTitulares: Destinatario[];
  // All unique delegates in the group (for mail notifications)
  todosDelegados: Destinatario[];
  // All admins as fallback
  todosAdmins: Destinatario[];
}

/**
 * Find all recipients for a ticket.
 * If the user has a group, returns titulares and delegates from that group.
 * If no group or no approvers, returns all admins as fallback.
 */
export async function encontrarDestinatarios(
  grupoId: string | null
): Promise<DestinatariosTicket> {
  if (grupoId) {
    const gas = await prisma.grupoAprobador.findMany({
      where: { grupoId },
      orderBy: { createdAt: 'asc' },
      select: {
        aprobador: { select: { id: true, nombre: true, email: true } },
        delegado: { select: { id: true, nombre: true, email: true } },
      },
    });

    if (gas.length > 0) {
      // El primer aprobador es el titular principal
      const aprobadorPrincipal = gas[0].aprobador;

      // Collect all unique titulares
      const mapTitulares = new Map<string, Destinatario>();
      gas.forEach((g) => {
        if (g.aprobador) {
          mapTitulares.set(g.aprobador.id, g.aprobador);
        }
      });
      const todosTitulares = Array.from(mapTitulares.values());

      // Collect unique delegates (excluding those also titulares)
      const mapDelegados = new Map<string, Destinatario>();
      gas.forEach((g) => {
        if (g.delegado && !mapTitulares.has(g.delegado.id)) {
          mapDelegados.set(g.delegado.id, g.delegado);
        }
      });
      const todosDelegados = Array.from(mapDelegados.values());

      return {
        aprobador: aprobadorPrincipal,
        delegado: todosDelegados[0] ?? null,
        todosTitulares,
        todosDelegados,
        todosAdmins: [], // Not needed when group has approvers
      };
    }
  }

  // Fallback: notify all admins
  const admins = await prisma.usuario.findMany({
    where: { rol: 'ADMIN' },
    orderBy: { createdAt: 'asc' },
    select: { id: true, nombre: true, email: true },
  });

  return {
    aprobador: null,
    delegado: null,
    todosTitulares: admins,
    todosDelegados: [],
    todosAdmins: admins,
  };
}