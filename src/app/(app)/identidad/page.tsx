import Link from "next/link";
import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, EmptyState, StatusBadge } from "@/components/shared/page";
import { FormDialog } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { StatusLegend } from "@/components/shared/status-legend";
import { saveIdentityAction } from "@/app/actions/identity";
import { branchOptions, branchNameMap, branchLabel, defaultBranchValue } from "@/server/services/lookups";
import { options, label } from "@/lib/labels";
import type { FieldDef } from "@/components/shared/entity-form";
import { formatDate } from "@/lib/dates";
import { truncate } from "@/lib/utils";
import { IDENTITY_TYPES } from "@/modules/identity/schemas";
import { IDENTITY_GUIDE } from "@/lib/identity-format";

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
  const canCreate = can(ctx, "identity:create");
  const typeFields = (t: string): FieldDef[] => {
    const g = IDENTITY_GUIDE[t]!;
    return [
      { name: "title", label: "Título", required: true, help: "Nombre con el que aparecerá en la pantalla y en el PDF." },
      { name: "branchId", label: "Aplica a", type: "select", options: bopts, required: true, help: "Toda la empresa (corporativo) o una sola sucursal. Una sucursal solo ve lo suyo y lo corporativo." },
      { name: "content", label: g.question, type: "textarea", rows: 12, required: true, full: true, help: `${g.help} El texto se acomoda solo en pantalla y en el PDF. El sistema no redacta por usted.`, placeholder: g.placeholder },
      { name: "changeNote", label: "Nota de la versión", full: true, placeholder: "Ej.: Primera versión aprobada en junta de dirección" },
    ];
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Identidad corporativa"
        description="Historia, propósito, misión, visión, valores, cultura, conducta e identidad visual de Dulcería y Abarrotes El Puente. Cada elemento se versiona y se publica tras su aprobación."
      />
      {canManage && (
        <div className="card">
          <ListFilters filters={[{ name: "estado", label: "Mostrar", type: "select", allLabel: "Mostrar: en preparación y oficiales", options: options("PublishStatus").map((o) => ({ ...o, label: `Solo: ${o.label.toLowerCase()}` })) }]} />
          <StatusLegend group="PublishStatus" />
        </div>
      )}
      {canCreate && (
        <details className="card group" open={items.length === 0}>
          <summary className="cursor-pointer list-none px-5 py-4">
            <p className="font-semibold">Redactar un elemento</p>
            <p className="text-sm text-muted">Elija qué quiere escribir. Cada tipo tiene su propia guía y su propio diseño en pantalla y en PDF.{missing.length ? ` Faltan por documentar: ${missing.length}.` : ""}</p>
          </summary>
          <div className="space-y-5 border-t border-border px-5 py-4">
            {GROUPS.map((g) => (
              <div key={g.title}>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{g.title}</p>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {g.types.map((t) => {
                    const guide = IDENTITY_GUIDE[t]!;
                    const done = items.filter((i) => i.type === t).length;
                    return (
                      <div key={t} data-identity-type={t} className="flex flex-col rounded-md border border-border p-3">
                        <p className="font-medium">{label("IdentityType", t)}</p>
                        <p className="mt-1 flex-1 text-xs text-muted">{guide.question}</p>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="text-xs text-muted">{done ? `${done} registrado(s)` : "Sin documentar"}</span>
                          <FormDialog wide title={`Redactar: ${label("IdentityType", t)}`} description={guide.question} triggerLabel="Redactar" triggerSize="sm" triggerVariant={done ? "secondary" : "primary"}
                            action={saveIdentityAction} redirectTo="/identidad/" redirectWithId hidden={{ type: t }}
                            defaultValues={{ title: guide.defaultTitle, branchId: defaultBranchValue(ctx, "identity:create") }} fields={typeFields(t)} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </details>
      )}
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
                    <p className="mt-0.5 text-sm text-muted">{truncate(i.content.replace(/\s+/g, " "), 220)}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        );
      })}
    </div>
  );
}
