import { requirePage } from "@/server/context";
import { SubNav } from "@/components/shared/subnav";
import { PageHeader } from "@/components/shared/page";

export default async function QualityLayout({ children }: { children: React.ReactNode }) {
  await requirePage("quality:view");
  return (
    <div className="space-y-6">
      <PageHeader title="Calidad, seguridad e incidencias" description="Listas de verificación configurables, revisiones programadas, incidencias y acciones correctivas. No sustituyen procedimientos legales o técnicos especializados (protección civil, NOM, etc.)." />
      <SubNav exact={["/calidad"]} items={[{ href: "/calidad", label: "Incidencias" }, { href: "/calidad/revisiones", label: "Revisiones" }, { href: "/calidad/listas", label: "Listas de verificación" }]} />
      {children}
    </div>
  );
}
