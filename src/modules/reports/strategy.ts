/**
 * Datos de los PDF de Estrategia e Identidad corporativa.
 * Cada consulta aplica las mismas reglas que las pantallas:
 *   - registros individuales: canRead(permiso, sucursal del registro, corporativo visible);
 *   - listas: branchScope (sucursal activa + corporativo; consolidado solo con ámbito organizacional).
 * Nunca se mezcla información de una sucursal ajena.
 */
import "server-only";
import { db } from "@/server/db";
import { type AuthContext, branchScope, can, canRead } from "@/server/authz";
import { NotFoundError, ForbiddenError } from "@/server/errors";
import { branchNameMap, userNameMap } from "@/server/services/lookups";
import { getSetting } from "@/server/services/settings";
import { objectiveProgress } from "@/modules/strategy/service";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatMXN } from "@/lib/money";
import { label } from "@/lib/labels";
import { STRATEGY_HELP, riskLevel, smartRows, toPoints } from "@/lib/strategy-guide";
import { formatIdentity } from "@/lib/identity-format";
import type {
  IdentityData, ObjectiveData, ObjectiveRow, OverviewData, PestelData, PlanRow, Report, ReportMeta, RiskRow, StrategicPlanData, SwotData,
} from "./types";

type Maps = { bmap: Map<string, string>; umap: Map<string, string> };

const QUADS = ["STRENGTH", "WEAKNESS", "OPPORTUNITY", "THREAT"] as const;
const PESTEL = ["POLITICAL", "ECONOMIC", "SOCIAL", "TECHNOLOGICAL", "ECOLOGICAL", "LEGAL"] as const;

export function slug(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 60) || "documento";
}

export function recordScope(bmap: Map<string, string>, branchId: string | null) {
  return branchId ? bmap.get(branchId) ?? "Sucursal" : "Corporativo (toda la empresa)";
}

/** 125000.50 → "125,000.5" (sin perder precisión; texto, no número flotante). */
export function groupNum(v: string): string {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(v.trim());
  if (!m) return v;
  const dec = (m[3] ?? "").replace(/0+$/, "");
  return `${m[1]}${m[2]!.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${dec ? `.${dec}` : ""}`;
}

export async function baseMeta(ctx: AuthContext, title: string, logoBranchId: string | null, scopeLabel: string, extra: Partial<ReportMeta> = {}): Promise<ReportMeta> {
  const [org, tz] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: ctx.orgId }, select: { name: true } }),
    getSetting(ctx.orgId, "general.timezone", logoBranchId),
  ]);
  const date = new Date();
  return {
    title, orgName: org.name, scopeLabel, logoBranchId,
    generatedAt: formatDateTime(date, tz), generatedBy: ctx.user.name,
    fileName: `${slug(title)}-${slug(scopeLabel)}-${date.toISOString().slice(0, 10)}.pdf`,
    ...extra,
  };
}

/** Ámbito de las listas: la sucursal activa (con lo corporativo) o toda la empresa. */
async function listScope(ctx: AuthContext, bmap: Map<string, string>) {
  if (ctx.activeBranchId) {
    if (!can(ctx, "strategy:view", ctx.activeBranchId)) throw new ForbiddenError();
    return { label: bmap.get(ctx.activeBranchId) ?? "Sucursal", logoBranchId: ctx.activeBranchId };
  }
  return { label: "Toda la empresa", logoBranchId: null };
}

async function maps(orgId: string): Promise<Maps> {
  const [bmap, umap] = await Promise.all([branchNameMap(orgId), userNameMap(orgId)]);
  return { bmap, umap };
}

// ------------------------------------------------------------------ FODA

function swotData(a: { title: string; analysisDate: Date; description: string | null; branchId: string | null; items: { quadrant: string; description: string; impact: number; ownerUserId: string | null; evidence: string | null; actions: string | null }[] }, m: Maps): SwotData {
  const quadrants = Object.fromEntries(QUADS.map((q) => [q, a.items
    .filter((i) => i.quadrant === q)
    .sort((x, y) => y.impact - x.impact)
    .map((i) => ({ description: i.description, impact: i.impact, owner: i.ownerUserId ? m.umap.get(i.ownerUserId) ?? null : null, evidence: i.evidence, actions: i.actions }))])) as SwotData["quadrants"];
  return { analysis: { title: a.title, date: formatDate(a.analysisDate), description: a.description, scope: recordScope(m.bmap, a.branchId) }, quadrants };
}

export async function swotReport(ctx: AuthContext, id: string): Promise<Report> {
  const a = await db.swotAnalysis.findFirst({ where: { id, organizationId: ctx.orgId, archivedAt: null }, include: { items: true } });
  if (!a || !canRead(ctx, "strategy:view", a.branchId, true)) throw new NotFoundError();
  const m = await maps(ctx.orgId);
  const data = swotData(a, m);
  return { kind: "swot", data, meta: await baseMeta(ctx, "Análisis FODA", a.branchId, data.analysis.scope, { subtitle: a.title }) };
}

