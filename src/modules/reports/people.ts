/**
 * Datos de los PDF de la Sección 2 (Personas). Cada cargador aplica los mismos permisos que la pantalla
 * y NUNCA mezcla sucursales: un PDF de sucursal solo contiene información de esa sucursal.
 */
import "server-only";
import { db } from "@/server/db";
import { type AuthContext, can, canRead } from "@/server/authz";
import { AppError, ForbiddenError, NotFoundError } from "@/server/errors";
import { branchNameMap } from "@/server/services/lookups";
import { buildOrgChart, type OrgNode } from "@/modules/structure/service";
import { readEmployeePhoto } from "@/modules/hr/photo";
import { formatDate, addDays } from "@/lib/dates";
import { fullName } from "@/lib/utils";
import { label } from "@/lib/labels";
import { baseMeta, recordScope, slug } from "./strategy";
import { branchPlan, loadBranchPlan, mondayOfDate, WEEKDAYS, WEEKDAYS_SHORT, type PlanCell } from "@/modules/schedules/plan";
import { DEFAULT_OPEN, DEFAULT_CLOSE } from "@/lib/coverage";
import type { TrainingData, JobPosterData, OrgChartPdfNode, PositionDescriptionData, Report, ScheduleCell, ScheduleIndividualData, ScheduleGeneralData, ResponsibilitiesData } from "./types";
import { formatMXN } from "@/lib/money";
import { canViewPlan } from "@/modules/training/service";

export const FREQ_ORDER = ["DAILY", "WEEKLY", "BIWEEKLY", "MONTHLY", "QUARTERLY", "YEARLY", "OCCASIONAL"] as const;

const ID = /^[A-Za-z0-9_-]{1,64}$/;
export function param(q: URLSearchParams, name: string, required = true) {
  const v = q.get(name) ?? "";
  if (!v && !required) return null;
  if (!ID.test(v)) throw new AppError("Falta el registro.", 400);
  return v;
}

// ------------------------------------------------------------------ Organigrama (O5)

async function toPdfNode(ctx: AuthContext, n: OrgNode): Promise<OrgChartPdfNode> {
  const people = await Promise.all(n.people.map(async (p) => {
    let photo: string | null = null;
    if (p.hasPhoto) {
      const img = await readEmployeePhoto(ctx, p.id);
      // react-pdf admite PNG y JPG
      if (img && (img.mime === "image/png" || img.mime === "image/jpeg")) photo = `data:${img.mime};base64,${img.data.toString("base64")}`;
    }
    return { name: p.name, initials: p.initials, photo };
  }));
  return { title: n.title, department: n.department, people, vacant: Math.max(0, n.headcount - n.people.length) + (n.people.length === 0 && n.headcount === 0 ? 1 : 0), children: await Promise.all(n.children.map((c) => toPdfNode(ctx, c))) };
}

function count(nodes: OrgChartPdfNode[]): { total: number; vacant: number } {
  return nodes.reduce((t, n) => {
    const c = count(n.children);
    return { total: t.total + n.people.length + c.total, vacant: t.vacant + n.vacant + c.vacant };
  }, { total: 0, vacant: 0 });
}

/** Organigrama horizontal con logo, sucursal y fecha. Sucursal = la activa; sin sucursal = organigrama general. */
export async function orgChartReport(ctx: AuthContext): Promise<Report> {
  const branchId = ctx.activeBranchId;
  if (!can(ctx, "structure:view", branchId)) throw new ForbiddenError();
  const bmap = await branchNameMap(ctx.orgId);
  const roots = await Promise.all((await buildOrgChart(ctx, branchId)).map((r) => toPdfNode(ctx, r)));
  const scope = branchId ? bmap.get(branchId) ?? "Sucursal" : "Organigrama general (toda la empresa)";
  const totals = count(roots);
  return {
    kind: "org-chart", data: { roots, ...totals },
    meta: await baseMeta(ctx, branchId ? "Organigrama de la sucursal" : "Organigrama general", branchId, scope, { orientation: "landscape", subtitle: `Al ${formatDate(new Date())}` }),
  };
}

