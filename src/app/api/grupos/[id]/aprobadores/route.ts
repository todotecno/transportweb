import { NextRequest, NextResponse } from 'next/server';
import { prisma, esErrorDBNoDisponible } from '@/lib/prisma';
import { getSesionActual } from '@/lib/auth';
import { Rol } from '@prisma/client';

const ROLES_CON_FACULTAD: Rol[] = ['APROBADOR', 'ADMIN'];

interface PostAprobadorBody {
  aprobadorId: string;
  delegadoId?: string | null;
}

interface PatchAprobadorBody {
  /** Nuevo aprobador titular (solo admin puede cambiar al titular) */
  aprobadorId?: string;
  /** Nuevo delegado, o null para quitar la delegación */
  delegadoId?: string | null;
}

function validarPost(body: unknown): body is PostAprobadorBody {
  if (!body || typeof body !== 'object') return false;
  const b = body as Record<string, unknown>;
  return typeof b.aprobadorId === 'string' && b.aprobadorId.trim().length > 0;
}

function validarPatch(body: unknown): body is PatchAprobadorBody {
  if (!body || typeof body !== 'object') return false;
  const b = body as Record<string, unknown>;
  const tieneAprobador = b.aprobadorId !== undefined;
  const tieneDelegado = b.delegadoId !== undefined;
  if (!tieneAprobador && !tieneDelegado) return false;
  if (tieneAprobador && !(typeof b.aprobadorId === 'string' && b.aprobadorId.trim().length > 0)) return false;
  if (tieneDelegado && b.delegadoId !== null && !(typeof b.delegadoId === 'string' && b.delegadoId.trim().length > 0)) return false;
  return true;
}

