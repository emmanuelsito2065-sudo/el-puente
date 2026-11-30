import { db } from "@/server/db";
import { type AuthContext, branchScope } from "@/server/authz";
import { branchOptions, userOptions } from "@/server/services/lookups";

export async function taskFormData(ctx: AuthContext) {
  const scope = branchScope(ctx, "tasks:view", { corporateVisible: true });
  const [branches, users, projects, objectives, procedures] = await Promise.all([
    branchOptions(ctx, "tasks:create", { includeCorporate: true }), userOptions(ctx),
    db.project.findMany({ where: { organizationId: ctx.orgId, archivedAt: null, status: { in: ["PLANNED", "ACTIVE", "ON_HOLD"] }, ...scope }, select: { id: true, name: true } }),
    db.strategicObjective.findMany({ where: { organizationId: ctx.orgId, archivedAt: null, status: { notIn: ["ACHIEVED", "CANCELLED"] } }, select: { id: true, title: true } }),
    db.procedure.findMany({ where: { organizationId: ctx.orgId, status: { not: "ARCHIVED" } }, select: { id: true, code: true, title: true } }),
  ]);
  return {
    branches, users,
    projects: projects.map((p) => ({ value: p.id, label: p.name })),
    objectives: objectives.map((o) => ({ value: o.id, label: o.title })),
    procedures: procedures.map((p) => ({ value: p.id, label: `${p.code} · ${p.title}` })),
  };
}
