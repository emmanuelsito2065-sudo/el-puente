import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import type { TestProject } from "vitest/node";
import "dotenv/config";

/**
 * Crea una base de datos EFÍMERA y vacía para esta corrida de pruebas, aplica las migraciones
 * con `migrate deploy` (no destructivo) y la elimina al terminar. Nunca toca la base de
 * desarrollo ni la de producción: solo elimina la base que esta misma corrida creó.
 */
let runDb = "";
let admin: PrismaClient | null = null;

export async function setup(project: TestProject) {
  const base = process.env.TEST_DATABASE_URL;
  if (!base) throw new Error("TEST_DATABASE_URL no está definido");
  if (base === process.env.DATABASE_URL) throw new Error("TEST_DATABASE_URL no puede ser igual a DATABASE_URL");
  runDb = `elpuente_test_run_${Date.now()}_${randomBytes(3).toString("hex")}`;
  admin = new PrismaClient({ datasources: { db: { url: base } } });
  await admin.$executeRawUnsafe(`CREATE DATABASE "${runDb}"`);
  const url = new URL(base);
  url.pathname = `/${runDb}`;
  execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url.toString() }, stdio: "pipe" });
  project.provide("dbUrl", url.toString());
}

export async function teardown() {
  if (admin && runDb.startsWith("elpuente_test_run_")) {
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${runDb}" WITH (FORCE)`);
    await admin.$disconnect();
  }
}

declare module "vitest" {
  export interface ProvidedContext {
    dbUrl: string;
  }
}
