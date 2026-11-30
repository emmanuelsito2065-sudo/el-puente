import { notFound } from "next/navigation";
import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, DetailList, StatusBadge, DataTable } from "@/components/shared/page";
import { ConfirmAction } from "@/components/shared/dialogs";
import { UploadDialog } from "@/components/shared/upload";
import { HistoryPanel } from "@/components/shared/history";
import { newVersionAction, archiveDocumentAction } from "@/app/actions/documents";
import { canAccessDocument, readPermissionFor } from "@/server/services/documents";
import { branchNameMap, branchLabel, userNameMap } from "@/server/services/lookups";
import { formatDateTime } from "@/lib/dates";
import { buttonVariants } from "@/components/ui";

export default async function DocumentDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePage("documents:view");
  const { id } = await params;
  const d = await db.document.findFirst({ where: { id, organizationId: ctx.orgId }, include: { versions: { orderBy: { version: "desc" } }, category: true, links: true, currentVersion: true } });
  if (!d || !canAccessDocument(ctx, d)) notFound();
  const [bmap, umap] = await Promise.all([branchNameMap(ctx.orgId), userNameMap(ctx.orgId)]);
  const canEdit = can(ctx, d.ownerModule === "documents" ? "documents:edit" : readPermissionFor(d.ownerModule), d.branchId) && !d.archivedAt;
  const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`);
  return (
    <div className="space-y-6">
      <PageHeader back={{ href: "/documentos", label: "Documentación" }} title={d.title} description={`${d.category?.name ?? "Sin categoría"} · ${branchLabel(bmap, d.branchId)}`}
        actions={<>
          <StatusBadge group="DocumentVisibility" value={d.visibility} />
          {d.currentVersion && <a className={buttonVariants({ variant: "primary" })} href={`/api/files/${d.currentVersion.id}`}>Descargar</a>}
          {d.currentVersion && (d.currentVersion.mimeType.startsWith("image/") || d.currentVersion.mimeType === "application/pdf") && <a className={buttonVariants({ variant: "secondary" })} href={`/api/files/${d.currentVersion.id}?inline=1`} target="_blank" rel="noopener noreferrer">Ver</a>}
          {canEdit && <UploadDialog action={newVersionAction} hidden={{ documentId: d.id }} title="Cargar nueva versión" triggerLabel="Nueva versión" versionMode showVisibility={false} />}
          {can(ctx, d.archivedAt ? "documents:restore" : "documents:archive", d.branchId) && <ConfirmAction action={archiveDocumentAction} payload={{ id: d.id, archived: !d.archivedAt }} label={d.archivedAt ? "Restaurar" : "Archivar"} title={d.archivedAt ? "Restaurar documento" : "Archivar documento"} message="Las versiones se conservan." />}
        </>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Información"><DetailList items={[
            { label: "Descripción", value: d.description, full: true }, { label: "Creado", value: `${formatDateTime(d.createdAt)}${d.createdById ? ` · ${umap.get(d.createdById)}` : ""}` },
            { label: "Vinculado a", value: d.links.map((l) => `${l.entityType}${l.role ? ` (${l.role})` : ""}`).join(", ") || "—" },
            { label: "Archivado", value: d.archivedAt ? formatDateTime(d.archivedAt) : "No" },
          ]} /></Section>
          <Section title="Versiones" flush>
            <DataTable rows={d.versions} empty={null} columns={[
              { key: "v", header: "Versión", cell: (v) => `v${v.version}` }, { key: "f", header: "Archivo", cell: (v) => <a className="text-brand hover:underline" href={`/api/files/${v.id}`}>{v.fileName}</a> },
              { key: "s", header: "Tamaño", align: "right", cell: (v) => size(v.sizeBytes) }, { key: "t", header: "Tipo", cell: (v) => <span className="text-xs">{v.mimeType}</span> },
              { key: "u", header: "Cargó", cell: (v) => `${v.uploadedById ? umap.get(v.uploadedById) : "Formulario público"} · ${formatDateTime(v.createdAt)}` },
              { key: "n", header: "Nota", cell: (v) => <span className="text-xs text-muted">{v.changeNote}</span> },
              { key: "h", header: "SHA-256", cell: (v) => <code className="text-[10px] text-muted">{v.sha256.slice(0, 12)}…</code> },
            ]} />
          </Section>
        </div>
        <Section title="Historial (incluye descargas)"><HistoryPanel entityType="Document" entityId={d.id} orgId={ctx.orgId} /></Section>
      </div>
    </div>
  );
}
