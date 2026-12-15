import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSesionActual } from '@/lib/auth';
import { enviarMailTicket, MailDestinatario } from '@/lib/mail';

interface PatchTicketBody {
  estado: 'ACEPTADO' | 'DENEGADO';
  motivoRechazo?: string;
}

function validarPatch(body: unknown): body is PatchTicketBody {
  if (!body || typeof body !== 'object') return false;
  const b = body as Record<string, unknown>;
  const estadoValido = b.estado === 'ACEPTADO' || b.estado === 'DENEGADO';
  if (!estadoValido) return false;
  // El motivo de rechazo es obligatorio solo al denegar
  if (b.estado === 'DENEGADO') {
    return typeof b.motivoRechazo === 'string' && b.motivoRechazo.trim().length > 0;
  }
  return (
    b.motivoRechazo === undefined || b.motivoRechazo === null || typeof b.motivoRechazo === 'string'
  );
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    // Verificar sesión de desarrollo
    const sesion = await getSesionActual();
    if (!sesion) {
      return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
    }

    // Solo APROBADOR y ADMIN pueden resolver tickets (el dashboard admin
    // incluye las funciones de aprobador)
    if (sesion.rol !== 'APROBADOR' && sesion.rol !== 'ADMIN') {
      return NextResponse.json(
        { message: 'No tenés permiso para resolver tickets' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const ticketId = parseInt(id, 10);
    if (isNaN(ticketId)) {
      return NextResponse.json({ message: 'ID de ticket inválido' }, { status: 400 });
    }

    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId },
      include: {
        creador: { select: { id: true, nombre: true, email: true, grupoId: true } },
        transportista: { select: { nombre: true, mail: true } },
        aprobador: { select: { nombre: true, email: true } },
      },
    });

    if (!ticket) {
      return NextResponse.json({ message: 'Ticket no encontrado' }, { status: 404 });
    }

    // Solo se pueden resolver tickets pendientes
    if (ticket.estado !== 'PENDIENTE') {
      return NextResponse.json({ message: 'El ticket ya fue resuelto' }, { status: 400 });
    }

    // El aprobador solo puede resolver tickets de usuarios cuyo grupo
    // lo tenga (a él o a su delegado) como aprobador
    if (sesion.rol !== 'ADMIN' && ticket.aprobadorId !== sesion.id) {
      const grupoCreador = ticket.creador.grupoId;
      const acceso = grupoCreador
        ? await prisma.grupoAprobador.findFirst({
            where: {
              grupoId: grupoCreador,
              OR: [{ aprobadorId: sesion.id }, { delegadoId: sesion.id }],
            },
            select: { id: true },
          })
        : null;
      if (!acceso) {
        return NextResponse.json({ message: 'No tenés acceso a este ticket' }, { status: 403 });
      }
    }

    const bodyText = await request.text();
    console.log('PATCH body:', bodyText);
    const body = JSON.parse(bodyText);
    if (!validarPatch(body)) {
      return NextResponse.json(
        {
          message:
            'Datos inválidos: estado debe ser ACEPTADO o DENEGADO; el motivo de rechazo es obligatorio al denegar',
        },
        { status: 400 }
      );
    }

    const motivoRechazo = body.estado === 'DENEGADO' ? (body.motivoRechazo as string).trim() : null;

    const actualizado = await prisma.ticket.update({
      where: { id: ticketId },
      data: {
        estado: body.estado,
        motivoRechazo,
        // Quien resuelve el ticket queda registrado como aprobador
        aprobadorId: sesion.id,
      },
      include: {
        creador: { select: { nombre: true, email: true } },
        transportista: { select: { nombre: true, mail: true } },
        aprobador: { select: { nombre: true, email: true } },
      },
    });

    // Disparar envío de mails (placeholder)
    // Al ACEPTAR la empresa de transporte recibe la data del traslado;
    // en ambos casos se notifica al usuario y al aprobador con el link de revisión
    const destinatarios: MailDestinatario[] = [
      { rol: 'USUARIO', nombre: ticket.creador.nombre, mail: ticket.creador.email },
      {
        rol: 'APROBADOR',
        nombre: sesion.nombre,
        mail: sesion.email,
      },
    ];

    if (body.estado === 'ACEPTADO') {
      destinatarios.push({
        rol: 'TRANSPORTISTA',
        nombre: actualizado.transportista.nombre,
        mail: actualizado.transportista.mail,
      });
    }

    await enviarMailTicket({
      ticketId: actualizado.id,
      estado: body.estado,
      motivoRechazo: body.estado === 'DENEGADO' ? (motivoRechazo ?? undefined) : undefined,
      destinatarios,
      resumen: {
        trayecto: `${actualizado.origen} → ${actualizado.destino}`,
        empresa: actualizado.transportista.nombre,
        fechaHora: actualizado.fechaHora,
        motivo: actualizado.motivo,
        observaciones: actualizado.observaciones ?? undefined,
      },
      linkRevision: '/dashboard/usuario',
    });

    return NextResponse.json(actualizado);
  } catch (error) {
    console.error('Error al resolver ticket:', error);
    return NextResponse.json({ message: 'Error interno del servidor' }, { status: 500 });
  }
}