// ------------------------------------------------------------------ Descripción del puesto (O5)

/** Descripción del puesto de un colaborador elegido (?puesto=…&colaborador=…). */
export async function positionDescriptionReport(ctx: AuthContext, q: URLSearchParams, receipt: boolean): Promise<Report> {
  const positionId = param(q, "puesto")!;
  const employeeId = param(q, "colaborador", false);
  const p = await db.position.findFirst({
    where: { id: positionId, organizationId: ctx.orgId },
    include: { department: true, reportsTo: true, subordinates: { where: { archivedAt: null }, orderBy: { title: "asc" } }, responsibilities: { orderBy: { sortOrder: "asc" } } },
  });
  if (!p || !canRead(ctx, "structure:view", p.branchId, true)) throw new NotFoundError();
  const emp = employeeId ? await db.employee.findFirst({ where: { id: employeeId, organizationId: ctx.orgId, positionId: p.id }, include: { manager: true } }) : null;
  if (employeeId && !emp) throw new AppError("El colaborador no ocupa este puesto.", 400);
  if (emp && !can(ctx, "structure:view", emp.branchId)) throw new ForbiddenError();
  const bmap = await branchNameMap(ctx.orgId);
  const bossPerson = emp?.manager
    ? fullName(emp.manager)
    : p.reportsToId ? await db.employee.findFirst({ where: { positionId: p.reportsToId, status: { in: ["ACTIVE", "ON_LEAVE"] }, ...(emp ? { branchId: emp.branchId } : {}) } }).then((b) => (b ? fullName(b) : null)) : null;
  const procedures = await db.procedure.findMany({ where: { organizationId: ctx.orgId, positionId: p.id, status: "APPROVED" }, select: { code: true, title: true }, orderBy: { code: "asc" } });
  const data: PositionDescriptionData = {
    person: emp ? { name: fullName(emp), number: emp.employeeNumber, hireDate: formatDate(emp.hireDate), employmentType: label("EmploymentType", emp.employmentType) } : null,
    position: {
      title: p.title, department: p.department?.name ?? null, scope: recordScope(bmap, emp?.branchId ?? p.branchId), boss: p.reportsTo?.title ?? null, bossPerson,
      objective: p.objective, profile: p.requirements, functions: p.functions, indicators: p.indicators, authority: p.authority, subordinates: p.subordinates.map((s) => s.title),
    },
    responsibilities: FREQ_ORDER.map((f) => ({ frequency: label("Frequency", f), items: p.responsibilities.filter((r) => r.frequency === f).map((r) => ({ description: r.description, evidence: r.evidence })) })).filter((g) => g.items.length),
    procedures: procedures.map((x) => `${x.code} · ${x.title}`),
  };
  const logoBranch = emp?.branchId ?? p.branchId;
  return {
    kind: "position-description", data,
    meta: await baseMeta(ctx, "Descripción del puesto", logoBranch, data.position.scope, {
      subtitle: emp ? `${p.title} — ${fullName(emp)}` : p.title,
      receipt: receipt && emp ? { title: "Recibí (colaborador)", name: fullName(emp), note: "Recibí y entiendo la descripción de mi puesto, mis responsabilidades y a quién reporto." } : undefined,
    }),
  };
}

// ------------------------------------------------------------------ Cartel de vacante (paso 3)

