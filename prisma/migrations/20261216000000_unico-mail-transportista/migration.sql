-- Garantiza que no existan dos transportistas con el mismo mail.
-- Antes de esta migración la unicidad se chequeaba a mano en la API
-- (findFirst antes de crear), por lo que dos altas simultáneas podían
-- generar duplicados. El índice es la garantía real: la violación del
-- constraint llega a la API como P2002 y se responde con 409.
--
-- El CREATE UNIQUE INDEX de abajo FALLARÍA si la BD ya tiene duplicados
-- históricos (p. ej. de pruebas). Antes de crearlo se limpia: por mail se
-- conserva el registro más antiguo (empates resueltos por el id menor) y
-- los tickets de los duplicados pasan al conservado (Ticket.transportistaId
-- es una FK requerida, no se puede borrar el transportista con tickets).
-- En una BD sin duplicados ambas sentencias no tocan nada.

-- 1) Reasignar los tickets de cada duplicado (registro con algún otro del
--    mismo mail estrictamente anterior) al registro "representativo" del
--    mail: el más antiguo, y con el id menor si hay empate de createdAt.
UPDATE "Ticket" AS x
SET "transportistaId" = rep.id
FROM "Transportista" AS n, "Transportista" AS rep
WHERE n.id = x."transportistaId"
  AND rep."mail" = n."mail"
  AND (rep."createdAt" < n."createdAt"
       OR (rep."createdAt" = n."createdAt" AND rep."id" < n."id"))
  AND NOT EXISTS (
    SELECT 1
    FROM "Transportista" AS o
    WHERE o."mail" = n."mail"
      AND o.id <> rep.id
      AND (o."createdAt" < rep."createdAt"
           OR (o."createdAt" = rep."createdAt" AND o."id" < rep."id"))
  );

-- 2) Borrar los duplicados: todo registro que tenga al menos otro del mismo
--    mail estrictamente anterior (queda solo el más antiguo por mail).
DELETE FROM "Transportista" AS n
USING "Transportista" AS rep
WHERE rep."mail" = n."mail"
  AND (rep."createdAt" < n."createdAt"
       OR (rep."createdAt" = n."createdAt" AND rep."id" < n."id"));

CREATE UNIQUE INDEX "Transportista_mail_key" ON "Transportista"("mail");
