import { formatIdentity } from "@/lib/identity-format";

/** Muestra el contenido de identidad acomodado según su tipo (mismo acomodo que el PDF). */
export function IdentityView({ type, content }: { type: string; content: string }) {
  const blocks = formatIdentity(type, content);
  if (!blocks.length) return <p className="text-sm text-muted">Sin contenido.</p>;
  return (
    <div className="space-y-4">
      {blocks.map((b, i) => {
        switch (b.kind) {
          case "quote":
            return <blockquote key={i} className="border-l-4 border-brand bg-brand-50 px-5 py-4 text-lg italic leading-relaxed">“{b.text}”</blockquote>;
          case "paragraphs":
            return <div key={i} className="space-y-3 text-sm leading-relaxed">{b.items.map((p, j) => <p key={j}>{p}</p>)}</div>;
          case "cards":
            return (
              <div key={i} className="grid gap-3 sm:grid-cols-2">
                {b.items.map((c, j) => (
                  <div key={j} className="rounded-md border border-border border-t-4 border-t-brand p-4">
                    <p className="font-semibold">{c.title}</p>
                    {c.text ? <p className="mt-1 text-sm text-muted">{c.text}</p> : null}
                  </div>
                ))}
              </div>
            );
          case "list":
            return (
              <ol key={i} className="space-y-2">
                {b.items.map((t, j) => (
                  <li key={j} className="flex gap-3 text-sm">
                    <span className={`flex h-6 w-7 shrink-0 items-center justify-center rounded text-xs font-bold ${j % 2 ? "bg-brand-50 text-brand" : "bg-brand text-white"}`}>{j + 1}</span>
                    <span className="pt-0.5">{t}</span>
                  </li>
                ))}
              </ol>
            );
          case "timeline":
            return (
              <ol key={i}>
                {b.items.map((t, j) => (
                  <li key={j} className="flex gap-3">
                    <span className="w-20 shrink-0 pt-0.5 text-right text-sm font-bold">{t.when}</span>
                    <span className="flex w-4 flex-col items-center">
                      <span className="mt-1.5 h-3 w-3 rounded-full border border-ink bg-brand" />
                      {j < b.items.length - 1 ? <span className="w-0.5 flex-1 bg-ink/60" /> : null}
                    </span>
                    <span className="flex-1 pb-4 text-sm">{t.text}</span>
                  </li>
                ))}
              </ol>
            );
          case "colors":
            return (
              <div key={i} className="grid gap-3 sm:grid-cols-3">
                {b.items.map((c, j) => (
                  <div key={j} className="overflow-hidden rounded-md border border-border">
                    <div className="h-16 border-b border-border" style={{ backgroundColor: c.hex ?? "#FFFFFF" }} />
                    <div className="p-3"><p className="font-semibold">{c.name}</p><p className="text-xs text-muted">{c.hex ?? "Sin código"}</p>{c.note ? <p className="text-sm">{c.note}</p> : null}</div>
                  </div>
                ))}
              </div>
            );
        }
      })}
    </div>
  );
}
