import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSesionActual } from '@/lib/auth';
import { enviarMailTicket, MailDestinatario } from '@/lib/mail';

interface CreateTicketBody {
  transportistaId: string;
  origen: string;
  origenLat?: number | null;
  origenLng?: number | null;
  destino: string;
  destinoLat?: number | null;
  destinoLng?: number | null;
  fechaHora: string; // ISO string
  motivo: string;
  observaciones?: string;
}

function validarTicket(body: unknown): body is CreateTicketBody {
  if (!body || typeof body !== 'object') return false;
  const b = body as Record<string, unknown>;
  return (
    typeof b.transportistaId === 'string' &&
    b.transportistaId.length > 0 &&
    typeof b.origen === 'string' &&
    b.origen.trim().length > 0 &&
    typeof b.destino === 'string' &&
    b.destino.trim().length > 0 &&
    typeof b.fechaHora === 'string' &&
    !isNaN(Date.parse(b.fechaHora)) &&
    typeof b.motivo === 'string' &&
    b.motivo.trim().length > 0 &&
    (b.observaciones === undefined || typeof b.observaciones === 'string') &&
    (b.origenLat === undefined || b.origenLat === null || typeof b.origenLat === 'number') &&
    (b.origenLng === undefined || b.origenLng === null || typeof b.origenLng === 'number') &&
    (b.destinoLat === undefined || b.destinoLat === null || typeof b.destinoLat === 'number') &&
    (b.destinoLng === undefined || b.destinoLng === null || typeof b.destinoLng === 'number')
  );
}

async function encontrarAprobador(grupoId: string | null): Promise<string | null> {
  if (!grupoId) return null;

  // Buscar GrupoAprobador activo para este grupo
  // Orden determinístico: por createdAt asc (el primero asignado)
  const grupoAprobador = await prisma.grupoAprobador.findFirst({
    where: { grupoId },
    orderBy: { createdAt: 'asc' },
    select: {
      aprobadorId: true,
      delegadoId: true,
    },
  });

  if (!grupoAprobador) return null;

  // Prioridad: delegado > aprobador titular
  return grupoAprobador.delegadoId ?? grupoAprobador.aprobadorId;
}

async function enviarMailCreacion(ticket: {
  id: number;
  creadorNombre: string;
  creadorEmail: string;
  transportistaNombre: string;
  transportistaMail: string;
  aprobadorNombre?: string;
  aprobadorEmail?: string;
  origen: string;
  destino: string;
  fechaHora: Date;
  motivo: string;
  observaciones?: string;
}) {
  // Se notifica al usuario creador y al aprobador asignado (Idea.txt)
  const destinatarios: MailDestinatario[] = [
    { rol: 'USUARIO', nombre: ticket.creadorNombre, mail: ticket.creadorEmail },
    { rol: 'TRANSPORTISTA', nombre: ticket.transportistaNombre, mail: ticket.transportistaMail },
  ];
  if (ticket.aprobadorNombre && ticket.aprobadorEmail) {
    destinatarios.push({
      rol: 'APROBADOR',
      nombre: ticket.aprobadorNombre,
      mail: ticket.aprobadorEmail,
    });
  }

  await enviarMailTicket({
    ticketId: ticket.id,
    estado: 'PENDIENTE',
    destinatarios,
    resumen: {
      trayecto: `${ticket.origen} → ${ticket.destino}`,
      empresa: ticket.transportistaNombre,
      fechaHora: ticket.fechaHora,
      motivo: ticket.motivo,
      observaciones: ticket.observaciones,
    },
    linkRevision: '/dashboard/usuario',
  });
}

export async function POST(request: NextRequest) {
  try {
    // Verificar sesión de desarrollo
    const sesion = await getSesionActual();
    if (!sesion) {
      return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
    }

    // Usuarios NORMAL, APROBADOR y ADMIN pueden crear tickets
    // (El dashboard admin incluye las funciones de aprobador + usuario)

    const body = await request.json();

    if (!validarTicket(body)) {
      return NextResponse.json({ message: 'Datos de ticket inválidos' }, { status: 400 });
    }

    // Verificar que el transportista existe
    const transportista = await prisma.transportista.findUnique({
      where: { id: body.transportistaId },
    });

    if (!transportista) {
      return NextResponse.json({ message: 'Empresa de transporte no encontrada' }, { status: 404 });
    }

    // Encontrar aprobador asignado al grupo del usuario (si tiene grupo)
    const aprobadorId = await encontrarAprobador(sesion.grupoId);

    // Crear el ticket
    const ticket = await prisma.ticket.create({
      data: {
        creadorId: sesion.id,
        transportistaId: body.transportistaId,
        origen: body.origen.trim(),
        origenLat: body.origenLat ?? null,
        origenLng: body.origenLng ?? null,
        destino: body.destino.trim(),
        destinoLat: body.destinoLat ?? null,
        destinoLng: body.destinoLng ?? null,
        fechaHora: new Date(body.fechaHora),
        motivo: body.motivo.trim(),
        observaciones: body.observaciones?.trim() || null,
        estado: 'PENDIENTE',
        aprobadorId,
      },
      include: {
        transportista: { select: { nombre: true, mail: true } },
        creador: { select: { nombre: true, email: true } },
        aprobador: { select: { nombre: true, email: true } },
      },
    });

    // Disparar envío de mail (placeholder)
    await enviarMailCreacion({
      id: ticket.id,
      creadorNombre: ticket.creador.nombre,
      creadorEmail: ticket.creador.email,
      transportistaNombre: ticket.transportista.nombre,
      transportistaMail: ticket.transportista.mail,
      aprobadorNombre: ticket.aprobador?.nombre,
      aprobadorEmail: ticket.aprobador?.email,
      origen: ticket.origen,
      destino: ticket.destino,
      fechaHora: ticket.fechaHora,
      motivo: ticket.motivo,
      observaciones: ticket.observaciones ?? undefined,
    });

    return NextResponse.json(ticket, { status: 201 });
  } catch (error) {
    console.error('Error al crear ticket:', error);
    return NextResponse.json({ message: 'Error interno del servidor' }, { status: 500 });
  }
}
