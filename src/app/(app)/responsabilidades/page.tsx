import Link from "next/link";
import { requirePage } from "@/server/context";
import { branchScope, can } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, EmptyState } from "@/components/shared/page";
import { ListFilters } from "@/components/shared/filters";
import { Badge } from "@/components/ui";
import { departmentOptions } from "@/server/services/lookups";
import { label } from "@/lib/labels";

export const metadata = { title: "Responsabilidades" };

const ORDER = ["DAILY", "WEEKLY", "BIWEEKLY", "MONTHLY", "QUARTERLY", "YEARLY", "OCCASIONAL"];

/** Vista consolidada: qué hace cada puesto (responsabilidades por frecuencia) y cómo (procedimientos asignados). */
export default async function ResponsibilitiesPage({ searchParams }: { searchParams: Promise<{ departamento?: string; frecuencia?: string }> }) {
  const ctx = await requirePage(["structure:view", "procedures:view"]);
  const sp = await searchParams;
  const positions = await db.position.findMany({
    where: { organizationId: ctx.orgId, archivedAt: null, ...branchScope(ctx, can(ctx, "structure:view") ? "structure:view" : "procedures:view", { corporateVisible: true }), ...(sp.departamento ? { departmentId: sp.departamento } : {}) },
    orderBy: [{ department: { name: "asc" } }, { title: "asc" }],
    include: { department: true, responsibilities: { where: sp.frecuencia ? { frequency: sp.frecuencia as "DAILY" } : {}, orderBy: { sortOrder: "asc" } } },
  });
  const procedures = await db.procedure.findMany({ where: { organizationId: ctx.orgId, status: "APPROVED", positionId: { in: positions.map((p) => p.id) } }, select: { id: true, code: true, title: true, positionId: true } });
  const dopts = await departmentOptions(ctx.orgId);
  return (
    <div className="space-y-6">
      <PageHeader title="Responsabilidades por puesto" description="Qué debe hacer cada puesto (actividades diarias, semanales y mensuales con su evidencia) y cómo realizarlo (procedimientos aprobados). Se edita desde Organización › Puestos y desde Procedimientos." />
      <div className="card"><ListFilters filters={[{ name: "departamento", label: "Departamento", type: "select", options: dopts }, { name: "frecuencia", label: "Frecuencia", type: "select", options: ORDER.map((f) => ({ value: f, label: label("Frequency", f) })) }]} /></div>
      {positions.length === 0 ? <div className="card"><EmptyState title="No hay puestos registrados" description="Registre puestos y sus responsabilidades en Organización." /></div> : positions.map((p) => {
        const procs = procedures.filter((x) => x.positionId === p.id);
        return (
          <Section key={p.id} title={p.title} description={p.department?.name ?? "Sin departamento"} actions={<Link className="text-sm text-brand hover:underline" href={`/organizacion/puestos/${p.id}`}>Editar en el puesto →</Link>}>
            {p.responsibilities.length === 0 ? <p className="text-sm text-muted">Sin responsabilidades documentadas.</p> : (
              <div className="grid gap-4 md:grid-cols-2">
                {ORDER.filter((f) => p.responsibilities.some((r) => r.frequency === f)).map((f) => (
                  <div key={f}>
                    <p className="mb-1 text-xs font-semibold uppercase text-muted">{label("Frequency", f)}</p>
                    <ul className="list-disc space-y-1 pl-5 text-sm">{p.responsibilities.filter((r) => r.frequency === f).map((r) => <li key={r.id}>{r.description}{r.evidence && <span className="text-xs text-muted"> · Evidencia: {r.evidence}</span>}</li>)}</ul>
                  </div>
                ))}
              </div>
            )}
            {procs.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{procs.map((x) => <Link key={x.id} href={`/procedimientos/${x.id}`}><Badge tone="info">{x.code} · {x.title}</Badge></Link>)}</div>}
          </Section>
        );
      })}
    </div>
  );
}
