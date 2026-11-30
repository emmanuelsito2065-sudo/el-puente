# Base de datos

PostgreSQL 16 es la fuente única de verdad. Esquema en `prisma/schema.prisma` (97 modelos), migraciones versionadas en `prisma/migrations/`.

## Convenciones

- Identificadores `cuid`. `createdAt`/`updatedAt` en registros mutables; `createdById` en registros importantes.
- `organizationId` en entidades raíz; `branchId = NULL` significa **corporativo** (aplica a toda la organización).
- `scopeKey` (`ORG` o id de sucursal) donde se requiere unicidad con sucursal opcional (`Setting`, `UserRole`, `MonthlyClosing`).
- Importes `Decimal(14,2)`; tasas `Decimal(6,4)`; nunca flotantes.
- Fechas de calendario `@db.Date` (medianoche UTC); instantes `timestamptz` mostrados en la zona horaria configurada.
- Archivado lógico (`archivedAt`) en lugar de borrado; sucursales, empleados y documentos nunca se eliminan.

## Áreas y tablas principales

| Área | Modelos |
|---|---|
| Organización | Organization, Branch, Setting, SettingHistory |
| Seguridad | User, Session, Role, Permission, RolePermission, UserRole, RateLimitBucket |
| Identidad | IdentityItem, IdentityVersion |
| Estructura | Department, Position, PositionResponsibility, OrgChartSnapshot |
| RR. HH. | Employee, EmployeeHistory, EmployeeTraining |
| Reclutamiento | JobVacancy, Application, Questionnaire, QuestionnaireQuestion, QuestionnaireOption, QuestionnaireResponse, QuestionnaireAnswer, Interview, InterviewScore, JobReference, RecruitmentEvent |
| Horarios | Shift, ShiftAssignment, DayOff |
| Desempeño | EvaluationTemplate, EvaluationCriterion, Evaluation, EvaluationResult, BonusPlan, BonusRule, BonusAward, BonusRuleResult |
| Finanzas | FinancialAccount, FinancialCategory, TaxConfiguration, FinancialTransaction, FinancialTransactionLine, FinancialObligation, ObligationPayment, Budget, BudgetLine, MonthlyClosing |
| Estrategia | SwotAnalysis, SwotItem, PestelAnalysis, PestelFactor, StrategicObjective, ObjectiveProgress, ActionPlan, Risk |
| Trabajo | Project, Task, TaskCollaborator, TaskComment, Meeting, MeetingParticipant, MeetingMinute, MeetingAgreement |
| Calendario | CalendarCategory, CalendarEvent, Reminder, Notification, NotificationDelivery |
| Operación | Supplier, SupplierContact, QuoteRequest, SupplierQuote, SupplierEvaluation, Asset, MaintenanceRequest, MaintenanceLog, MaintenancePlan, ChecklistTemplate, ChecklistTemplateItem, ChecklistRun, ChecklistRunItem, Incident |
| Marketing | Campaign, CommercialDate |
| Procedimientos | Procedure (con `baseProcedureId` para excepciones de sucursal), ProcedureVersion |
| Documentos | DocumentCategory, Document, DocumentVersion, DocumentLink (relación genérica con cualquier registro) |
| Sistema | AuditLog, BackupRecord (pg-boss crea su propio esquema `pgboss`) |

Los nombres de la guía del prompt maestro (p. ej. `employee_contacts`, `bonus_payments`, `reminders`) se resolvieron sin duplicar: los contactos viven en `Employee`, los pagos de bonos en `BonusAward` + `FinancialTransaction`, etc.

## Integridad reforzada en BD (migración `integrity_constraints`)

- `total = subtotal + IVA` por transacción y por partida; importes negativos solo en reversos; efectivo exige cuenta; transferencias con cuentas distintas.
- **Autoaprobación prohibida** (`approvedById <> createdById`) en transacciones y bonos.
- Rangos válidos (tasas 0–1, meses 1–12, escalas 1–5, fechas fin ≥ inicio, pagos ≤ saldo).
- Unicidad de claves corporativas de procedimientos e índice de una excepción por sucursal.
- **Triggers de solo inserción**: `AuditLog`, `EmployeeHistory`, `SettingHistory`, `RecruitmentEvent`.
- **Trigger de inmutabilidad** de transacciones aprobadas (campos económicos y partidas).

## Migraciones

| Migración | Tipo |
|---|---|
| `init` | Esquema inicial |
| `integrity_constraints` | CHECKs, índices parciales y triggers (manual) |
| `transaction_due_date` | Columna aditiva |
| `procedure_relations` | Claves foráneas aditivas |

Producción: `npx prisma migrate deploy`. No use `migrate reset` ni `db push` sobre bases con datos.
