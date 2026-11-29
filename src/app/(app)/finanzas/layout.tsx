import { requirePage } from "@/server/context";
import { SubNav } from "@/components/shared/subnav";
import { PageHeader } from "@/components/shared/page";

export default async function FinanceLayout({ children }: { children: React.ReactNode }) {
  await requirePage("finance:view");
  return (
    <div className="space-y-6">
      <PageHeader title="Finanzas y administración" description="Ingresos, gastos, cuentas por pagar y cobrar, presupuestos, flujo de efectivo, resultados y cierres. Herramienta de administración; no sustituye la contabilidad oficial ni las obligaciones fiscales." />
      <SubNav exact={["/finanzas"]} items={[
        { href: "/finanzas", label: "Resumen" },
        { href: "/finanzas/movimientos", label: "Movimientos" },
        { href: "/finanzas/cuentas", label: "Por pagar y cobrar" },
        { href: "/finanzas/presupuestos", label: "Presupuestos" },
        { href: "/finanzas/resultados", label: "Estado de resultados" },
        { href: "/finanzas/flujo", label: "Flujo de efectivo" },
        { href: "/finanzas/iva", label: "IVA" },
        { href: "/finanzas/cierres", label: "Cierres" },
        { href: "/finanzas/catalogos", label: "Cuentas y catálogos" },
      ]} />
      {children}
    </div>
  );
}
