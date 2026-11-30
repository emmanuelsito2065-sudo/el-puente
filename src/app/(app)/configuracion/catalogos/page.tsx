import Link from "next/link";
import { requirePage } from "@/server/context";
import { db } from "@/server/db";
import { Section } from "@/components/shared/page";

export const metadata = { title: "Catálogos" };

export default async function CatalogsPage() {
  const ctx = await requirePage("settings:view");
  const [docCats, calCats, finCats, taxes, depts, positions] = await Promise.all([
    db.documentCategory.findMany({ where: { organizationId: ctx.orgId }, orderBy: { name: "asc" } }),
    db.calendarCategory.count({ where: { organizationId: ctx.orgId } }), db.financialCategory.count({ where: { organizationId: ctx.orgId } }),
    db.taxConfiguration.count({ where: { organizationId: ctx.orgId } }), db.department.count({ where: { organizationId: ctx.orgId, archivedAt: null } }), db.position.count({ where: { organizationId: ctx.orgId, archivedAt: null } }),
  ]);
  const links = [
    { href: "/finanzas/catalogos", title: "Categorías financieras, cuentas y configuraciones de IVA", detail: `${finCats} categorías · ${taxes} configuraciones fiscales` },
    { href: "/organizacion/departamentos", title: "Departamentos", detail: `${depts} activos` }, { href: "/organizacion/puestos", title: "Puestos", detail: `${positions} activos` },
    { href: "/calendario", title: "Categorías y colores del calendario", detail: `${calCats} categorías` },
    { href: "/reclutamiento/cuestionarios", title: "Cuestionarios de evaluación", detail: "Preguntas, opciones y ponderaciones" },
    { href: "/desempeno/plantillas", title: "Plantillas de evaluación de desempeño", detail: "Criterios y ponderaciones" },
    { href: "/calidad/listas", title: "Listas de verificación", detail: "Por área o sucursal" },
    { href: "/configuracion/roles", title: "Roles y permisos", detail: "Roles del sistema y personalizados" },
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Section title="Catálogos del sistema" flush>
        <ul className="divide-y divide-border">{links.map((l) => <li key={l.href}><Link href={l.href} className="block px-5 py-3 hover:bg-canvas"><p className="text-sm font-medium">{l.title}</p><p className="text-xs text-muted">{l.detail}</p></Link></li>)}</ul>
      </Section>
      <Section title="Categorías documentales">
        <ul className="grid gap-1 text-sm sm:grid-cols-2">{docCats.map((c) => <li key={c.id}>• {c.name}</li>)}</ul>
      </Section>
    </div>
  );
}
