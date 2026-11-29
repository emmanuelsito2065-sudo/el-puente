import { requirePage } from "@/server/context";
import { db } from "@/server/db";
import { Section, EmptyState } from "@/components/shared/page";
import { OrgTree } from "@/components/shared/org-tree";
import { branchNameMap, userNameMap } from "@/server/services/lookups";
import { formatDateTime } from "@/lib/dates";
import type { OrgNode } from "@/modules/structure/service";
import { hasOrgScope } from "@/server/authz";

export const metadata = { title: "Versiones del organigrama" };

export default async function SnapshotsPage({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const ctx = await requirePage("structure:view");
  const sp = await searchParams;
  const where = { organizationId: ctx.orgId, ...(hasOrgScope(ctx) ? {} : { branchId: ctx.activeBranchId }) };
  const [snaps, bmap, umap] = await Promise.all([db.orgChartSnapshot.findMany({ where, orderBy: { createdAt: "desc" }, select: { id: true, label: true, branchId: true, createdAt: true, createdById: true } }), branchNameMap(ctx.orgId), userNameMap(ctx.orgId)]);
  const selected = sp.v ? await db.orgChartSnapshot.findFirst({ where: { ...where, id: sp.v } }) : null;
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Section title="Versiones guardadas" flush>
        {snaps.length === 0 ? <EmptyState title="Sin versiones" description="Guarde una versión desde la pestaña Organigrama para conservar la estructura vigente en una fecha." /> : (
          <ul className="divide-y divide-border">
            {snaps.map((s) => (
              <li key={s.id}><a href={`?v=${s.id}`} className={`block px-5 py-3 hover:bg-canvas ${sp.v === s.id ? "bg-brand-50" : ""}`}>
                <p className="text-sm font-medium">{s.label}</p>
                <p className="text-xs text-muted">{s.branchId ? bmap.get(s.branchId) : "Corporativo"} · {formatDateTime(s.createdAt)} · {s.createdById ? umap.get(s.createdById) : ""}</p>
              </a></li>
            ))}
          </ul>
        )}
      </Section>
      <div className="lg:col-span-2">
        <Section title={selected ? selected.label : "Seleccione una versión"}>
          {selected ? <OrgTree roots={selected.data as unknown as OrgNode[]} bmap={bmap} /> : <p className="text-sm text-muted">Elija una versión de la lista para consultarla.</p>}
        </Section>
      </div>
    </div>
  );
}
