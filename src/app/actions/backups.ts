"use server";
import { action } from "@/server/action";
import { authorize } from "@/server/authz";
import { audit } from "@/server/audit";
import { empty, idOnly } from "@/modules/common-schemas";
import { backupDatabase, backupFiles, verifyDatabaseBackup } from "@/server/services/backups";
import { AppError } from "@/server/errors";

export const runBackupAction = action(empty, async (_i, ctx) => {
  authorize(ctx, "backups:manage", null);
  const dbr = await backupDatabase(ctx.user.id);
  const fr = await backupFiles(ctx.user.id);
  await audit(ctx, { action: "BACKUP", entityType: "BackupRecord", entityId: dbr.id, after: { db: dbr.ok, files: fr.ok } });
  if (!dbr.ok) throw new AppError(`El respaldo de base de datos falló: ${dbr.error?.slice(0, 200)}`);
  return { id: dbr.id };
});

export const verifyBackupAction = action(idOnly, async (i, ctx) => {
  authorize(ctx, "backups:manage", null);
  const r = await verifyDatabaseBackup(i.id);
  await audit(ctx, { action: "VERIFY_BACKUP", entityType: "BackupRecord", entityId: i.id, after: { ok: r.ok }, context: r.detail.slice(0, 300) });
  if (!r.ok) throw new AppError(`Verificación fallida: ${r.detail}`);
  return { detail: r.detail };
});
