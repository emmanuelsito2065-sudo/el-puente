import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { DataTable, EmptyState } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { saveSwotAction, savePestelAction } from "@/app/actions/strategy";
import { branchOptions, branchNameMap, branchLabel, defaultBranchValue } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { analysisFields } from "./fields";

export async function AnalysisList({ kind }: { kind: "SWOT" | "PESTEL" }) {
  const ctx = await requirePage("strategy:view");
  const scope = { organizationId: ctx.orgId, archivedAt: null, ...branchScope(ctx, "strategy:view", { corporateVisible: true }) };
  const rows = kind === "SWOT"
    ? (await db.swotAnalysis.findMany({ where: scope, orderBy: { analysisDate: "desc" }, include: { _count: { select: { items: true } } } })).map((r) => ({ id: r.id, title: r.title, analysisDate: r.analysisDate, branchId: r.branchId, count: r._count.items }))
    : (await db.pestelAnalysis.findMany({ where: scope, orderBy: { analysisDate: "desc" }, include: { _count: { select: { factors: true } } } })).map((r) => ({ id: r.id, title: r.title, analysisDate: r.analysisDate, branchId: r.branchId, count: r._count.factors }));
  const [bopts, bmap] = await Promise.all([branchOptions(ctx, "strategy:create", { includeCorporate: true }), branchNameMap(ctx.orgId)]);
  const base = kind === "SWOT" ? "/estrategia/foda/" : "/estrategia/pestel/";
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <p className="text-sm text-muted">{kind === "SWOT" ? "Fortalezas, oportunidades, debilidades y amenazas, con responsables, evidencia y acciones." : "Factores políticos, económicos, sociales, tecnológicos, ecológicos y legales, con impacto, probabilidad y respuesta."}</p>
        {can(ctx, "strategy:create") && <FormDialog title={kind === "SWOT" ? "Nuevo análisis FODA" : "Nuevo análisis PESTEL"} triggerLabel="Nuevo análisis" action={kind === "SWOT" ? saveSwotAction : savePestelAction} fields={analysisFields(bopts)} redirectTo={base} redirectWithId defaultValues={{ analysisDate: new Date().toISOString().slice(0, 10), branchId: defaultBranchValue(ctx, "strategy:create") }} />}
      </div>
      <DataTable rows={rows} rowHref={(r) => `${base}${r.id}`} empty={<EmptyState title="Sin análisis" />} columns={[
        { key: "t", header: "Análisis", cell: (r) => r.title }, { key: "d", header: "Fecha", cell: (r) => formatDate(r.analysisDate) },
        { key: "b", header: "Ámbito", cell: (r) => branchLabel(bmap, r.branchId) }, { key: "c", header: "Elementos", align: "right", cell: (r) => r.count },
      ]} />
    </Card>
  );
}
