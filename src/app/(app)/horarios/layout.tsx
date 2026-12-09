import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { SubNav } from "@/components/shared/subnav";
import { PageHeader } from "@/components/shared/page";

export default async function SchedulesLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requirePage(["schedules:view", "schedules:view_own"]);
  const full = can(ctx, "schedules:view");
  return (
    <div className="space-y-6">
      <PageHeader title="Horarios" description="Quién trabaja cada día y a qué hora, en cada sucursal. El sistema avisa cuando falta gente en la tienda o en un puesto." />
      <SubNav
        exact={["/horarios"]}
        items={[
          { href: "/horarios", label: "Semana" },
          ...(full ? [{ href: "/horarios/mes", label: "Mes" }, { href: "/horarios/plantillas", label: "Plantillas de turno" }] : []),
          { href: "/horarios/ausencias", label: "Descansos y ausencias" },
        ]}
        more={full ? [
          { href: "/horarios/dia", label: "Vista de un día", help: "Quién entra y sale en un día, hora por hora." },
          { href: "/horarios/configuracion", label: "Configuración", help: "Horario de la tienda y cuánta gente debe haber por puesto." },
          { href: "/horarios/historial", label: "Historial de cambios", help: "Quién cambió qué turno y cuándo." },
        ] : undefined}
      />
      {children}
    </div>
  );
}
