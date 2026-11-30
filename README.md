# EL PUENTE BUSINESS MANAGEMENT

Plataforma web de dirección, administración y control organizacional para **Dulcería y Abarrotes El Puente** y sus sucursales (inicialmente Sucursal principal y Sucursal Juárez).

> No es un punto de venta ni un sistema de inventario comercial. Administra personas, finanzas administrativas, estrategia, operación y documentación.

## Stack

| Capa | Tecnología |
|---|---|
| Aplicación | Next.js 15 (App Router, Server Components, Server Actions), React 19, TypeScript estricto |
| Datos | PostgreSQL 16 (fuente única de verdad) + Prisma 6, migraciones versionadas, restricciones CHECK y triggers |
| UI | Tailwind CSS 3, componentes estilo shadcn sobre Radix UI, Inter auto-alojada, Recharts, FullCalendar |
| Formularios | React Hook Form + validación definitiva con Zod en servidor |
| Autenticación | Sesiones propias en BD (token opaco, SHA-256 en BD, cookie HttpOnly) + Argon2id |
| Segundo plano | pg-boss (colas sobre PostgreSQL, sin Redis) |
| Archivos | Almacenamiento privado: disco local fuera de `public/` o S3 compatible |
| Pruebas | Vitest (unitarias + integración sobre BD efímera), Playwright (E2E) |

## Ejecutar localmente

Requisitos: Node 22, PostgreSQL 16, `pg_dump`/`pg_restore` (respaldos) y `tar`.

```bash
cp .env.example .env            # complete DATABASE_URL, TEST_DATABASE_URL, SESSION_SECRET, SEED_ADMIN_*
npm install
npx prisma migrate deploy       # aplica migraciones (no destructivo)
npm run db:seed                 # estructura base: organización, sucursales, roles, catálogos, superadmin
npm run dev                     # http://localhost:3000
npm run worker                  # en otra terminal: recordatorios, alertas, mantenimiento preventivo, respaldos
```

Inicie sesión con `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`. El seed **no** crea datos ficticios (empleados, movimientos, indicadores).

## Scripts

| Script | Uso |
|---|---|
| `npm run dev` / `build` / `start` | Desarrollo, compilación y servidor de producción |
| `npm run worker` | Proceso de tareas en segundo plano (debe ejecutarse siempre en producción) |
| `npm run typecheck` / `lint` | Verificación de tipos y ESLint |
| `npm test` | Pruebas unitarias e integración (crea y elimina una base efímera por corrida) |
| `npm run build && npm run test:e2e` | Pruebas E2E (base `elpuente_e2e` dedicada) |
| `npm run backup` / `npm run restore:verify` | Respaldo real y verificación de restauración en base aislada |

## Documentación

- [Arquitectura](docs/ARCHITECTURE.md) · [Base de datos](docs/DATABASE.md) · [Seguridad](docs/SECURITY.md) · [Permisos](docs/PERMISSIONS.md)
- [Sucursales y herencia](docs/BRANCHES.md) · [Reglas financieras](docs/FINANCIAL_RULES.md) · [Flujos de RR. HH.](docs/HR_WORKFLOWS.md)
- [Pruebas](docs/TESTING.md) · [Despliegue](docs/DEPLOYMENT.md) · [Respaldos y recuperación](docs/BACKUPS_AND_RECOVERY.md)
- [Guía de usuario](docs/USER_GUIDE.md) · [Avance del desarrollo](docs/DEVELOPMENT_PROGRESS.md) · [Prompt maestro](docs/MASTER_PROMPT.md)
