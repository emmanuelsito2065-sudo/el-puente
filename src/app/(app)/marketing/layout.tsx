import { requirePage } from "@/server/context";
import { SubNav } from "@/components/shared/subnav";
import { PageHeader } from "@/components/shared/page";

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  await requirePage("marketing:view");
  return (
    <div className="space-y-6">
      <PageHeader title="Marketing y comercialización" description="Planeación y seguimiento de campañas, promociones y fechas comerciales, con presupuesto, materiales y resultados. No es una plataforma de anuncios ni una tienda en línea." />
      <SubNav exact={["/marketing"]} items={[{ href: "/marketing", label: "Campañas" }, { href: "/marketing/fechas", label: "Calendario comercial" }]} />
      {children}
    </div>
  );
}