// ------------------------------------------------------------------ PESTEL

function pestelData(a: { title: string; analysisDate: Date; description: string | null; branchId: string | null; factors: { category: string; description: string; impact: number; probability: number; response: string | null; ownerUserId: string | null }[] }, m: Maps): PestelData {
  return {
    analysis: { title: a.title, date: formatDate(a.analysisDate), description: a.description, scope: recordScope(m.bmap, a.branchId) },
    categories: PESTEL.map((c) => ({
      key: c, name: label("PestelCategory", c), letter: STRATEGY_HELP.pestel[c].short, help: STRATEGY_HELP.pestel[c].help,
      factors: a.factors.filter((f) => f.category === c).map((f) => {
        const score = f.impact * f.probability;
        return { description: f.description, impact: f.impact, probability: f.probability, score, level: riskLevel(score).label, response: f.response, owner: f.ownerUserId ? m.umap.get(f.ownerUserId) ?? null : null };
      }).sort((x, y) => y.score - x.score),
    })),
  };
}

export async function pestelReport(ctx: AuthContext, id: string): Promise<Report> {
  const a = await db.pestelAnalysis.findFirst({ where: { id, organizationId: ctx.orgId, archivedAt: null }, include: { factors: true } });
  if (!a || !canRead(ctx, "strategy:view", a.branchId, true)) throw new NotFoundError();
  const m = await maps(ctx.orgId);
  const data = pestelData(a, m);
  return { kind: "pestel", data, meta: await baseMeta(ctx, "Análisis PESTEL", a.branchId, data.analysis.scope, { subtitle: a.title, orientation: "landscape" }) };
}

// ------------------------------------------------------------------ Objetivos

type ObjRecord = {
  title: string; indicator: string; unit: string | null; baselineValue: { toString(): string }; targetValue: { toString(): string }; currentValue: { toString(): string };
  dueDate: Date; ownerUserId: string | null; status: string; branchId: string | null; parent?: { title: string } | null;
};

function objectiveRow(o: ObjRecord, m: Maps): ObjectiveRow {
  return {
    title: o.title, indicator: o.indicator, unit: o.unit, baseline: groupNum(o.baselineValue.toString()), target: groupNum(o.targetValue.toString()), current: groupNum(o.currentValue.toString()),
    progress: objectiveProgress(o.baselineValue, o.targetValue, o.currentValue), dueDate: formatDate(o.dueDate),
    overdue: o.dueDate < new Date() && o.status !== "ACHIEVED" && o.status !== "CANCELLED",
    owner: o.ownerUserId ? m.umap.get(o.ownerUserId) ?? null : null, status: label("ObjectiveStatus", o.status), scope: recordScope(m.bmap, o.branchId), parent: o.parent?.title ?? null,
  };
}

export async function objectiveReport(ctx: AuthContext, id: string): Promise<Report> {
  const o = await db.strategicObjective.findFirst({
    where: { id, organizationId: ctx.orgId },
    include: { parent: true, children: true, progress: { orderBy: { recordedAt: "desc" } }, actionPlans: true, risks: true },
  });
  if (!o || !canRead(ctx, "strategy:view", o.branchId, true)) throw new NotFoundError();
  const m = await maps(ctx.orgId);
  const row = objectiveRow(o, m);
  const data: ObjectiveData = {
    objective: { ...row, description: o.description, startDate: o.startDate ? formatDate(o.startDate) : null },
    smart: smartRows({
      title: o.title, indicator: o.indicator, unit: o.unit, baselineValue: row.baseline, targetValue: row.target, currentValue: row.current,
      description: o.description, startDate: o.startDate ? formatDate(o.startDate) : null, dueDate: row.dueDate, ownerName: row.owner,
    }),
    progress: o.progress.map((p) => ({ date: formatDate(p.recordedAt), value: groupNum(p.value.toString()), by: p.userId ? m.umap.get(p.userId) ?? null : null, note: p.note })),
    links: [
      { label: "Contribuye a", value: o.parent?.title ?? "Objetivo estratégico (nivel superior)" },
      { label: "Objetivos derivados", value: o.children.map((c) => c.title).join("; ") || "Ninguno" },
      { label: "Planes de acción", value: o.actionPlans.map((p) => p.title).join("; ") || "Ninguno" },
      { label: "Riesgos", value: o.risks.map((r) => `${r.title} (${label("RiskStatus", r.status)})`).join("; ") || "Ninguno" },
    ],
  };
  return { kind: "objective", data, meta: await baseMeta(ctx, "Objetivo SMART", o.branchId, row.scope, { subtitle: o.title }) };
}

