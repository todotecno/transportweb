import { NextRequest, NextResponse } from 'next/server';
import { prisma, esErrorDBNoDisponible } from '@/lib/prisma';
import { getSesionActual } from '@/lib/auth';

const ROLES_VALIDOS = ['NORMAL', 'APROBADOR', 'ADMIN', 'ADMINISTRACION'] as const;
type RolValido = (typeof ROLES_VALIDOS)[number];

/**
 * Clave arbitraria y estable del lock advisory de Postgres que serializa las
 * degradaciones de ADMIN (pg_advisory_xact_lock, se libera solo al
 * commit/rollback). Basta con que todas pasen por el mismo lock: el conteo
 * de admins que sigue es fiable aunque lleguen dos degradaciones a la vez.
 */
const LOCK_ULTIMO_ADMIN = 58213;

/** Marcador interno: la degradación dejaría el sistema sin admins (→ 409). */
class UltimoAdminError extends Error {
  constructor() {
    super('El usuario es el último admin del sistema');
  }
}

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
            'Datos inválidos: rol debe ser NORMAL, APROBADOR, ADMIN o ADMINISTRACION; grupoId debe ser un id de grupo o null',
        },
        { status: 400 }
      );
    }

    const usuario = await prisma.usuario.findUnique({ where: { id } });
    if (!usuario) {
      return NextResponse.json({ message: 'Usuario no encontrado' }, { status: 404 });
    }

    // Salvaguarda de auto-administración: un admin no puede cambiar su
    // propio rol ni auto-degradarse ni auto-promoverse. (El control del
    // "último admin" corre más abajo, DENTRO de la transacción y con lock,
    // para que sea fiable ante degradaciones concurrentes.)
    if (body.rol !== undefined && id === sesion.id) {
      return NextResponse.json({ message: 'No puedes cambiar tu propio rol' }, { status: 400 });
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
    // es aprobador" y el grupo quedaría sin aprobador efectivo para resolver
    // tickets (ver encontrarAprobador en /api/tickets). Se limpia en la
    // misma transacción que el cambio:
    //  - si es el aprobador TITULAR y el grupo tiene un DELEGADO con
    //    facultad de aprobación (APROBADOR o ADMIN), el delegado se promueve
    //    a titular: el grupo conserva su aprobador efectivo y el delegado
    //    sigue viendo/resolviendo los tickets del grupo.
    //  - si es titular y no hay delegado válido, la fila se borra y los
    //    tickets del grupo caen en la bandeja de un ADMIN.
    //  - si solo es DELEGADO, se quita la referencia y la fila conserva al
    //    titular, que sigue siendo aprobador válido.
    // Adicionalmente, el control del "último ADMIN" corre aquí, DENTRO de
    // la transacción, para que sea fiable ante degradaciones concurrentes.
    const rolFinal: RolValido = body.rol ?? usuario.rol;

    const actualizado = await prisma.$transaction(async (tx) => {
      // Lock advisory de transacción: serializa las degradaciones de ADMIN
      // (la clave es fija, por lo que todas las peticiones compiten por el
      // mismo lock). La segunda degradación concorrente espera a que la
      // primera commitee y recién entonces cuenta admins: así el sistema
      // nunca queda con cero admins, aun bajo carrera.
      if (body.rol !== undefined && body.rol !== 'ADMIN' && usuario.rol === 'ADMIN') {
        // "IS NULL" para que la query devuelva un booleano y no la columna
        // void de la función (que Prisma no sabe deserializar).
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(${LOCK_ULTIMO_ADMIN}) IS NULL`;
        const admins = await tx.usuario.count({ where: { rol: 'ADMIN' } });
        if (admins === 1) {
          throw new UltimoAdminError();
        }
      }

      const usuarioActualizado = await tx.usuario.update({
        where: { id },
        data,
        select: { id: true, nombre: true, email: true, rol: true, grupoId: true },
      });

      if (rolFinal !== 'APROBADOR' && rolFinal !== 'ADMIN') {
        // Un usuario sin facultad de aprobación (rol final NORMAL o ADMINISTRACION) no puede
        // conservar filas de aprobador en grupos. Esto evita "aprobadores que no son
        // aprobadores" y tickets huérfanos sin aprobador válido.
        // Se limpia en la misma transacción que el cambio:
        //  - si es el aprobador TITULAR y el grupo tiene un DELEGADO con
        //    facultad de aprobación (APROBADOR o ADMIN), el delegado hereda la titularidad:
        //    el grupo conserva su aprobador efectivo y el delegado
        //    sigue viendo/resolviendo los tickets del grupo.
        //  - si es titular y no hay delegado válido, la fila se borra y los
        //    tickets del grupo caen en la bandeja de un ADMIN.
        //  - si solo es DELEGADO, se quita la referencia y la fila conserva al
        //    titular, que sigue siendo aprobador válido.
        
        // Primero verificar si el delegado al que se quiere promover ya es titular
        // en ese mismo grupo (violación de unique constraint)
        const filasTitular = await tx.grupoAprobador.findMany({
          where: { aprobadorId: id },
          select: { id: true, grupoId: true, delegadoId: true },
        });
        for (const fila of filasTitular) {
          const delegado = fila.delegadoId
            ? await tx.usuario.findUnique({
                where: { id: fila.delegadoId },
                select: { rol: true },
              })
            : null;
          // Solo promover si el delegado tiene rol APROBADOR o ADMIN
          if (delegado && (delegado.rol === 'APROBADOR' || delegado.rol === 'ADMIN')) {
            // Verificar que no exista ya una fila con este delegado como titular
            // en el mismo grupo (para evitar unique constraint violation)
            const filaExistente = await tx.grupoAprobador.findFirst({
              where: {
                grupoId: fila.grupoId,
                aprobadorId: fila.delegadoId as string,
              },
            });
            if (filaExistente) {
              // Ya existe un titular con ese ID: borrar la fila actual para
              // evitar unique constraint violation. El titular existente mantiene
              // el grupo y el delegado perderá acceso a tickets de este grupo.
              await tx.grupoAprobador.delete({ where: { id: fila.id } });
            } else {
              // Promover al delegado a titular
              await tx.grupoAprobador.update({
                where: { id: fila.id },
                data: { aprobadorId: fila.delegadoId as string, delegadoId: null },
              });
            }
          } else {
            // Sin delegación válida: los tickets del grupo caen en la
            // bandeja de un ADMIN.
            await tx.grupoAprobador.delete({ where: { id: fila.id } });
          }
        }
        // Filas donde solo es DELEGADO: se quita la referencia para evitar
        // que un delegado sin rol APROBADOR/APROBADOR aparezca como titular.
        await tx.grupoAprobador.updateMany({
          where: { delegadoId: id, aprobadorId: { not: id } },
          data: { delegadoId: null },
        });
      }
      return usuarioActualizado;
    });

    return NextResponse.json(actualizado);
  } catch (error) {
    // La degradación dejaría el sistema sin ningún admin: es un 409 de
    // estado (no un fallo real), se responde sin tocar nada.
    if (error instanceof UltimoAdminError) {
      return NextResponse.json(
        {
          message:
            'No se puede dejar el sistema sin ningún admin: promociona a otro usuario a admin antes de bajar este rol',
        },
        { status: 409 }
      );
    }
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
