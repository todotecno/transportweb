# TransportWeb

Portal de gestión de requerimientos de transporte con tres roles: **usuario**, **aprobador** y **admin**.

> Stack base del proyecto. Los modelos de datos y las pantallas se agregan en iteraciones siguientes
> (ver [Idea.txt](./Idea.txt) para el detalle funcional).

## Stack

| Capa          | Tecnología                                      |
| ------------- | ----------------------------------------------- |
| Framework     | Next.js 15.5 (App Router) + React 19            |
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

| Comando                | Descripción                                       |
| ---------------------- | ------------------------------------------------- |
| `npm run dev`          | Servidor de desarrollo en http://localhost:3000   |
| `npm run build`        | Build de producción                               |
| `npm run start`        | Servir el build de producción                     |
| `npm run lint`         | ESLint                                            |
| `npm run lint:fix`     | ESLint con arreglos automáticos                   |
| `npm run format`       | Formatear con Prettier                            |
| `npm run format:check` | Verificar formato sin escribir                    |
| `npm run db:push`      | `prisma db push` — sincroniza el schema con la BD |
| `npm run db:generate`  | `prisma generate` — genera el cliente tipado      |
| `npm run db:studio`    | Prisma Studio (UI para explorar datos)            |

## Estructura

```
transportweb/                    (raíz del repo)
├── docker-compose.yml           # PostgreSQL 16 en el puerto 5432
├── .env.example                 # Plantilla con DATABASE_URL
├── eslint.config.mjs            # ESLint 9 flat config (Next + Prettier)
├── Idea.txt                     # Briefing funcional del portal
├── prisma/
│   └── schema.prisma            # Generator + datasource (sin modelos todavía)
└── src/
    ├── app/                     # App Router (layout, page, globals.css)
    └── lib/
        └── prisma.ts            # Cliente Prisma singleton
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
