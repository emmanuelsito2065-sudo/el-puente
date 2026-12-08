import { requirePage } from "@/server/context";
import { SubNav } from "@/components/shared/subnav";
import { PageHeader } from "@/components/shared/page";

export default async function StructureLayout({ children }: { children: React.ReactNode }) {
  await requirePage("structure:view");
  return (
    <div className="space-y-6">
      <PageHeader title="Organización" description="El organigrama de la empresa y de cada sucursal, y la descripción de cada puesto: qué se espera, a quién reporta y qué responsabilidades tiene." />
      <SubNav
        exact={["/organizacion"]}
        items={[{ href: "/organizacion", label: "Organigrama" }, { href: "/organizacion/puestos", label: "Descripción de puestos" }]}
        more={[
          { href: "/organizacion/departamentos", label: "Departamentos", help: "Áreas de la empresa (Ventas, Almacén, Administración…)." },
          { href: "/organizacion/versiones", label: "Versiones guardadas", help: "Fotos del organigrama en fechas anteriores." },
          { href: "/organizacion/puestos?archivados=1", label: "Puestos archivados", help: "Puestos quitados del organigrama; se pueden restaurar." },
        ]}
      />
      {children}
    </div>
  );
}
