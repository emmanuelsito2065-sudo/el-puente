"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { ActionResultLike } from "@/components/shared/entity-form";

const COLUMNS = [
  ["TODO", "Por hacer"], ["IN_PROGRESS", "En proceso"], ["IN_REVIEW", "En revisión"], ["BLOCKED", "Bloqueada"], ["DONE", "Terminada"],
] as const;
const PRIO: Record<string, string> = { LOW: "border-l-gray-300", MEDIUM: "border-l-info", HIGH: "border-l-warning", URGENT: "border-l-negative" };

interface Card { id: string; title: string; status: string; priority: string; assignee: string | null; due: string | null; overdue: boolean; project: string | null; canMove: boolean }

/** Tablero Kanban: arrastrar y soltar o usar el selector (accesible por teclado). */
export function Kanban({ cards, action }: { cards: Card[]; action: (i: never) => Promise<ActionResultLike> }) {
  const router = useRouter();
  const [items, setItems] = React.useState(cards);
  const [dragId, setDragId] = React.useState<string | null>(null);
  React.useEffect(() => setItems(cards), [cards]);

  async function move(id: string, status: string) {
    const prev = items;
    setItems(items.map((c) => (c.id === id ? { ...c, status } : c)));
    const r = await (action as unknown as (i: unknown) => Promise<ActionResultLike>)({ id, status });
    if (!r.ok) {
      setItems(prev);
      toast.error(r.error);
      return;
    }
    router.refresh();
  }

  return (
    <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-5">
      {COLUMNS.map(([status, title]) => {
        const col = items.filter((c) => c.status === status);
        return (
          <div key={status} className="min-w-[240px] rounded-lg bg-gray-100/70 p-2" onDragOver={(e) => e.preventDefault()} onDrop={() => { if (dragId) move(dragId, status); setDragId(null); }}>
            <p className="mb-2 flex items-center justify-between px-1 text-xs font-semibold uppercase text-muted">{title} <span>{col.length}</span></p>
            <ul className="space-y-2">
              {col.map((c) => (
                <li key={c.id} draggable={c.canMove} onDragStart={() => setDragId(c.id)} className={cn("rounded-md border border-l-4 border-border bg-white p-2.5 shadow-card", PRIO[c.priority], c.canMove && "cursor-grab")}>
                  <Link href={`/tareas/${c.id}`} className="text-sm font-medium hover:text-brand">{c.title}</Link>
                  <p className="mt-1 text-xs text-muted">{[c.assignee ?? "Sin responsable", c.project].filter(Boolean).join(" · ")}</p>
                  {c.due && <p className={cn("text-xs", c.overdue ? "font-medium text-negative" : "text-muted")}>Vence {c.due}</p>}
                  {c.canMove && (
                    <select aria-label="Mover a" value={c.status} onChange={(e) => move(c.id, e.target.value)} className="mt-2 w-full rounded border border-border px-1 py-0.5 text-xs">
                      {COLUMNS.map(([s, t]) => <option key={s} value={s}>{t}</option>)}
                      <option value="CANCELLED">Cancelada</option>
                    </select>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
