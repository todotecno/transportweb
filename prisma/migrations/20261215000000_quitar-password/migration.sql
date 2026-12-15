-- Modifica la tabla `Usuario`: quita la columna residual `password` (el acceso final es SSO)
ALTER TABLE "Usuario" DROP COLUMN "password";