export async function jobPosterReport(ctx: AuthContext, id: string): Promise<Report> {
  const v = await db.jobVacancy.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!v || !can(ctx, "recruitment:view", v.branchId)) throw new NotFoundError();
  const bmap = await branchNameMap(ctx.orgId);
  const data: JobPosterData = {
    title: v.title, branch: bmap.get(v.branchId) ?? "", schedule: v.schedule,
    salary: v.showSalary && v.salaryMin ? `${formatMXN(v.salaryMin)}${v.salaryMax ? ` (hasta ${formatMXN(v.salaryMax)})` : ""}` : null,
    description: v.description, requirements: v.requirements, offer: v.responsibilities,
    url: v.status === "PUBLISHED" ? `${process.env.APP_URL ?? ""}/empleo/${v.publicSlug}` : null,
  };
  return { kind: "job-poster", data, meta: await baseMeta(ctx, "Estamos contratando", v.branchId, data.branch, { subtitle: v.title }) };
}

// ------------------------------------------------------------------ Plan de capacitación (RC7)

export async function trainingReport(ctx: AuthContext, id: string, receipt: boolean): Promise<Report> {
  const plan = await db.trainingPlan.findFirst({ where: { id, organizationId: ctx.orgId }, include: { items: { orderBy: [{ week: "asc" }, { sortOrder: "asc" }] } } });
  if (!plan || !canViewPlan(ctx, plan)) throw new NotFoundError();
  const [emp, trainer, bmap] = await Promise.all([
    db.employee.findFirstOrThrow({ where: { id: plan.employeeId }, include: { position: true } }),
    plan.trainerEmployeeId ? db.employee.findFirst({ where: { id: plan.trainerEmployeeId } }) : null,
    branchNameMap(ctx.orgId),
  ]);
  // El PDF que se entrega al colaborador solo lleva el material para él (no el de quien capacita).
  const materials = plan.positionId ? await db.trainingMaterial.findMany({ where: { organizationId: ctx.orgId, positionId: plan.positionId, archivedAt: null, audience: "EMPLOYEE" }, orderBy: { sortOrder: "asc" } }) : [];
  const done = plan.items.filter((i) => i.doneAt).length;
  const branch = bmap.get(plan.branchId) ?? "";
  const data: TrainingData = {
    person: { name: fullName(emp), position: emp.position?.title ?? null, branch },
    plan: {
      start: formatDate(plan.startDate), end: formatDate(plan.endDate), trainer: trainer ? fullName(trainer) : null, goal: plan.goal, status: label("TrainingPlanStatus", plan.status),
      progress: plan.items.length ? Math.round((done / plan.items.length) * 100) : 0,
      finalResult: plan.finalResult ? label("TrainingResult", plan.finalResult) : null, finalNotes: plan.finalResult ? plan.finalNotes : null,
    },
    items: plan.items.map((i) => ({ week: i.week, title: i.title, done: !!i.doneAt, doneAt: i.doneAt ? formatDate(i.doneAt) : null })),
    materials: materials.map((m) => ({ title: m.title, kind: label("MaterialKind", m.kind), audience: label("MaterialAudience", m.audience) })),
  };
  return {
    kind: "training", data,
    meta: await baseMeta(ctx, "Plan de capacitación", plan.branchId, branch, {
      subtitle: `${fullName(emp)}${emp.position ? ` — ${emp.position.title}` : ""}`,
      receipt: receipt ? { title: "Recibí capacitación (colaborador)", name: fullName(emp), note: "Recibí la capacitación de los temas marcados como aprendidos y el material de apoyo de mi puesto." } : undefined,
    }),
  };
}

// ------------------------------------------------------------------ Horarios

function scheduleCell(c: PlanCell | undefined): ScheduleCell {
  if (!c) return { label: "—", kind: "empty" };
  if (c.kind === "work") return { label: c.label, detail: c.detail, kind: "work", color: c.color };
  if (c.kind === "rest") return { label: "DESCANSO", kind: "rest" };
  return { label: c.label.toUpperCase(), detail: c.requested ? "por aprobar" : undefined, kind: "absence" };
}

