# TransportWeb

Portal de gestión de requerimientos de transporte con cuatro roles: **usuario**, **aprobador**, **admin** y **administración**.

> En desarrollo la autenticación es por el login de `/dev-login` (cookie de sesión firmada con
> HMAC). El login real de producción (SSO vía NextAuth) está planificado: por eso `Usuario.password`
> es opcional en el schema y los mails de ticket se envían por SMTP configurable.

## Stack

| Capa          | Tecnología                                      |
| ------------- | ----------------------------------------------- |
| Framework     | Next.js 16.5 (App Router) + React 19            |
| Lenguaje      | TypeScript (strict)                             |
| Styles        | Tailwind CSS 3                                  |
| ORM           | Prisma 5                                        |
| Base de datos | PostgreSQL 16 (Docker)                          |
| Lint          | ESLint 9 (flat config) + `next/core-web-vitals` |
| Formato       | Prettier + `prettier-plugin-tailwindcss`        |

## Requisitos

- **Node.js >= 18.18.0** y npm >= 9 (fijado en `package.json` → `engines`; probado con Node 26)
- Docker Desktop con backend WSL2

## Setup

```bash
# 1. Levantar PostgreSQL
docker compose up -d

# 2. Configurar variables de entorno
copy .env.example .env   # (cp .env.example .env en Linux/macOS)

# 3. Instalar dependencias
npm install

# 4. Sincronizar el esquema con la base de datos
npx prisma db push
```

Al reiniciar la máquina, Docker Desktop no arranca solo: abraslo (o corre `docker compose up -d`
desde la raíz del repo) antes de usar la base de datos.

## Scripts

| Comando                | Descripción                                                       |
| ---------------------- | ----------------------------------------------------------------- |
| `npm run dev`          | Servidor de desarrollo en http://localhost:3000                   |
| `npm run build`        | Build de producción                                               |
| `npm run start`        | Servir el build de producción                                     |
| `npm run lint`         | ESLint                                                            |
| `npm run lint:fix`     | ESLint con arreglos automáticos                                   |
| `npm run format`       | Formatear con Prettier                                            |
| `npm run format:check` | Verificar formato sin escribir                                    |
| `npm run db:push`      | `prisma db push` — sincroniza el schema con la BD                 |
| `npm run db:generate`  | `prisma generate` — genera el cliente tipado                      |
| `npm run db:studio`    | Prisma Studio (UI para explorar datos)                            |
| `npm run db:seed`      | `ts-node prisma/seed.ts` — carga datos de prueba (usuarios, etc.) |

## Estructura

```
transportweb/                    (raíz del repo)
├── docker-compose.yml           # PostgreSQL 16 en el puerto 5432
├── .env.example                 # Plantilla: DATABASE_URL, DEV_SESSION_SECRET, SMTP
├── eslint.config.mjs            # ESLint 9 flat config (Next + Prettier)
├── prisma/
│   ├── schema.prisma            # Modelos: Usuario, Grupo, GrupoAprobador, Transportista, Ticket
│   ├── migrations/              # Migraciones SQL
│   └── seed.ts                  # Datos de prueba (npm run db:seed)
└── src/
    ├── proxy.ts                 # Protección de rutas en desarrollo (auth + redirecciones por rol)
    ├── app/
    │   ├── dev-login/           # Login de desarrollo (elige cualquier usuario de la BD)
    │   ├── dashboard/
    │   │   ├── usuario/         # Dashboard NORMAL: "Mis Tickets" + "Requerir Transporte"
    │   │   ├── aprobador/       # Dashboard APROBADOR/ADMIN: "Revisión" + "Mi transporte"
    │   │   ├── admin/           # Panel ADMIN: pestañas Usuarios/Transportistas + /admin/tickets
    │   │   └── management/      # Panel ADMINISTRACION: ABM transportistas + tickets del mes
    │   ├── tickets/[numero]/    # Detalle de un ticket por su número
    │   └── api/                 # Rutas de API (dev-login, tickets, transportistas, usuarios, grupos)
    └── lib/
        ├── prisma.ts            # Cliente Prisma singleton (+ detección de "BD no disponible")
        ├── auth.ts              # Sesión de desarrollo (cookies firmadas HMAC)
        ├── mail.ts              # Mails de tickets (Nodemailer/SMTP por env vars)
        ├── dashboard.ts         # Consultas por rol: pendientes, tickets propios, resumen mes, ABM
        └── ticketsFiltros.ts    # Filtros/paginación del listado y del export a Excel
```

