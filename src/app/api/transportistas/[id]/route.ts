import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma, esErrorDBNoDisponible } from '@/lib/prisma';
import { getSesionActual } from '@/lib/auth';

const MAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function esMailValido(v: unknown): boolean {
  return typeof v === 'string' && v.trim().length > 0 && MAIL_RE.test(v.trim());
}

function esTextoNoVacio(v: unknown): boolean {
  return typeof v === 'string' && v.trim().length > 0;
}

interface PatchTransportistaBody {
  /** Al menos un campo; los omitidos no se tocan */
  nombre?: string;
  mail?: string;
  contactoMail?: string;
  contactoTel?: string;
}

function validarPatch(body: unknown): body is PatchTransportistaBody {
  if (!body || typeof body !== 'object') return false;
  const b = body as Record<string, unknown>;
  // Solo se aceptan los cuatro campos conocidos
  const clavesPermitidas = ['nombre', 'mail', 'contactoMail', 'contactoTel'] as const;
  for (const clave of Object.keys(b)) {
    if (!clavesPermitidas.includes(clave as (typeof clavesPermitidas)[number])) return false;
  }
  const tieneCampos = clavesPermitidas.some((c) => b[c] !== undefined);
  if (!tieneCampos) return false;
  if (b.nombre !== undefined && !esTextoNoVacio(b.nombre)) return false;
  if (b.mail !== undefined && !esMailValido(b.mail)) return false;
  if (b.contactoMail !== undefined && !esMailValido(b.contactoMail)) return false;
  if (b.contactoTel !== undefined && !esTextoNoVacio(b.contactoTel)) return false;
  return true;
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    // Verificar sesión de desarrollo
    const sesion = await getSesionActual();
    if (!sesion) {
      return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
    }

    // La edición de transportistas es exclusiva de ADMIN y ADMINISTRACION
    if (sesion.rol !== 'ADMIN' && sesion.rol !== 'ADMINISTRACION') {
      return NextResponse.json(
        { message: 'Solo un admin o administración puede editar transportistas' },
        { status: 403 }
      );
    }

    const { id } = await params;

    const transportista = await prisma.transportista.findUnique({ where: { id } });
    if (!transportista) {
      return NextResponse.json({ message: 'Transportista no encontrado' }, { status: 404 });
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
            'Datos inválidos: nombre y teléfono no pueden estar vacíos; mail y contactoMail deben ser correos válidos',
        },
        { status: 400 }
      );
    }

    const data: Partial<PatchTransportistaBody> = {};
    let mailNuevo: string | null = null;
    if (body.nombre !== undefined) data.nombre = body.nombre.trim();
    if (body.mail !== undefined) {
      mailNuevo = body.mail.trim();
      // El cambio de mail no debe colisionar con otro transportista. El
      // chequeo a mano da un 409 rápido y amable; el índice único es la
      // garantía real contra carreras (ver prisma/migrations/20261216000000)
      const otro = await prisma.transportista.findFirst({
        where: { mail: mailNuevo, id: { not: id } },
        select: { id: true },
      });
      if (otro) {
        return NextResponse.json(
          { message: `Otro transportista ya usa el mail ${mailNuevo}` },
          { status: 409 }
        );
      }
      data.mail = mailNuevo;
    }
    if (body.contactoMail !== undefined) data.contactoMail = body.contactoMail.trim();
    if (body.contactoTel !== undefined) data.contactoTel = body.contactoTel.trim();

    let actualizado;
    try {
      actualizado = await prisma.transportista.update({ where: { id }, data });
    } catch (error) {
      // P2002: violación del índice único de mail. Solo ocurre si dos
      // peticiones simultáneas pasaron el chequeo de arriba (carrera)
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return NextResponse.json(
          { message: `Otro transportista ya usa el mail ${mailNuevo}` },
          { status: 409 }
        );
      }
      throw error;
    }

    return NextResponse.json(actualizado);
  } catch (error) {
    // DB no disponible: retornar 503 con info para que el cliente pueda degradar
    if (esErrorDBNoDisponible(error)) {
      return NextResponse.json(
        { message: 'Base de datos no disponible', error: 'db' },
        { status: 503 }
      );
    }
    console.error('Error al actualizar transportista:', error);
    return NextResponse.json({ message: 'Error interno del servidor' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const sesion = await getSesionActual();
    if (!sesion) {
      return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
    }

    // La eliminación de transportistas es exclusiva de ADMIN y ADMINISTRACION
    if (sesion.rol !== 'ADMIN' && sesion.rol !== 'ADMINISTRACION') {
      return NextResponse.json(
        { message: 'Solo un admin o administración puede eliminar transportistas' },
        { status: 403 }
      );
    }

    const { id } = await params;

    // Usar transacción para evitar race condition: contar y borrar atómicamente
    // Además, capturamos P2003 (FK violation) por si un ticket se inserta
    // entre el conteo y el delete (READ COMMITTED no previene phantom reads).
    const resultado = await prisma.$transaction(async (tx) => {
      const transportista = await tx.transportista.findUnique({ where: { id } });
      if (!transportista) {
        return { error: 'NOT_FOUND', message: 'Transportista no encontrado' };
      }

      // Verificar si hay tickets asociados a este transportista
      const ticketsAsociados = await tx.ticket.count({
        where: { transportistaId: id },
      });

      if (ticketsAsociados > 0) {
        return {
          error: 'HAS_TICKETS',
          message: `No se puede eliminar: el transportista tiene ${ticketsAsociados} ticket(s) asociado(s). Elimine o reasigne esos tickets primero.`,
        };
      }

      await tx.transportista.delete({ where: { id } });
      return { success: true };
    });

    if (resultado.error === 'NOT_FOUND') {
      return NextResponse.json({ message: resultado.message }, { status: 404 });
    }
    if (resultado.error === 'HAS_TICKETS') {
      return NextResponse.json({ message: resultado.message }, { status: 409 });
    }

    return NextResponse.json({ message: 'Transportista eliminado correctamente' });
  } catch (error) {
    if (esErrorDBNoDisponible(error)) {
      return NextResponse.json(
        { message: 'Base de datos no disponible', error: 'db' },
        { status: 503 }
      );
    }
    // P2003: foreign key constraint violation (ticket insertado entre conteo y delete)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      return NextResponse.json(
        {
          message:
            'No se puede eliminar: se ha creado un ticket para este transportista mientras se procesaba la eliminación. Reintente.',
        },
        { status: 409 }
      );
    }
    console.error('Error al eliminar transportista:', error);
    return NextResponse.json({ message: 'Error interno del servidor' }, { status: 500 });
  }
}
