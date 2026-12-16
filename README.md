# TransportWeb

Portal de gestión de requerimientos de transporte con tres roles: **usuario**, **aprobador** y **admin**.

> Stack base del proyecto. Los modelos de datos y las pantallas se agregan en iteraciones siguientes
> (ver [Idea.txt](./Idea.txt) para el detalle funcional).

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

| Comando                 | Descripción                                                      |
| ----------------------- | ---------------------------------------------------------------- |
| `npm run dev`           | Servidor de desarrollo en http://localhost:3000                  |
| `npm run build`         | Build de producción                                              |
| `npm run start`         | Servir el build de producción                                    |
| `npm run lint`          | ESLint                                                           |
| `npm run lint:fix`      | ESLint con arreglos automáticos                                  |
| `npm run format`        | Formatear con Prettier                                           |
| `npm run format:check`  | Verificar formato sin escribir                                   |
| `npm run db:push`       | `prisma db push` — sincroniza el schema con la BD                |
| `npm run db:generate`   | `prisma generate` — genera el cliente tipado                     |
| `npm run db:studio`     | Prisma Studio (UI para explorar datos)                           |
| `npm run db:seed`       | `ts-node prisma/seed.ts` — carga datos de prueba (usuarios, etc.) |

## Estructura

```
transportweb/                    (raíz del repo)
├── docker-compose.yml           # PostgreSQL 16 en el puerto 5432
├── .env.example                 # Plantilla con DATABASE_URL
├── eslint.config.mjs            # ESLint 9 flat config (Next + Prettier)
├── Idea.txt                     # Briefing funcional del portal
├── prisma/
│   └── schema.prisma            # Modelos: Usuario, Grupo, GrupoAprobador, Transportista, Ticket
└── src/
    ├── app/                     # App Router (layout, page, globals.css)
    └── lib/
        ├── prisma.ts            # Cliente Prisma singleton
        ├── mail.ts              # Mails de tickets (Nodemailer/SMTP por env vars)
        └── auth.ts              # Sesión de desarrollo (cookies firmadas HMAC)
```

## Estado de la base de datos

`prisma/schema.prisma` define los siguientes modelos:

- **Usuario** — `id`, `email` (unique), `nombre`, `password?` (opcional, hasheado con bcrypt), `rol` (`NORMAL` | `APROBADOR` | `ADMIN`), `grupoId?`, relaciones a tickets y grupos.
- **Grupo** — Agrupa usuarios normales; se asigna a uno o más aprobadores.
- **GrupoAprobador** — Relación N:M entre `Grupo` y `Usuario` (aprobador), con `delegadoId?` para delegación temporal.
- **Transportista** — Empresa de transporte (`nombre`, `mail`, `contactoMail`, `contactoTel`).
- **Ticket** — `id` autoincremental, creador, transportista, `origen`, `destino`, `fechaHora`, `motivo`, `observaciones?`, `estado` (`PENDIENTE` | `ACEPTADO` | `DENEGADO`), `motivoRechazo?`, `aprobadorId?`.

### Autenticación: contraseña temporal + compatibilidad SSO

- El campo `password` es **opcional (`String?`)** para permitir futuro login por **SSO (Google/Microsoft/NextAuth)** — usuarios SSO no tendrán password.
- Para desarrollo y pruebas, el seed (`npm run db:seed`) crea 5 usuarios con contraseña **hasheada con bcrypt (costo 10)**:
  - `admin@example.com` — ADMIN
  - `aprobador@example.com` — APROBADOR
  - `user1@example.com`, `user2@example.com` — NORMAL
  - Todos con `password123` (hasheado).
- En el login real (cuando se implemente) la validación será `bcrypt.compare(input, user.password)`.

### Modelos implementados vs planificados

| Modelo | Estado |
| ------ | ------ |
| `Usuario`, `Grupo`, `GrupoAprobador`, `Transportista`, `Ticket` | ✅ Implementados y migrados |
| Delegación de grupos (`delegadoId`) | ✅ En schema, pendiente UI/lógica |
| Envío de mails automáticos | ✅ Implementado con Nodemailer (`src/lib/mail.ts`; variables SMTP en `.env`, se omiten y loguean si no hay SMTP configurado) |
| Dashboard por rol + filtros | ✅ Implementado — `/dashboard/aprobador` (APROBADOR/ADMIN: revisión de pendientes + "Mi transporte"), `/dashboard/usuario` (NORMAL), y `/dashboard/admin` (ADMIN: resumen mensual + `/dashboard/admin/tickets` con filtros y paginación) |

## Seguridad (Next.js 15)

Se migró de Next 14 a **Next 15.5.29** porque la línea 14.x ya no recibe parches. Los 3 advisories
_critical_ que afectaban al proyecto (RCE no autenticado en servidores alojados en **Windows**, y RCE
no autenticado en la Image Optimization API para AVIF y SVG) quedan cubiertos: todos se arreglan en
**15.5.24+**.

Lo que sigue abierto es menor y **solo toca a las herramientas de desarrollo**, nunca al runtime ni a
los datos: el plugin de ESLint de Next arrastra una cadena `file-entry-cache → flat-cache → rimraf →
glob@8` (`glob` ≤ 14.0.5, severidad alta, requiere que un atacante controle argumentos del CLI de
`glob`). No hay fix en ninguna `eslint-config-next@15`; desaparece cuando Next pase esa dependencia a
`postcss-import`. En cualquier caso ESLint se corre localmente con `npm run lint`.

## Notas de PowerShell

Si `npm`/`npx` fallan con _“la ejecución de scripts está deshabilitada”_:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```
