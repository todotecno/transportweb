import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSesionActual } from '@/lib/auth';
import { esErrorDBNoDisponible } from '@/lib/prisma';
import { mailTicketCreado } from '@/lib/mail';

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

interface Destinatario {
  id: string;
  nombre: string;
  email: string;
}

interface Destinatarios {
  aprobador: Destinatario | null;
  delegado: Destinatario | null;
  todosTitulares: Destinatario[];
  todosDelegados: Destinatario[];
  todosAdmins: Destinatario[];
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
    (latOrigen !== undefined && latOrigen !== null && (latOrigen as number) < -90 || (latOrigen as number) > 90) ||
    (lngOrigen !== undefined && lngOrigen !== null && (lngOrigen as number) < -180 || (lngOrigen as number) > 180) ||
    (latDestino !== undefined && latDestino !== null && (latDestino as number) < -90 || (latDestino as number) > 90) ||
    (lngDestino !== undefined && lngDestino !== null && (lngDestino as number) < -180 || (lngDestino as number) > 180)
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

/**
 * Titulares y delegado del grupo del creador. Si no hay grupo (o el grupo no
 * tiene aprobadores), el ticket cae en la bandeja del primer ADMIN.
 * Consulta todos los registros de GrupoAprobador para el grupo para notificar
 * a todos los titulares asignados.
 */
async function encontrarDestinatarios(grupoId: string | null): Promise<Destinatarios> {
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
      // El primer aprobador es el titular principal (para asignar aprobadorId en BD)
      const aprobadorPrincipal = gas[0].aprobador;

      // Recolectar todos los titulares únicos
      const mapTitulares = new Map<string, Destinatario>();
      gas.forEach((g) => {
        if (g.aprobador) {
          mapTitulares.set(g.aprobador.id, g.aprobador);
        }
      });
      const todosTitulares = Array.from(mapTitulares.values());

      // Recolectar delegados únicos (excluyendo a los propios titulares)
      const mapDelegados = new Map<string, Destinatario>();
      gas.forEach((g) => {
        if (g.delegado && !mapTitulares.has(g.delegado.id)) {
          mapDelegados.set(g.delegado.id, g.delegado);
        }
      });
      const todosDelegados = Array.from(mapDelegados.values());

      return {
        aprobador: aprobadorPrincipal,
        delegado: todosDelegados[0] ?? null, // se conserva por compatibilidad
        todosTitulares,
        todosDelegados,
        todosAdmins: [], // no se usa cuando hay grupo con aprobadores
      };
    }
  }

  // Fallback: notify all admins
  const todosAdmins = await prisma.usuario.findMany({
    where: { rol: 'ADMIN' },
    orderBy: { createdAt: 'asc' },
    select: { id: true, nombre: true, email: true },
  });

  return {
    aprobador: null,
    delegado: null,
    todosTitulares: [],
    todosDelegados: [],
    todosAdmins,
  };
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
    const todosDestinatarios = [
      ...destinatarios.todosTitulares,
      ...destinatarios.todosDelegados,
    ];

    // Si no hay titulares ni delegados, el fallback es ADMINs
    const notificaciones =
      todosDestinatarios.length > 0
        ? todosDestinatarios
        : destinatarios.todosAdmins;

    if (notificaciones.length === 0) {
      mailOk = false;
      console.warn(
        `[tickets] No hay destinatarios para el ticket #${ticket.numero}. No hay titulares ni admins.`
      );
    } else {
      const envios: Promise<boolean>[] = notificaciones.map((t) => {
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