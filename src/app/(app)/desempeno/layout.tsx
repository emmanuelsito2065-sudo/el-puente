import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { SubNav } from "@/components/shared/subnav";
import { PageHeader } from "@/components/shared/page";

export default async function PerformanceLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requirePage(["performance:view", "performance:view_own", "bonuses:view"]);
  const items = [
    (can(ctx, "performance:view") || can(ctx, "performance:view_own")) && { href: "/desempeno", label: "Evaluaciones" },
    can(ctx, "bonuses:view") && { href: "/desempeno/bonos", label: "Bonos" },
    can(ctx, "performance:view") && { href: "/desempeno/plantillas", label: "Plantillas de evaluación" },
  ].filter(Boolean) as { href: string; label: string }[];
  return (
    <div className="space-y-6">
      <PageHeader title="Desempeño y bonos" description="Evaluaciones configurables, planes de mejora, reconocimientos y bonos con aprobación independiente. No se realizan descuentos ni cambios salariales automáticos." />
      <SubNav exact={["/desempeno"]} items={items} />
      {children}
    </div>
  );
}
