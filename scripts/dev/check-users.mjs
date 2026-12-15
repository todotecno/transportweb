// Script de desarrollo: lista los usuarios de la BD.
// Uso: node scripts/dev/check-users.mjs
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

prisma.usuario
  .findMany({ select: { id: true, email: true, nombre: true, rol: true, grupoId: true } })
  .then((users) => console.log(JSON.stringify(users, null, 2)))
  .finally(() => prisma.$disconnect());
