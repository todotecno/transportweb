-- DropForeignKey
ALTER TABLE "GrupoAprobador" DROP CONSTRAINT "GrupoAprobador_aprobadorId_fkey";

-- AddForeignKey
ALTER TABLE "GrupoAprobador" ADD CONSTRAINT "GrupoAprobador_aprobadorId_fkey" FOREIGN KEY ("aprobadorId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