async function objectiveRows(ctx: AuthContext) {
  const list = await db.strategicObjective.findMany({
    where: { organizationId: ctx.orgId, archivedAt: null, ...branchScope(ctx, "strategy:view", { corporateVisible: true }) },
    include: { parent: { select: { title: true } } }, orderBy: { dueDate: "asc" },
  });
  return list;
}

export async function objectivesReport(ctx: AuthContext): Promise<Report> {
  const m = await maps(ctx.orgId);
  const s = await listScope(ctx, m.bmap);
  const rows = (await objectiveRows(ctx)).map((o) => objectiveRow(o, m));
  return { kind: "objectives", data: { rows }, meta: await baseMeta(ctx, "Objetivos SMART", s.logoBranchId, s.label, { orientation: "landscape" }) };
}

// ------------------------------------------------------------------ Planes

async function planRows(ctx: AuthContext, m: Maps): Promise<PlanRow[]> {
  const list = await db.actionPlan.findMany({
    where: { organizationId: ctx.orgId, ...branchScope(ctx, "strategy:view", { corporateVisible: true }) },
    include: { objective: { select: { title: true } } }, orderBy: [{ startDate: "asc" }, { createdAt: "asc" }],
  });
  return list.map((p) => ({
    title: p.title, objective: p.objective?.title ?? null, owner: p.ownerUserId ? m.umap.get(p.ownerUserId) ?? null : null,
    start: formatDate(p.startDate), end: formatDate(p.dueDate), budget: p.budget ? formatMXN(p.budget) : null, status: label("WorkStatus", p.status),
    scope: recordScope(m.bmap, p.branchId), description: p.description, initiatives: toPoints(p.initiatives), risks: toPoints(p.risks), results: p.results,
  }));
}

export async function plansReport(ctx: AuthContext): Promise<Report> {
  const m = await maps(ctx.orgId);
  const s = await listScope(ctx, m.bmap);
  return { kind: "plans", data: { rows: await planRows(ctx, m) }, meta: await baseMeta(ctx, "Planes de acción", s.logoBranchId, s.label, { orientation: "landscape" }) };
}

// ------------------------------------------------------------------ Riesgos

async function riskRows(ctx: AuthContext, m: Maps): Promise<RiskRow[]> {
  const list = await db.risk.findMany({
    where: { organizationId: ctx.orgId, ...branchScope(ctx, "strategy:view", { corporateVisible: true }) },
    include: { objective: { select: { title: true } } }, orderBy: { createdAt: "asc" },
  });
  return list.map((r) => {
    const score = r.probability * r.impact;
    return {
      title: r.title, probability: r.probability, impact: r.impact, score, level: riskLevel(score).label, status: label("RiskStatus", r.status),
      owner: r.ownerUserId ? m.umap.get(r.ownerUserId) ?? null : null, objective: r.objective?.title ?? null, scope: recordScope(m.bmap, r.branchId),
      description: r.description, mitigation: toPoints(r.mitigation), closed: r.status === "CLOSED",
    };
  }).sort((a, b) => b.score - a.score);
}

export async function risksReport(ctx: AuthContext): Promise<Report> {
  const m = await maps(ctx.orgId);
  const s = await listScope(ctx, m.bmap);
  return { kind: "risks", data: { rows: await riskRows(ctx, m) }, meta: await baseMeta(ctx, "Matriz de riesgos", s.logoBranchId, s.label) };
}

// ------------------------------------------------------------------ Avance estratégico

