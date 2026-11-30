# Avance del desarrollo

Última actualización: 30/11/2026.

## Estado de las fases

| Fase | Estado |
|---|---|
| 0 Análisis y preparación | Terminada |
| 1 Fundamentos técnicos | Terminada |
| 2 Organización y seguridad | Terminada (RLS de PostgreSQL pendiente, ver bloqueos) |
| 3 Interfaz principal | Terminada |
| 4 Identidad y organización | Terminada |
| 5 Recursos humanos y reclutamiento | Terminada (fotografía del empleado pendiente) |
| 6 Horarios y desempeño | Terminada |
| 7 Finanzas | Terminada |
| 8 Estrategia y análisis | Terminada |
| 9 Operación y administración | Terminada |
| 10 Productividad y comunicación | Terminada (canales externos pendientes de credenciales) |
| 11 Documentación y configuración | Terminada |
| 12 Integración y consolidación | Terminada |
| 13 Auditoría integral | Parcial: pruebas unitarias, integración, E2E, seguridad y restauración ejecutadas; rendimiento y accesibilidad automatizada pendientes |
| 14 Preparación para producción | Parcial: configuración, migraciones, respaldos, salud y documentación listos; dominio, HTTPS, monitoreo externo y despliegue requieren decisión/autorización del propietario |

## Implementado y probado

Autenticación (Argon2id, sesiones con hash, bloqueo, rate limit, cambio obligatorio) · roles y permisos por sucursal con prevención de escalamiento · herencia de configuración corporativa/sucursal con historial · auditoría inmutable · finanzas (multipartida, IVA por partida, aprobación con segregación, inmutabilidad, reversos, crédito→cuentas por pagar/cobrar, pagos, presupuestos, cierres con bloqueo, estado de resultados, flujo, IVA estimado) · reclutamiento completo con formulario público y cuestionario de 40 preguntas · expediente de RR. HH. con historial inmutable y datos protegidos · horarios con detección de conflictos · documentos privados validados por contenido · worker idempotente (recordatorios, alertas, preventivos, limpieza, respaldos) · respaldo real y verificación de restauración aislada · aislamiento entre sucursales (E2E).

## Implementado, probado parcialmente (render + flujos manuales/E2E parciales)

Identidad corporativa versionada · organigrama dinámico y versiones · desempeño y bonos (cálculo con pruebas unitarias; pago integrado a finanzas) · estrategia (FODA, PESTEL, SMART, planes, riesgos) · marketing · proveedores y comparación de cotizaciones · activos y mantenimiento · calidad e incidencias · tareas/Kanban/proyectos · reuniones y acuerdos→tareas · calendario unificado · procedimientos con excepciones · panel ejecutivo y análisis · búsqueda global · notificaciones.

## Pendiente

1. Fotografía del empleado (campo previsto `photoDocumentId`; hoy se carga como documento del expediente, sin mostrarla en la ficha).
2. Vincular automáticamente el costo de un mantenimiento a un gasto financiero (hoy se registra el gasto por separado; campo `transactionId` previsto).
3. Comparación presupuestal por departamento (los movimientos no llevan departamento; el presupuesto sí).
4. Reordenar el organigrama arrastrando (hoy se cambia el superior inmediato del puesto).
5. Pruebas de rendimiento con volumen y auditoría de accesibilidad automatizada.
6. Row Level Security en PostgreSQL como defensa adicional.
7. Revisión de avisos de `npm audit` en dependencias transitivas.
8. Módulo de asistencia (el criterio "puntualidad" requiere registros válidos que hoy no existen; fuera del alcance definido).

## Bloqueado por credenciales o servicios externos

- Envío de correo (SMTP) y WhatsApp Business Platform: arquitectura de canales lista y estado visible; sin proveedor ni credenciales no se envía nada (no se simula). El enlace del cuestionario se comparte manualmente.
- Almacenamiento S3 y copia externa de respaldos: el controlador S3 está implementado pero no se ha probado contra un bucket real.

## Requiere decisión del propietario

- Texto del aviso de privacidad, procedimiento ARCO y plazos de conservación de datos de candidatos y empleados.
- Misión, visión, valores y demás identidad corporativa (el sistema no los redacta).
- Umbral de aprobación financiera, tasas de IVA aplicables por sucursal (p. ej. estímulo fronterizo) y catálogo contable definitivo con su contador.
- Dominio, proveedor de hospedaje, destino de respaldos externos y autorización de despliegue.

## Cambio del 30/11/2026: sucursales ilimitadas

Revisión estratégica del manejo de sucursales: se confirmó que no existe límite ni dependencia de las dos sucursales iniciales. Se corrigió la zona horaria/horario capturados en las fichas (no se usaban; ahora son la misma fuente que Parámetros), se agregó la creación a partir de una sucursal modelo (solo configuración y estructura, nunca datos operativos), unicidad de nombre y código, validación de responsable al crear y la guía de puesta en marcha. Pruebas: 87 unitarias/integración (9 nuevas de sucursales) y E2E con 4 sucursales; todas aprobadas.

## Errores conocidos

Ninguno abierto tras la última corrida de pruebas. Corregidos durante el desarrollo: comparación de turnos sin id (detectado por pruebas), lectura de registros existentes en actualizaciones (estrategia, finanzas), esquemas en archivos de Server Actions, exportaciones no permitidas en páginas, uso de flotantes en un saldo.

## Próximas actividades

Atender los pendientes 1–3, configurar SMTP, definir copia externa de respaldos, auditoría de accesibilidad y carga, y preparar el despliegue cuando el propietario lo autorice.
