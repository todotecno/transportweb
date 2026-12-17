import { NextRequest, NextResponse } from 'next/server';
import { prisma, esErrorDBNoDisponible } from '@/lib/prisma';
import { getSesionActual } from '@/lib/auth';

const MAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function esMailValido(v: unknown): boolean {
  return typeof v === 'string' && v.trim().length > 0 && MAIL_RE.test(v.trim());
}

interface CreateTransportistaBody {
  nombre: string;
  mail: string;
  contactoMail: string;
  contactoTel: string;
}

function validarBody(body: unknown): body is CreateTransportistaBody {
  if (!body || typeof body !== 'object') return false;
  const b = body as Record<string, unknown>;
  const nombreOk = typeof b.nombre === 'string' && b.nombre.trim().length > 0;
  const telOk = typeof b.contactoTel === 'string' && b.contactoTel.trim().length > 0;
  return nombreOk && esMailValido(b.mail) && esMailValido(b.contactoMail) && telOk;
}

export async function POST(request: NextRequest) {
  try {
    // Verificar sesión de desarrollo
    const sesion = await getSesionActual();
    if (!sesion) {
      return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
    }

    // El alta de transportistas es exclusiva de ADMIN
    if (sesion.rol !== 'ADMIN') {
      return NextResponse.json(
        { message: 'Solo un admin puede crear transportistas' },
        { status: 403 }
      );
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
        {
          message:
            'Datos inválidos: nombre y teléfono no pueden estar vacíos; mail y contactoMail deben ser correos válidos',
        },
        { status: 400 }
      );
    }

    // Evitar dobles: el mismo mail de empresa ya cargado (mail no es único en
    // el schema, por lo que se hace el chequeo a mano antes de crear)
    const existente = await prisma.transportista.findFirst({
      where: { mail: body.mail.trim() },
      select: { id: true },
    });
    if (existente) {
      return NextResponse.json(
        { message: `Ya existe un transportista con el mail ${body.mail.trim()}` },
        { status: 409 }
      );
    }

    const transportista = await prisma.transportista.create({
      data: {
        nombre: body.nombre.trim(),
        mail: body.mail.trim(),
        contactoMail: body.contactoMail.trim(),
        contactoTel: body.contactoTel.trim(),
      },
    });

    return NextResponse.json(transportista, { status: 201 });
  } catch (error) {
    // DB no disponible: retornar 503 con info para que el cliente pueda degradar
    if (esErrorDBNoDisponible(error)) {
      return NextResponse.json(
        { message: 'Base de datos no disponible', error: 'db' },
        { status: 503 }
      );
    }
    console.error('Error al crear transportista:', error);
    return NextResponse.json({ message: 'Error interno del servidor' }, { status: 500 });
  }
}
