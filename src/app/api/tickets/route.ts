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

function validarTicket(body: unknown): body is CreateTicketBody {
  if (!body || typeof body !== 'object') return false;
  const b = body as Record<string, unknown>;
  
  // Validar campos obligatorios básicos
  if (
    !(typeof b.transportistaId === 'string' && b.transportistaId.length > 0) ||
    !(typeof b.origen === 'string' && b.origen.trim().length > 0) ||
    !(typeof b.destino === 'string' && b.destino.trim().length > 0) ||
    !(typeof b.fechaHora === 'string' && !isNaN(Date.parse(b.fechaHora))) ||
    !(typeof b.motivo === 'string' && b.motivo.trim().length > 0)
  ) {
    return false;
  }

  // Validar LONGITUDES: string < 200 chars
  if (b.origen !== undefined && (b.origen as string).length > 200) return false;
  if (b.destino !== undefined && (b.destino as string).length > 200) return false;
  if (b.motivo !== undefined && (b.motivo as string).length > 500) return false;
  if (b.observaciones !== undefined && (b.observaciones as string).length > 1000) return false;

  // Validar FECHA: no puede ser del pasado
  const fechaTicket = new Date(b.fechaHora as string);
  const ahora = new Date();
  // Permitir fechas de hoy en adelante (con margen de 1 min para tolerancia)
  if (fechaTicket < new Date(ahora.getTime() - 60000)) {
    return false;
  }

  // Validar LAT/LNG: rangos geográficos válidos
  const latOrigen = b.origenLat;
  const lngOrigen = b.origenLng;
  const latDestino = b.destinoLat;
  const lngDestino = b.destinoLng;

  if (
    (latOrigen !== undefined && latOrigen !== null && ((latOrigen as number) < -90 || (latOrigen as number) > 90)) ||
    (lngOrigen !== undefined && lngOrigen !== null && ((lngOrigen as number) < -180 || (lngOrigen as number) > 180)) ||
    (latDestino !== undefined && latDestino !== null && ((latDestino as number) < -90 || (latDestino as number) > 90)) ||
    (lngDestino !== undefined && lngDestino !== null && ((lngDestino as number) < -180 || (lngDestino as number) > 180))
  ) {
    return false;
  }

  // Validar tipos opcionales
  if (b.observaciones !== undefined && typeof b.observaciones !== 'string') return false;
  if (latOrigen !== undefined && latOrigen !== null && typeof latOrigen !== 'number') return false;
  if (lngOrigen !== undefined && lngOrigen !== null && typeof lngOrigen !== 'number') return false;
  if (latDestino !== undefined && latDestino !== null && typeof latDestino !== 'number') return false;
  if (lngDestino !== undefined && lngDestino !== null && typeof lngDestino !== 'number') return false;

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

    // Titular y delegado (o admin si no hay grupo)
    const destinatarios = await encontrarDestinatarios(sesion.grupoId);

    // Crear el ticket: aprobadorId empieza nulo
    // (se quiere distinguir "asignado a un titular" de "quien lo resolvió")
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
    // - Si hay grupo con titulares/delegados: notificar a todos los titulares y delegados
    // - Si no hay grupo o no hay aprobadores: notificar a todos los ADMINs
    // El ticket está PENDIENTE, así que el primer titular del grupo es quien lo resolverá,
    // pero NOTIFICAMOS a todos los titulares y delegados del grupo.

    // Si no hay DESTINATARIOS válidos, mailOk será false
    // El primer titular es el resolutor; los demás son interesados
    const aprobadorPrincipal = destinatarios.aprobador;
    
    // Titulares restantes (excluyendo al principal) son interesados
    const titularesRestantes =
      aprobadorPrincipal !== null
        ? destinatarios.todosTitulares.filter(
            (t) => t.id !== aprobadorPrincipal.id
          )
        : destinatarios.todosTitulares;

    // Si no hay titulares ni delegados, el fallback es ADMINs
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
        // Si es el aprobador principal, no es interesado
        // Si es titular restante o delegado, es interesado
        const esInteresado =
          (t.id !== aprobadorPrincipal?.id &&
            titularesRestantes.some((ti) => ti.id === t.id)) ||
          destinatarios.todosDelegados.some((d) => d.id === t.id);
        
        return mailTicketCreado({
          ...datosMail,
          aprobador: t,
          esInteresado,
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