## Pantallas y flujo por rol

### Login de desarrollo — `/dev-login`

- Lista los usuarios de la base de datos; `POST /api/dev-login` crea la sesión
  (cookie firmada con `DEV_SESSION_SECRET`) y devuelve el dashboard destino según el rol:
  ADMIN → `/dashboard/admin`, APROBADOR → `/dashboard/aprobador`, ADMINISTRACION → `/dashboard/management`, NORMAL → `/dashboard/usuario`.
- `src/proxy.ts` ("proxy" es el reemplazo del middleware en esta versión de Next) actúa como
  primera barrera en desarrollo: sin sesión, `/dashboard/*` redirige a `/dev-login` y `/api/*`
  devuelve 401; un rol que no corresponde a la ruta lo manda a su dashboard. Si la BD no está
  disponible el proxy no bloquea y cada página gestiona su degradación
  (`/dev-login?error=db`). Las páginas y la API revalidan sesión y rol (defensa en profundidad).

### Usuario normal — `/dashboard/usuario`

- **"Mis Tickets"**: tickets propios con badge de estado y motivo de rechazo (cuando aplica).
- **"Requerir Transporte"** (modal, `POST /api/tickets`): empresa de transporte (de los
  transportistas registrados), origen y destino (autocompletado de dirección o "Seleccionar en
  mapa" con coordenadas), fecha y hora, motivo y observaciones.
- El ticket nace `PENDIENTE` y se le asigna el aprobador del grupo del creador (el
  `GrupoAprobador` más antiguo); si el usuario no tiene grupo o el grupo no tiene aprobador,
  cae en la bandeja del ADMIN más antiguo. La empresa recibe un mail de aviso (si hay SMTP).

### Aprobador — `/dashboard/aprobador` (entran APROBADOR y ADMIN)

- Pestaña **"Revisión"**: tickets `PENDIENTE` de usuarios de los grupos donde el aprobador es
  titular **o delegado** (un ADMIN ve todos). Por ticket: "Ver detalle" (modal con trayecto,
  fechas, motivo y empresa), **Aceptar** o **Rechazar** (motivo obligatorio) vía
  `PATCH /api/tickets/[id]`. La actualización es atómica (la carrera entre dos aprobadores se
  resuelve con 409 "El ticket ya fue resuelto") y se notifican por mail al usuario y al aprobador.
- Pestaña **"Mi transporte"**: la misma funcionalidad del dashboard de usuario (sus tickets
  propios + el modal de requerir transporte).

### Admin — `/dashboard/admin`

Además de "Revisión" y "Mi transporte" (como el aprobador):

- Pestaña **"Usuarios"**: tabla de todos los usuarios con **buscador por nombre**; modal de
  edición para cambiar **rol** (usuario/aprobador/admin/administración) y **grupo** (asignar o quitar, vía
  `PATCH /api/usuarios/[id]`); alta de grupos (**"Crear grupo"**, `POST /api/grupos`; 409 si
  ya existe con ese nombre). Salvaguardas al cambiar rol: un admin no puede cambiar su propio
  rol (400) ni dejar el sistema sin ningún admin (409; el conteo corre dentro de la transacción
  con un lock advisory de Postgres, así es fiable incluso con degradaciones concurrentes).
  Bajar un usuario a NORMAL limpia automáticamente su participación en `GrupoAprobador` en la
  misma transacción: si era el titular de un grupo y este tiene un delegado válido, el delegado
  pasa a ser titular; sin delegado válido la fila se borra y los tickets del grupo caen en la
  bandeja ADMIN; si solo era delegado se nullifica la referencia conservando al titular.
- Pestaña **"Transportistas"**: alta de transportistas (`POST /api/transportistas`, 409 si el
  mail ya está en uso; la unicidad está garantizada además por un índice único en la BD, ver
  `prisma/migrations/20261216000000_unico-mail-transportista`, que limpia duplicados históricos
  antes de crear el índice) y edición de los 4 campos
  (`PATCH /api/transportistas/[id]`, 409 si el nuevo mail colisiona).
- **Resumen mensual** de tickets aceptados y botón "Ver todos los tickets".

### Administración — `/dashboard/management` (solo ADMINISTRACION)

Panel exclusivo para el rol ADMINISTRACION con dos secciones:

1. **ABM de Transportistas**: reutiliza el mismo componente compartido
   (`TransportistasAdminClient`) que el panel Admin, con alta y edición de transportistas
   (nombre, mail, contactoMail, contactoTel), validación de mail único.
2. **Tickets del mes actual**: tabla con todos los tickets cuyo viaje (`fechaHora`) cae en el
   mes actual (mismo criterio que el resumen mensual del Admin). Incluye botón **Exportar a Excel**
   que descarga un `.xlsx` con las columnas: N° Ticket, Usuario, Origen, Destino, Fecha/Hora,
   Empresa, Estado, Aprobador, Creado. El endpoint usado es `GET /api/tickets/export?mes=YYYY-MM`.

### Listado de tickets — `/dashboard/admin/tickets` (solo ADMIN)

- Filtros por **estado**, **usuario** y **rango de fechas** (sobre la fecha del viaje),
  paginación, y columnas separadas de **fecha de creación** y **fecha del viaje**.
- **Exportación a Excel** (`.xlsx` vía `GET /api/tickets/export`): todos los tickets sin
  parámetros, o `mes=YYYY-MM` solo viajes de ese mes; el header `X-Export-Total` avisa el total
  exportado.

### Detalle de ticket — `/tickets/[numero]`

Vista de un ticket por su número secuencial (creador, empresa, aprobador, estado y motivo de
rechazo). Número inexistente → 404.

## API

| Método  | Ruta                       | Descripción                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Acceso                              |
| ------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `POST`  | `/api/dev-login`           | Crea la sesión de desarrollo (body `{ userId }`) y devuelve el redirect según el rol. 404 usuario inexistente; 500 si falta `DEV_SESSION_SECRET`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Público (solo desarrollo)           |
| `POST`  | `/api/tickets`             | Crea un ticket `PENDIENTE` (transportista, origen/destino ± coordenadas, fecha/hora, motivo, observaciones); asigna aprobador y notifica a la empresa.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Usuario autenticado                 |
| `PATCH` | `/api/tickets/[id]`        | Acepta o deniega: `{ estado: 'ACEPTADO' \| 'DENEGADO', motivoRechazo? }` (motivo obligatorio al denegar). 409 si ya fue resuelto (atómico); notifica por mail a usuario y aprobador.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | APROBADOR/ADMIN con acceso al grupo |
| `GET`   | `/api/tickets/export`      | Excel `.xlsx` con las mismas columnas que la tabla admin: sin parámetros exporta todo; `mes=YYYY-MM` limita a viajes de ese mes. `X-Export-Total` con el conteo.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | ADMIN, ADMINISTRACION               |
| `POST`  | `/api/grupos`              | Crea un grupo (`{ nombre }`). 409 si ya existe (comparación insensible a mayúsculas).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | ADMIN                               |
| `POST`  | `/api/transportistas`      | Alta de transportista (`nombre`, `mail`, `contactoMail`, `contactoTel`). 409 si el mail ya está en uso.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | ADMIN, ADMINISTRACION               |
| `PATCH` | `/api/transportistas/[id]` | Edición parcial de los campos conocidos; 409 si el nuevo mail colisiona.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | ADMIN, ADMINISTRACION               |
| `PATCH` | `/api/usuarios/[id]`       | Cambio de **rol** y/o **grupo**: `{ rol?, grupoId? }` (`rol` ∈ NORMAL/APROBADOR/ADMIN/ADMINISTRACION; `grupoId: null` quita el grupo). 400 si rol inválido, grupo inexistente, o si se intenta cambiar el propio rol del admin. 409 si se intenta bajar al último ADMIN (el conteo corre dentro de la transacción, con lock advisory, para que sea fiable con degradaciones concurrentes). Bajar a NORMAL limpia en la misma transacción las filas de `GrupoAprobador` donde el usuario es titular: si el grupo tiene un delegado válido (APROBADOR/ADMIN), el delegado pasa a ser titular; sin delegado válido la fila se borra y los tickets caen en la bandeja ADMIN. Si solo es delegado, se nullifica la referencia conservando al titular. | ADMIN                               |

Convenciones comunes a todas las rutas: **401** sin sesión; **403** sin permiso (rol o acceso
al grupo); **400** cuerpo/JSON inválido; **404** recurso inexistente; **409** conflicto de
estado o duplicado; **503** base de datos no disponible (detectado con `esErrorDBNoDisponible`);
la UI degrada con el aviso "Sesión no válida o base de datos no disponible. Verifica tu
conexión y reintenta."

## Estado de la base de datos

`prisma/schema.prisma` define los siguientes modelos:

- **Usuario** — `id`, `email` (unique), `nombre`, `password?` (opcional, hasheado con bcrypt), `rol` (`NORMAL` | `APROBADOR` | `ADMIN` | `ADMINISTRACION`), `grupoId?`, relaciones a tickets y grupos.
- **Grupo** — Agrupa usuarios normales; se asigna a uno o más aprobadores.
- **GrupoAprobador** — Relación N:M entre `Grupo` y `Usuario` (aprobador), con `delegadoId?` para delegación temporal.
- **Transportista** — Empresa de transporte (`nombre`, `mail`, `contactoMail`, `contactoTel`).
- **Ticket** — `id` autoincremental, creador, transportista, `origen`, `destino`, `fechaHora`, `motivo`, `observaciones?`, `estado` (`PENDIENTE` | `ACEPTADO` | `DENEGADO`), `motivoRechazo?`, `aprobadorId?`.

### Autenticación: contraseña temporal + compatibilidad SSO

- El campo `password` es **opcional (`String?`)** para permitir futuro login por **SSO (Google/Microsoft/NextAuth)** — usuarios SSO no tendrán password.
- Para desarrollo y pruebas, el seed (`npm run db:seed`) crea 6 usuarios con contraseña **hasheada con bcrypt (costo 10)**:
  - `admin@example.com` — ADMIN
  - `administracion@example.com` — ADMINISTRACION
  - `aprobador@example.com` — APROBADOR
  - `aprobador2@example.com` — APROBADOR (delegado)
  - `user1@example.com`, `user2@example.com` — NORMAL (con grupo)
  - `user3@example.com` — NORMAL (sin grupo)
  - Todos con `password123` (hasheado).
- En el login real (cuando se implemente) la validación será `bcrypt.compare(input, user.password)`.

### Funcionalidad implementada vs planificada

| Funcionalidad                                                                                                                                                    | Estado                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Modelos `Usuario`, `Grupo`, `GrupoAprobador`, `Transportista`, `Ticket`                                                                                          | ✅ Implementados y migrados (`prisma/migrations`)                                                           |
| Flujo completo del ticket: crear → revisar → aceptar/denegar, con mails de notificación                                                                          | ✅                                                                                                          |
| Dashboards por rol: `/dashboard/usuario` (NORMAL), `/dashboard/aprobador` (APROBADOR/ADMIN), `/dashboard/admin` (ADMIN), `/dashboard/management` (ADMINISTRACION) | ✅                                                                                                          |
| Delegación de grupos (`delegadoId`): el delegado ve y resuelve los tickets del grupo                                                                             | ✅                                                                                                          |
| Admin: gestión de usuarios (búsqueda por nombre, cambio de rol/grupo, alta de grupos) y ABM de transportistas (alta/edición, mail único)                         | ✅                                                                                                          |
| Administración: ABM de transportistas (reutilizado) + tickets del mes con exportación a Excel                                                                    | ✅                                                                                                          |
| Listado de tickets admin: filtros, paginación, resumen mensual y exportación a Excel                                                                             | ✅                                                                                                          |
| Envío de mails automáticos                                                                                                                                       | ✅ Nodemailer (`src/lib/mail.ts`; variables SMTP en `.env`, se omiten y loguean si no hay SMTP configurado) |
| Login SSO de producción (NextAuth/Google/Microsoft)                                                                                                              | 🕒 Planificado (la sesión de desarrollo es por cookie firmada en `/dev-login`)                              |

## Notas de PowerShell

Si `npm`/`npx` fallan con _“la ejecución de scripts está deshabilitada”_:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```