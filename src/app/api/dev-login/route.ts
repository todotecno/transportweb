import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { crearSesionDev, esDesarrollo } from '@/lib/auth';

export async function POST(request: NextRequest) {
  if (!esDesarrollo()) {
    return NextResponse.json({ message: 'Solo disponible en desarrollo' }, { status: 403 });
  }

  try {
    const bodyText = await request.text();
    console.log('Raw body:', bodyText);
    const { userId } = JSON.parse(bodyText);

    if (!userId || typeof userId !== 'string') {
      return NextResponse.json({ message: 'userId requerido' }, { status: 400 });
    }

    // Verificar que el usuario existe
    const usuario = await prisma.usuario.findUnique({
      where: { id: userId },
      select: { id: true },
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

    return NextResponse.json({ success: true, redirect: '/dashboard/usuario' });
  } catch (error) {
    console.error('Error en dev-login:', error);
    return NextResponse.json({ message: 'Error interno' }, { status: 500 });
  }
}