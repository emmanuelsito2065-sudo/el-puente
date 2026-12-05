import { requirePage } from "@/server/context";
import { SubNav } from "@/components/shared/subnav";
import { PageHeader } from "@/components/shared/page";
import { PdfButton } from "@/components/shared/pdf-button";

export default async function StrategyLayout({ children }: { children: React.ReactNode }) {
  await requirePage("strategy:view");
  return (
    <div className="space-y-6">
      <PageHeader title="Estrategia y dirección empresarial" description="Análisis FODA y PESTEL, objetivos SMART, planes de acción y riesgos para dirigir el crecimiento de la empresa."
        actions={<PdfButton doc="plan-estrategico" variant="primary" label="Plan estratégico completo (PDF)" title="Plan estratégico completo" />} />
      <SubNav exact={["/estrategia"]} items={[
        { href: "/estrategia", label: "Avance estratégico" }, { href: "/estrategia/objetivos", label: "Objetivos SMART" }, { href: "/estrategia/planes", label: "Planes de acción" },
        { href: "/estrategia/foda", label: "FODA" }, { href: "/estrategia/pestel", label: "PESTEL" }, { href: "/estrategia/riesgos", label: "Riesgos" },
      ]} />
      {children}
    </div>
  );
}
