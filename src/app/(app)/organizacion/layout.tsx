import { requirePage } from "@/server/context";
import { SubNav } from "@/components/shared/subnav";
import { PageHeader } from "@/components/shared/page";

export default async function StructureLayout({ children }: { children: React.ReactNode }) {
  await requirePage("structure:view");
  return (
    <div className="space-y-6">
      <PageHeader title="Organización y estructura" description="Organigrama dinámico, departamentos, puestos y relaciones jerárquicas construidos a partir de los datos reales." />
      <SubNav exact={["/organizacion"]} items={[{ href: "/organizacion", label: "Organigrama" }, { href: "/organizacion/departamentos", label: "Departamentos" }, { href: "/organizacion/puestos", label: "Puestos" }, { href: "/organizacion/versiones", label: "Versiones históricas" }]} />
      {children}
    </div>
  );
}
