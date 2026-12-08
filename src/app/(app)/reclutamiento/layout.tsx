import { requirePage } from "@/server/context";
import { SubNav } from "@/components/shared/subnav";
import { PageHeader } from "@/components/shared/page";

export default async function RecruitmentLayout({ children }: { children: React.ReactNode }) {
  await requirePage("recruitment:view");
  return (
    <div className="space-y-6">
      <PageHeader title="Reclutamiento y capacitación" description="Cree la vacante, siga los 10 pasos para encontrar a la persona correcta y, al contratarla, capacítela con su plan. Las decisiones siempre las toma usted." />
      <SubNav exact={["/reclutamiento"]}
        items={[
          { href: "/reclutamiento", label: "Vacantes" },
          { href: "/reclutamiento/pasos", label: "Reclutamiento 10 pasos" },
          { href: "/reclutamiento/solicitudes", label: "Solicitudes" },
          { href: "/reclutamiento/capacitacion", label: "Capacitación" },
        ]}
        more={[
          { href: "/reclutamiento/cuestionarios", label: "Cuestionarios", help: "Preguntas por puesto y enlace de Google Forms (paso 5)." },
          { href: "/reclutamiento/aviso", label: "Aviso de privacidad", help: "Obligatorio antes de publicar vacantes." },
        ]} />
      {children}
    </div>
  );
}
