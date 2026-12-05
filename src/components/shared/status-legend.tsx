import { Info } from "lucide-react";
import { Badge } from "@/components/ui";
import { LABELS, STATUS_HELP, tone, type LabelGroup } from "@/lib/labels";

/** Explicación desplegable de los estados de un grupo: qué significa cada uno y qué pasa al cambiarlo. */
export function StatusLegend({ group, title = "¿Qué significa cada estado?", only }: { group: LabelGroup; title?: string; only?: string[] }) {
  const help = STATUS_HELP[group];
  if (!help) return null;
  const entries = Object.entries(LABELS[group] as Record<string, [string, unknown]>).filter(([k]) => help[k] && (!only || only.includes(k)));
  return (
    <details className="group px-4 py-3 text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-muted hover:text-ink">
        <Info className="h-4 w-4" aria-hidden /> {title}
      </summary>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {entries.map(([k, [text]]) => (
          <div key={k}>
            <dt><Badge tone={tone(group, k)}>{text}</Badge></dt>
            <dd className="mt-1 text-muted">{help[k]}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
