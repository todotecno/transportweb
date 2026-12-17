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

    // Dos salvaguardas al cambiar rol:
    // 1) No se puede cambiar el rol del propio usuario: un admin no puede
    //    auto-degradarse ni auto-quitarse de la administración.
    if (body.rol !== undefined && id === sesion.id) {
      return NextResponse.json({ message: 'No puedes cambiar tu propio rol' }, { status: 400 });
    }
    // 2) El sistema no puede quedarse sin ningún admin: si el usuario es el
    //    último ADMIN, bajar su rol dejaría el sistema sin administración.
    if (body.rol !== undefined && body.rol !== 'ADMIN' && usuario.rol === 'ADMIN') {
      const admins = await prisma.usuario.count({ where: { rol: 'ADMIN' } });
      if (admins === 1) {
        return NextResponse.json(
          {
            message:
              'No se puede dejar el sistema sin ningún admin: promociona a otro usuario a admin antes de bajar este rol',
          },
          { status: 409 }
        );
      }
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

    // Un usuario sin facultad de aprobación (rol final NORMAL) no puede
    // conservar filas de aprobador en grupos: quedaría un "aprobador que no
    // es aprobador" y el grupo, sin aprobador efectivo para resolver tickets
    // (ver encontrarAprobador en /api/tickets). Se limpia en la misma
    // transacción que el cambio:
    //  - si es el aprobador TITULAR del grupo, la fila entera se borra: el
    //    grupo queda sin aprobador y sus tickets caen en la bandeja de un
    //    ADMIN (el delegado solo existe como refuerzo, no como titular).
    //  - si solo es DELEGADO, se quita la referencia y la fila conserva al
    //    titular, que sigue siendo aprobador válido.
    const rolFinal: RolValido = body.rol ?? usuario.rol;

    const actualizado = await prisma.$transaction(async (tx) => {
      const usuarioActualizado = await tx.usuario.update({
        where: { id },
        data,
        select: { id: true, nombre: true, email: true, rol: true, grupoId: true },
      });
      if (rolFinal === 'NORMAL') {
        await tx.grupoAprobador.deleteMany({ where: { aprobadorId: id } });
        await tx.grupoAprobador.updateMany({
          where: { delegadoId: id, aprobadorId: { not: id } },
          data: { delegadoId: null },
        });
      }
      return usuarioActualizado;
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
