import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSesionActual } from '@/lib/auth';
import { esErrorDBNoDisponible } from '@/lib/prisma';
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

    // Solo se pueden resolver tickets pendientes. Es 409 (conflicto de
    // estado) y no 400 (input inválido): el ticket existe y la petición es
    // válida, solo que el ticket ya no está en el estado desde el que se
    // puede resolver. La actualización atómica de abajo (updateMany con
    // estado='PENDIENTE') cubre la carrera entre dos aprobadores.
    if (ticket.estado !== 'PENDIENTE') {
      return NextResponse.json({ message: 'El ticket ya fue resuelto' }, { status: 409 });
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

    // Body: parseo tolerante (JSON inválido → 400, no 500)
    let body: unknown;
    try {
      body = JSON.parse(await request.text());
    } catch {
      return NextResponse.json(
        { message: 'El cuerpo de la petición no es JSON válido' },
        { status: 400 }
      );
    }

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

    // Actualización atómica: la condición estado='PENDIENTE' evita la carrera
    // entre dos aprobadores (o el botón de la tabla y el del modal).
    // Quien llega segundo ve count=0 y recibe 409 en vez de sobreescribir.
    const resultado = await prisma.ticket.updateMany({
      where: { id: ticketId, estado: 'PENDIENTE' },
      data: {
        estado: body.estado,
        motivoRechazo,
        // Quien resuelve el ticket queda registrado como aprobador
        aprobadorId: sesion.id,
      },
    });

    if (resultado.count === 0) {
      return NextResponse.json(
        { message: 'El ticket ya fue resuelto por otro aprobador' },
        { status: 409 }
      );
    }

    // Datos de la relación ya leídos arriba (no cambian con la actualización)
    const actualizado = { ...ticket, estado: body.estado, motivoRechazo, aprobadorId: sesion.id };

    // Disparar envío de mails (placeholder). El mail es un efecto secundario:
    // si falla, no invalida la resolución del ticket (ya quedó en BD).
    // Cuando se implemente SMTP real (ver src/lib/mail.ts), un fallo de envío
    // se loguea y se reporta a la UI en vez de devolver 500.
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

    let mailOk = true;
    try {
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
    } catch (mailError) {
      mailOk = false;
      console.error(`[tickets] No se pudo enviar el mail de notificación del ticket #${actualizado.id}:`, mailError);
    }

    return NextResponse.json({ ...actualizado, mailOk });
  } catch (error) {
    // DB no disponible: retornar 503 con info para que el cliente pueda redirigir
    if (esErrorDBNoDisponible(error)) {
      return NextResponse.json(
        { message: 'Base de datos no disponible', error: 'db' },
        { status: 503 }
      );
    }
    console.error('Error al resolver ticket:', error);
    return NextResponse.json({ message: 'Error interno del servidor' }, { status: 500 });
  }
}
