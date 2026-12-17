# TransportWeb — Sistema de Gestión de Tickets de Transporte

Aplicación web full-stack (Next.js 16.5 + Prisma 5 + PostgreSQL) para la gestión de solicitudes de viajes corporativos, con control de acceso basado en roles (RBAC) y dashboards diferenciados por perfil de usuario.

---

## 🎯 Propósito

Permitir a empleados solicitar viajes, a aprobadores validarlos, a administradores gestionar la operación completa y a **Administración** gestionar el catálogo de transportistas y exportar reportes mensuales a Excel.

---

## 👥 Roles y Permisos

| Rol | Dashboard | Acciones principales |
|-----|-----------|---------------------|
| **NORMAL** | `/dashboard/usuario` | Crear tickets, ver sus propios tickets, editar solo si `PENDIENTE` |
| **APROBADOR** | `/dashboard/aprobador` | Ver tickets de su grupo, aprobar/denegar con observaciones |
| **ADMIN** | `/dashboard/admin` | Gestión total: tickets, usuarios, grupos, transportistas, estadísticas |
| **ADMINISTRACION** | `/dashboard/management` | **ABM completo de transportistas** (crear, editar, eliminar) + Tickets del mes con exportación a Excel |

> **Regla de aislamiento**: ADMINISTRACION **no puede acceder** a `/dashboard/admin`, `/dashboard/aprobador` ni `/dashboard/usuario`. El middleware (`proxy.ts`) redirige automáticamente a `/dashboard/management` si intenta entrar a otras áreas.

---

## 🏗 Stack Técnico

| Capa | Tecnología |
|------|------------|
| Framework | Next.js 16.5 (App Router, Turbopack) |
| ORM | Prisma 5 + PostgreSQL |
| Auth | Sesión server-side con cookie `HttpOnly` (`dev-login` para desarrollo) |
| UI | Tailwind CSS + React Server Components / Client Components |
| Exportación | `exceljs` (streaming `.xlsx`) |
| Validación | Zod-like manual en API routes |
| Middleware | `proxy.ts` (role-based routing) |

---

## 📁 Estructura Clave

```
src/
├── app/
│   ├── api/                    # API Routes (REST)
│   │   ├── transportistas/     # CRUD + DELETE con validación de integridad
│   │   ├── tickets/export      # Excel export (mes=YYYY-MM)
│   │   └── usuarios/           # Gestión de usuarios y roles
│   ├── dashboard/
│   │   ├── admin/              # Panel completo (tickets, usuarios, transportistas)
│   │   ├── aprobador/          # Aprobación de tickets por grupo
│   │   ├── management/         # 👉 ADMINISTRACION: Transportistas + Tickets mes + Excel
│   │   └── usuario/            # Solicitante: mis tickets
│   └── dev-login/              # Selector de usuario para desarrollo
├── lib/
│   ├── auth.ts                 # getSesionActual() — lectura de cookie de sesión
│   ├── dashboard.ts            # Queries reutilizables (getTicketsMesActual, etc.)
│   └── prisma.ts               # Cliente Prisma singleton
├── proxy.ts                    # Middleware RBAC (redirección por rol)
└── prisma/
    ├── schema.prisma           # Modelos + enum Rol (incluye ADMINISTRACION)
    └── seed.ts                 # Usuarios de prueba (incluye administracion@example.com)
```

---

## 🔄 Flujos Principales

1. **Solicitud de viaje** → Usuario NORMAL crea ticket (`PENDIENTE`)
2. **Aprobación** → APROBADOR de su grupo ve ticket → `ACEPTADO` / `DENEGADO`
3. **Administración** → ADMIN gestiona todo; ADMINISTRACION ve resumen mensual y gestiona catálogo de transportistas
4. **Exportación** → ADMINISTRACION/ADMIN descargan `.xlsx` del mes actual (`fechaHora` del viaje)

---

## 🧪 Desarrollo Local

```bash
# 1. Variables de entorno
cp .env.example .env   # DATABASE_URL, etc.

# 2. Base de datos
npx prisma migrate dev  # Aplica migraciones con historial
npm run db:seed         # Carga usuarios de prueba (borra datos previos)

# 3. Dev server
npm run dev            # http://localhost:3000

# 4. Login de prueba
# Ir a /dev-login → elegir rol → entrar al dashboard correspondiente
```

> **Nota**: Usa `prisma migrate` (no `db push`) para mantener el historial de migraciones. El seed hace **reset y carga** (borra datos previos y recrea con `upsert`); `npm run db:seed` se ejecuta correctamente dos veces seguidas.

**Usuarios de prueba (seed):**
- `user1@example.com` — NORMAL (grupo "Grupo de Prueba")
- `user2@example.com` — NORMAL (grupo "Grupo de Prueba")
- `user3@example.com` — NORMAL (sin grupo → tickets a bandeja ADMIN)
- `aprobador@example.com` — APROBADOR (titular del grupo)
- `aprobador2@example.com` — APROBADOR (delegado del grupo)
- `admin@example.com` — ADMIN
- `administracion@example.com` — **ADMINISTRACION**

---

## 📦 Scripts Útiles

```bash
npm run dev          # Servidor desarrollo (Turbopack)
npm run build        # Build producción + TypeScript check
npm run lint         # ESLint
npx prisma studio    # GUI de base de datos
npx prisma db push   # Sync schema → DB (sin migraciones)
npx prisma migrate dev  # Migraciones con historial
```

---

## 📄 Licencia

Uso interno — [Nombre de la organización]