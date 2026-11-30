# Respaldos y recuperación

## Qué se respalda

| Elemento | Método | Archivo |
|---|---|---|
| Base de datos | `pg_dump -Fc --no-owner` | `BACKUP_DIR/db-<fecha>.dump` |
| Documentos (almacenamiento local) | `tar -czf` del directorio privado | `BACKUP_DIR/files-<fecha>.tar.gz` |
| Documentos en S3 | Versionado y replicación del bucket (configurar en el proveedor) | — |

Cada ejecución queda en `BackupRecord` (estado, ubicación, tamaño, SHA-256, origen). Archivos con permisos `600`.

## Frecuencia y retención

- Automático por el worker según `backups.scheduleCron` (por defecto `0 3 * * *`, zona de la organización).
- Manual: Configuración › Respaldos y sistema, o `npm run backup`.
- Retención: `backups.retentionDays` (30 por defecto); los archivos expirados se eliminan del destino local y el registro se conserva como "Expirado".
- Si falla el respaldo programado, se notifica con prioridad urgente a quienes tienen `backups:manage`.
- **Pendiente**: copia a almacenamiento externo (otro servidor o bucket). Sin ella, los respaldos comparten la suerte del servidor.

## Verificación (probada el 30/11/2026)

`npm run restore:verify [id]` o el botón "Verificar restauración":
1. Comprueba que el archivo existe y que su SHA-256 coincide.
2. Crea una base **temporal aislada** (`elpuente_restore_verify_*`), ejecuta `pg_restore`.
3. Cuenta registros de tablas clave y exige que exista la organización.
4. Elimina la base temporal y registra el resultado.

Nunca restaura sobre la base en uso. Programe una verificación al menos mensual.

## Recuperación real (con autorización explícita)

1. Detenga la aplicación y el worker.
2. Cree una base nueva: `createdb elpuente_restaurada`.
3. `pg_restore --no-owner --no-privileges -d elpuente_restaurada db-<fecha>.dump`.
4. Restaure documentos: `tar -xzf files-<fecha>.tar.gz -C <directorio padre de STORAGE_LOCAL_DIR>`.
5. Apunte `DATABASE_URL` a la base restaurada y ejecute `npx prisma migrate deploy` (aplica migraciones posteriores al respaldo, si las hay).
6. Inicie la aplicación y verifique: `/api/health`, inicio de sesión, conteos de empleados y movimientos, descarga de un documento (el sistema valida su SHA-256), última entrada de auditoría.
7. Conserve la base anterior sin modificar hasta confirmar la recuperación; no la elimine sin autorización.
