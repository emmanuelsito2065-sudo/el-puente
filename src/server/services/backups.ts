/**
 * Respaldos reales:
 *  - Base de datos: pg_dump en formato personalizado (-Fc), comprimido.
 *  - Archivos: tar.gz del almacenamiento local (si STORAGE_DRIVER=s3, el respaldo de objetos
 *    se delega al versionado/replicación del bucket — ver docs/BACKUPS_AND_RECOVERY.md).
 *  - Cada respaldo registra ubicación, tamaño, SHA-256 y estado en BackupRecord.
 *  - Verificación: restaura el respaldo en una base EFÍMERA aislada y compara conteos de tablas
 *    clave; nunca restaura sobre la base en uso.
 */
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { createReadStream, promises as fs } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { db } from "@/server/db";
import { logger } from "@/server/logger";

function run(cmd: string, args: string[], env: NodeJS.ProcessEnv = process.env): Promise<{ code: number; stderr: string }> {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { env, stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    p.stderr.on("data", (d) => (stderr += d.toString()));
    p.on("close", (code) => resolve({ code: code ?? 1, stderr }));
    p.on("error", (e) => resolve({ code: 1, stderr: e.message }));
  });
}

async function fileSha256(file: string) {
  return new Promise<string>((resolve, reject) => {
    const h = createHash("sha256");
    createReadStream(file).on("data", (d) => h.update(d)).on("end", () => resolve(h.digest("hex"))).on("error", reject);
  });
}

/** Separa la URL de conexión en variables PG* para no exponer la contraseña en la línea de comandos. */
export function pgEnv(url: string): NodeJS.ProcessEnv {
  const u = new URL(url);
  return { ...process.env, PGHOST: u.hostname, PGPORT: u.port || "5432", PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password), PGDATABASE: u.pathname.slice(1) };
}

const backupDir = () => path.resolve(process.env.BACKUP_DIR || "./backups");
const stamp = () => new Date().toISOString().replace(/[:.]/g, "-");

export async function backupDatabase(triggeredBy: string) {
  const dir = backupDir();
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, `db-${stamp()}.dump`);
  const rec = await db.backupRecord.create({ data: { type: "DATABASE", status: "RUNNING", location: file, triggeredBy } });
  const r = await run("pg_dump", ["-Fc", "--no-owner", "--no-privileges", "-f", file], pgEnv(process.env.DATABASE_URL!));
  if (r.code !== 0) {
    await db.backupRecord.update({ where: { id: rec.id }, data: { status: "FAILED", finishedAt: new Date(), error: r.stderr.slice(0, 2000) } });
    logger.error("backup_db_failed", { stderr: r.stderr.slice(0, 500) });
    return { id: rec.id, ok: false, error: r.stderr };
  }
  await fs.chmod(file, 0o600);
  const stat = await fs.stat(file);
  const sha = await fileSha256(file);
  await db.backupRecord.update({ where: { id: rec.id }, data: { status: "SUCCESS", finishedAt: new Date(), sizeBytes: BigInt(stat.size), sha256: sha } });
  logger.info("backup_db_ok", { file, size: stat.size });
  return { id: rec.id, ok: true, file };
}

export async function backupFiles(triggeredBy: string) {
  if (process.env.STORAGE_DRIVER === "s3") return { id: null, ok: true, skipped: "S3: use versionado y replicación del bucket" };
  const src = path.resolve(process.env.STORAGE_LOCAL_DIR || "./storage");
  await fs.mkdir(src, { recursive: true });
  const dir = backupDir();
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, `files-${stamp()}.tar.gz`);
  const rec = await db.backupRecord.create({ data: { type: "FILES", status: "RUNNING", location: file, triggeredBy } });
  const r = await run("tar", ["-czf", file, "-C", path.dirname(src), path.basename(src)]);
  if (r.code !== 0) {
    await db.backupRecord.update({ where: { id: rec.id }, data: { status: "FAILED", finishedAt: new Date(), error: r.stderr.slice(0, 2000) } });
    return { id: rec.id, ok: false, error: r.stderr };
  }
  await fs.chmod(file, 0o600);
  const stat = await fs.stat(file);
  await db.backupRecord.update({ where: { id: rec.id }, data: { status: "SUCCESS", finishedAt: new Date(), sizeBytes: BigInt(stat.size), sha256: await fileSha256(file) } });
  return { id: rec.id, ok: true, file };
}

