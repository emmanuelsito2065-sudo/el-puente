# Seguridad y protección de datos

## Controles implementados

| Control | Implementación |
|---|---|
| Contraseñas | Argon2id (m=19 MiB, t=2, p=1). Política: ≥10 caracteres, mayúscula, minúscula y número. Contraseñas temporales con cambio obligatorio. |
| Sesiones | Token aleatorio de 256 bits en cookie `HttpOnly`, `SameSite=Lax`, `Secure` en producción. En BD solo SHA-256. Expiración 7 días, inactividad 12 h, invalidación al suspender usuario, cambiar contraseña o modificar roles. |
| Fuerza bruta | Rate limit persistente en PostgreSQL (IP y cuenta), bloqueo de 15 min tras 5 fallos, mensaje genérico, tiempo constante para correos inexistentes. |
| CSRF | Server Actions de Next.js validan el encabezado `Origin`; cookies `SameSite=Lax`; descargas solo por GET sin efectos. |
| XSS | React escapa contenido; CSP `default-src 'self'`, `frame-ancestors 'none'`; archivos servidos con `Content-Disposition: attachment`, `nosniff` y CSP `sandbox`. Exportaciones CSV neutralizan inyección de fórmulas. |
| Inyección SQL | Prisma con consultas parametrizadas; SQL crudo solo con parámetros o nombres generados internamente. |
| Autorización | En servidor, por permiso × sucursal, en cada servicio (`authorize`, `assertWriteScope`, `branchScope`). Ocultar botones es solo conveniencia. |
| Escalamiento | Solo se asignan roles cuyos permisos posee quien asigna en ese ámbito; roles personalizados solo con permisos propios; nadie retira sus roles; siempre queda un superadmin activo. |
| Conflicto de interés | Nadie aprueba movimientos, bonos, presupuestos, ausencias ni versiones de procedimientos que generó (también forzado en BD donde aplica). |
| Datos personales | Domicilio, RFC, CURP, NSS, nacimiento y emergencia solo con `hr:view_private`; compensación con `hr:view_compensation`; se eliminan del objeto en servidor (`redactEmployee`) antes de renderizar. Notificaciones sin datos sensibles. |
| Archivos | Almacenamiento privado; validación de extensión + MIME real por contenido (magic bytes) + tamaño; SHA-256 verificado en cada descarga; acceso por permiso del módulo dueño, sucursal y confidencialidad; descargas auditadas. |
| Auditoría | `AuditLog` de solo inserción (trigger) sin contraseñas, tokens ni RFC/CURP/NSS. |
| Encabezados | HSTS (producción), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`. |
| Secretos | Solo variables de entorno; `.env` excluido de Git; logger con redacción de claves sensibles. |

## Cumplimiento (LFPDPPP — México)

- El formulario público exige aceptar el aviso de privacidad y guarda versión, fecha e IP del consentimiento.
- **Pendiente de decisión del propietario**: el texto del aviso de privacidad (las vacantes no se publican sin él), procedimiento de atención de derechos ARCO y plazos de conservación.
- Minimización: el formulario de candidatos no solicita edad, estado civil, salud, religión ni otros datos sensibles.

## Riesgos conocidos y mejoras recomendadas

1. Row Level Security en PostgreSQL (defensa adicional) — no implementada; ver ARCHITECTURE.md.
2. Autenticación de dos factores para roles con aprobación financiera.
3. Escaneo antivirus de archivos (p. ej. ClamAV) antes de almacenarlos.
4. Rate limit por IP depende de `x-forwarded-for`: configure el proxy inverso para fijarlo.
5. Revisión legal del aviso de privacidad y de las políticas de conservación.
