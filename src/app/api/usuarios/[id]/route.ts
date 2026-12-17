import { NextRequest, NextResponse } from 'next/server';
import { prisma, esErrorDBNoDisponible } from '@/lib/prisma';
import { getSesionActual } from '@/lib/auth';

const ROLES_VALIDOS = ['NORMAL', 'APROBADOR', 'ADMIN'] as const;
type RolValido = (typeof ROLES_VALIDOS)[number];

interface PatchUsuarioBody {
  rol?: RolValido;
  /** Id de grupo, o null para desasignar el grupo */
  grupoId?: string | null;
}

function validarPatch(body: unknown): body is PatchUsuarioBody {
  if (!body || typeof body !== 'object') return false;
  const b = body as Record<string, unknown>;
  const tieneRol = b.rol !== undefined;
  const tieneGrupo = b.grupoId !== undefined;
  // Al menos un campo para que el PATCH tenga efecto
  if (!tieneRol && !tieneGrupo) return false;
  if (tieneRol && !ROLES_VALIDOS.includes(b.rol as RolValido)) return false;
  if (
    tieneGrupo &&
    b.grupoId !== null &&
    (typeof b.grupoId !== 'string' || b.grupoId.trim().length === 0)
  ) {
    return false;
  }
  return true;
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    // Verificar sesión de desarrollo
    const sesion = await getSesionActual();
    if (!sesion) {
      return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
    }

    // La edición de usuarios es exclusiva de ADMIN
    if (sesion.rol !== 'ADMIN') {
      return NextResponse.json({ message: 'Solo un admin puede editar usuarios' }, { status: 403 });
    }

    const { id } = await params;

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
            'Datos inválidos: rol debe ser NORMAL, APROBADOR o ADMIN; grupoId debe ser un id de grupo o null',
        },
        { status: 400 }
      );
    }

    const usuario = await prisma.usuario.findUnique({ where: { id } });
    if (!usuario) {
      return NextResponse.json({ message: 'Usuario no encontrado' }, { status: 404 });
    }

    const data: { rol?: RolValido; grupoId?: string | null } = {};
    if (body.rol !== undefined) data.rol = body.rol;
    if (body.grupoId !== undefined) {
      // Si se asigna un grupo, debe existir
      if (body.grupoId !== null) {
        const grupo = await prisma.grupo.findUnique({
          where: { id: body.grupoId },
          select: { id: true },
        });
        if (!grupo) {
          return NextResponse.json({ message: 'El grupo no existe' }, { status: 400 });
        }
      }
      data.grupoId = body.grupoId;
    }

    const actualizado = await prisma.usuario.update({
      where: { id },
      data,
      select: { id: true, nombre: true, email: true, rol: true, grupoId: true },
    });

    return NextResponse.json(actualizado);
  } catch (error) {
    // DB no disponible: retornar 503 con info para que el cliente pueda degradar
    if (esErrorDBNoDisponible(error)) {
      return NextResponse.json(
        { message: 'Base de datos no disponible', error: 'db' },
        { status: 503 }
      );
    }
    console.error('Error al actualizar usuario:', error);
    return NextResponse.json({ message: 'Error interno del servidor' }, { status: 500 });
  }
}