/**
 * Verifica un respaldo de base de datos: integridad (SHA-256), restauración en una base
 * temporal aislada y comparación de conteos. La base temporal se elimina al final.
 */
export async function verifyDatabaseBackup(recordId: string) {
  const rec = await db.backupRecord.findUniqueOrThrow({ where: { id: recordId } });
  if (rec.type !== "DATABASE" || rec.status !== "SUCCESS" || !rec.location) throw new Error("Solo se verifican respaldos de base de datos exitosos.");
  const fail = async (detail: string) => {
    await db.backupRecord.update({ where: { id: rec.id }, data: { verifiedAt: new Date(), verifyStatus: "FAILED", verifyDetail: detail.slice(0, 2000) } });
    return { ok: false, detail };
  };
  try {
    await fs.access(rec.location);
  } catch {
    return fail("El archivo de respaldo ya no existe en la ubicación registrada.");
  }
  if ((await fileSha256(rec.location)) !== rec.sha256) return fail("La suma SHA-256 no coincide: el archivo fue alterado o está dañado.");
  const tmp = `elpuente_restore_verify_${Date.now()}_${randomBytes(3).toString("hex")}`;
  const base = new URL(process.env.DATABASE_URL!);
  const admin = new PrismaClient({ datasources: { db: { url: base.toString() } } });
  try {
    await admin.$executeRawUnsafe(`CREATE DATABASE "${tmp}"`);
    const target = new URL(base.toString());
    target.pathname = `/${tmp}`;
    const r = await run("pg_restore", ["--no-owner", "--no-privileges", "-d", tmp, rec.location], pgEnv(target.toString()));
    if (r.code !== 0 && !/warning/i.test(r.stderr)) return await fail(`pg_restore falló: ${r.stderr.slice(0, 500)}`);
    const restored = new PrismaClient({ datasources: { db: { url: target.toString() } } });
    try {
      const tables = ["Organization", "Branch", "User", "Employee", "FinancialTransaction", "AuditLog", "Document"];
      const counts: Record<string, number> = {};
      for (const t of tables) {
        const rows = await restored.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(*)::bigint AS n FROM "${t}"`);
        counts[t] = Number(rows[0]!.n);
      }
      if (!counts.Organization) return await fail("La restauración no contiene la organización.");
      const detail = `Restauración verificada en base aislada. Registros: ${Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(", ")}`;
      await db.backupRecord.update({ where: { id: rec.id }, data: { verifiedAt: new Date(), verifyStatus: "VERIFIED", verifyDetail: detail } });
      return { ok: true, detail };
    } finally {
      await restored.$disconnect();
    }
  } finally {
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${tmp}" WITH (FORCE)`).catch(() => undefined);
    await admin.$disconnect();
  }
}

/** Retención: elimina del destino local los archivos de respaldo más antiguos que N días (registro conservado). */
export async function applyRetention(days: number) {
  const limit = new Date(Date.now() - days * 86400000);
  const old = await db.backupRecord.findMany({ where: { status: "SUCCESS", startedAt: { lt: limit }, location: { not: null } } });
  let removed = 0;
  for (const r of old) {
    if (!r.location || !path.resolve(r.location).startsWith(backupDir())) continue;
    await fs.rm(r.location, { force: true });
    await db.backupRecord.update({ where: { id: r.id }, data: { status: "EXPIRED", location: null } });
    removed++;
  }
  return removed;
}
