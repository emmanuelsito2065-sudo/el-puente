# Pruebas

| Nivel | Comando | Base de datos | Resultado (30/11/2026) |
|---|---|---|---|
| Unitarias | `npm run test:unit` | Ninguna | **42/42** |
| Integración | `npm run test:integration` | Base **efímera** creada por corrida (`migrate deploy`) y eliminada al final | **36/36** |
| E2E | `npm run build && npm run test:e2e` | `elpuente_e2e` dedicada (se recrea) + `next start` en :3100 | **4 escenarios / 15 flujos** |
| Tipos / lint / build | `npm run typecheck`, `npm run lint`, `npm run build` | — | Sin errores ni advertencias |

## Cobertura funcional

**Unitarias**: precisión decimal, redondeo, formato MXN, IVA (16 %, 8 %, 0 %, exento, no objeto, incluido/no incluido, cuadre), estado de resultados (incluye ausencia de costo de ventas y exclusión de préstamos/transferencias), flujo de efectivo, IVA estimado, presupuesto vs real, variaciones, transiciones y puntaje de reclutamiento (incluye cuestionario de 40), conflictos de turnos y zonas horarias, desempeño y bonos, herencia de configuración y de registros, autorización por sucursal y catálogo de roles.

**Integración**: autoaprobación (servicio y BD), umbral, inmutabilidad (triggers), rechazo, validación de categoría e IVA acreditable, reversos, crédito → cuenta por pagar → pagos, cierres y reapertura, presupuestos; flujo completo de reclutamiento a contratación; historial de RR. HH. inmutable; ocultamiento de compensación; terminación; aislamiento entre sucursales; escalamiento de privilegios; herencia corporativa con excepciones; validación de archivos por contenido; acceso a expedientes confidenciales; bloqueo de cuenta; sesiones con hash; auditoría inmutable; trabajos del worker idempotentes.

**E2E**: inicio de sesión, sucursal nueva, usuario con rol por sucursal, aviso de privacidad, vacante publicada, solicitud pública sin cuenta, revisión/entrevista/selección, contratación, cuenta y movimiento con IVA, presupuesto, tarea, reunión, mantenimiento, estado de resultados y panel, cambio obligatorio de contraseña y aislamiento entre sucursales.

## Pendiente

- Pruebas de rendimiento con volumen (decenas de miles de movimientos).
- Auditoría de accesibilidad automatizada (axe) y pruebas con lector de pantalla.
- Escaneo de dependencias en CI (`npm audit` reporta avisos en dependencias transitivas; revisar antes de producción).