/** Horario individual (1 a 4 semanas) para entregar al colaborador, con «Recibí» opcional. */
export async function scheduleIndividualReport(ctx: AuthContext, employeeId: string, q: URLSearchParams, receipt: boolean): Promise<Report> {
  const emp = await db.employee.findFirst({ where: { id: employeeId, organizationId: ctx.orgId }, include: { position: true } });
  if (!emp) throw new NotFoundError();
  const own = ctx.user.employeeId === emp.id && can(ctx, "schedules:view_own");
  if (!own && !can(ctx, "schedules:view", emp.branchId)) throw new ForbiddenError();
  const weeks = Math.min(4, Math.max(1, Number(q.get("semanas") ?? 1) || 1));
  const monday = mondayOfDate(q.get("semana"));
  const plan = await loadBranchPlan(ctx, emp.branchId, monday, weeks * 7);
  const restDays = new Set<string>();
  const data: ScheduleIndividualData = {
    person: { name: fullName(emp), position: emp.position?.title ?? null, branch: plan.branch.name },
    weeks: Array.from({ length: weeks }, (_, w) => {
      const dates = plan.dates.slice(w * 7, w * 7 + 7);
      let minutes = 0;
      const days = dates.map((date, i) => {
        const c = plan.cells[`${emp.id}:${date}`];
        if (c?.kind === "rest") restDays.add(WEEKDAYS[i]!);
        minutes += plan.cellMinutes[`${emp.id}:${date}`] ?? 0;
        return { day: WEEKDAYS[i]!, date: formatDate(new Date(`${date}T12:00:00Z`)), cell: scheduleCell(c) };
      });
      return { label: `Semana del ${formatDate(new Date(`${dates[0]}T12:00:00Z`))} al ${formatDate(new Date(`${dates[6]}T12:00:00Z`))}`, days, hours: `${(minutes / 60).toFixed(1)} h` };
    }),
    restDays: restDays.size ? [...restDays].join(", ") : "Sin descanso planeado",
    notes: ["Llegue 10 minutos antes de su hora de entrada.", "Si necesita cambiar un día, avise a su jefe con anticipación; los cambios quedan registrados."],
  };
  const branchName = plan.branch.name;
  const meta = await baseMeta(ctx, "Horario de trabajo", emp.branchId, branchName, {
    subtitle: `${fullName(emp)}${emp.position ? ` — ${emp.position.title}` : ""}`,
    receipt: receipt ? { title: "Recibí mi horario (colaborador)", name: fullName(emp), note: "Recibí y conozco mi horario de trabajo de las semanas indicadas." } : undefined,
  });
  meta.fileName = `horario-${slug(fullName(emp))}-${plan.dates[0]}.pdf`;
  return { kind: "schedule-individual", data, meta };
}

