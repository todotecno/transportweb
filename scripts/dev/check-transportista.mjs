// Script de desarrollo: imprime el id del primer transportista.
// Uso: node scripts/dev/check-transportista.mjs
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

prisma.transportista
  .findFirst({ select: { id: true, nombre: true } })
  .then((t) => console.log(t?.id ?? ''))
  .finally(() => prisma.$disconnect());
