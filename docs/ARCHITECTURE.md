# Arquitectura

## Decisión: monolito modular

Una sola aplicación Next.js con módulos de dominio separados por responsabilidad. Evita la complejidad operativa de microservicios y permite crecer por sucursales sin rediseño (todo registro lleva `organizationId` y, cuando aplica, `branchId`).

```
Navegador ──► Next.js (Server Components / Server Actions / Route Handlers)
                 │  context.ts  → sesión y AuthContext (permisos × sucursal)
                 │  modules/*/service.ts → reglas de negocio + transacciones + auditoría
                 │  lib/* → cálculos puros (dinero, IVA, finanzas, herencia…)
                 ▼
             PostgreSQL ◄── worker (pg-boss): recordatorios, alertas, mantenimiento, respaldos
                 │
     Almacenamiento privado (disco fuera de public/ o S3) ◄── /api/files/[versionId] (con permisos)
```

## Capas

| Capa | Ubicación | Responsabilidad |
|---|---|---|
| Presentación | `src/app`, `src/components` | Páginas de servidor, formularios cliente, gráficas. Sin reglas de negocio. |
| Acciones | `src/app/actions` | Validar entrada (zod), obtener sesión, invocar el servicio, traducir errores. |
| Dominio | `src/modules/*/service.ts` | Casos de uso; autorización por registro; transacciones; auditoría; notificaciones. |
| Reglas puras | `src/lib` | Cálculos deterministas probados unitariamente. |
| Infraestructura | `src/server` | BD, sesiones, autorización, almacenamiento, rate limiting, logger, respaldos. |
| Segundo plano | `src/worker` | Trabajos programados idempotentes. |

## Decisiones técnicas registradas

1. **Versiones estables** (Next 15.5, Prisma 6.19, Tailwind 3.4, Zod 3.25) en lugar de versiones recién publicadas, para reducir riesgo.
2. **Autenticación propia** con sesiones en BD (patrón recomendado tras la descontinuación de Lucia): token aleatorio de 256 bits, se guarda solo SHA-256, Argon2id (parámetros OWASP), bloqueo por intentos, rate limit en PostgreSQL. Sin dependencia de terceros para operar.
3. **Autorización en capa de aplicación** con filtros de ámbito obligatorios (`branchScope`) y restricciones en BD. *Row Level Security de PostgreSQL no se activó*: con Prisma requeriría envolver cada consulta en transacciones con `set_config`, duplicando viajes a BD; se documenta como mejora futura (ver SECURITY.md). La defensa en profundidad se cubre con CHECKs, triggers de inmutabilidad y pruebas de aislamiento.
4. **pg-boss** para trabajos en segundo plano: usa la misma PostgreSQL, evita operar Redis.
5. **Calendario derivado**: los eventos se calculan desde sus registros de origen al consultar; no se duplican movimientos.
6. **Configuración heredable** con clave de alcance `scopeKey` (`ORG` o id de sucursal) para unicidad con nulos.
7. **Formularios basados en configuración** (`EntityForm`) para homogeneidad; la validación definitiva siempre ocurre en servidor.
8. **Fuentes y recursos auto-alojados** para cumplir una CSP estricta (`default-src 'self'`).

## Módulos

Empresa y sucursales · Identidad corporativa · Organización (organigrama, departamentos, puestos, responsabilidades) · Recursos humanos · Reclutamiento · Horarios · Desempeño y bonos · Finanzas · Análisis · Marketing · Estrategia · Calendario · Proveedores · Mantenimiento y activos · Calidad e incidencias · Tareas y proyectos · Reuniones · Procedimientos · Documentación · Notificaciones · Configuración, usuarios, roles, auditoría y respaldos.
