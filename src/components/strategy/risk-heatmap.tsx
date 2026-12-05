import { riskLevel } from "@/lib/strategy-guide";
import { cn } from "@/lib/utils";

/** Matriz 5×5 probabilidad × impacto. Cada casilla dice su nivel en texto y cuántos riesgos abiertos tiene. */
export function RiskHeatmap({ risks }: { risks: { probability: number; impact: number; closed: boolean }[] }) {
  const open = risks.filter((r) => !r.closed);
  const cls = { Alto: "bg-red-600 text-white", Medio: "bg-amber-200 text-ink", Bajo: "bg-emerald-50 text-ink" } as const;
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
      <div className="max-w-full overflow-x-auto lg:shrink-0">
        <div className="flex w-max">
          <div className="flex w-6 items-center justify-center"><span className="-rotate-90 whitespace-nowrap text-xs font-semibold text-muted">IMPACTO</span></div>
          <div>
            {[5, 4, 3, 2, 1].map((imp) => (
              <div key={imp} className="flex">
                <div className="flex w-6 items-center justify-center text-xs font-semibold">{imp}</div>
                {[1, 2, 3, 4, 5].map((prob) => {
                  const score = imp * prob;
                  const lvl = riskLevel(score).label;
                  const n = open.filter((r) => r.impact === imp && r.probability === prob).length;
                  return (
                    <div key={prob} className={cn("flex h-14 w-16 flex-col items-center justify-center border border-white text-center sm:w-20", cls[lvl], n > 0 && "ring-2 ring-inset ring-ink")}>
                      <span className="text-xs font-semibold">{score} · {lvl}</span>
                      <span className="text-[11px]">{n ? `${n} riesgo${n > 1 ? "s" : ""}` : "—"}</span>
                    </div>
                  );
                })}
              </div>
            ))}
            <div className="ml-6 flex">{[1, 2, 3, 4, 5].map((p) => <div key={p} className="w-16 text-center text-xs font-semibold sm:w-20">{p}</div>)}</div>
            <p className="ml-6 text-center text-xs font-semibold text-muted">PROBABILIDAD</p>
          </div>
        </div>
      </div>
      <div className="min-w-0 flex-1 space-y-2 text-sm">
        <p className="font-medium">Cómo leer la matriz</p>
        <p className="text-muted">Cada casilla muestra el nivel (probabilidad × impacto) y cuántos riesgos abiertos tiene. Los cerrados no se cuentan.</p>
        <p><span className="mr-2 inline-block h-3 w-4 rounded-sm bg-red-600 align-middle" /><b>Alto (15 a 25):</b> atender de inmediato.</p>
        <p><span className="mr-2 inline-block h-3 w-4 rounded-sm bg-amber-200 align-middle" /><b>Medio (8 a 14):</b> planear medidas y vigilar.</p>
        <p><span className="mr-2 inline-block h-3 w-4 rounded-sm border border-border bg-emerald-50 align-middle" /><b>Bajo (1 a 7):</b> vigilar periódicamente.</p>
        <p className="pt-1">Riesgos abiertos: <b>{open.length}</b> · Altos: <b>{open.filter((r) => r.probability * r.impact >= 15).length}</b></p>
      </div>
    </div>
  );
}
