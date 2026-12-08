"use client";
/**
 * Formulario genérico basado en configuración.
 * - Validación en cliente: restricciones nativas + reglas RHF derivadas de la configuración.
 * - Validación definitiva en servidor (zod en la Server Action); los errores por campo
 *   regresan y se muestran junto al campo correspondiente.
 */
import * as React from "react";
import { useForm, type FieldValues, type Path } from "react-hook-form";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button, Input, Select, Textarea } from "@/components/ui";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { InfoTip } from "@/components/shared/info-tip";
import { cn } from "@/lib/utils";

export type ActionResultLike = { ok: true; data?: unknown; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> };
export type ServerAction = (input: never) => Promise<ActionResultLike>;

export interface Option {
  value: string;
  label: string;
  /** Sucursal a la que pertenece la opción (null = corporativa, visible en todas). Ver FieldDef.filterBy. */
  scope?: string | null;
}

/** Alta rápida desde una lista ("+ Crear nuevo") sin salir del formulario. La acción debe devolver { id, label }. */
export interface QuickCreate {
  title: string;
  action: ServerAction;
  fields: FieldDef[];
  /** Copia valores del formulario principal a la alta rápida: { campoDestino: campoOrigen } */
  copy?: Record<string, string>;
}

export interface FieldDef {
  name: string;
  label: string;
  type?: "text" | "email" | "tel" | "number" | "money" | "date" | "datetime" | "time" | "textarea" | "select" | "checkbox" | "multicheck" | "password" | "color";
  options?: Option[];
  required?: boolean;
  placeholder?: string;
  help?: string;
  full?: boolean;
  emptyLabel?: string;
  min?: number;
  max?: number;
  rows?: number;
  showIf?: { field: string; in: string[] };
  disabled?: boolean;
  /** Explicación breve (circulito ⓘ junto al nombre del campo): qué poner y para qué sirve. */
  info?: string;
  /** Solo muestra las opciones de la sucursal elegida en este otro campo, más las corporativas. */
  filterBy?: string;
  /** Mostrar solo opciones de la misma sucursal que la opción elegida en otro campo (p. ej. quien capacita = sucursal del colaborador). */
  sameScopeAs?: string;
  /** Aviso cuando la lista no tiene opciones (p. ej. "Aún no hay puestos" con enlace). */
  emptyHint?: { text: string; href?: string; linkLabel?: string };
  quickCreate?: QuickCreate;
}

export interface EntityFormProps {
  fields: FieldDef[];
  action: ServerAction;
  defaultValues?: Record<string, unknown>;
  hidden?: Record<string, unknown>;
  submitLabel?: string;
  successMessage?: string;
  redirectTo?: string;
  /** si data.id existe, redirige a redirectTo + id */
  redirectWithId?: boolean;
  onSuccess?: (data: unknown) => void;
  columns?: 1 | 2;
  /** No refrescar la página al guardar (alta rápida dentro de otro formulario). */
  noRefresh?: boolean;
}

