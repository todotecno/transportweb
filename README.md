# TransportWeb

Portal de gestión de requerimientos de transporte con tres roles: **usuario**, **aprobador** y **admin**.

> Stack base del proyecto. Los modelos de datos y las pantallas se agregan en iteraciones siguientes
> (ver [Idea.txt](../Idea.txt) para el detalle funcional).

## Stack

| Capa          | Tecnología                               |
| ------------- | ---------------------------------------- |
| Framework     | Next.js 14 (App Router)                  |
| Lenguaje      | TypeScript (strict)                      |
| Styles        | Tailwind CSS 3                           |
| ORM           | Prisma 5                                 |
| Base de datos | PostgreSQL 16 (Docker)                   |
| Lint          | ESLint (`next/core-web-vitals`)          |
| Formato       | Prettier + `prettier-plugin-tailwindcss` |

## Requisitos

- Node.js 18.17+ (probado con Node 26)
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

| Comando                | Descripción                                       |
| ---------------------- | ------------------------------------------------- |
| `npm run dev`          | Servidor de desarrollo en http://localhost:3000   |
| `npm run build`        | Build de producción                               |
| `npm run start`        | Servir el build de producción                     |
| `npm run lint`         | ESLint                                            |
| `npm run format`       | Formatear con Prettier                            |
| `npm run format:check` | Verificar formato sin escribir                    |
| `npm run db:push`      | `prisma db push` — sincroniza el schema con la BD |
| `npm run db:generate`  | `prisma generate` — genera el cliente tipado      |
| `npm run db:studio`    | Prisma Studio (UI para explorar datos)            |

## Estructura

```
transportweb/                  (raíz del repo)
├── docker-compose.yml       # PostgreSQL 16 en el puerto 5432
├── .env.example             # Plantilla con DATABASE_URL
├── Idea.txt                 # Briefing funcional del portal
├── prisma/
│   └── schema.prisma        # Generator + datasource (sin modelos todavía)
└── src/
    ├── app/                 # App Router (layout, page, globals.css)
    ├── components/          # Componentes de UI
    └── lib/
        └── prisma.ts        # Cliente Prisma singleton
```

## Estado de la base de datos

`prisma/schema.prisma` contiene únicamente el `generator` y el `datasource`. Por eso:

- `npx prisma db push` responde **“The database is already in sync with the Prisma schema.”**
- `npx prisma generate` avisa que no hay modelos definidos — es esperado y dejará de ocurrir
  en cuanto se agreguen los primeros modelos.

### Modelos planificados (aún no implementados)

Según `Idea.txt`, el esquema necesitará:

- `User` con `role` (`USER` | `APPROVER` | `ADMIN`)
- `TransportCompany` (nombre, mail de recepción de tickets, mail y teléfono de soporte)
- `Ticket` (número autogenerado, usuario, empresa, origen, destino, fecha/hora, motivo, observaciones, estado, motivo de rechazo)
- Relaciones de asignación usuario → aprobador, y mecanismo de **delegación** de grupos

## ⚠️ Aviso de seguridad sobre Next.js 14

El proyecto usa **Next.js 14.2.35** porque se pidió Next 14 explícitamente, pero hay que saber que
**la línea 14.x ya no recibe parches de seguridad**. `npm audit` reporta 3 advisories _critical_
sin fix disponible en 14:

| Advisory                                             | Afecta a             |
| ---------------------------------------------------- | -------------------- |
| Unauthenticated RCE on **Windows-hosted servers**    | `>=13.4.0 <15.5.24`  |
| Unauthenticated RCE in Image Optimization API (AVIF) | `>=10.0.0 <15.5.24`  |
| Unauthenticated RCE in Image Optimization API (SVG)  | `>=10.0.0 <=15.5.27` |

Ninguna versión 14.x está parcheada: el fix mínimo es **15.5.24+**. Esto importa especialmente
porque el dev se hace en Windows.

Para migrar cuando corresponda:

```bash
npm install next@^15 eslint-config-next@^15
```

El resto del stack (App Router, TypeScript, Prisma, Tailwind) es compatible sin cambios.

## Notas de PowerShell

Si `npm`/`npx` fallan con _“la ejecución de scripts está deshabilitada”_:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```