async function overviewData(ctx: AuthContext, m: Maps): Promise<OverviewData> {
  const scope = branchScope(ctx, "strategy:view", { corporateVisible: true });
  const [objs, plans, risks] = await Promise.all([
    objectiveRows(ctx),
    db.actionPlan.groupBy({ by: ["status"], where: { organizationId: ctx.orgId, ...scope }, _count: true }),
    riskRows(ctx, m),
  ]);
  const active = objs.filter((o) => o.status !== "CANCELLED");
  const rows = active.map((o) => objectiveRow(o, m));
  const avg = rows.length ? rows.reduce((t, r) => t + r.progress, 0) / rows.length : null;
  const atRisk = active.filter((o) => ["AT_RISK", "OFF_TRACK"].includes(o.status) || (o.dueDate < new Date() && o.status !== "ACHIEVED")).length;
  const openRisks = risks.filter((r) => !r.closed);
  return {
    stats: [
      { label: "Objetivos activos", value: String(rows.length) },
      { label: "Avance promedio", value: avg === null ? "—" : `${avg.toFixed(0)}%` },
      { label: "Objetivos logrados", value: String(active.filter((o) => o.status === "ACHIEVED").length) },
      { label: "En riesgo o vencidos", value: String(atRisk) },
      { label: "Riesgos altos abiertos", value: String(openRisks.filter((r) => r.score >= 15).length) },
      { label: "Planes en ejecución", value: String(plans.find((p) => p.status === "ACTIVE")?._count ?? 0) },
    ],
    objectives: rows,
    plansByStatus: (["PLANNED", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"] as const).map((st) => ({ status: label("WorkStatus", st), count: plans.find((p) => p.status === st)?._count ?? 0 })),
    topRisks: openRisks.slice(0, 5),
  };
}

export async function overviewReport(ctx: AuthContext): Promise<Report> {
  const m = await maps(ctx.orgId);
  const s = await listScope(ctx, m.bmap);
  return { kind: "overview", data: await overviewData(ctx, m), meta: await baseMeta(ctx, "Avance estratégico", s.logoBranchId, s.label) };
}

// ------------------------------------------------------------------ Identidad corporativa

export async function identityReport(ctx: AuthContext, id: string): Promise<Report> {
  const item = await db.identityItem.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!item || !canRead(ctx, "identity:view", item.branchId, true)) throw new NotFoundError();
  const canManage = can(ctx, "identity:edit", item.branchId) || can(ctx, "identity:approve", item.branchId);
  if (item.status !== "PUBLISHED" && !canManage) throw new NotFoundError();
  const bmap = await branchNameMap(ctx.orgId);
  const scope = recordScope(bmap, item.branchId);
  const data: IdentityData = {
    items: [{ typeLabel: label("IdentityType", item.type), title: item.title, version: item.currentVersion, status: label("PublishStatus", item.status), blocks: formatIdentity(item.type, item.content), scope, date: formatDate(item.publishedAt ?? item.updatedAt) }],
  };
  return { kind: "identity", data, meta: await baseMeta(ctx, label("IdentityType", item.type), item.branchId, scope, { subtitle: item.title, draft: item.status !== "PUBLISHED" }) };
}

const IDENTITY_ORDER = [
  "HISTORY", "BACKGROUND", "PURPOSE", "MISSION", "VISION", "VALUES", "PHILOSOPHY", "CULTURE", "DNA", "MANIFESTO", "CODE_OF_CONDUCT",
  "GENERAL_POLICIES", "SERVICE_PRINCIPLES", "CORPORATE_OBJECTIVES", "VISUAL_IDENTITY", "LOGO", "COLORS", "TYPOGRAPHY", "BRAND_MANUAL",
];

/** Elementos de identidad OFICIALES (publicados) del ámbito actual, en orden lógico. */
async function publishedIdentity(ctx: AuthContext, bmap: Map<string, string>): Promise<IdentityData["items"]> {
  if (!can(ctx, "identity:view")) return [];
  const items = await db.identityItem.findMany({
    where: { organizationId: ctx.orgId, status: "PUBLISHED", ...branchScope(ctx, "identity:view", { corporateVisible: true }) },
  });
  return items
    .sort((a, b) => IDENTITY_ORDER.indexOf(a.type) - IDENTITY_ORDER.indexOf(b.type) || a.title.localeCompare(b.title))
    .map((i) => ({ typeLabel: label("IdentityType", i.type), title: i.title, version: i.currentVersion, status: label("PublishStatus", i.status), blocks: formatIdentity(i.type, i.content), scope: recordScope(bmap, i.branchId), date: formatDate(i.publishedAt ?? i.updatedAt) }));
}

// ------------------------------------------------------------------ Plan estratégico completo

export async function strategicPlanReport(ctx: AuthContext): Promise<Report> {
  const m = await maps(ctx.orgId);
  const s = await listScope(ctx, m.bmap);
  const scope = { organizationId: ctx.orgId, archivedAt: null, ...branchScope(ctx, "strategy:view", { corporateVisible: true }) };
  const [identity, swots, pestels, overview, objectives, plans, risks] = await Promise.all([
    publishedIdentity(ctx, m.bmap),
    db.swotAnalysis.findMany({ where: scope, include: { items: true }, orderBy: { analysisDate: "desc" } }),
    db.pestelAnalysis.findMany({ where: scope, include: { factors: true }, orderBy: { analysisDate: "desc" } }),
    overviewData(ctx, m),
    objectiveRows(ctx),
    planRows(ctx, m),
    riskRows(ctx, m),
  ]);
  const data: StrategicPlanData = {
    identity, swots: swots.map((a) => swotData(a, m)), pestels: pestels.map((a) => pestelData(a, m)), overview,
    objectives: objectives.map((o) => objectiveRow(o, m)), plans, risks,
  };
  return { kind: "strategic-plan", data, meta: await baseMeta(ctx, "Plan estratégico", s.logoBranchId, s.label) };
}
