/**
 * Prepara la base EXCLUSIVA de pruebas E2E (elpuente_e2e): la recrea vacía, aplica migraciones
 * (migrate deploy) y ejecuta el seed con credenciales de prueba. Se niega a operar sobre otra base.
 */
import "dotenv/config";
import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const E2E_DB = "elpuente_e2e";

async function main() {
  const base = process.env.TEST_DATABASE_URL;
  if (!base) throw new Error("TEST_DATABASE_URL no está definido");
  const admin = new PrismaClient({ datasources: { db: { url: base } } });
  await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${E2E_DB}" WITH (FORCE)`);
  await admin.$executeRawUnsafe(`CREATE DATABASE "${E2E_DB}"`);
  await admin.$disconnect();
  const url = new URL(base);
  url.pathname = `/${E2E_DB}`;
  const env = { ...process.env, DATABASE_URL: url.toString(), SEED_ADMIN_EMAIL: "admin@e2e.mx", SEED_ADMIN_PASSWORD: "Admin-E2E-2026x", APP_ENV: "test" };
  execSync("npx prisma migrate deploy", { env, stdio: "pipe" });
  execSync("npx tsx prisma/seed.ts", { env, stdio: "pipe" });
  console.log(`Base E2E lista: ${E2E_DB}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
