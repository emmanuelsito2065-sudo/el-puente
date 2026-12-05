import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can, canRead } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, StatusBadge } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { HistoryPanel } from "@/components/shared/history";
import { StatusLegend } from "@/components/shared/status-legend";
import { saveIdentityAction, setIdentityStatusAction } from "@/app/actions/identity";
import { branchNameMap, branchLabel, userNameMap } from "@/server/services/lookups";
import { label } from "@/lib/labels";
import { formatDateTime } from "@/lib/dates";
import { PdfButton } from "@/components/shared/pdf-button";
import { IdentityView } from "@/components/identity/identity-view";
import { IDENTITY_GUIDE } from "@/lib/identity-format";

export default async function IdentityDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ v?: string }> }) {
  const ctx = await requirePage("identity:view");
  const { id } = await params;
  const sp = await searchParams;
  const item = await db.identityItem.findFirst({ where: { id, organizationId: ctx.orgId }, include: { versions: { orderBy: { version: "desc" } } } });
  if (!item || !canRead(ctx, "identity:view", item.branchId, true)) notFound();
  const canManage = can(ctx, "identity:edit", item.branchId) || can(ctx, "identity:approve", item.branchId);
  if (item.status !== "PUBLISHED" && !canManage) notFound();
  const [bmap, umap] = await Promise.all([branchNameMap(ctx.orgId), userNameMap(ctx.orgId)]);
  const shown = sp.v && canManage ? item.versions.find((v) => String(v.version) === sp.v) ?? item.versions[0]! : item.versions[0]!;
  const guide = IDENTITY_GUIDE[item.type];
  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: "/identidad", label: "Identidad corporativa" }}
        title={item.title}
        description={`${label("IdentityType", item.type)} · ${branchLabel(bmap, item.branchId)} · versión ${item.currentVersion}`}
        actions={
          <>
            <StatusBadge group="PublishStatus" value={item.status} />
            {item.status !== "ARCHIVED" && <PdfButton doc="identidad" id={item.id} title={label("IdentityType", item.type)} />}
            {can(ctx, "identity:edit", item.branchId) && item.status !== "ARCHIVED" && (
              <FormDialog wide title="Editar (crea una nueva versión)" description={guide?.question} triggerLabel="Editar" triggerIcon="edit" triggerVariant="secondary" action={saveIdentityAction}
                hidden={{ id: item.id, type: item.type, branchId: item.branchId ?? "CORPORATE" }}
                defaultValues={{ title: item.title, content: item.content }}
                fields={[
                  { name: "title", label: "Título", required: true, full: true },
                  { name: "content", label: "Contenido", type: "textarea", rows: 14, required: true, help: guide ? `${guide.help} Así se acomodará en pantalla y en el PDF.` : undefined, placeholder: guide?.placeholder },
                  { name: "changeNote", label: "¿Qué cambió en esta versión?", full: true, required: true, help: "Al guardar se crea una versión nueva que queda en preparación (borrador) hasta que se apruebe y publique." },
                ]} />
            )}
            {can(ctx, "identity:approve", item.branchId) && item.status === "DRAFT" && (
              <ConfirmAction action={setIdentityStatusAction} payload={{ id: item.id, status: "PUBLISHED" }} label="Aprobar y publicar" variant="primary" title="Publicar elemento" message={`Se publicará la versión ${item.currentVersion}. Quedará visible para todo el personal con acceso a identidad corporativa.`} />
            )}
            {can(ctx, "identity:archive", item.branchId) && item.status !== "ARCHIVED" && (
              <ConfirmAction action={setIdentityStatusAction} payload={{ id: item.id, status: "ARCHIVED" }} label="Archivar" title="Archivar elemento" message="Dejará de mostrarse al personal (ya no vigente). No se borra: todas sus versiones se conservan y se puede restaurar." reason />
            )}
            {can(ctx, "identity:restore", item.branchId) && item.status === "ARCHIVED" && (
              <ConfirmAction action={setIdentityStatusAction} payload={{ id: item.id, status: "DRAFT" }} label="Restaurar" title="Restaurar elemento" message="Volverá a quedar en preparación (borrador) para revisarlo y, si se aprueba, publicarlo de nuevo." />
            )}
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Section className="lg:col-span-2" title={shown.version === item.currentVersion ? "Contenido vigente" : `Versión ${shown.version} (anterior)`} description={`${shown.title} · ${formatDateTime(shown.createdAt)} · ${shown.createdById ? umap.get(shown.createdById) : ""}`}>
          <IdentityView type={item.type} content={shown.content} />
        </Section>
        <div className="space-y-6">
          {canManage && (
            <Section title="Versiones" flush>
              <ul className="divide-y divide-border">
                {item.versions.map((v) => (
                  <li key={v.id}><a href={`?v=${v.version}`} className={`block px-5 py-3 text-sm hover:bg-canvas ${shown.id === v.id ? "bg-brand-50" : ""}`}>
                    <span className="font-medium">v{v.version}</span> · <StatusBadge group="PublishStatus" value={v.status} />
                    <p className="text-xs text-muted">{formatDateTime(v.createdAt)} · {v.createdById ? umap.get(v.createdById) : ""}{v.changeNote ? ` · ${v.changeNote}` : ""}</p>
                  </a></li>
                ))}
              </ul>
            </Section>
          )}
          {canManage && <div className="card"><StatusLegend group="PublishStatus" /></div>}
          <Section title="Historial"><HistoryPanel entityType="IdentityItem" entityId={item.id} orgId={ctx.orgId} /></Section>
        </div>
      </div>
    </div>
  );
}
