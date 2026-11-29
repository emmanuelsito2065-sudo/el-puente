import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { SubNav } from "@/components/shared/subnav";
import { PageHeader } from "@/components/shared/page";

export default async function SchedulesLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requirePage(["schedules:view", "schedules:view_own"]);
  const full = can(ctx, "schedules:view");
  return (
    <div className="space-y-6">
      <PageHeader title="Horarios y planificación laboral" description="Turnos por sucursal, asignaciones, descansos y detección de conflictos. Cada sucursal puede tener reglas heredadas o propias." />
      <SubNav exact={["/horarios"]} items={[
        { href: "/horarios", label: "Semana" },
        ...(full ? [{ href: "/horarios/dia", label: "Día" }, { href: "/horarios/mes", label: "Mes" }, { href: "/horarios/turnos", label: "Turnos" }] : []),
        { href: "/horarios/ausencias", label: "Descansos y ausencias" },
      ]} />
      {children}
    </div>
  );
}
