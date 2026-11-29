"use client";
import * as React from "react";
import { Loader2, CheckCircle2 } from "lucide-react";
import { Button, Input, Textarea } from "@/components/ui";
import { submitApplicationAction } from "@/app/actions/public";

export function ApplicationForm({ slug, notice }: { slug: string; notice: string }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[] | undefined>>({});
  const [done, setDone] = React.useState(false);
  if (done) {
    return (
      <div className="mt-4 flex items-start gap-3 rounded-md bg-positive-soft p-4 text-positive" role="status">
        <CheckCircle2 className="mt-0.5 h-5 w-5" />
        <div><p className="font-medium">¡Gracias! Recibimos su solicitud.</p><p className="text-sm">Si su perfil avanza en el proceso, nos comunicaremos con usted por correo o teléfono.</p></div>
      </div>
    );
  }
  const err = (k: string) => fieldErrors[k]?.[0] && <p className="mt-1 text-xs text-negative">{fieldErrors[k]![0]}</p>;
  return (
    <form
      className="mt-4 grid gap-4 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        fd.set("slug", slug);
        setBusy(true);
        setError(null);
        const r = await submitApplicationAction(fd);
        setBusy(false);
        if (!r.ok) {
          setError(r.error);
          setFieldErrors(r.fieldErrors ?? {});
          return;
        }
        setDone(true);
      }}
    >
      <div><label className="field-label" htmlFor="a-fn">Nombre(s) *</label><Input id="a-fn" name="firstName" required maxLength={80} />{err("firstName")}</div>
      <div><label className="field-label" htmlFor="a-ln">Apellidos *</label><Input id="a-ln" name="lastName" required maxLength={120} />{err("lastName")}</div>
      <div><label className="field-label" htmlFor="a-em">Correo electrónico *</label><Input id="a-em" name="email" type="email" required />{err("email")}</div>
      <div><label className="field-label" htmlFor="a-ph">Teléfono *</label><Input id="a-ph" name="phone" type="tel" required />{err("phone")}</div>
      <div><label className="field-label" htmlFor="a-city">Ciudad / colonia</label><Input id="a-city" name="city" /></div>
      <div><label className="field-label" htmlFor="a-sal">Pretensión económica (opcional)</label><Input id="a-sal" name="expectedSalary" inputMode="decimal" placeholder="0.00" />{err("expectedSalary")}</div>
      <div className="sm:col-span-2"><label className="field-label" htmlFor="a-exp">Experiencia laboral</label><Textarea id="a-exp" name="experience" rows={4} placeholder="Empleos anteriores, funciones y duración" /></div>
      <div className="sm:col-span-2"><label className="field-label" htmlFor="a-edu">Formación</label><Textarea id="a-edu" name="education" rows={2} /></div>
      <div className="sm:col-span-2"><label className="field-label" htmlFor="a-av">Disponibilidad de horario</label><Input id="a-av" name="availability" /></div>
      <div className="sm:col-span-2"><label className="field-label" htmlFor="a-cl">¿Por qué le interesa el puesto?</label><Textarea id="a-cl" name="coverLetter" rows={3} /></div>
      <div className="sm:col-span-2"><label className="field-label" htmlFor="a-cv">Currículum (PDF, Word o imagen, máx. 10 MB)</label><Input id="a-cv" name="cv" type="file" accept=".pdf,.docx,.jpg,.jpeg,.png" className="h-auto py-1.5" /></div>
      <div className="hidden" aria-hidden="true"><label htmlFor="a-web">No llenar</label><input id="a-web" name="website" tabIndex={-1} autoComplete="off" /></div>
      <div className="sm:col-span-2">
        <details className="rounded-md border border-border p-3 text-sm">
          <summary className="cursor-pointer font-medium">Aviso de privacidad</summary>
          <p className="prose-content mt-2 max-h-60 overflow-y-auto text-muted">{notice}</p>
        </details>
        <label className="mt-3 flex items-start gap-2 text-sm">
          <input type="checkbox" name="privacyAccepted" required className="mt-0.5 h-4 w-4 accent-brand" />
          He leído el aviso de privacidad y otorgo mi consentimiento para el tratamiento de mis datos personales con la finalidad de participar en este proceso de selección.
        </label>
        {err("privacyAccepted")}
      </div>
      {error && <p role="alert" className="rounded-md bg-negative-soft px-3 py-2 text-sm text-negative sm:col-span-2">{error}</p>}
      <div className="sm:col-span-2"><Button type="submit" size="lg" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Enviar solicitud</Button></div>
    </form>
  );
}
