"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Coffee, Eraser } from "lucide-react";
import { Button, Select, Label } from "@/components/ui";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { setCellAction } from "@/app/actions/schedules";
import { cn } from "@/lib/utils";

export interface GridCell { kind: "work" | "rest" | "absence"; label: string; detail?: string; color?: string; covers?: string | null; requested?: boolean; single?: boolean }
export interface GridProps {
  dates: { date: string; label: string; today: boolean }[];
  employees: { id: string; name: string; position: string | null }[];
  cells: Record<string, GridCell>;
  hours: Record<string, number>;
  shifts: { id: string; name: string; kind: string; color: string; times: string }[];
  canEdit: boolean;
  maxWeeklyHours: number;
}

/**
 * Cuadrícula principal del horario: una fila por persona y una columna por día.
 * Un clic en una celda abre las opciones: poner una plantilla, «Descanso» o «Dejar vacío».
 */
export function WeekGrid({ dates, employees, cells, hours, shifts, canEdit, maxWeeklyHours }: GridProps) {
  const router = useRouter();
  const [open, setOpen] = React.useState<{ emp: GridProps["employees"][number]; date: GridProps["dates"][number] } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [support, setSupport] = React.useState<string | null>(null);
  const [covers, setCovers] = React.useState("");

  async function apply(op: "SHIFT" | "REST" | "CLEAR", shiftId?: string, coversEmployeeId?: string) {
    if (!open) return;
    setBusy(true);
    const r = await setCellAction({ employeeId: open.emp.id, date: open.date.date, op, shiftId: shiftId ?? null, coversEmployeeId: coversEmployeeId || null });
    setBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    for (const w of (r.data as { warnings?: string[] } | undefined)?.warnings ?? []) toast.warning(w);
    setOpen(null);
    setSupport(null);
    router.refresh();
  }

  // Quién no trabaja ese día (para elegir a quién cubre un turno de apoyo).
  const absentThatDay = open ? employees.filter((e) => e.id !== open.emp.id && ["rest", "absence"].includes(cells[`${e.id}:${open.date.date}`]?.kind ?? "")) : [];
  const current = open ? cells[`${open.emp.id}:${open.date.date}`] : undefined;

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[960px] border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 w-52 border-b border-r border-border bg-canvas px-3 py-2 text-left text-xs font-semibold uppercase text-muted">Colaborador</th>
              {dates.map((d) => (
                <th key={d.date} className={cn("border-b border-border bg-canvas px-2 py-2 text-left text-xs font-semibold uppercase text-muted", d.today && "text-brand")}>{d.label}</th>
              ))}
              <th className="border-b border-border bg-canvas px-2 py-2 text-right text-xs font-semibold uppercase text-muted">Horas</th>
            </tr>
          </thead>
          <tbody>
            {employees.map((e) => {
              const h = hours[e.id] ?? 0;
              return (
                <tr key={e.id}>
                  <td className="sticky left-0 z-10 border-b border-r border-border bg-white px-3 py-2 align-top">
                    <p className="font-medium leading-tight">{e.name}</p>
                    <p className="text-xs text-muted">{e.position ?? "Sin puesto"}</p>
                  </td>
                  {dates.map((d) => {
                    const c = cells[`${e.id}:${d.date}`];
                    const body = !c ? (
                      <span className="text-xs text-muted">{canEdit ? "+ Asignar" : "—"}</span>
                    ) : c.kind === "work" ? (
                      <span className="block rounded-md px-2 py-1 text-xs text-white" style={{ backgroundColor: c.color }}>
                        <span className="block font-semibold tabular-nums">{c.label}</span>
                        <span className="block opacity-90">{c.detail}</span>
                      </span>
                    ) : c.kind === "rest" ? (
                      <span className="block rounded-md bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700">Descanso</span>
                    ) : (
                      <span className={cn("block rounded-md px-2 py-1 text-xs", c.requested ? "border border-dashed border-warning text-warning" : "bg-amber-50 text-amber-800")}>
                        <span className="block font-medium">{c.label}</span>
                        <span className="block opacity-90">{c.detail}</span>
                      </span>
                    );
                    return (
                      <td key={d.date} className={cn("border-b border-border p-1 align-top", d.today && "bg-brand/5")}>
                        {canEdit ? (
                          <button type="button" onClick={() => { setOpen({ emp: e, date: d }); setSupport(null); setCovers(""); }}
                            className="block min-h-[44px] w-full rounded-md p-0.5 text-left outline-none hover:ring-2 hover:ring-brand/30 focus-visible:ring-2 focus-visible:ring-brand"
                            aria-label={`${e.name}, ${d.label}: ${c ? c.label : "sin asignar"}. Cambiar`}>
                            {body}
                          </button>
                        ) : <div className="min-h-[44px] p-0.5">{body}</div>}
                      </td>
                    );
                  })}
                  <td className={cn("border-b border-border px-2 py-2 text-right align-top tabular-nums", h > maxWeeklyHours && "font-semibold text-negative")} title={h > maxWeeklyHours ? `Pasa del máximo de ${maxWeeklyHours} h por semana` : undefined}>{h.toFixed(1)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Dialog open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        {open && (
          <DialogContent title={`${open.emp.name} · ${open.date.label}`} description={current ? `Ahora: ${current.label}${current.detail && current.kind === "work" ? ` (${current.detail})` : ""}` : "Este día está sin asignar."}>
            {current?.kind === "absence" ? (
              <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">Este día tiene <b>{current.label.toLowerCase()}</b> ({current.detail}). Para cambiarlo vaya a «Ausencias».</p>
            ) : support ? (
              <div className="space-y-3">
                <Label htmlFor="covers">¿A quién va a cubrir? (opcional)</Label>
                <Select id="covers" value={covers} onChange={(e) => setCovers(e.target.value)}>
                  <option value="">Solo apoyo, no cubre a nadie</option>
                  {absentThatDay.map((x) => <option key={x.id} value={x.id}>{x.name}{x.position ? ` — ${x.position}` : ""}</option>)}
                </Select>
                <p className="text-xs text-muted">Aparecen las personas que ese día descansan o faltan.</p>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => setSupport(null)} disabled={busy}>Atrás</Button>
                  <Button onClick={() => apply("SHIFT", support, covers)} disabled={busy}>Guardar</Button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <p className="mb-2 text-sm font-medium">Elija el turno</p>
                  {shifts.length === 0 ? (
                    <p className="text-sm text-muted">Todavía no hay plantillas de turno. Créelas en «Plantillas».</p>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {shifts.map((s) => (
                        <button key={s.id} type="button" disabled={busy}
                          onClick={() => (s.kind === "SUPPORT" ? setSupport(s.id) : apply("SHIFT", s.id))}
                          className="flex items-center gap-3 rounded-lg border border-border p-2.5 text-left hover:border-brand hover:bg-canvas disabled:opacity-50">
                          <span className="h-9 w-2 shrink-0 rounded" style={{ backgroundColor: s.color }} />
                          <span className="min-w-0">
                            <span className="block text-sm font-medium">{s.name}</span>
                            <span className="block text-xs tabular-nums text-muted">{s.times}{s.kind === "SPLIT" ? " · partido" : s.kind === "SUPPORT" ? " · apoyo" : ""}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                  <Button variant="secondary" onClick={() => apply("REST")} disabled={busy}><Coffee className="h-4 w-4" /> Descanso</Button>
                  {current && <Button variant="ghost" onClick={() => apply("CLEAR")} disabled={busy}><Eraser className="h-4 w-4" /> Dejar vacío</Button>}
                </div>
              </div>
            )}
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
