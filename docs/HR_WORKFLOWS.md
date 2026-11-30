# Flujos de recursos humanos

## Expediente del empleado

- Alta directa (RR. HH. o gerente con `hr:create`) o desde una solicitud contratada.
- Datos laborales; compensación (`hr:view_compensation` / `hr:edit_compensation`); datos personales protegidos (`hr:view_private`). Quien no puede ver un campo tampoco puede sobrescribirlo.
- **Historial laboral de solo inserción**: alta, recontratación, cambios de puesto, sucursal, compensación, horario y estado, evaluaciones, capacitaciones, incidencias, reconocimientos y terminación. Actualizar un dato nunca borra historia.
- Terminación: conserva el expediente, libera la responsabilidad de sucursal y suspende la cuenta vinculada.
- Expediente documental privado (confidencial por defecto), con versiones y descargas auditadas. El propio empleado consulta su expediente (excepto documentos confidenciales).

## Reclutamiento

1. Vacante (descripción, responsabilidades, requisitos sin criterios discriminatorios, horario, tipo, rango salarial opcionalmente visible, responsable, cierre).
2. Publicación — **requiere aviso de privacidad configurado**; genera enlace público.
3. Solicitud pública sin cuenta: datos, experiencia, formación, disponibilidad, CV opcional, consentimiento (versión, fecha, IP). Anti-duplicados, campo trampa y rate limit.
4. Estados con transiciones válidas: Recibido → En revisión → Preseleccionado → (Cuestionario pendiente / Entrevista programada / En evaluación) → Seleccionado → Contratado; Rechazado y Cancelado en cualquier punto abierto. Rechazar exige motivo; seleccionar y rechazar requieren permiso de aprobación.
5. **Cuestionario**: 40 preguntas iniciales editables (activar/desactivar, opciones, puntajes, ponderaciones). Enlace privado de un solo uso. Puntaje ponderado y por criterio; exportable. No es prueba psicológica y no decide por sí mismo.
6. Entrevistas con guía, entrevistador, calificación 1–5 por criterio, recomendación y notas.
7. Referencias laborales con resultado de verificación.
8. **Contratación**: crea el expediente con los datos de la solicitud, vincula sus documentos, registra el evento y marca la vacante como cubierta al llenar las plazas.

## Horarios

Turnos corporativos o de sucursal (incluso nocturnos), asignación individual o masiva, vistas día/semana/mes. Traslapes y ausencias aprobadas bloquean; descanso mínimo y horas semanales generan advertencias (parámetros heredables). Ausencias solicitadas por RR. HH., gerentes o el propio empleado; nadie aprueba las suyas. No es nómina.

## Desempeño y bonos

Plantillas configurables (criterios ponderados; "No aplica"); nadie se evalúa a sí mismo; envío con registro en historial y revisión del empleado. Bonos: reglas con meta y ponderación, cumplimiento por regla con tope de 120 %, mínimo del plan, monto final ajustable solo con justificación, aprobación por otra persona y pago que genera un gasto en Finanzas sujeto a sus reglas. Sin descuentos ni cambios salariales automáticos.
