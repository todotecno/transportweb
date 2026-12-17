import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { crearSesionDev, esDesarrollo } from '@/lib/auth';

export async function POST(request: NextRequest) {
  if (!esDesarrollo()) {
    return NextResponse.json({ message: 'Solo disponible en desarrollo' }, { status: 403 });
  }

  try {
    // Body: parseo tolerante (JSON inválido → 400, no 500)
    let userId: unknown;
    try {
      userId = (JSON.parse(await request.text()) as { userId?: unknown }).userId;
    } catch {
      return NextResponse.json({ message: 'El cuerpo de la petición no es JSON válido' }, { status: 400 });
    }

    if (typeof userId !== 'string' || userId.length === 0) {
      return NextResponse.json({ message: 'userId requerido (string)' }, { status: 400 });
    }

    // Verificar que el usuario existe (y conocer su rol para la redirección)
    const usuario = await prisma.usuario.findUnique({
      where: { id: userId },
      select: { id: true, rol: true },
    });

    if (!usuario) {
      return NextResponse.json({ message: 'Usuario no encontrado' }, { status: 404 });
    }

    const ok = await crearSesionDev(userId);
    if (!ok) {
      // Falló porque no hay DEV_SESSION_SECRET válido
      return NextResponse.json(
        { message: 'DEV_SESSION_SECRET no configurado en .env (mínimo 32 caracteres). Ver .env.example' },
        { status: 500 }
      );
    }

    // ADMIN aterriza en su panel de administración (resumen mensual +
    // listado completo de tickets); APROBADOR en el dashboard de aprobación;
    // ADMINISTRACION en el dashboard de management; NORMAL en el dashboard de
    // tickets propios.
    const redirect =
      usuario.rol === 'ADMIN'
        ? '/dashboard/admin'
        : usuario.rol === 'APROBADOR'
        ? '/dashboard/aprobador'
        : usuario.rol === 'ADMINISTRACION'
        ? '/dashboard/management'
        : '/dashboard/usuario';

    return NextResponse.json({ success: true, redirect });
  } catch (error) {
    console.error('Error en dev-login:', error);
    return NextResponse.json({ message: 'Error interno' }, { status: 500 });
  }
}