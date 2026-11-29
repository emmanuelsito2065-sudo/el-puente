"use client";
import * as React from "react";
import { Loader2, CheckCircle2 } from "lucide-react";
import { Button, Textarea } from "@/components/ui";
import { submitQuestionnaireAction } from "@/app/actions/public";

interface Q { id: string; criterion: string; text: string; type: string; required: boolean; options: { id: string; label: string }[] }

/** Las opciones se muestran sin puntaje: el candidato no ve la calificación de cada respuesta. */
export function QuestionnaireForm({ token, questions }: { token: string; questions: Q[] }) {
  const [answers, setAnswers] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);
  const answered = questions.filter((q) => answers[q.id]?.trim()).length;
  if (done) return <div className="mt-6 flex items-center gap-2 rounded-md bg-positive-soft p-4 text-positive" role="status"><CheckCircle2 className="h-5 w-5" /> Gracias. Sus respuestas fueron enviadas.</div>;
  return (
    <form
      className="mt-6 space-y-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const r = await submitQuestionnaireAction({ token, answers });
        setBusy(false);
        if (!r.ok) return setError(r.error);
        setDone(true);
      }}
    >
      {questions.map((q, i) => (
        <fieldset key={q.id} className="rounded-md border border-border p-4">
          <legend className="px-1 text-sm font-medium">{i + 1}. {q.text} {q.required && <span className="text-brand">*</span>}</legend>
          {q.type === "TEXT" ? (
            <Textarea aria-label={q.text} value={answers[q.id] ?? ""} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} rows={3} />
          ) : (
            <div className="mt-2 space-y-2">
              {q.options.map((o) => (
                <label key={o.id} className="flex items-start gap-2 text-sm">
                  <input type="radio" name={q.id} value={o.id} checked={answers[q.id] === o.id} onChange={() => setAnswers({ ...answers, [q.id]: o.id })} className="mt-0.5 accent-brand" required={q.required} />
                  {o.label}
                </label>
              ))}
            </div>
          )}
        </fieldset>
      ))}
      {error && <p role="alert" className="rounded-md bg-negative-soft px-3 py-2 text-sm text-negative">{error}</p>}
      <div className="sticky bottom-0 flex items-center justify-between gap-3 border-t border-border bg-white py-3">
        <span className="text-sm text-muted">{answered} de {questions.length} respondidas</span>
        <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Enviar respuestas</Button>
      </div>
    </form>
  );
}
