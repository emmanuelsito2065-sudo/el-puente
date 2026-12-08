"use client";
import * as React from "react";
import { FileDown } from "lucide-react";
import { Button } from "@/components/ui";
import { Dialog, DialogTrigger, DialogContent } from "@/components/ui/dialog";

/**
 * Descarga de un formato PDF. El servidor arma el documento solo con la información
 * que el usuario puede ver en su sucursal; aquí solo se elige si lleva firmas.
 */
export function PdfButton({ doc, id, label = "Descargar PDF", title, variant = "secondary", size, params, receipt, receiptLabel = "Incluir «Recibí» del colaborador", choose, signatures: allowSignatures = true, description }: {
  doc: "foda" | "pestel" | "objetivo" | "objetivos" | "planes" | "riesgos" | "avance" | "identidad" | "plan-estrategico"
    | "organigrama" | "descripcion-puesto" | "horario-individual" | "horario-general" | "responsabilidades" | "capacitacion" | "cartel-vacante";
  id?: string; label?: string; title?: string; variant?: "primary" | "secondary" | "ghost"; size?: "sm";
  /** Parámetros fijos adicionales para el servidor. */
  params?: Record<string, string>;
  /** Ofrecer la casilla de firma «Recibí (colaborador)». */
  receipt?: boolean;
  receiptLabel?: string;
  /** Elegir un registro antes de descargar (p. ej. el colaborador). */
  choose?: { name: string; label: string; options: { value: string; label: string }[]; help?: string };
  signatures?: boolean;
  description?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [signatures, setSignatures] = React.useState(false);
  const [withReceipt, setWithReceipt] = React.useState(!!receipt);
  const [chosen, setChosen] = React.useState(choose?.options[0]?.value ?? "");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (id) qs.set("id", id);
      for (const [k, v] of Object.entries(params ?? {})) qs.set(k, v);
      if (choose) {
        if (!chosen && !choose.options.some((o) => o.value === "")) throw new Error(`Seleccione: ${choose.label}.`);
        if (chosen) qs.set(choose.name, chosen);
      }
      if (signatures) qs.set("firmas", "1");
      if (receipt && withReceipt) qs.set("recibi", "1");
      const res = await fetch(`/api/pdf/${doc}?${qs.toString()}`, { credentials: "same-origin" });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "No se pudo generar el PDF.");
      }
      const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? `${doc}.pdf`;
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo generar el PDF.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setError(null); }}>
      <DialogTrigger asChild>
        <Button variant={variant} size={size}><FileDown /> {label}</Button>
      </DialogTrigger>
      <DialogContent title={title ?? label} description={description ?? "El documento incluye el logo y solo la información de la sucursal o vista en la que está trabajando."}>
        <div className="space-y-4">
          {choose && (
            <div>
              <label className="field-label" htmlFor="pdf-choose">{choose.label} <span className="text-brand">*</span></label>
              {choose.options.length ? (
                <select id="pdf-choose" className="h-9 w-full rounded-md border border-border bg-white px-3 text-sm" value={chosen} onChange={(e) => setChosen(e.target.value)}>
                  {choose.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              ) : <p className="rounded bg-warning-soft px-2 py-1 text-xs text-warning">No hay opciones disponibles.</p>}
              {choose.help && <p className="mt-1 text-xs text-muted">{choose.help}</p>}
            </div>
          )}
          {allowSignatures && <label className="flex cursor-pointer items-start gap-3 rounded-md border border-border p-3 hover:bg-canvas">
            <input type="checkbox" className="mt-1 h-4 w-4 accent-[#C62828]" checked={signatures} onChange={(e) => setSignatures(e.target.checked)} />
            <span>
              <span className="block text-sm font-medium">Incluir firmas (Elaboró / Autorizó)</span>
              <span className="block text-xs text-muted">Agrega al final dos recuadros con espacio para nombre, firma, puesto y fecha.</span>
            </span>
          </label>}
          {receipt && (
            <label className="flex cursor-pointer items-start gap-3 rounded-md border border-border p-3 hover:bg-canvas">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-[#C62828]" checked={withReceipt} onChange={(e) => setWithReceipt(e.target.checked)} />
              <span>
                <span className="block text-sm font-medium">{receiptLabel}</span>
                <span className="block text-xs text-muted">Recuadro para que el colaborador firme de recibido, con su nombre ya escrito.</span>
              </span>
            </label>
          )}
          {error ? <p role="alert" className="text-sm text-negative">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>Cancelar</Button>
            <Button onClick={download} disabled={busy}><FileDown /> {busy ? "Generando…" : "Descargar"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
