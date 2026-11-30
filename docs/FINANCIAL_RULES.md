# Reglas financieras

Herramienta de administración y análisis; **no sustituye la contabilidad oficial ni las obligaciones fiscales**. Implementación pura y probada en `src/lib/money.ts` y `src/lib/finance.ts`.

## Precisión y redondeo

- `decimal.js` con 40 dígitos; columnas `Decimal(14,2)`.
- Redondeo **ROUND_HALF_UP a 2 decimales por partida**; los totales son la suma de partidas ya redondeadas, por lo que base + IVA = total siempre.

## IVA (por partida)

| Captura | Cálculo |
|---|---|
| Importe con IVA incluido, gravado a tasa t | base = round(importe / (1+t)); IVA = importe − base |
| Importe antes de IVA, gravado | IVA = round(base × t); total = base + IVA |
| Tasa 0 %, exento, no objeto | IVA = 0 (aunque se capture una tasa) |

- Las tasas no se asumen: cada partida elige su configuración (16 %, 8 % frontera, 0 %, exento, no objeto, o las que defina la dirección).
- **IVA acreditable** solo en gastos marcados y, si el parámetro lo exige, con UUID de CFDI.
- El resumen de IVA es estimado: trasladado − acreditable con comprobante.

## Naturaleza de los movimientos

| Tipo | Estado de resultados | Efectivo |
|---|---|---|
| Ingreso / Gasto (liquidado) | Sí | Sí |
| Ingreso / Gasto a crédito | Sí (al aprobarse) | No; genera cuenta por cobrar/pagar |
| Pago de cuenta por pagar / cobro de cuenta por cobrar | No | Sí (operación) |
| Transferencia entre cuentas propias | No | Neto 0 (sale de una, entra a otra) |
| Préstamo recibido / pago de capital | No | Sí (financiamiento) |
| Aportación / retiro de socios | No | Sí (financiamiento) |
| Compra de activo fijo | No | Sí (inversión) |
| Anticipo recibido / otorgado | No | Sí (operación) |

Un préstamo nunca es venta y una transferencia nunca es ingreso.

## Estado de resultados

Ingresos − Devoluciones = **Ingresos netos**; − Costo de ventas = **Utilidad bruta** (solo si hay costo de ventas registrado; si no, se muestra "No calculable" y una advertencia); − Gastos operativos = **Resultado operativo**; + Otros ingresos − Otros gastos − Impuestos = **Resultado neto estimado**. Ingresos sin IVA trasladado; gastos con IVA no acreditable. Cada categoría pertenece a un rubro (`StatementGroup`) que no puede cambiar una vez usada.

## Aprobación, inmutabilidad y correcciones

- Movimientos con total ≥ umbral (parámetro heredable) quedan **pendientes**; debajo se aprueban automáticamente (queda registrado como "automática bajo el umbral").
- Nadie aprueba lo que registró (servicio + CHECK en BD). El rechazo exige motivo.
- Aprobado = inmutable (trigger). Correcciones: **reverso** (espejo con importes negativos fechado hoy, enlazado al original, un solo reverso por movimiento) o **ajuste** documentado que indica el periodo corregido.
- Pagos que superan el umbral solo los registra quien tiene permiso de aprobación.

## Cierres mensuales

Preparar → revisión automática (pendientes de aprobación, partidas sin categoría e IVA acreditable sin comprobante bloquean; borradores y rechazados avisan) → cerrar. Con el periodo cerrado (por sucursal o corporativo) no se registran ni aprueban movimientos con fecha en él. Reabrir requiere ámbito corporativo y motivo; todo queda auditado.

## Presupuestos

Por empresa/sucursal/departamento, categoría y mes. Borrador → autorizado (por otra persona; queda bloqueado) → cerrado. Real = partidas aprobadas del mismo ámbito con el mismo criterio que el estado de resultados; variación = real − presupuesto; ejecución = real ÷ presupuesto.

## Flujo de efectivo y saldos

Solo movimientos con efecto en efectivo. Saldo de cuenta = saldo inicial + Σ movimientos aprobados desde la fecha inicial.
