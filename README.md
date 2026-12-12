# Web dashboard: portal de pedido de transporte

Portal interno para que los empleados soliciten transporte y para que los admins los aprueben o rechacen.

## Estructura
- `src/auth/`: login SSO (Microsoft), sesiones y roles (usuario, admin, superuser).
- `src/users/`: importación de empleados desde CSV y gestión de roles.
- `src/tickets/`: modelo de ticket, numeración automática, estados y motivo de rechazo.
- `src/dashboard/user/`: botón "Requerir transporte", historial y agendados.
- `src/dashboard/admin/`: pendientes, resumen mensual y listado con filtros.
- `src/map/`: selección de trayecto A → B con un servicio de mapas gratuito.
- `src/notifications/`: mails desde la cuenta corporativa.
- `src/transport-provider/`: integración con la empresa de transporte (API o mail, pendiente).
- `src/db/`: esquema, migraciones y conexión.
- `tests/`: pruebas unitarias e de integración.
- `data/`: formato de ejemplo del CSV de empleados (sin datos reales).
- `scripts/`: datos de prueba para testeo local.

## Pendiente de definir
- Stack tecnológico.
- Método de envío a la empresa de transporte.
- Comportamiento al editar o cancelar un ticket ya enviado.
