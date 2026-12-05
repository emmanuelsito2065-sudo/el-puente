/** Datos (ya filtrados por permisos y sucursal) que alimentan cada documento PDF. Solo valores simples. */
import type { IdentityBlock } from "@/lib/identity-format";

export interface ReportMeta {
  title: string;
  subtitle?: string;
  orgName: string;
  /** "Toda la empresa", "Corporativo (toda la empresa)" o el nombre de la sucursal. */
  scopeLabel: string;
  /** Sucursal cuyo logo se usa (null = logo de la empresa). */
  logoBranchId: string | null;
  generatedAt: string;
  generatedBy: string;
  /** Marca de documento no oficial (en preparación). */
  draft?: boolean;
  fileName: string;
  orientation?: "portrait" | "landscape";
}

export interface SwotData {
  analysis: { title: string; date: string; description: string | null; scope: string };
  quadrants: Record<"STRENGTH" | "WEAKNESS" | "OPPORTUNITY" | "THREAT", { description: string; impact: number; owner: string | null; evidence: string | null; actions: string | null }[]>;
}

export interface PestelData {
  analysis: { title: string; date: string; description: string | null; scope: string };
  categories: { key: string; name: string; letter: string; help: string; factors: { description: string; impact: number; probability: number; score: number; level: string; response: string | null; owner: string | null }[] }[];
}

export interface ObjectiveRow {
  title: string; indicator: string; unit: string | null; baseline: string; target: string; current: string; progress: number;
  dueDate: string; overdue: boolean; owner: string | null; status: string; scope: string; parent: string | null;
}

export interface ObjectiveData {
  objective: ObjectiveRow & { description: string | null; startDate: string | null };
  smart: { letter: string; name: string; question: string; answer: string }[];
  progress: { date: string; value: string; by: string | null; note: string | null }[];
  links: { label: string; value: string }[];
}

export interface PlanRow {
  title: string; objective: string | null; owner: string | null; start: string; end: string; budget: string | null; status: string;
  scope: string; description: string | null; initiatives: string[]; risks: string[]; results: string | null;
}

export interface RiskRow {
  title: string; probability: number; impact: number; score: number; level: string; status: string; owner: string | null;
  objective: string | null; scope: string; description: string | null; mitigation: string[]; closed: boolean;
}

export interface OverviewData {
  stats: { label: string; value: string }[];
  objectives: ObjectiveRow[];
  plansByStatus: { status: string; count: number }[];
  topRisks: RiskRow[];
}

export interface IdentityData {
  items: { typeLabel: string; title: string; version: number; status: string; blocks: IdentityBlock[]; scope: string; date: string }[];
}

export interface StrategicPlanData {
  identity: IdentityData["items"];
  swots: SwotData[];
  pestels: PestelData[];
  overview: OverviewData;
  objectives: ObjectiveRow[];
  plans: PlanRow[];
  risks: RiskRow[];
}

export type Report =
  | { kind: "swot"; meta: ReportMeta; data: SwotData }
  | { kind: "pestel"; meta: ReportMeta; data: PestelData }
  | { kind: "objective"; meta: ReportMeta; data: ObjectiveData }
  | { kind: "objectives"; meta: ReportMeta; data: { rows: ObjectiveRow[] } }
  | { kind: "plans"; meta: ReportMeta; data: { rows: PlanRow[] } }
  | { kind: "risks"; meta: ReportMeta; data: { rows: RiskRow[] } }
  | { kind: "overview"; meta: ReportMeta; data: OverviewData }
  | { kind: "identity"; meta: ReportMeta; data: IdentityData }
  | { kind: "strategic-plan"; meta: ReportMeta; data: StrategicPlanData };
