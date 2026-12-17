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

/**
 * Titular y delegado del grupo del creador. Si no hay grupo (o el grupo no
 * tiene aprobador), el ticket cae en la bandeja del primer ADMIN.
 * Una sola consulta por caso: el delegado se trae junto con el titular.
 */
async function encontrarDestinatarios(grupoId: string | null): Promise<Destinatarios> {
  if (grupoId) {
    const ga = await prisma.grupoAprobador.findFirst({
      where: { grupoId },
      orderBy: { createdAt: 'asc' },
      select: {
        aprobador: { select: { id: true, nombre: true, email: true } },
        delegado: { select: { id: true, nombre: true, email: true } },
      },
    });
    if (ga) {
      const delegado =
        ga.delegado && ga.delegado.id !== ga.aprobador.id ? ga.delegado : null;
      return { aprobador: ga.aprobador, delegado };
    }
  }

  const admin = await prisma.usuario.findFirst({
    where: { rol: 'ADMIN' },
    orderBy: { createdAt: 'asc' },
    select: { id: true, nombre: true, email: true },
  });
  return { aprobador: admin ?? null, delegado: null };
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

    // Crear el ticket: el responsable queda como aprobadorId (titular o admin)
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
        aprobadorId: destinatarios.aprobador?.id ?? null,
      },
      include: {
        transportista: { select: { nombre: true, mail: true } },
        creador: { select: { nombre: true, email: true } },
        aprobador: { select: { nombre: true, email: true } },
      },
    });

    // Mail: efecto secundario. No invalida la creación (ya quedó en BD).
    // Titular y delegado se envían de forma independiente: si uno falla,
    // el otro igual recibe su mail.
    let mailOk = true;
    try {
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

      const envios: Promise<boolean>[] = [];
      if (destinatarios.aprobador) {
        envios.push(mailTicketCreado({ ...datosMail, aprobador: destinatarios.aprobador }));
      }
      if (destinatarios.delegado) {
        envios.push(mailTicketCreado({ ...datosMail, aprobador: destinatarios.delegado }));
      }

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
    } catch (mailError) {
      mailOk = false;
      console.error(
        `[tickets] No se pudo enviar el mail de creación del ticket #${ticket.numero}:`,
        mailError
      );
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