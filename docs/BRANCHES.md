# Sistema multisucursal y herencia de configuración

## Sucursales

- Se crean desde Empresa y sucursales (operación corporativa). Cada una tiene código, dirección, responsable (empleado), teléfono, apertura, zona horaria propia opcional, horario administrativo, personal, indicadores e historial.
- Estados: Activa → Suspendida → Archivada. **No se eliminan**; archivar exige reasignar al personal activo.
- El selector superior filtra todo el sistema por sucursal; "Toda la empresa (consolidado)" solo aparece con ámbito organizacional. Usuarios con una sola sucursal quedan fijos en ella.

## Crear sucursales nuevas (ilimitadas)

*Empresa y sucursales › Nueva sucursal* (requiere ámbito corporativo). No hay límite de sucursales y nada en el sistema depende de que existan solo dos.

- **Siempre hereda** lo corporativo: parámetros, procedimientos, turnos, listas de verificación, departamentos y puestos corporativos, categorías financieras, IVA, plantillas y cuestionarios. No se duplica: un cambio corporativo llega también a la sucursal nueva.
- **Opcionalmente copia** lo *propio* de una sucursal modelo: parámetros (excepciones), departamentos y puestos (con su jerarquía y responsabilidades reasignadas a las copias), turnos, listas de verificación y procedimientos/excepciones (como **borrador**, para que la nueva sucursal los apruebe; mientras tanto su personal ve el procedimiento corporativo vigente).
- **Nunca copia** datos operativos: personal, usuarios, cuentas de dinero, movimientos financieros, tareas, documentos, activos, solicitudes, etc. Cada sucursal empieza limpia y aislada.
- Nombre y código únicos (sin distinguir mayúsculas). Un empleado solo puede ser responsable de una sucursal.
- La ficha de una sucursal nueva muestra la **puesta en marcha**: registrar personal, asignar responsable, dar acceso a usuarios con rol en la sucursal, registrar su caja o cuenta y contar con turnos.
- Las sucursales suspendidas aparecen marcadas como "(suspendida)" en las listas de selección.
- La zona horaria y el horario administrativo capturados en la ficha de la empresa o de la sucursal son los mismos que en *Parámetros* (se sincronizan en ambos sentidos; vacío en la sucursal = hereda).

Verificado por pruebas: creación de varias sucursales, nombres duplicados, herencia sin duplicar, copia desde modelo sin datos operativos, aislamiento de una sucursal nueva frente a las existentes, suspensión y reactivación, sincronización de zona horaria.

## Parámetros heredables (`src/lib/settings-registry.ts`)

Resolución: **excepción explícita de la sucursal > valor corporativo > valor del sistema**.

- Cambiar el valor corporativo actualiza a todas las sucursales que heredan.
- Las excepciones se conservan; nunca se sobrescriben en silencio.
- Cada parámetro indica si admite excepciones (`overridable`); los corporativos (p. ej. aviso de privacidad, tamaño de archivos, retención de respaldos) las rechazan.
- Cada cambio queda en `SettingHistory` (solo inserción) y en la auditoría, con motivo.
- "Volver a heredar" elimina la excepción.

Parámetros actuales: zona horaria, horario administrativo, umbral de aprobación financiera, IVA sugerido, exigir CFDI para IVA acreditable, horas semanales máximas, descanso mínimo entre turnos, aviso de privacidad y su versión, anticipación de alertas (tareas, cuentas, garantías), tamaño de archivo, retención y programación de respaldos.

## Registros heredables

Mismo patrón para **procedimientos**: el corporativo (`branchId NULL`) lo heredan todas; una sucursal autorizada (`procedures:override`) crea una excepción (`baseProcedureId`) con justificación. Al aprobarse una nueva versión corporativa, las sucursales con excepción reciben una notificación para revisarla; su versión no se altera. La vista de procedimientos muestra para la sucursal activa: Corporativo (heredado) · Excepción de sucursal · Propio de sucursal (`effectiveRecords`).

Turnos, listas de verificación, departamentos, puestos, plantillas y documentos admiten registros corporativos (disponibles para todas) o propios de sucursal.

## Alcance de la información y consolidados

Cada registro identifica su ámbito (`branchId` u organización; empleado, departamento o proyecto vía relación). Los reportes consolidados suman partidas una sola vez y separan la columna "Corporativo" cuando existen movimientos sin sucursal.
