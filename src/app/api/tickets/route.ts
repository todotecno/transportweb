import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSesionActual } from '@/lib/auth';
import { esErrorDBNoDisponible } from '@/lib/prisma';
import { mailTicketCreado } from '@/lib/mail';
import { encontrarDestinatarios, Destinatario } from '@/lib/destinatarios';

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

interface ValidationError {
  valido: false;
  mensaje: string;
}

function validarCampoObligatorio(
  valor: unknown,
  nombreCampo: string
): true | ValidationError {
  if (typeof valor !== 'string' || valor.trim().length === 0) {
    return { valido: false, mensaje: `${nombreCampo} es obligatorio` };
  }
  return true;
}

function validarCampoString(
  valor: unknown,
  nombreCampo: string,
  maxLength: number
): true | ValidationError {
  if (typeof valor === 'string' && valor.length > maxLength) {
    return { valido: false, mensaje: `${nombreCampo} no puede exceder ${maxLength} caracteres` };
  }
  return true;
}

function validarTicket(body: unknown): true | ValidationError {
  if (!body || typeof body !== 'object') {
    return { valido: false, mensaje: 'El cuerpo de la petición debe ser un objeto' };
  }
  const b = body as Record<string, unknown>;

  // Validar campos obligatorios básicos
  const transportistaValido = validarCampoObligatorio(b.transportistaId, 'El transportista');
  if (transportistaValido !== true) return transportistaValido;

  const origenValido = validarCampoObligatorio(b.origen, 'El origen');
  if (origenValido !== true) return origenValido;

  const destinoValido = validarCampoObligatorio(b.destino, 'El destino');
  if (destinoValido !== true) return destinoValido;

  const fechaValido = validarCampoObligatorio(b.fechaHora, 'La fecha y hora');
  if (fechaValido !== true) return fechaValido;

  if (typeof b.fechaHora !== 'string' || isNaN(Date.parse(b.fechaHora))) {
    return { valido: false, mensaje: 'La fecha y hora no es válida' };
  }

  const motivoValido = validarCampoObligatorio(b.motivo, 'El motivo');
  if (motivoValido !== true) return motivoValido;

  // Validar LONGITUDES: string < 200 chars
  const origenLong = validarCampoString(b.origen, 'El origen', 200);
  if (origenLong !== true) return origenLong;

  const destinoLong = validarCampoString(b.destino, 'El destino', 200);
  if (destinoLong !== true) return destinoLong;

  const motivoLong = validarCampoString(b.motivo, 'El motivo', 500);
  if (motivoLong !== true) return motivoLong;

  const observacionesLong = validarCampoString(b.observaciones, 'Las observaciones', 1000);
  if (observacionesLong !== true) return observacionesLong;

  // Validar FECHA: no puede ser del pasado
  const fechaTicket = new Date(b.fechaHora as string);
  const ahora = new Date();
  // Permitir fechas de hoy en adelante (con margen de 1 min para tolerancia)
  if (fechaTicket < new Date(ahora.getTime() - 60000)) {
    return { valido: false, mensaje: 'La fecha no puede ser del pasado' };
  }

  // Validar LAT/LNG: rangos geográficos válidos
  const latOrigen = b.origenLat;
  const lngOrigen = b.origenLng;
  const latDestino = b.destinoLat;
  const lngDestino = b.destinoLng;

  if (latOrigen !== undefined && latOrigen !== null && ((latOrigen as number) < -90 || (latOrigen as number) > 90)) {
    return { valido: false, mensaje: 'La latitud de origen debe estar entre -90 y 90' };
  }
  if (lngOrigen !== undefined && lngOrigen !== null && ((lngOrigen as number) < -180 || (lngOrigen as number) > 180)) {
    return { valido: false, mensaje: 'La longitud de origen debe estar entre -180 y 180' };
  }
  if (latDestino !== undefined && latDestino !== null && ((latDestino as number) < -90 || (latDestino as number) > 90)) {
    return { valido: false, mensaje: 'La latitud de destino debe estar entre -90 y 90' };
  }
  if (lngDestino !== undefined && lngDestino !== null && ((lngDestino as number) < -180 || (lngDestino as number) > 180)) {
    return { valido: false, mensaje: 'La longitud de destino debe estar entre -180 y 180' };
  }

  // Validar tipos opcionales
  if (b.observaciones !== undefined && typeof b.observaciones !== 'string') {
    return { valido: false, mensaje: 'Las observaciones deben ser texto' };
  }
  if (latOrigen !== undefined && latOrigen !== null && typeof latOrigen !== 'number') {
    return { valido: false, mensaje: 'La latitud de origen debe ser un número' };
  }
  if (lngOrigen !== undefined && lngOrigen !== null && typeof lngOrigen !== 'number') {
    return { valido: false, mensaje: 'La longitud de origen debe ser un número' };
  }
  if (latDestino !== undefined && latDestino !== null && typeof latDestino !== 'number') {
    return { valido: false, mensaje: 'La latitud de destino debe ser un número' };
  }
  if (lngDestino !== undefined && lngDestino !== null && typeof lngDestino !== 'number') {
    return { valido: false, mensaje: 'La longitud de destino debe ser un número' };
  }

  return true;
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

    // Body: parseo tolerante (JSON inválido → 400, no 500)
    // Usamos request.text() + JSON.parse para poder atrapar el SyntaxError
    let body: unknown;
    try {
      body = JSON.parse(await request.text());
    } catch {
      return NextResponse.json(
        { message: 'El cuerpo de la petición no es JSON válido' },
        { status: 400 }
      );
    }

    const validacion = validarTicket(body);
    if (validacion !== true) {
      return NextResponse.json({ message: validacion.mensaje }, { status: 400 });
    }
    // After validation passes, body is guaranteed to be CreateTicketBody
    const ticketBody = body as CreateTicketBody;

    // Verificar que el transportista existe
    const transportista = await prisma.transportista.findUnique({
      where: { id: ticketBody.transportistaId },
    });

    if (!transportista) {
      return NextResponse.json({ message: 'Empresa de transporte no encontrada' }, { status: 404 });
    }

    // Titular y delegado (o admin si no hay grupo)
    // Always call encontrarDestinatarios with grupoId (even if null) to include fallback admins
    const grupoIdForDestinatarios = sesion.grupoId ?? null;
    const destinatarios = await encontrarDestinatarios(grupoIdForDestinatarios);

    // Crear el ticket: aprobadorId empieza nulo
    // (se quiere distinguir "asignado a un titular" de "quien lo resolvió")
    const ticket = await prisma.ticket.create({
      data: {
        creadorId: sesion.id,
        transportistaId: ticketBody.transportistaId,
        origen: ticketBody.origen.trim(),
        origenLat: ticketBody.origenLat ?? null,
        origenLng: ticketBody.origenLng ?? null,
        destino: ticketBody.destino.trim(),
        destinoLat: ticketBody.destinoLat ?? null,
        destinoLng: ticketBody.destinoLng ?? null,
        fechaHora: new Date(ticketBody.fechaHora),
        motivo: ticketBody.motivo.trim(),
        observaciones: ticketBody.observaciones?.trim() || null,
        estado: 'PENDIENTE',
        // aprobadorId = null hasta que alguien lo resuelve
      },
      include: {
        transportista: { select: { nombre: true, mail: true } },
        creador: { select: { nombre: true, email: true } },
      },
    });

    // Mail: efecto secundario. No invalida la creación (ya quedó en BD).
    // Titular y delegado se envían de forma independiente: si uno falla,
    // el otro igual recibe su mail.
    let mailOk = true;
    const datosMail = {
      id: ticket.id,
      numero: ticket.numero,
      estado: ticket.estado,
      origen: ticket.origen,
      destino: ticket.destino,
      fechaHora: ticket.fechaHora,
      motivo: ticket.motivo,
      observaciones: ticket.observaciones,
      empresa: { nombre: ticket.transportista.nombre, mail: ticket.transportista.mail },
      usuario: { nombre: ticket.creador.nombre, email: ticket.creador.email },
    };

    // Determinar quiénes reciben el mail de creación:
    // Todos los titulares y delegados del grupo (si hay), o admins como fallback
    // All recipients get "pendiente de tu aprobación" (no "interesado" distinction)
    const notificaciones =
      (destinatarios.todosTitulares.length > 0 ||
        destinatarios.todosDelegados.length > 0)
        ? [
            ...destinatarios.todosTitulares,
            ...destinatarios.todosDelegados,
          ]
        : destinatarios.todosAdmins;

    if (notificaciones.length === 0) {
      mailOk = false;
      console.warn(
        `[tickets] No hay destinatarios para el ticket #${ticket.numero}. No hay titulares ni admins.`
      );
    } else {
      const envios: Promise<boolean>[] = notificaciones.map((t: Destinatario) => {
        // All recipients are treated the same: they get "pendiente de tu aprobación"
        return mailTicketCreado({
          ...datosMail,
          aprobador: t,
        });
      });

      const resultados = await Promise.allSettled(envios);
      resultados.forEach((r) => {
        if (r.status === 'rejected') {
          console.error(
            `[tickets] Falló un mail de creación del ticket #${ticket.numero}:`,
            r.reason
          );
        }
      });
      mailOk = resultados.every((r) => r.status === 'fulfilled' && r.value === true);
    }

    return NextResponse.json({ ...ticket, mailOk }, { status: 201 });
  } catch (error) {
    // DB no disponible: retornar 503 con info para que el cliente pueda redirigir
    if (esErrorDBNoDisponible(error)) {
      return NextResponse.json(
        { message: 'Base de datos no disponible', error: 'db' },
        { status: 503 }
      );
    }
    console.error('Error al crear ticket:', error);
    return NextResponse.json({ message: 'Error interno del servidor' }, { status: 500 });
  }
}