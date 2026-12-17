import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSesionActual } from '@/lib/auth';
import { esErrorDBNoDisponible } from '@/lib/prisma';
import { mailTicketAceptado, mailTicketRechazado, TicketMailData } from '@/lib/mail';
import { encontrarDestinatarios, Destinatario } from '@/lib/destinatarios';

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
    // incluye las funciones de aprobador). Chequeo de rol ANTES del findUnique:
    // así un usuario NORMAL recibe 403 siempre, no 404/403 según exista el ticket.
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

    // El aprobador solo puede resolver tickets de usuarios cuyo grupo
    // lo tenga (a él o a su delegado) como aprobador.
    // ADMIN tiene acceso a todos los tickets.
    // Este chequeo va ANTES del 409 "ya resuelto".
    if (sesion.rol !== 'ADMIN') {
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

    // Solo se pueden resolver tickets pendientes. Es 409 (conflicto de
    // estado) y no 400 (input inválido): el ticket existe y la petición es
    // válida, solo que el ticket ya no está en el estado desde el que se
    // puede resolver. La actualización atómica de abajo (updateMany con
    // estado='PENDIENTE') cubre la carrera entre dos aprobadores.
    if (ticket.estado !== 'PENDIENTE') {
      return NextResponse.json({ message: 'El ticket ya fue resuelto' }, { status: 409 });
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
        // Quien resuelve el ticket queda registrado como aprobador (campo aprobadorId = "resuelto por").
        // El aprobador asignado originalmente se pierde; para mantenerlo se necesitaría un campo extra.
        aprobadorId: sesion.id,
      },
    });

    if (resultado.count === 0) {
      return NextResponse.json(
        { message: 'El ticket ya fue resuelto por otro aprobador' },
        { status: 409 }
      );
    }

    // Re-leer el ticket actualizado para obtener updatedAt fresco y relaciones completas
    const ticketActualizado = await prisma.ticket.findUnique({
      where: { id: ticketId },
      include: {
        creador: { select: { id: true, nombre: true, email: true, grupoId: true } },
        transportista: { select: { nombre: true, mail: true } }, // mail para el mail de notificación
        aprobador: { select: { nombre: true, email: true } },
      },
    });

    if (!ticketActualizado) {
      // No debería ocurrir (el updateMany confirmó la existencia), pero por seguridad
      return NextResponse.json({ message: 'Ticket no encontrado tras actualización' }, { status: 404 });
    }

    // Disparar envío de la notificación. El mail es un efecto secundario:
    // si falla (o no hay SMTP configurado), no invalida la resolución del
    // ticket (ya quedó en BD) y se avisa a la UI vía mailOk.
    let mailOk = true;
    try {
      const datos: Omit<TicketMailData, 'estado'> = {
        id: ticketActualizado.id,
        numero: ticketActualizado.numero,
        origen: ticketActualizado.origen,
        destino: ticketActualizado.destino,
        fechaHora: ticketActualizado.fechaHora,
        motivo: ticketActualizado.motivo,
        observaciones: ticketActualizado.observaciones,
        empresa: { nombre: ticketActualizado.transportista.nombre, mail: ticketActualizado.transportista.mail },
        usuario: { nombre: ticketActualizado.creador.nombre, email: ticketActualizado.creador.email },
        // El aprobador notificado es quien resolvió el ticket
        aprobador: { nombre: sesion.nombre, email: sesion.email },
      };

      // Buscar destinatarios adicionales: otros titulares y delegados del grupo
      // (excluyendo al resolutor y al creador)
      let interesados: Destinatario[] = [];
      if (ticketActualizado.creador.grupoId) {
        const destinatarios = await encontrarDestinatarios(ticketActualizado.creador.grupoId);
        const todos = [...destinatarios.todosTitulares, ...destinatarios.todosDelegados];
        interesados = todos.filter(
          (d) => d.id !== sesion.id && d.id !== ticketActualizado.creador.id
        );
      }

      if (body.estado === 'ACEPTADO') {
        mailOk = await mailTicketAceptado({ ...datos, estado: 'ACEPTADO', interesados });
      } else {
        mailOk = await mailTicketRechazado({ ...datos, estado: 'DENEGADO', motivoRechazo, interesados });
      }
    } catch (mailError) {
      mailOk = false;
      console.error(
        `[tickets] No se pudo enviar el mail de notificación del ticket #${ticketActualizado.numero}:`,
        mailError
      );
    }

    // Respuesta recortada: solo lo que el cliente usa
    const respuesta = {
      id: ticketActualizado.id,
      numero: ticketActualizado.numero,
      origen: ticketActualizado.origen,
      origenLat: ticketActualizado.origenLat,
      origenLng: ticketActualizado.origenLng,
      destino: ticketActualizado.destino,
      destinoLat: ticketActualizado.destinoLat,
      destinoLng: ticketActualizado.destinoLng,
      fechaHora: ticketActualizado.fechaHora,
      motivo: ticketActualizado.motivo,
      observaciones: ticketActualizado.observaciones,
      estado: ticketActualizado.estado,
      motivoRechazo: ticketActualizado.motivoRechazo,
      createdAt: ticketActualizado.createdAt,
      updatedAt: ticketActualizado.updatedAt,
      creador: { nombre: ticketActualizado.creador.nombre, email: ticketActualizado.creador.email },
      transportista: { nombre: ticketActualizado.transportista.nombre },
      aprobador: ticketActualizado.aprobador
        ? { nombre: ticketActualizado.aprobador.nombre, email: ticketActualizado.aprobador.email }
        : null,
      mailOk,
    };

    return NextResponse.json(respuesta);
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