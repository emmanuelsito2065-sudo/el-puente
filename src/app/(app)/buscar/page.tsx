import Link from "next/link";
import { requirePage } from "@/server/context";
import { can, branchScope } from "@/server/authz";
import { db } from "@/server/db";
import { PageHeader, Section, EmptyState } from "@/components/shared/page";
import { Input, Button } from "@/components/ui";
import { canAccessDocument } from "@/server/services/documents";
import { taskVisibility } from "@/modules/work/service";
import { fullName } from "@/lib/utils";
import type { Prisma } from "@prisma/client";

export const metadata = { title: "Búsqueda" };

/** Búsqueda global: solo devuelve resultados de módulos y ámbitos autorizados. */
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ctx = await requirePage("dashboard:view");
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  const groups: { title: string; items: { href: string; label: string; hint?: string }[] }[] = [];
  if (q.length >= 2) {
    const c = { contains: q, mode: "insensitive" as const };
    const tasks: Promise<void>[] = [];
    if (can(ctx, "hr:view")) tasks.push(db.employee.findMany({ where: { organizationId: ctx.orgId, ...branchScope(ctx, "hr:view"), OR: [{ firstName: c }, { lastName: c }, { employeeNumber: c }, { email: c }] }, take: 10 }).then((r) => { groups.push({ title: "Empleados", items: r.map((e) => ({ href: `/rh/empleados/${e.id}`, label: fullName(e), hint: e.employeeNumber })) }); }));
    if (can(ctx, "tasks:view")) tasks.push(db.task.findMany({ where: { AND: [taskVisibility(ctx, branchScope(ctx, "tasks:view", { corporateVisible: true }) as Prisma.TaskWhereInput), { organizationId: ctx.orgId, archivedAt: null, title: c }] }, take: 10 }).then((r) => { groups.push({ title: "Tareas", items: r.map((t) => ({ href: `/tareas/${t.id}`, label: t.title })) }); }));
    if (can(ctx, "suppliers:view")) tasks.push(db.supplier.findMany({ where: { organizationId: ctx.orgId, archivedAt: null, ...branchScope(ctx, "suppliers:view", { corporateVisible: true }), OR: [{ name: c }, { offerings: c }, { rfc: c }] }, take: 10 }).then((r) => { groups.push({ title: "Proveedores", items: r.map((s) => ({ href: `/proveedores/${s.id}`, label: s.name, hint: s.rfc ?? undefined })) }); }));
    if (can(ctx, "documents:view")) tasks.push(db.document.findMany({ where: { organizationId: ctx.orgId, archivedAt: null, OR: [{ title: c }, { description: c }] }, take: 50 }).then((r) => { groups.push({ title: "Documentos", items: r.filter((d) => canAccessDocument(ctx, d)).slice(0, 10).map((d) => ({ href: `/documentos/${d.id}`, label: d.title })) }); }));
    if (can(ctx, "procedures:view")) tasks.push(db.procedure.findMany({ where: { organizationId: ctx.orgId, ...branchScope(ctx, "procedures:view", { corporateVisible: true }), status: can(ctx, "procedures:edit") ? { not: "ARCHIVED" } : "APPROVED", OR: [{ title: c }, { code: c }] }, take: 10 }).then((r) => { groups.push({ title: "Procedimientos", items: r.map((p) => ({ href: `/procedimientos/${p.id}`, label: `${p.code} · ${p.title}` })) }); }));
    if (can(ctx, "recruitment:view")) tasks.push(db.jobVacancy.findMany({ where: { organizationId: ctx.orgId, ...branchScope(ctx, "recruitment:view"), title: c }, take: 10 }).then((r) => { groups.push({ title: "Vacantes", items: r.map((v) => ({ href: `/reclutamiento/vacantes/${v.id}`, label: v.title })) }); }));
    if (can(ctx, "maintenance:view")) tasks.push(db.asset.findMany({ where: { organizationId: ctx.orgId, ...branchScope(ctx, "maintenance:view"), OR: [{ name: c }, { code: c }, { serialNumber: c }] }, take: 10 }).then((r) => { groups.push({ title: "Activos", items: r.map((a) => ({ href: `/mantenimiento/activos/${a.id}`, label: `${a.code} · ${a.name}` })) }); }));
    if (can(ctx, "finance:view")) tasks.push(db.financialTransaction.findMany({ where: { organizationId: ctx.orgId, ...branchScope(ctx, "finance:view", { corporateVisible: can(ctx, "finance:view", null) }), OR: [{ concept: c }, { counterpartyName: c }, ...(/^\d+$/.test(q) ? [{ folio: Number(q) }] : [])] }, take: 10, orderBy: { date: "desc" } }).then((r) => { groups.push({ title: "Movimientos financieros", items: r.map((t) => ({ href: `/finanzas/movimientos/${t.id}`, label: `#${t.folio} · ${t.concept}` })) }); }));
    if (can(ctx, "meetings:view")) tasks.push(db.meeting.findMany({ where: { organizationId: ctx.orgId, ...branchScope(ctx, "meetings:view", { corporateVisible: true }), title: c }, take: 10 }).then((r) => { groups.push({ title: "Reuniones", items: r.map((m) => ({ href: `/reuniones/${m.id}`, label: m.title })) }); }));
    await Promise.all(tasks);
  }
  const found = groups.filter((g) => g.items.length);
  return (
    <div className="space-y-6">
      <PageHeader title="Búsqueda global" description="Busca en los módulos a los que tiene acceso." />
      <form className="flex max-w-xl gap-2" role="search"><Input name="q" defaultValue={q} placeholder="Escriba al menos 2 caracteres" aria-label="Buscar" autoFocus /><Button type="submit">Buscar</Button></form>
      {q.length >= 2 && found.length === 0 && <div className="card"><EmptyState title={`Sin resultados para «${q}»`} /></div>}
      <div className="grid gap-4 md:grid-cols-2">
        {found.sort((a, b) => a.title.localeCompare(b.title)).map((g) => (
          <Section key={g.title} title={g.title} flush>
            <ul className="divide-y divide-border">{g.items.map((i) => <li key={i.href}><Link href={i.href} className="flex justify-between gap-2 px-5 py-2.5 text-sm hover:bg-canvas"><span>{i.label}</span>{i.hint && <span className="text-xs text-muted">{i.hint}</span>}</Link></li>)}</ul>
          </Section>
        ))}
      </div>
    </div>
  );
}
