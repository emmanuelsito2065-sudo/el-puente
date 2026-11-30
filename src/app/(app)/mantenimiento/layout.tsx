import { requirePage } from "@/server/context";
import { SubNav } from "@/components/shared/subnav";
import { PageHeader } from "@/components/shared/page";

export default async function MaintenanceLayout({ children }: { children: React.ReactNode }) {
  await requirePage("maintenance:view");
  return (
    <div className="space-y-6">
      <PageHeader title="Mantenimiento y activos" description="Activos físicos e instalaciones, reportes de fallas, mantenimiento preventivo y correctivo, costos y evidencias." />
      <SubNav exact={["/mantenimiento"]} items={[{ href: "/mantenimiento", label: "Solicitudes" }, { href: "/mantenimiento/activos", label: "Activos" }]} />
      {children}
    </div>
  );
}
