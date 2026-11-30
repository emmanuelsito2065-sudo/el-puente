/**
 * Respaldo manual desde la línea de comandos: npm run backup
 * Genera respaldo de base de datos (pg_dump -Fc) y de documentos (tar.gz), registra el resultado
 * y aplica la retención configurada. Para verificar: npm run restore:verify [id]
 */
import "dotenv/config";
import { backupDatabase, backupFiles, applyRetention } from "../src/server/services/backups";
import { db } from "../src/server/db";

async function main() {
  const d = await backupDatabase("CLI");
  console.log(d.ok ? `✔ Base de datos: ${d.file}` : `✘ Base de datos: ${d.error}`);
  const f = await backupFiles("CLI");
  console.log(f.ok ? `✔ Documentos: ${"file" in f ? f.file : f.skipped}` : `✘ Documentos: ${"error" in f ? f.error : ""}`);
  const removed = await applyRetention(Number(process.env.BACKUP_RETENTION_DAYS || 30));
  console.log(`Retención: ${removed} respaldo(s) expirados eliminados del destino local.`);
  if (!d.ok) process.exitCode = 1;
}

main().finally(() => db.$disconnect());