/**
 * GET /api/grupos/[id]/aprobadores
 * Lista todos los aprobadores asignados a un grupo (con sus delegados)
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const sesion = await getSesionActual();
    if (!sesion) {
      return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
    }

    // Solo ADMIN puede ver la gestión de aprobadores por grupo
    if (sesion.rol !== 'ADMIN') {
      return NextResponse.json(
        { message: 'Solo un admin puede gestionar aprobadores de grupos' },
        { status: 403 }
      );
    }

    const { id: grupoId } = await params;

    const grupo = await prisma.grupo.findUnique({
      where: { id: grupoId },
      select: { id: true, nombre: true },
    });
    if (!grupo) {
      return NextResponse.json({ message: 'Grupo no encontrado' }, { status: 404 });
    }

    const aprobadores = await prisma.grupoAprobador.findMany({
      where: { grupoId },
      orderBy: { createdAt: 'asc' },
      include: {
        aprobador: { select: { id: true, nombre: true, email: true, rol: true } },
        delegado: { select: { id: true, nombre: true, email: true, rol: true } },
      },
    });

    return NextResponse.json({ grupo, aprobadores });
  } catch (error) {
    if (esErrorDBNoDisponible(error)) {
      return NextResponse.json(
        { message: 'Base de datos no disponible', error: 'db' },
        { status: 503 }
      );
    }
    console.error('Error al listar aprobadores del grupo:', error);
    return NextResponse.json({ message: 'Error interno del servidor' }, { status: 500 });
  }
}

/**
 * POST /api/grupos/[id]/aprobadores
 * Asigna un nuevo aprobador titular a un grupo (con delegado opcional)
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const sesion = await getSesionActual();
    if (!sesion) {
      return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
    }

    if (sesion.rol !== 'ADMIN') {
      return NextResponse.json(
        { message: 'Solo un admin puede asignar aprobadores a grupos' },
        { status: 403 }
      );
    }

    const { id: grupoId } = await params;

    const grupo = await prisma.grupo.findUnique({
      where: { id: grupoId },
      select: { id: true, nombre: true },
    });
    if (!grupo) {
      return NextResponse.json({ message: 'Grupo no encontrado' }, { status: 404 });
    }

    let body: unknown;
    try {
      body = JSON.parse(await request.text());
    } catch {
      return NextResponse.json(
        { message: 'El cuerpo de la petición no es JSON válido' },
        { status: 400 }
      );
    }

    if (!validarPost(body)) {
      return NextResponse.json(
        { message: 'Datos inválidos: aprobadorId es obligatorio' },
        { status: 400 }
      );
    }

    const { aprobadorId, delegadoId } = body;

    // Validar aprobador
    const aprobador = await prisma.usuario.findUnique({
      where: { id: aprobadorId },
      select: { id: true, nombre: true, email: true, rol: true },
    });
    if (!aprobador) {
      return NextResponse.json({ message: 'Aprobador no encontrado' }, { status: 404 });
    }
    if (!ROLES_CON_FACULTAD.includes(aprobador.rol)) {
      return NextResponse.json(
        { message: 'El aprobador debe tener rol APROBADOR o ADMIN' },
        { status: 400 }
      );
    }

    // Validar delegado si se proporciona
    let delegado = null;
    if (delegadoId !== undefined && delegadoId !== null) {
      delegado = await prisma.usuario.findUnique({
        where: { id: delegadoId },
        select: { id: true, nombre: true, email: true, rol: true },
      });
      if (!delegado) {
        return NextResponse.json({ message: 'Delegado no encontrado' }, { status: 404 });
      }
      if (!ROLES_CON_FACULTAD.includes(delegado.rol)) {
        return NextResponse.json(
          { message: 'El delegado debe tener rol APROBADOR o ADMIN' },
          { status: 400 }
        );
      }
      if (delegadoId === aprobadorId) {
        return NextResponse.json(
          { message: 'El delegado no puede ser el mismo que el aprobador titular' },
          { status: 400 }
        );
      }
    }

    // Verificar que no exista ya una asignación para este aprobador en este grupo
    const existente = await prisma.grupoAprobador.findUnique({
      where: { grupoId_aprobadorId: { grupoId, aprobadorId } },
      select: { id: true },
    });
    if (existente) {
      return NextResponse.json(
        { message: 'Este usuario ya es aprobador titular de este grupo' },
        { status: 409 }
      );
    }

    const nuevo = await prisma.grupoAprobador.create({
      data: {
        grupoId,
        aprobadorId,
        delegadoId: delegadoId ?? null,
      },
      include: {
        aprobador: { select: { id: true, nombre: true, email: true, rol: true } },
        delegado: { select: { id: true, nombre: true, email: true, rol: true } },
      },
    });

    return NextResponse.json(nuevo, { status: 201 });
  } catch (error) {
    if (esErrorDBNoDisponible(error)) {
      return NextResponse.json(
        { message: 'Base de datos no disponible', error: 'db' },
        { status: 503 }
      );
    }
    console.error('Error al asignar aprobador:', error);
    return NextResponse.json({ message: 'Error interno del servidor' }, { status: 500 });
  }
}

/**
 * PATCH /api/grupos/[id]/aprobadores
 * Actualiza el aprobador titular y/o delegado de una fila existente
 * Body: { aprobadorId?, delegadoId? } - al menos uno debe venir
 * Nota: cambiar el titular requiere que la fila exista (se identifica por la pareja grupoId+aprobadorId actual)
 * Para simplicidad, el body debe incluir el aprobadorId actual para identificar la fila, y opcionalmente nuevoAprobadorId
 * Pero como la clave única es grupoId+aprobadorId, cambiar el titular implica borrar y crear.
 * En su lugar, haremos que el body traiga: { actualAprobadorId, nuevoAprobadorId?, delegadoId? }
 * Simplifiquemos: PATCH recibe { idFila: string, nuevoAprobadorId?, delegadoId? }
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const sesion = await getSesionActual();
    if (!sesion) {
      return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
    }

    if (sesion.rol !== 'ADMIN') {
      return NextResponse.json(
        { message: 'Solo un admin puede modificar aprobadores de grupos' },
        { status: 403 }
      );
    }

    const { id: grupoId } = await params;

    const grupo = await prisma.grupo.findUnique({
      where: { id: grupoId },
      select: { id: true, nombre: true },
    });
    if (!grupo) {
      return NextResponse.json({ message: 'Grupo no encontrado' }, { status: 404 });
    }

    let body: unknown;
    try {
      body = JSON.parse(await request.text());
    } catch {
      return NextResponse.json(
        { message: 'El cuerpo de la petición no es JSON válido' },
        { status: 400 }
      );
    }

    // Body esperado: { idFila: string, nuevoAprobadorId?: string, delegadoId?: string | null }
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ message: 'Body inválido' }, { status: 400 });
    }
    const b = body as Record<string, unknown>;
    const idFila = b.idFila as string;
    const nuevoAprobadorId = b.nuevoAprobadorId as string | undefined;
    const delegadoId = b.delegadoId as string | null | undefined;

    if (!idFila || typeof idFila !== 'string') {
      return NextResponse.json({ message: 'idFila es obligatorio' }, { status: 400 });
    }

    // Verificar que la fila existe y pertenece a este grupo
    const fila = await prisma.grupoAprobador.findUnique({
      where: { id: idFila },
      select: { id: true, grupoId: true, aprobadorId: true, delegadoId: true },
    });
    if (!fila || fila.grupoId !== grupoId) {
      return NextResponse.json({ message: 'Asignación no encontrada en este grupo' }, { status: 404 });
    }

    // Si se cambia el titular, validar el nuevo aprobador
    if (nuevoAprobadorId !== undefined) {
      if (typeof nuevoAprobadorId !== 'string' || nuevoAprobadorId.trim().length === 0) {
        return NextResponse.json({ message: 'nuevoAprobadorId inválido' }, { status: 400 });
      }
      const nuevoAprobador = await prisma.usuario.findUnique({
        where: { id: nuevoAprobadorId },
        select: { id: true, nombre: true, email: true, rol: true },
      });
      if (!nuevoAprobador) {
        return NextResponse.json({ message: 'Nuevo aprobador no encontrado' }, { status: 404 });
      }
      if (!ROLES_CON_FACULTAD.includes(nuevoAprobador.rol)) {
        return NextResponse.json(
          { message: 'El nuevo aprobador debe tener rol APROBADOR o ADMIN' },
          { status: 400 }
        );
      }
      // Verificar que no haya conflicto de unique constraint
      const conflicto = await prisma.grupoAprobador.findUnique({
        where: { grupoId_aprobadorId: { grupoId, aprobadorId: nuevoAprobadorId } },
        select: { id: true },
      });
      if (conflicto && conflicto.id !== idFila) {
        return NextResponse.json(
          { message: 'El nuevo aprobador ya es titular de este grupo' },
          { status: 409 }
        );
      }
    }

    // Validar delegado si se proporciona
    if (delegadoId !== undefined && delegadoId !== null) {
      const delegado = await prisma.usuario.findUnique({
        where: { id: delegadoId },
        select: { id: true, nombre: true, email: true, rol: true },
      });
      if (!delegado) {
        return NextResponse.json({ message: 'Delegado no encontrado' }, { status: 404 });
      }
      if (!ROLES_CON_FACULTAD.includes(delegado.rol)) {
        return NextResponse.json(
          { message: 'El delegado debe tener rol APROBADOR o ADMIN' },
          { status: 400 }
        );
      }
      const titularFinal = nuevoAprobadorId ?? fila.aprobadorId;
      if (delegadoId === titularFinal) {
        return NextResponse.json(
          { message: 'El delegado no puede ser el mismo que el aprobador titular' },
          { status: 400 }
        );
      }
    }

    // Preparar datos de actualización
    const data: { aprobadorId?: string; delegadoId?: string | null } = {};
    if (nuevoAprobadorId !== undefined) data.aprobadorId = nuevoAprobadorId;

    // Manejar delegadoId
    if (delegadoId !== undefined) {
      // Se proporcionó explícitamente: usar el valor indicado (null = quitar delegación)
      data.delegadoId = delegadoId;
    } else if (fila.delegadoId) {
      // No se proporcionó, pero hay un delegado existente: verificar si aún es válido
      const delegadoActual = await prisma.usuario.findUnique({
        where: { id: fila.delegadoId },
        select: { rol: true },
      });
      if (!delegadoActual || !ROLES_CON_FACULTAD.includes(delegadoActual.rol)) {
        // El delegado ya no tiene rol válido, limpiar automáticamente
        data.delegadoId = null;
      }
      // Si el delegado sigue siendo válido, no cambiamos nada
    }
    // Si delegadoId == undefined y no hay delegado existente, no cambiamos nada

    const actualizado = await prisma.grupoAprobador.update({
      where: { id: idFila },
      data,
      include: {
        aprobador: { select: { id: true, nombre: true, email: true, rol: true } },
        delegado: { select: { id: true, nombre: true, email: true, rol: true } },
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
    console.error('Error al actualizar aprobador:', error);
    return NextResponse.json({ message: 'Error interno del servidor' }, { status: 500 });
  }
}

/**
 * DELETE /api/grupos/[id]/aprobadores?idFila=xxx
 * Elimina una asignación aprobador-grupo
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const sesion = await getSesionActual();
    if (!sesion) {
      return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
    }

    if (sesion.rol !== 'ADMIN') {
      return NextResponse.json(
        { message: 'Solo un admin puede eliminar aprobadores de grupos' },
        { status: 403 }
      );
    }

    const { id: grupoId } = await params;
    const { searchParams } = new URL(request.url);
    const idFila = searchParams.get('idFila');

    if (!idFila) {
      return NextResponse.json({ message: 'idFila es obligatorio' }, { status: 400 });
    }

    const fila = await prisma.grupoAprobador.findUnique({
      where: { id: idFila },
      select: { id: true, grupoId: true },
    });
    if (!fila || fila.grupoId !== grupoId) {
      return NextResponse.json({ message: 'Asignación no encontrada en este grupo' }, { status: 404 });
    }

    await prisma.grupoAprobador.delete({ where: { id: idFila } });

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (esErrorDBNoDisponible(error)) {
      return NextResponse.json(
        { message: 'Base de datos no disponible', error: 'db' },
        { status: 503 }
      );
    }
    console.error('Error al eliminar aprobador:', error);
    return NextResponse.json({ message: 'Error interno del servidor' }, { status: 500 });
  }
}