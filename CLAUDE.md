# CLAUDE.md — Guía para trabajar en este repositorio

Proyecto: EL PUENTE BUSINESS MANAGEMENT (Next.js 15 + Prisma 6 + PostgreSQL). Idioma de la interfaz y documentación: español (México). Requisitos completos en `docs/MASTER_PROMPT.md`; estado en `docs/DEVELOPMENT_PROGRESS.md` (actualícelo al terminar cada trabajo).

## Estructura

- `prisma/schema.prisma` y `prisma/migrations/` — modelo de datos. La migración `*_integrity_constraints` contiene CHECKs y triggers escritos a mano: **no la elimine ni la regenere**.
- `src/lib/` — reglas puras sin BD (dinero/IVA, finanzas, horarios, reclutamiento, desempeño, herencia de configuración, permisos). Todo cálculo nuevo va aquí y con pruebas unitarias.
- `src/server/` — infraestructura: `db`, `authz` (permiso × sucursal), `audit`, `context` (sesión), `action` (envoltura de Server Actions), `storage`, servicios transversales.
- `src/modules/<módulo>/` — `schemas.ts` (zod) y `service.ts` (casos de uso con `AuthContext`, transacciones y auditoría).
- `src/app/actions/*.ts` — Server Actions delgadas (`"use server"`). **No declare esquemas zod ni funciones flecha sincrónicas en estos archivos** (Next las trata como acciones); impórtelos de `src/modules/*/schemas.ts`.
- `src/app/(app)/...` — páginas (Server Components). Las páginas solo exportan `default`, `metadata` o `dynamic`; los campos de formularios van en `fields.ts`.
- `src/worker/` — trabajos pg-boss idempotentes.

## Reglas obligatorias

1. Autorización SIEMPRE en servidor: `authorize`/`assertWriteScope`/`branchScope` de `src/server/authz.ts`. En actualizaciones valide el ámbito del registro existente, no solo el nuevo.
2. Importes con `Decimal` (`src/lib/money.ts`); nunca `number` para cálculos monetarios.
3. Operaciones compuestas dentro de `db.$transaction` y con `audit(...)`.
4. Los movimientos financieros aprobados no se editan: reversos o ajustes. El historial (`AuditLog`, `EmployeeHistory`, `SettingHistory`, `RecruitmentEvent`) es de solo inserción.
5. No envíe registros completos a componentes cliente: use `formValues(record, fields)`.
6. Nada de datos ficticios, integraciones simuladas ni botones sin acción.
7. Migraciones solo aditivas sin autorización explícita del propietario. Las pruebas usan bases efímeras; nunca reinicie la base de desarrollo o producción.

## Verificación antes de entregar

```bash
npm run typecheck && npm run lint && npm test && npm run build && npm run test:e2e
```