export function EntityForm({ fields, action, defaultValues, hidden, submitLabel = "Guardar", successMessage = "Información guardada correctamente.", redirectTo, redirectWithId, onSuccess, columns = 2, noRefresh }: EntityFormProps) {
  const router = useRouter();
  const initial = React.useMemo(() => {
    const v: Record<string, unknown> = {};
    for (const f of fields) {
      const val = defaultValues?.[f.name] ?? (f.type === "checkbox" ? false : f.type === "multicheck" ? [] : "");
      // Soporta nombres anidados ("scores.abc") construyendo objetos para react-hook-form
      const parts = f.name.split(".");
      let cur = v;
      parts.slice(0, -1).forEach((k) => { cur[k] = (cur[k] as Record<string, unknown>) ?? {}; cur = cur[k] as Record<string, unknown>; });
      cur[parts[parts.length - 1]!] = val;
    }
    return v;
  }, [fields, defaultValues]);
  const form = useForm<FieldValues>({ defaultValues: initial });
  const [formError, setFormError] = React.useState<string | null>(null);
  const [extra, setExtra] = React.useState<Record<string, Option[]>>({});
  const [quick, setQuick] = React.useState<FieldDef | null>(null);
  const values = form.watch();
  const optionsFor = (f: FieldDef): Option[] => {
    const all = [...(f.options ?? []), ...(extra[f.name] ?? [])];
    if (f.sameScopeAs) {
      const other = fields.find((x) => x.name === f.sameScopeAs);
      const chosen = String((values as Record<string, unknown>)[f.sameScopeAs] ?? "");
      const scope = [...(other?.options ?? []), ...(extra[f.sameScopeAs] ?? [])].find((o) => o.value === chosen)?.scope;
      return scope ? all.filter((o) => o.scope === scope && o.value !== chosen) : all;
    }
    if (!f.filterBy) return all;
    const sel = String((values as Record<string, unknown>)[f.filterBy] ?? "");
    const branch = sel && sel !== "CORPORATE" ? sel : null;
    return all.filter((o) => o.scope == null || (branch !== null && o.scope === branch));
  };

  async function onSubmit(raw: FieldValues) {
    setFormError(null);
    const payload = { ...raw, ...(hidden ?? {}) };
    const res = await (action as unknown as (i: unknown) => Promise<ActionResultLike>)(payload);
    if (!res.ok) {
      setFormError(res.error);
      for (const [k, msgs] of Object.entries(res.fieldErrors ?? {})) {
        if (msgs?.length) form.setError(k as Path<FieldValues>, { message: msgs[0] });
      }
      toast.error(res.error);
      return;
    }
    toast.success(res.message ?? successMessage);
    const extra = res.data as { warnings?: string[]; skippedCount?: number; skipped?: string[] } | undefined;
    if (extra?.warnings?.length) toast.warning(`Advertencias: ${extra.warnings.join(" ")}`, { duration: 10000 });
    if (extra?.skippedCount) toast.warning(`${extra.skippedCount} asignación(es) omitida(s): ${extra.skipped?.slice(0, 3).join(" | ")}`, { duration: 12000 });
    onSuccess?.(res.data);
    const id = (res.data as { id?: string } | undefined)?.id;
    if (redirectTo) router.push(redirectWithId && id ? `${redirectTo}${id}` : redirectTo);
    else if (!noRefresh) router.refresh();
  }

  return (
    <>
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="space-y-4">
      <div className={cn("grid gap-4", columns === 2 && "sm:grid-cols-2")}>
        {fields.map((f, idx) => {
          if (f.showIf && !f.showIf.in.includes(String((values as Record<string, unknown>)[f.showIf.field] ?? ""))) return null;
          const err = (f.name.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], form.formState.errors) as { message?: string } | undefined)?.message;
          const id = `f-${f.name}-${idx}`;
          const rules = {
            required: f.required && f.type !== "checkbox" ? `${f.label} es obligatorio.` : false,
            ...(f.type === "money" ? { pattern: { value: /^\d{1,12}(\.\d{1,2})?$/, message: "Importe inválido (sin comas, hasta 2 decimales)." } } : {}),
            ...(f.type === "email" ? { pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "Correo inválido." } } : {}),
            ...(f.min !== undefined && f.type === "number" ? { min: { value: f.min, message: `Mínimo ${f.min}.` } } : {}),
            ...(f.max !== undefined && f.type === "number" ? { max: { value: f.max, message: `Máximo ${f.max}.` } } : {}),
          };
          const reg = form.register(f.name, rules);
          const common = { id, disabled: f.disabled, "aria-invalid": !!err, "aria-describedby": err ? `${id}-err` : undefined };
          let control: React.ReactNode;
          switch (f.type) {
            case "textarea":
              control = <Textarea {...reg} {...common} rows={f.rows ?? 4} placeholder={f.placeholder} />;
              break;
            case "select": {
              const opts = optionsFor(f);
              control = (
                <>
                  <div className="flex gap-2">
                    <Select {...reg} {...common} className="min-w-0 flex-1">
                      <option value="">{f.emptyLabel ?? "— Seleccione —"}</option>
                      {opts.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </Select>
                    {f.quickCreate && !f.disabled && (
                      <Button type="button" variant="secondary" size="md" className="shrink-0" onClick={() => setQuick(f)} title={f.quickCreate.title}>
                        + Crear nuevo
                      </Button>
                    )}
                  </div>
                  {opts.length === 0 && f.emptyHint && (
                    <p className="mt-1 rounded bg-warning-soft px-2 py-1 text-xs text-warning">
                      {f.emptyHint.text}
                      {f.emptyHint.href && <> <a className="font-medium underline" href={f.emptyHint.href}>{f.emptyHint.linkLabel ?? "Ir ahí"}</a></>}
                    </p>
                  )}
                </>
              );
              break;
            }
            case "checkbox":
              control = (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" {...reg} {...common} className="h-4 w-4 rounded border-border accent-brand" />
                  {f.placeholder ?? f.label}
                </label>
              );
              break;
            case "multicheck":
              control = (
                <div className="grid max-h-48 gap-1.5 overflow-y-auto rounded-md border border-border p-2 sm:grid-cols-2">
                  {f.options?.length ? f.options.map((o) => (
                    <label key={o.value} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" value={o.value} {...form.register(f.name)} className="h-4 w-4 accent-brand" />
                      {o.label}
                    </label>
                  )) : <span className="text-sm text-muted">Sin opciones disponibles.</span>}
                </div>
              );
              break;
            default: {
              const type = f.type === "money" ? "text" : f.type === "datetime" ? "datetime-local" : f.type ?? "text";
              control = (
                <div className="relative">
                  {f.type === "money" && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">$</span>}
                  <Input {...reg} {...common} type={type} inputMode={f.type === "money" ? "decimal" : undefined} placeholder={f.placeholder ?? (f.type === "money" ? "0.00" : undefined)} min={f.min} max={f.max} className={f.type === "money" ? "pl-7" : undefined} />
                </div>
              );
            }
          }
          return (
            <div key={`${f.name}-${idx}`} className={cn(f.full || f.type === "textarea" || f.type === "multicheck" ? "sm:col-span-2" : undefined)}>
              {f.type !== "checkbox" ? (
                <div className="flex items-center gap-1">
                  <label htmlFor={id} className="field-label">
                    {f.label} {f.required && <span className="text-brand">*</span>}
                  </label>
                  {f.info && <InfoTip text={f.info} className="mb-1" />}
                </div>
              ) : f.info ? <div className="mb-1 flex justify-end"><InfoTip text={f.info} /></div> : null}
              {control}
              {f.help && !err && <p className="mt-1 text-xs text-muted">{f.help}</p>}
              {err && <p id={`${id}-err`} className="mt-1 text-xs text-negative">{err}</p>}
            </div>
          );
        })}
      </div>
      {formError && <div role="alert" className="rounded-md border border-negative/30 bg-negative-soft px-3 py-2 text-sm text-negative">{formError}</div>}
      <div className="flex justify-end gap-2 pt-2">
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Loader2 className="animate-spin" />}
          {submitLabel}
        </Button>
      </div>
    </form>
      {quick?.quickCreate && (
        <Dialog open onOpenChange={(o) => { if (!o) setQuick(null); }}>
          <DialogContent title={quick.quickCreate.title}>
            <EntityForm
              columns={1}
              fields={quick.quickCreate.fields}
              action={quick.quickCreate.action}
              defaultValues={Object.fromEntries(Object.entries(quick.quickCreate.copy ?? {}).map(([to, from]) => [to, (values as Record<string, unknown>)[from] ?? ""]))}
              submitLabel="Crear y seleccionar"
              successMessage="Creado. Ya quedó seleccionado."
              noRefresh
              onSuccess={(d) => {
                const r = d as { id?: string; label?: string; scope?: string | null } | undefined;
                const target = quick;
                if (r?.id) {
                  setExtra((x) => ({ ...x, [target.name]: [...(x[target.name] ?? []), { value: r.id!, label: r.label ?? "Nuevo", scope: r.scope ?? null }] }));
                  setTimeout(() => form.setValue(target.name, r.id!, { shouldDirty: true }), 0);
                }
                setQuick(null);
              }}
            />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
