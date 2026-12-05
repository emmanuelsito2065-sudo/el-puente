/**
 * Ventas para la gráfica del panel ejecutivo. Solo datos reales: ingresos APROBADOS registrados
 * en Finanzas en las categorías de ventas. Respeta el selector de sucursal y los permisos
 * (financeScope): nunca suma ventas de una sucursal que el usuario no puede ver.
 */
import "server-only";
import { db } from "@/server/db";
import { type AuthContext, can } from "@/server/authz";
import { financeScope } from "@/modules/finance/service";
import { salesSeries, type SalesBucket, type SalesRange } from "@/lib/sales-series";
import { sum } from "@/lib/money";

/** Categorías de ingreso que cuentan como venta (nombres del catálogo inicial). */
export const SALES_CATEGORY_NAMES = ["Ingresos por ventas (registro administrativo)", "Ventas de mayoreo (registro administrativo)"];

export async function salesChart(ctx: AuthContext, range: SalesRange): Promise<{ buckets: SalesBucket[]; total: string; hasData: boolean } | null> {
  if (!can(ctx, "finance:view") || range.error) return null;
  const lines = await db.financialTransactionLine.findMany({
    where: {
      category: { organizationId: ctx.orgId, kind: "INCOME", name: { in: SALES_CATEGORY_NAMES } },
      transaction: {
        organizationId: ctx.orgId, kind: "INCOME", status: "APPROVED",
        date: { gte: new Date(`${range.from}T00:00:00Z`), lte: new Date(`${range.to}T00:00:00Z`) },
        ...financeScope(ctx),
      },
    },
    select: { base: true, transaction: { select: { date: true } } },
  });
  const points = lines.map((l) => ({ date: l.transaction.date.toISOString().slice(0, 10), amount: l.base }));
  const buckets = salesSeries(points, range.from, range.to, range.group);
  return { buckets, total: sum(points.map((p) => p.amount)).toFixed(2), hasData: points.length > 0 };
}
