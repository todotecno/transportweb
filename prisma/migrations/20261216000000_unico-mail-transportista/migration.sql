-- Garantiza que no existan dos transportistas con el mismo mail.
-- Antes de esta migración la unicidad se chequeaba a mano en la API
-- (findFirst antes de crear), por lo que dos altas simultáneas podían
-- generar duplicados. El índice es la garantía real: la violación del
-- constraint llega a la API como P2002 y se responde con 409.
CREATE UNIQUE INDEX "Transportista_mail_key" ON "Transportista"("mail");
