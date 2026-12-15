const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

prisma.usuario.findMany({ select: { id: true, email: true, nombre: true, rol: true } })
  .then(users => console.log(JSON.stringify(users, null, 2)))
  .finally(() => prisma.$disconnect());