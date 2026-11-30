import { describe, it, expect, beforeAll } from "vitest";
import { db } from "@/server/db";
import { ensureSeed, makeUser } from "./helpers";
import { processReminders, taskAlerts, maintenanceJobs, cleanup } from "@/worker/jobs";
import { saveAsset, saveMaintenancePlan } from "@/modules/operations/service";
import type { AuthContext } from "@/server/authz";

let juarezId = "";
let mgr: AuthContext;

beforeAll(async () => {
  const s = await ensureSeed();
  juarezId = s.juarez.id;
  mgr = await makeUser("BRANCH_MANAGER", juarezId);
});

describe("trabajos en segundo plano (idempotentes)", () => {
  it("envía un recordatorio vencido una sola vez", async () => {
    const r = await db.reminder.create({ data: { organizationId: mgr.orgId, userId: mgr.user.id, message: "Pagar renta", remindAt: new Date(Date.now() - 60000) } });
    expect(await processReminders()).toBeGreaterThanOrEqual(1);
    expect(await processReminders()).toBe(0);
    expect((await db.reminder.findUniqueOrThrow({ where: { id: r.id } })).status).toBe("SENT");
    expect(await db.notification.count({ where: { userId: mgr.user.id, type: "REMINDER" } })).toBe(1);
  });

  it("notifica tareas vencidas sin duplicar", async () => {
    await db.task.create({ data: { organizationId: mgr.orgId, branchId: juarezId, title: "Vencida", assigneeUserId: mgr.user.id, dueDate: new Date(Date.now() - 3600000), createdById: mgr.user.id } });
    await taskAlerts();
    await taskAlerts();
    expect(await db.notification.count({ where: { userId: mgr.user.id, type: "TASK_OVERDUE" } })).toBe(1);
  });

  it("genera solicitudes preventivas de planes vencidos una sola vez", async () => {
    const a = await saveAsset(mgr, { code: "REF-T1", name: "Refrigerador", category: "REFRIGERATION", branchId: juarezId, location: null, description: null, brand: null, model: null, serialNumber: null, acquiredAt: null, acquisitionCost: null, responsibleEmployeeId: null, status: "OPERATIONAL", warrantyUntil: null, warrantyNotes: null });
    await saveMaintenancePlan(mgr, { assetId: a.id, title: "Limpieza de condensador", frequencyDays: 90, nextDueAt: "2020-01-01" });
    const r1 = await maintenanceJobs();
    const r2 = await maintenanceJobs();
    expect(r1.created).toBe(1);
    expect(r2.created).toBe(0);
    expect(await db.maintenanceRequest.count({ where: { assetId: a.id, type: "PREVENTIVE" } })).toBe(1);
  });

  it("limpia sesiones expiradas", async () => {
    await db.session.create({ data: { id: "expired-session-test", userId: mgr.user.id, expiresAt: new Date(Date.now() - 1000) } });
    const r = await cleanup();
    expect(r.sessions).toBeGreaterThanOrEqual(1);
  });
});
