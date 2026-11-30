import { requirePage } from "@/server/context";
import { SubNav } from "@/components/shared/subnav";
import { PageHeader } from "@/components/shared/page";

export default async function SuppliersLayout({ children }: { children: React.ReactNode }) {
  await requirePage("suppliers:view");
  return (
    <div className="space-y-6">
      <PageHeader title="Proveedores y compras administrativas" description="Directorio, contactos, condiciones comerciales, solicitudes de cotización, comparación de propuestas y evaluación. No es un sistema de inventario." />
      <SubNav exact={["/proveedores"]} items={[{ href: "/proveedores", label: "Directorio" }, { href: "/proveedores/cotizaciones", label: "Solicitudes de cotización" }]} />
      {children}
    </div>
  );
}
