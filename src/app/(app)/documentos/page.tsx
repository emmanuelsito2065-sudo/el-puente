import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { db } from "@/server/db";
import { Card } from "@/components/ui";
import { PageHeader, DataTable, EmptyState, StatusBadge, listParams, Pagination } from "@/components/shared/page";
import { ListFilters } from "@/components/shared/filters";
import { UploadDialog } from "@/components/shared/upload";
import { uploadDocumentAction } from "@/app/actions/documents";
import { canAccessDocument } from "@/server/services/documents";
import { branchOptions, branchNameMap, branchLabel, userNameMap, defaultBranchValue } from "@/server/services/lookups";
import { formatDate } from "@/lib/dates";
import { options } from "@/lib/labels";
import type { Prisma } from "@prisma/client";

export const metadata = { title: "Documentación" };

const MODULE_LABEL: Record<string, string> = { documents: "Biblioteca", hr: "Expedientes RR. HH.", recruitment: "Reclutamiento", finance: "Finanzas", maintenance: "Mantenimiento", quality: "Calidad", suppliers: "Proveedores", tasks: "Tareas", marketing: "Marketing", identity: "Identidad" };

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("documents:view");
  const p = listParams(await searchParams, { pageSize: 30 });
  const where: Prisma.DocumentWhereInput = {
    organizationId: ctx.orgId,
    archivedAt: p.get("archivados") === "1" ? { not: null } : null,
    ...(p.get("categoria") ? { categoryId: p.get("categoria") } : {}),
    ...(p.get("modulo") ? { ownerModule: p.get("modulo") } : {}),
    ...(p.get("visibilidad") ? { visibility: p.get("visibilidad") as "INTERNAL" } : {}),
    ...(p.q ? { OR: [{ title: { contains: p.q, mode: "insensitive" } }, { description: { contains: p.q, mode: "insensitive" } }] } : {}),
  };
  // Se filtra en servidor por permisos documento a documento (visibilidad, módulo dueño y sucursal)
  const candidates = await db.document.findMany({ where, orderBy: { updatedAt: "desc" }, take: 1000, include: { currentVersion: true, category: true } });
  const visible = candidates.filter((d) => canAccessDocument(ctx, d));
  const rows = visible.slice(p.skip, p.skip + p.pageSize);
  const [cats, bopts, bmap, umap] = await Promise.all([db.documentCategory.findMany({ where: { organizationId: ctx.orgId }, orderBy: { name: "asc" } }), branchOptions(ctx, "documents:create", { includeCorporate: true }), branchNameMap(ctx.orgId), userNameMap(ctx.orgId)]);
  const def = defaultBranchValue(ctx, "documents:create");
  return (
    <div className="space-y-6">
      <PageHeader title="Centro de documentación" description="Biblioteca central privada: documentos corporativos, legales, administrativos, de RR. HH., finanzas, operaciones, procedimientos, marketing, estrategia y sucursales. Solo se muestran los documentos que usted puede consultar."
        actions={can(ctx, "documents:create") ? <UploadDialog action={uploadDocumentAction} triggerVariant="primary" triggerSize="md" categories={cats.map((c) => ({ value: c.id, label: c.name }))} branches={def ? [...bopts.filter((b) => b.value === def), ...bopts.filter((b) => b.value !== def)] : bopts} defaultVisibility="INTERNAL" /> : null} />
      <Card>
        <ListFilters filters={[
          { name: "q", label: "Buscar por título o descripción", type: "search" }, { name: "categoria", label: "Categoría", type: "select", options: cats.map((c) => ({ value: c.id, label: c.name })) },
          { name: "modulo", label: "Origen", type: "select", options: Object.entries(MODULE_LABEL).map(([value, label]) => ({ value, label })) },
          { name: "visibilidad", label: "Confidencialidad", type: "select", options: options("DocumentVisibility") }, { name: "archivados", label: "Mostrar", type: "select", options: [{ value: "1", label: "Archivados" }] },
        ]} />
        <DataTable rows={rows} rowHref={(d) => `/documentos/${d.id}`} empty={<EmptyState title="Sin documentos" />} columns={[
          { key: "t", header: "Documento", cell: (d) => d.title }, { key: "c", header: "Categoría", cell: (d) => d.category?.name ?? "—" }, { key: "m", header: "Origen", cell: (d) => MODULE_LABEL[d.ownerModule] ?? d.ownerModule },
          { key: "b", header: "Ámbito", cell: (d) => branchLabel(bmap, d.branchId) }, { key: "v", header: "Versión", align: "right", cell: (d) => (d.currentVersion ? `v${d.currentVersion.version}` : "—") },
          { key: "u", header: "Actualizado", cell: (d) => `${formatDate(d.updatedAt)}${d.createdById ? ` · ${umap.get(d.createdById)}` : ""}` }, { key: "s", header: "Confidencialidad", cell: (d) => <StatusBadge group="DocumentVisibility" value={d.visibility} /> },
        ]} />
        <Pagination page={p.page} pageSize={p.pageSize} total={visible.length} query={p.query} />
      </Card>
    </div>
  );
}
