/**
 * Worker de tareas en segundo plano: npm run worker
 * Usa pg-boss sobre PostgreSQL (sin Redis). Ejecútelo como proceso separado y supervisado
 * (systemd, PM2, contenedor). Las tareas se programan con cron y son idempotentes.
 */
import "dotenv/config";
import PgBoss from "pg-boss";
import { db } from "@/server/db";
import { logger } from "@/server/logger";
import { getSetting } from "@/server/services/settings";
import { processReminders, taskAlerts, obligationAlerts, maintenanceJobs, scheduledBackup, cleanup } from "./jobs";

const JOBS: { name: string; cron: string; run: () => Promise<unknown> }[] = [
  { name: "reminders", cron: "* * * * *", run: () => processReminders() },
  { name: "task-alerts", cron: "*/15 * * * *", run: () => taskAlerts() },
  { name: "obligation-alerts", cron: "0 * * * *", run: () => obligationAlerts() },
  { name: "maintenance", cron: "*/30 * * * *", run: () => maintenanceJobs() },
  { name: "cleanup", cron: "17 * * * *", run: () => cleanup() },
];

async function main() {
  const boss = new PgBoss({ connectionString: process.env.DATABASE_URL!, schema: "pgboss" });
  boss.on("error", (e) => logger.error("pgboss_error", { err: e }));
  await boss.start();
  const org = await db.organization.findFirst();
  const tz = org ? await getSetting(org.id, "general.timezone") : "America/Mazatlan";
  const backupCron = org ? await getSetting(org.id, "backups.scheduleCron") : "0 3 * * *";
  for (const j of [...JOBS, { name: "backup", cron: backupCron, run: () => scheduledBackup() }]) {
    await boss.createQueue(j.name);
    await boss.schedule(j.name, j.cron, {}, { tz });
    await boss.work(j.name, async () => {
      const started = Date.now();
      try {
        const result = await j.run();
        logger.info("job_done", { job: j.name, ms: Date.now() - started, result });
      } catch (err) {
        logger.error("job_failed", { job: j.name, err });
        throw err; // pg-boss registra el fallo y reintenta según su política
      }
    });
  }
  logger.info("worker_started", { jobs: JOBS.map((j) => j.name).concat("backup"), tz });
  const stop = async () => {
    logger.info("worker_stopping");
    await boss.stop({ graceful: true });
    await db.$disconnect();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((e) => {
  logger.error("worker_crash", { err: e });
  process.exit(1);
});
