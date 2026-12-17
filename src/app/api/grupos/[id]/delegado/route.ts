import { NextRequest, NextResponse } from 'next/server';
import { prisma, esErrorDBNoDisponible } from '@/lib/prisma';
import { getSesionActual } from '@/lib/auth';
import { Rol } from '@prisma/client';

const ROLES_CON_FACULTAD: Rol[] = ['APROBADOR', 'ADMIN'];

interface PatchDelegadoBody {
  /** Id del usuario que será delegado, o null para quitar la delegación */
  delegadoId: string | null;
}

function validarBody(body: unknown): body is PatchDelegadoBody {
  if (!body || typeof body !== 'object') return false;
  const b = body as Record<string, unknown>;
  return b.delegadoId === null || (typeof b.delegadoId === 'string' && b.delegadoId.trim().length > 0);
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const sesion = await getSesionActual();
    if (!sesion) {
      return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
    }

    // Solo APROBADOR y ADMIN pueden delegar sus grupos
    if (sesion.rol !== 'APROBADOR' && sesion.rol !== 'ADMIN') {
      return NextResponse.json(
        { message: 'Solo un aprobador o admin puede delegar grupos' },
        { status: 403 }
      );
    }

    const { id: grupoId } = await params;

    // Body: parseo tolerante
    let body: unknown;
    try {
      body = JSON.parse(await request.text());
    } catch {
      return NextResponse.json(
        { message: 'El cuerpo de la petición no es JSON válido' },
        { status: 400 }
      );
    }

    if (!validarBody(body)) {
      return NextResponse.json(
        { message: 'Datos inválidos: delegadoId debe ser un id de usuario o null' },
        { status: 400 }
      );
    }

    // Verificar que el grupo existe
    const grupo = await prisma.grupo.findUnique({
      where: { id: grupoId },
      select: { id: true, nombre: true },
    });
    if (!grupo) {
      return NextResponse.json({ message: 'Grupo no encontrado' }, { status: 404 });
    }

    // Verificar que el usuario actual es aprobador titular de este grupo
    const grupoAprobador = await prisma.grupoAprobador.findUnique({
      where: { grupoId_aprobadorId: { grupoId, aprobadorId: sesion.id } },
      select: { id: true, delegadoId: true },
    });

    if (!grupoAprobador) {
      return NextResponse.json(
        { message: 'No sos el aprobador titular de este grupo' },
        { status: 403 }
      );
    }

    const { delegadoId } = body;

    // Si se asigna un delegado, validar que existe y tiene rol APROBADOR o ADMIN
    if (delegadoId !== null) {
      const delegado = await prisma.usuario.findUnique({
        where: { id: delegadoId },
        select: { id: true, nombre: true, email: true, rol: true },
      });
      if (!delegado) {
        return NextResponse.json({ message: 'Usuario no encontrado' }, { status: 404 });
      }
      if (!ROLES_CON_FACULTAD.includes(delegado.rol)) {
        return NextResponse.json(
          { message: 'El delegado debe tener rol APROBADOR o ADMIN' },
          { status: 400 }
        );
      }
      // No puede delegar en sí mismo
      if (delegadoId === sesion.id) {
        return NextResponse.json(
          { message: 'No podés delegar en vos mismo' },
          { status: 400 }
        );
      }
    }

    // Actualizar la delegación
    const actualizado = await prisma.grupoAprobador.update({
      where: { id: grupoAprobador.id },
      data: { delegadoId },
      include: {
        aprobador: { select: { id: true, nombre: true, email: true } },
        delegado: { select: { id: true, nombre: true, email: true, rol: true } },
        grupo: { select: { id: true, nombre: true } },
      },
    });

    return NextResponse.json(actualizado);
  } catch (error) {
    if (esErrorDBNoDisponible(error)) {
      return NextResponse.json(
        { message: 'Base de datos no disponible', error: 'db' },
        { status: 503 }
      );
    }
    console.error('Error al actualizar delegación:', error);
    return NextResponse.json({ message: 'Error interno del servidor' }, { status: 500 });
  }
}