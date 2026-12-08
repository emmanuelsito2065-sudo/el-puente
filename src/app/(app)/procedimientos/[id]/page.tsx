import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can, canRead } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, DetailList, StatusBadge } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { LinkedDocuments } from "@/components/shared/linked-documents";
import { Badge } from "@/components/ui";
import { saveProcedureAction, createOverrideAction, setProcedureStatusAction, attachStepImageAction } from "@/app/actions/content";
import { FileButton } from "@/components/shared/file-button";
import { stepsToText } from "@/modules/content/service";
import { branchOptions, branchNameMap, branchLabel, userOptions, userNameMap, departmentOptions, positionOptions } from "@/server/services/lookups";
import { formatDateTime } from "@/lib/dates";
import { label } from "@/lib/labels";
import { procedureFields } from "../fields";

type Step = { order: number; instruction: string; responsible?: string; evidence?: string };

export default async function ProcedureDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ v?: string }> }) {
  const ctx = await requirePage("procedures:view");
  const { id } = await params;
  const sp = await searchParams;
  const p = await db.procedure.findFirst({ where: { id, organizationId: ctx.orgId }, include: { versions: { orderBy: { version: "desc" } }, base: true, overrides: true, department: true, position: true, tasks: { where: { archivedAt: null }, select: { id: true, title: true, status: true } } } });
  if (!p || !canRead(ctx, "procedures:view", p.branchId, true)) notFound();
  const canManage = can(ctx, "procedures:edit", p.branchId);
  if (p.status !== "APPROVED" && !canManage) notFound();
  const [bopts, bmap, uopts, umap, dopts, popts, overrideBranches] = await Promise.all([
    branchOptions(ctx, "procedures:create", { includeCorporate: true }), branchNameMap(ctx.orgId), userOptions(ctx), userNameMap(ctx.orgId), departmentOptions(ctx.orgId), positionOptions(ctx.orgId), branchOptions(ctx, "procedures:override"),
  ]);
  const fields = procedureFields({ branches: bopts, users: uopts, departments: dopts, positions: popts }, true);
  const shown = sp.v ? p.versions.find((v) => String(v.version) === sp.v) : null;
  const snap = (shown?.snapshot ?? null) as { title: string; objective: string; steps: Step[] } | null;
  const steps = (snap ? snap.steps : (p.steps as Step[])) ?? [];
  const lastVersion = p.versions[0];
  const stepPhotos = await db.documentLink.findMany({ where: { entityType: "Procedure", entityId: p.id, role: { startsWith: "STEP_" }, document: { archivedAt: null } }, include: { document: { select: { currentVersionId: true, title: true } } }, orderBy: { createdAt: "asc" } });
  const photosFor = (order: number) => stepPhotos.filter((l) => l.role === `STEP_${order}` && l.document.currentVersionId);
  const canPhoto = can(ctx, "procedures:edit", p.branchId) && p.status !== "ARCHIVED" && !shown;
  const availableOverride = overrideBranches.filter((b) => !p.overrides.some((o) => o.branchId === b.value));
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/procedimientos", label: "Procedimientos" }} title={`${p.code} · ${p.title}`} description={`${label("ProcedureKind", p.kind)} · ${branchLabel(bmap, p.branchId)} · v${p.currentVersion}`}
        actions={<>
          <StatusBadge group="ProcedureStatus" value={p.status} />
          {p.baseProcedureId && <Badge tone="warning">Excepción de sucursal</Badge>}
          {canManage && p.status !== "ARCHIVED" && <FormDialog wide title="Editar (crea nueva versión)" triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={saveProcedureAction} hidden={{ id: p.id, code: p.code, branchId: p.branchId ?? "CORPORATE" }} fields={fields}
            defaultValues={{ code: p.code, title: p.title, kind: p.kind, frequency: p.frequency, branchId: p.branchId ?? "CORPORATE", departmentId: p.departmentId ?? "", positionId: p.positionId ?? "", ownerUserId: p.ownerUserId ?? "", approverUserId: p.approverUserId ?? "", objective: p.objective, scope: p.scope ?? "", stepsText: stepsToText(p.steps), resources: p.resources ?? "", evidence: p.evidence ?? "", expectedResult: p.expectedResult ?? "", commonMistakes: p.commonMistakes ?? "" }} />}
          {canManage && p.status === "DRAFT" && <ConfirmAction action={setProcedureStatusAction} payload={{ id: p.id, status: "IN_REVIEW" }} label="Enviar a revisión" title="Enviar a revisión" message="Se notificará al aprobador." />}
          {can(ctx, "procedures:approve", p.branchId) && ["DRAFT", "IN_REVIEW"].includes(p.status) && lastVersion?.createdById !== ctx.user.id && <ConfirmAction action={setProcedureStatusAction} payload={{ id: p.id, status: "APPROVED" }} label="Aprobar" variant="primary" title={`Aprobar versión ${p.currentVersion}`} message={p.branchId === null ? "Al aprobar, las sucursales que heredan este procedimiento verán la nueva versión. Las excepciones autorizadas se conservan." : "La versión quedará vigente para la sucursal."} reason />}
          {p.branchId === null && p.status === "APPROVED" && availableOverride.length > 0 && <FormDialog title="Crear excepción de sucursal" description="La sucursal tendrá su propia versión y dejará de recibir los cambios corporativos de este procedimiento (se le notificarán)." triggerLabel="Excepción de sucursal" triggerIcon="none" triggerVariant="secondary" action={createOverrideAction} hidden={{ baseProcedureId: p.id }} columns={1} redirectTo="/procedimientos/" redirectWithId
            fields={[{ name: "branchId", label: "Sucursal", type: "select", options: availableOverride, required: true }, { name: "reason", label: "Justificación (autorización)", type: "textarea", required: true }]} />}
          {can(ctx, "procedures:archive", p.branchId) && p.status !== "ARCHIVED" && <ConfirmAction action={setProcedureStatusAction} payload={{ id: p.id, status: "ARCHIVED" }} label="Archivar" variant="ghost" title="Archivar procedimiento" message="Dejará de mostrarse; sus versiones se conservan." reason />}
          {can(ctx, "procedures:edit", p.branchId) && p.status === "ARCHIVED" && <ConfirmAction action={setProcedureStatusAction} payload={{ id: p.id, status: "DRAFT" }} label="Restaurar" title="Restaurar procedimiento" message="Volverá a borrador." />}
        </>} />
      {shown && <div className="rounded-md border border-warning/30 bg-warning-soft px-4 py-2 text-sm text-warning">Consultando la versión {shown.version} (histórica). <Link className="underline" href={`/procedimientos/${p.id}`}>Ver versión vigente</Link></div>}
      {p.base && <div className="rounded-md border border-border bg-white px-4 py-2 text-sm">Basado en el procedimiento corporativo <Link className="text-brand underline" href={`/procedimientos/${p.base.id}`}>{p.base.code} (v{p.base.currentVersion} vigente)</Link>. Motivo de la excepción: {p.overrideReason}</div>}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Objetivo y alcance"><DetailList items={[
            { label: "Objetivo", value: <span className="prose-content">{snap?.objective ?? p.objective}</span>, full: true }, { label: "Alcance", value: <span className="prose-content">{p.scope}</span>, full: true },
            { label: "Frecuencia", value: label("Frequency", p.frequency) }, { label: "Asignado a", value: [p.department?.name, p.position?.title].filter(Boolean).join(" · ") || "—" },
            { label: "Responsable", value: p.ownerUserId ? umap.get(p.ownerUserId) : null }, { label: "Aprobador", value: p.approverUserId ? umap.get(p.approverUserId) : null },
            { label: "Recursos", value: <span className="prose-content">{p.resources}</span>, full: true }, { label: "Evidencias", value: <span className="prose-content">{p.evidence}</span>, full: true },
          ]} /></Section>
          {(p.expectedResult || p.commonMistakes) && (
            <div className="grid gap-4 sm:grid-cols-2">
              {p.expectedResult && <div className="rounded-lg border border-positive/40 bg-positive-soft p-4"><p className="mb-1 text-sm font-semibold text-positive">✓ Así se ve bien hecho</p><p className="prose-content text-sm">{p.expectedResult}</p></div>}
              {p.commonMistakes && <div className="rounded-lg border border-negative/40 bg-negative-soft p-4"><p className="mb-1 text-sm font-semibold text-negative">✗ Errores comunes a evitar</p><p className="prose-content text-sm">{p.commonMistakes}</p></div>}
            </div>
          )}
          <Section title="Pasos" flush>
            <ol className="divide-y divide-border">
              {steps.map((s) => (
                <li key={s.order} className="flex gap-3 px-5 py-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand">{s.order}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">{s.instruction}</p>
                    {(s.responsible || s.evidence) && <p className="text-xs text-muted">{s.responsible ? `Responsable: ${s.responsible}` : ""}{s.evidence ? ` · Evidencia: ${s.evidence}` : ""}</p>}
                    {photosFor(s.order).length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {photosFor(s.order).map((ph) => (
                          <a key={ph.id} href={`/api/files/${ph.document.currentVersionId}?inline=1`} target="_blank" rel="noreferrer" title={ph.document.title}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={`/api/files/${ph.document.currentVersionId}?inline=1`} alt={`Foto del paso ${s.order}`} className="h-28 w-auto rounded-md border border-border object-cover" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                  {canPhoto && <FileButton action={attachStepImageAction} hidden={{ procedureId: p.id, order: String(s.order) }} label="Foto" accept=".png,.jpg,.jpeg,.webp" />}
                </li>
              ))}
            </ol>
          </Section>
          <LinkedDocuments ctx={ctx} entityType="Procedure" entityId={p.id} title="Formatos y anexos" />
        </div>
        <div className="space-y-6">
          {canManage && <Section title="Versiones" flush><ul className="divide-y divide-border">{p.versions.map((v) => (
            <li key={v.id}><a href={`?v=${v.version}`} className="block px-5 py-3 text-sm hover:bg-canvas"><span className="font-medium">v{v.version}</span> {v.approvedById && <Badge tone="positive">Aprobada</Badge>}<p className="text-xs text-muted">{formatDateTime(v.createdAt)} · {v.createdById ? umap.get(v.createdById) : ""}{v.approvedById ? ` · aprobó ${umap.get(v.approvedById)}` : ""}{v.changeNote ? ` · ${v.changeNote}` : ""}</p></a></li>
          ))}</ul></Section>}
          {p.overrides.length > 0 && <Section title="Excepciones de sucursal"><ul className="space-y-1 text-sm">{p.overrides.map((o) => <li key={o.id}><Link className="text-brand hover:underline" href={`/procedimientos/${o.id}`}>{branchLabel(bmap, o.branchId)}</Link> · {label("ProcedureStatus", o.status)}</li>)}</ul></Section>}
          {p.tasks.length > 0 && <Section title="Tareas relacionadas"><ul className="space-y-1 text-sm">{p.tasks.map((t) => <li key={t.id}><Link className="hover:text-brand" href={`/tareas/${t.id}`}>{t.title}</Link> · {label("TaskStatus", t.status)}</li>)}</ul></Section>}
          {canManage && <Section title="Historial"><HistoryPanel entityType="Procedure" entityId={p.id} orgId={ctx.orgId} /></Section>}
        </div>
      </div>
    </div>
  );
}
