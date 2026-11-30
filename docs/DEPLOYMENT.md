# Despliegue

> El despliegue real a producción requiere autorización explícita del propietario. No se ha desplegado.

## Componentes

1. **Aplicación web**: `npm run build` + `npm run start` (Node 22) detrás de un proxy inverso con HTTPS (Nginx/Caddy o plataforma gestionada).
2. **Worker**: `npm run worker`, proceso separado y supervisado (systemd/PM2/contenedor), siempre activo.
3. **PostgreSQL 16** gestionado o propio, con respaldos del proveedor además de los de la aplicación.
4. **Almacenamiento**: disco persistente privado o bucket S3 privado con versionado.

## Variables de entorno de producción

`APP_ENV=production`, `NODE_ENV=production`, `APP_URL=https://dominio`, `DATABASE_URL`, `SESSION_SECRET` (≥32 bytes aleatorios), `STORAGE_DRIVER` (+ `S3_*` si aplica), `BACKUP_DIR`, `BACKUP_RETENTION_DAYS`, `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD` (solo primera ejecución; luego retírelas). Integraciones opcionales: `SMTP_*`, `WHATSAPP_*` (pendientes de implementar).

## Procedimiento

```bash
git pull && npm ci
npx prisma migrate deploy      # nunca migrate reset/dev en producción
npm run db:seed                # primera vez (idempotente; sincroniza roles del sistema)
npm run build
# reiniciar servicios web y worker
curl https://dominio/api/health   # {"status":"ok","db":"ok"}
```

## Lista de verificación

- [ ] Dominio y certificado TLS; el proxy fija `X-Forwarded-For` (rate limit) y redirige HTTP→HTTPS.
- [ ] Usuario de BD con privilegios mínimos (sin superusuario); conexión con TLS.
- [ ] `pg_dump`/`pg_restore` de la misma versión mayor que el servidor en la máquina del worker.
- [ ] Directorio de respaldos copiado a almacenamiento externo (pendiente de definir destino).
- [ ] Monitoreo de `/api/health`, de los logs JSON (stdout) y de fallos del worker (`job_failed`).
- [ ] Aviso de privacidad aprobado por la dirección.
- [ ] Contraseña del superadministrador cambiada en el primer acceso (se fuerza en producción).
- [ ] Prueba de restauración en entorno aislado (`npm run restore:verify`).
