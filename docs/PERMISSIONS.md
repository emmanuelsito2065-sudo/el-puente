# Usuarios, roles y permisos

Fuente: `src/lib/permissions.ts` (catálogo de 120 permisos, sincronizado por el seed).

## Modelo

- **Permiso** = `módulo:acción` (consultar, crear, editar, aprobar, rechazar, exportar, archivar, restaurar, administrar) más permisos específicos (`hr:view_private`, `hr:view_compensation`, `finance:close`, `finance:reverse`, `procedures:override`, `documents:view_confidential`, `tasks:manage_all`, etc.).
- **Rol** = conjunto de permisos. Roles del sistema (no editables) y roles personalizados.
- **Asignación con ámbito**: `UserRole(branchId)`. `NULL` = toda la organización; un id = solo esa sucursal. Un usuario puede tener varios roles en distintos ámbitos.
- **Regla de acceso**: un registro de la sucursal X requiere el permiso en `*` o en X. Un registro corporativo requiere ámbito `*`, salvo contenido corporativo heredable (procedimientos, identidad, plantillas, documentos de biblioteca), visible para quien tenga el permiso en cualquier sucursal.
- Un empleado puede existir sin usuario; la cuenta se vincula solo si hace falta.

## Roles iniciales

| Rol | Alcance típico | Resumen |
|---|---|---|
| Superadministrador | Organización | Todo, incluidos respaldos y configuración técnica |
| Director general | Organización | Todas las áreas de negocio, consulta de usuarios, auditoría |
| Administrador corporativo | Organización | Administración general, estructura, procedimientos, operación, alta de usuarios |
| Gerente de sucursal | Sucursal | Operación de su sucursal; finanzas consulta/registro (no aprueba ni cierra) |
| Supervisor | Sucursal | Turnos, tareas, calidad, mantenimiento |
| Recursos humanos | Org. o sucursal | Personal, datos sensibles, compensación, reclutamiento, horarios, desempeño |
| Finanzas | Org. o sucursal | Finanzas completas, análisis, aprobación y pago de bonos |
| Responsable de área | Sucursal | Tareas, reuniones, calidad, su propia información |
| Empleado | Sucursal | Solo su expediente, horario, evaluaciones, tareas y procedimientos aprobados |

Matriz completa: Configuración › Roles y permisos (cada rol muestra sus permisos por módulo).

## Restricciones verificadas por pruebas

- Gerente de una sucursal no accede a otra ni a datos corporativos privados (integración + E2E).
- No se asignan roles con permisos que no se poseen; no se crean roles con permisos ajenos.
- Autoaprobación bloqueada en servicio y en BD.
