import { requirePage } from "@/server/context";
import { SubNav } from "@/components/shared/subnav";
import { PageHeader } from "@/components/shared/page";

export default async function RecruitmentLayout({ children }: { children: React.ReactNode }) {
  await requirePage("recruitment:view");
  return (
    <div className="space-y-6">
      <PageHeader title="Reclutamiento y selección" description="Desde la definición de la vacante hasta la contratación e incorporación. Las decisiones las toman personas; los puntajes son apoyo." />
      <SubNav exact={["/reclutamiento"]} items={[
        { href: "/reclutamiento", label: "Vacantes" },
        { href: "/reclutamiento/solicitudes", label: "Solicitudes" },
        { href: "/reclutamiento/cuestionarios", label: "Cuestionarios" },
        { href: "/reclutamiento/aviso", label: "Aviso de privacidad" },
      ]} />
      {children}
    </div>
  );
}
