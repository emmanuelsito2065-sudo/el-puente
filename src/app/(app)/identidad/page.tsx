import Link from "next/link";
import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, EmptyState, StatusBadge } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { saveIdentityAction } from "@/app/actions/identity";
import { branchOptions, branchNameMap, branchLabel, defaultBranchValue } from "@/server/services/lookups";
import { options, label } from "@/lib/labels";
import { formatDate } from "@/lib/dates";
import { truncate } from "@/lib/utils";
import { IDENTITY_TYPES } from "@/modules/identity/schemas";

export const metadata = { title: "Identidad corporativa" };

const GROUPS: { title: string; types: string[] }[] = [
  { title: "Fundamentos", types: ["HISTORY", "BACKGROUND", "PURPOSE", "MISSION", "VISION", "VALUES", "PHILOSOPHY"] },
  { title: "Cultura y conducta", types: ["CULTURE", "DNA", "MANIFESTO", "CODE_OF_CONDUCT", "GENERAL_POLICIES", "SERVICE_PRINCIPLES", "CORPORATE_OBJECTIVES"] },
  { title: "Identidad visual", types: ["VISUAL_IDENTITY", "LOGO", "COLORS", "TYPOGRAPHY", "BRAND_MANUAL"] },
];

export default async function IdentityPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("identity:view");
  const sp = await searchParams;
  const canManage = can(ctx, "identity:create") || can(ctx, "identity:approve");
  const status = sp.estado;
  const items = await db.identityItem.findMany({
    where: {
      organizationId: ctx.orgId, ...branchScope(ctx, "identity:view", { corporateVisible: true }),
      // Quien solo consulta ve únicamente lo publicado
      ...(canManage ? (status ? { status: status as "DRAFT" | "PUBLISHED" | "ARCHIVED" } : { status: { not: "ARCHIVED" as const } }) : { status: "PUBLISHED" as const }),
    },
    orderBy: { updatedAt: "desc" },
  });
  const [bopts, bmap] = await Promise.all([branchOptions(ctx, "identity:create", { includeCorporate: true }), branchNameMap(ctx.orgId)]);
  const missing = IDENTITY_TYPES.filter((t) => !items.some((i) => i.type === t));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Identidad corporativa"
        description="Historia, propósito, misión, visión, valores, cultura, conducta e identidad visual de Dulcería y Abarrotes El Puente. Cada elemento se versiona y se publica tras su aprobación."
        actions={can(ctx, "identity:create") ? (
          <FormDialog wide title="Nuevo elemento de identidad" triggerLabel="Nuevo elemento" action={saveIdentityAction} redirectTo="/identidad/" redirectWithId
            defaultValues={{ branchId: defaultBranchValue(ctx, "identity:create") }}
            fields={[
              { name: "type", label: "Tipo", type: "select", options: options("IdentityType"), required: true },
              { name: "branchId", label: "Aplica a", type: "select", options: bopts, required: true },
              { name: "title", label: "Título", required: true, full: true },
              { name: "content", label: "Contenido", type: "textarea", rows: 12, required: true, help: "Redacción definida por la dirección. El sistema no propone contenido." },
              { name: "changeNote", label: "Nota de la versión", full: true },
            ]} />
        ) : null}
      />
      {canManage && <div className="card"><ListFilters filters={[{ name: "estado", label: "Estado", type: "select", options: options("PublishStatus") }]} /></div>}
      {items.length === 0 && (
        <div className="card"><EmptyState title="La identidad corporativa aún no se ha documentado" description="La dirección puede registrar la historia, misión, visión, valores y demás elementos. Cada uno queda versionado y se publica tras su aprobación." /></div>
      )}
      {GROUPS.map((g) => {
        const list = items.filter((i) => g.types.includes(i.type));
        if (!list.length) return null;
        return (
          <Section key={g.title} title={g.title} flush>
            <ul className="divide-y divide-border">
              {list.map((i) => (
                <li key={i.id}>
                  <Link href={`/identidad/${i.id}`} className="block px-5 py-4 hover:bg-canvas/60">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium uppercase tracking-wide text-muted">{label("IdentityType", i.type)}</span>
                      <StatusBadge group="PublishStatus" value={i.status} />
                      <span className="text-xs text-muted">v{i.currentVersion} · {branchLabel(bmap, i.branchId)} · {formatDate(i.updatedAt)}</span>
                    </div>
                    <p className="mt-1 font-medium">{i.title}</p>
                    <p className="mt-0.5 text-sm text-muted">{truncate(i.content, 220)}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        );
      })}
      {canManage && missing.length > 0 && items.length > 0 && (
        <p className="text-xs text-muted">Elementos aún no documentados: {missing.map((t) => label("IdentityType", t)).join(", ")}.</p>
      )}
    </div>
  );
}
