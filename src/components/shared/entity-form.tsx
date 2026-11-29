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
import { cn } from "@/lib/utils";

export type ActionResultLike = { ok: true; data?: unknown; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> };
export type ServerAction = (input: never) => Promise<ActionResultLike>;

export interface Option {
  value: string;
  label: string;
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
}

export function EntityForm({ fields, action, defaultValues, hidden, submitLabel = "Guardar", successMessage = "Información guardada correctamente.", redirectTo, redirectWithId, onSuccess, columns = 2 }: EntityFormProps) {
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
  const values = form.watch();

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
    else router.refresh();
  }

  return (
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
            case "select":
              control = (
                <Select {...reg} {...common}>
                  <option value="">{f.emptyLabel ?? "— Seleccione —"}</option>
                  {f.options?.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              );
              break;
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
              {f.type !== "checkbox" && (
                <label htmlFor={id} className="field-label">
                  {f.label} {f.required && <span className="text-brand">*</span>}
                </label>
              )}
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
  );
}
