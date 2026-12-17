import { NextRequest, NextResponse } from 'next/server';
import { prisma, esErrorDBNoDisponible } from '@/lib/prisma';
import { getSesionActual } from '@/lib/auth';

interface CreateGrupoBody {
  nombre: string;
}

function validarBody(body: unknown): body is CreateGrupoBody {
  if (!body || typeof body !== 'object') return false;
  const b = body as Record<string, unknown>;
  return typeof b.nombre === 'string' && b.nombre.trim().length > 0;
}

export async function POST(request: NextRequest) {
  try {
    // Verificar sesión de desarrollo
    const sesion = await getSesionActual();
    if (!sesion) {
      return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
    }

    // El alta de grupos es exclusiva de ADMIN
    if (sesion.rol !== 'ADMIN') {
      return NextResponse.json({ message: 'Solo un admin puede crear grupos' }, { status: 403 });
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

    if (!validarBody(body)) {
      return NextResponse.json(
        { message: 'Datos inválidos: el nombre del grupo no puede estar vacío' },
        { status: 400 }
      );
    }

    // Evitar dobles: nombre no es único en el schema (insensible a mayúsculas)
    const existente = await prisma.grupo.findFirst({
      where: { nombre: { equals: body.nombre.trim(), mode: 'insensitive' } },
      select: { id: true },
    });
    if (existente) {
      return NextResponse.json(
        { message: `Ya existe un grupo llamado ${body.nombre.trim()}` },
        { status: 409 }
      );
    }

    const grupo = await prisma.grupo.create({
      data: { nombre: body.nombre.trim() },
      select: { id: true, nombre: true },
    });

    return NextResponse.json(grupo, { status: 201 });
  } catch (error) {
    // DB no disponible: retornar 503 con info para que el cliente pueda degradar
    if (esErrorDBNoDisponible(error)) {
      return NextResponse.json(
        { message: 'Base de datos no disponible', error: 'db' },
        { status: 503 }
      );
    }
    console.error('Error al crear grupo:', error);
    return NextResponse.json({ message: 'Error interno del servidor' }, { status: 500 });
  }
}
