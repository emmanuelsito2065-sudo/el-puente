/**
 * Verifica un respaldo restaurándolo en una base de datos temporal y aislada:
 *   npm run restore:verify            -> verifica el respaldo de BD más reciente
 *   npm run restore:verify -- <id>    -> verifica el respaldo indicado
 * Nunca restaura sobre la base en uso. Para una restauración real siga docs/BACKUPS_AND_RECOVERY.md.
 */
import "dotenv/config";
import { verifyDatabaseBackup } from "../src/server/services/backups";
import { db } from "../src/server/db";

async function main() {
  const id = process.argv[2] ?? (await db.backupRecord.findFirst({ where: { type: "DATABASE", status: "SUCCESS" }, orderBy: { startedAt: "desc" } }))?.id;
  if (!id) throw new Error("No hay respaldos de base de datos exitosos.");
  const r = await verifyDatabaseBackup(id);
  console.log(r.ok ? `✔ ${r.detail}` : `✘ ${r.detail}`);
  if (!r.ok) process.exitCode = 1;
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => db.$disconnect());
