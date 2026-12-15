import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

const grupos = await prisma.grupoAprobador.findMany({
  include: {
    grupo: true,
    aprobador: true,
    delegado: true,
  },
});
console.log('GruposAprobador:');
console.log(JSON.stringify(grupos, null, 2));

const usuarios = await prisma.usuario.findMany({
  select: { id: true, email: true, nombre: true, rol: true, grupoId: true },
});
console.log('\nUsuarios:');
console.log(JSON.stringify(usuarios, null, 2));

await prisma.$disconnect();