/** Horario general de la sucursal (una semana, hoja horizontal) con la cobertura de mañana y tarde. */
export async function scheduleGeneralReport(ctx: AuthContext, q: URLSearchParams): Promise<Report> {
  const branchId = q.get("sucursal") || ctx.activeBranchId;
  if (!branchId) throw new AppError("Elija una sucursal para descargar su horario general.");
  const monday = mondayOfDate(q.get("semana"));
  const plan = await branchPlan(ctx, branchId, monday, 7);
  const halfText = (d: (typeof plan.days)[number], row: number) => {
    const part = (h: (typeof d.summary)["morning"], tag: string) => {
      if (!h) return { t: "", ok: true };
      const have = row < 0 ? h.minTotal : h.rules[row]!.minHave;
      const need = row < 0 ? Math.max(1, plan.branch.minStaff) : h.rules[row]!.need;
      return { t: `${tag} ${have}/${need}`, ok: have >= need };
    };
    const m = part(d.summary.morning, "M");
    const t = part(d.summary.afternoon, "T");
    return { text: `${m.t}  ${t.t}${m.ok && t.ok ? "" : "  FALTA"}`, ok: m.ok && t.ok };
  };
  let total = 0;
  const data: ScheduleGeneralData = {
    days: plan.dates.map((date, i) => ({ day: WEEKDAYS_SHORT[i]!, date: date.slice(8) + "/" + date.slice(5, 7) })),
    rows: plan.employees.map((e) => {
      total += plan.hours[e.id] ?? 0;
      return { name: e.name, position: e.position, cells: plan.dates.map((date) => scheduleCell(plan.cells[`${e.id}:${date}`])), hours: (plan.hours[e.id] ?? 0).toFixed(1) };
    }),
    coverage: [
      { label: "Tienda (total)", values: plan.days.map((d) => halfText(d, -1)) },
      ...plan.rules.map((r, i) => ({ label: r.name, values: plan.days.map((d) => halfText(d, i)) })),
    ],
    alerts: plan.days.flatMap((d, i) => d.alerts.map((a) => `${WEEKDAYS[i]} ${a.from}–${a.to}: ${a.text}`)),
    hours: `${total.toFixed(1)} h`,
  };
  const meta = await baseMeta(ctx, "Horario general", branchId, plan.branch.name, {
    subtitle: `Semana del ${formatDate(monday)} al ${formatDate(addDays(monday, 6))} · abre ${plan.branch.openTime ?? DEFAULT_OPEN}, cierra ${plan.branch.closeTime ?? DEFAULT_CLOSE}`,
    orientation: "landscape",
  });
  return { kind: "schedule-general", data, meta };
}

// ------------------------------------------------------------------ Responsabilidades


/** «Mis responsabilidades»: lo que debe hacer el colaborador según su puesto, para firmar de recibido. */
export async function responsibilitiesReport(ctx: AuthContext, employeeId: string, receipt: boolean): Promise<Report> {
  const emp = await db.employee.findFirst({
    where: { id: employeeId, organizationId: ctx.orgId },
    include: { manager: true, position: { include: { reportsTo: true, responsibilities: { orderBy: { sortOrder: "asc" } } } } },
  });
  if (!emp) throw new NotFoundError();
  const own = ctx.user.employeeId === emp.id;
  if (!own && !can(ctx, "structure:view", emp.branchId) && !can(ctx, "hr:view", emp.branchId)) throw new ForbiddenError();
  if (!emp.position) throw new AppError("Esta persona no tiene puesto asignado. Asígnele un puesto en Recursos humanos.");
  const procs = await db.procedure.findMany({ where: { organizationId: ctx.orgId, status: "APPROVED", positionId: emp.position.id, OR: [{ branchId: null }, { branchId: emp.branchId }] }, select: { code: true, title: true }, orderBy: { code: "asc" } });
  const bmap = await branchNameMap(ctx.orgId);
  const branch = bmap.get(emp.branchId) ?? "";
  const r = emp.position.responsibilities;
  const data: ResponsibilitiesData = {
    person: { name: fullName(emp), position: emp.position.title, branch, boss: emp.manager ? fullName(emp.manager) : emp.position.reportsTo?.title ?? null },
    groups: FREQ_ORDER.filter((f) => r.some((x) => x.frequency === f)).map((f) => ({ frequency: label("Frequency", f), items: r.filter((x) => x.frequency === f).map((x) => ({ description: x.description, evidence: x.evidence })) })),
    procedures: procs.map((p) => `${p.code} · ${p.title}`),
  };
  const meta = await baseMeta(ctx, "Mis responsabilidades", emp.branchId, branch, {
    subtitle: `${fullName(emp)} — ${emp.position.title}`,
    receipt: receipt ? { title: "Recibí y conozco mis responsabilidades (colaborador)", name: fullName(emp), note: "Recibí la lista de responsabilidades de mi puesto y los procedimientos que debo seguir." } : undefined,
  });
  meta.fileName = `responsabilidades-${slug(fullName(emp))}.pdf`;
  return { kind: "responsibilities", data, meta };
}
