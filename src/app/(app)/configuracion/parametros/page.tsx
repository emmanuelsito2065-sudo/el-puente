import { requirePage } from "@/server/context";
import { can } from "@/server/authz";
import { Card, Badge } from "@/components/ui";
import { Section } from "@/components/shared/page";
import { FormDialog, ConfirmAction } from "@/components/shared/dialogs";
import { ListFilters } from "@/components/shared/filters";
import { setSettingAction, resetSettingAction } from "@/app/actions/settings";
import { listResolvedSettings, settingHistory } from "@/server/services/settings";
import { branchOptions, branchNameMap, userNameMap } from "@/server/services/lookups";
import { label, tone } from "@/lib/labels";
import { formatDateTime } from "@/lib/dates";
import type { FieldDef } from "@/components/shared/entity-form";

export const metadata = { title: "Parámetros" };

function show(v: unknown, input: string) {
  if (input === "boolean") return v ? "Sí" : "No";
  if (input === "money") return `$${v} MXN`;
  if (v === "" || v === null || v === undefined) return <span className="text-muted">Sin definir</span>;
  const s = String(v);
  return s.length > 120 ? `${s.slice(0, 120)}…` : s;
}

function fieldFor(s: { label: string; input: string; options?: { value: string; label: string }[] }): FieldDef {
  if (s.input === "boolean") return { name: "value", label: s.label, type: "select", options: [{ value: "true", label: "Sí" }, { value: "false", label: "No" }], required: true };
  if (s.input === "select") return { name: "value", label: s.label, type: "select", options: s.options, required: true };
  if (s.input === "textarea") return { name: "value", label: s.label, type: "textarea", rows: 10 };
  return { name: "value", label: s.label, type: s.input === "number" ? "number" : s.input === "money" ? "money" : "text" };
}

export default async function ParametersPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const ctx = await requirePage("settings:view");
  const sp = await searchParams;
  const opts = await branchOptions(ctx, "settings:view");
  const branchId = sp.sucursal && opts.some((o) => o.value === sp.sucursal) ? sp.sucursal : null;
  const [settings, history, bmap, umap] = await Promise.all([listResolvedSettings(ctx.orgId, branchId), settingHistory(ctx.orgId), branchNameMap(ctx.orgId), userNameMap(ctx.orgId)]);
  const groups = [...new Set(settings.map((s) => s.group))];
  const pendingNotice = !settings.find((s) => s.key === "recruitment.privacyNotice")?.value;
  return (
    <div className="space-y-6">
      <Card>
        <div className="border-b border-border px-4 py-3 text-sm text-muted">
          <p><strong className="text-ink">Herencia:</strong> el valor corporativo aplica a todas las sucursales. Una sucursal solo usa un valor distinto si se registra una <em>excepción explícita</em>; al cambiar el valor corporativo, las excepciones se conservan y no se sobrescriben.</p>
        </div>
        <ListFilters filters={[{ name: "sucursal", label: "Ver como sucursal", type: "select", options: opts }]} />
      </Card>
      {pendingNotice && (
        <div role="alert" className="rounded-md border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning">
          <strong>Pendiente:</strong> el aviso de privacidad para candidatos no está configurado. Los formularios públicos de empleo no aceptarán solicitudes hasta que la dirección lo registre (Reclutamiento › Aviso de privacidad).
        </div>
      )}
      {groups.map((g) => (
        <Section key={g} title={g} flush>
          <ul className="divide-y divide-border">
            {settings.filter((s) => s.group === g).map((s) => {
              const canCorp = can(ctx, "settings:manage", null);
              const canBranch = !!branchId && s.overridable && can(ctx, "settings:manage", branchId);
              return (
                <li key={s.key} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium">{s.label}</p>
                      <Badge tone={tone("SettingSource", s.source)}>{label("SettingSource", s.source)}</Badge>
                      {!s.overridable && <Badge>Solo corporativo</Badge>}
                    </div>
                    <p className="mt-0.5 text-xs text-muted">{s.description}</p>
                    <p className="mt-2 text-sm">Valor efectivo: <span className="font-medium">{show(s.value, s.input)}</span></p>
                    {branchId && s.source === "BRANCH_OVERRIDE" && <p className="text-xs text-muted">Valor corporativo: {show(s.corporateValue, s.input)}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {canCorp && (
                      <FormDialog title={`Valor corporativo: ${s.label}`} triggerLabel="Editar corporativo" triggerIcon="edit" triggerVariant="secondary" triggerSize="sm" columns={1}
                        action={setSettingAction} hidden={{ key: s.key, branchId: null }}
                        defaultValues={{ value: s.input === "boolean" ? String(s.corporateValue) : String(s.corporateValue ?? "") }}
                        fields={[fieldFor(s), { name: "reason", label: "Motivo del cambio" }]} />
                    )}
                    {canBranch && (
                      <FormDialog title={`Excepción para ${bmap.get(branchId!)}`} description="Esta sucursal dejará de heredar el valor corporativo para este parámetro." triggerLabel={s.source === "BRANCH_OVERRIDE" ? "Editar excepción" : "Crear excepción"} triggerIcon="none" triggerVariant="secondary" triggerSize="sm" columns={1}
                        action={setSettingAction} hidden={{ key: s.key, branchId }}
                        defaultValues={{ value: s.input === "boolean" ? String(s.value) : String(s.value ?? "") }}
                        fields={[fieldFor(s), { name: "reason", label: "Justificación de la excepción", required: true }]} />
                    )}
                    {canBranch && s.source === "BRANCH_OVERRIDE" && (
                      <ConfirmAction action={resetSettingAction} payload={{ key: s.key, branchId }} label="Volver a heredar" title="Eliminar excepción" message="La sucursal volverá a usar el valor corporativo." reason />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>
      ))}
      <Section title="Historial de cambios de configuración" flush>
        {history.length === 0 ? <p className="p-5 text-sm text-muted">Sin cambios registrados.</p> : (
          <ul className="divide-y divide-border text-sm">
            {history.slice(0, 30).map((h) => (
              <li key={h.id} className="px-5 py-2">
                <span className="font-medium">{h.key}</span> · {h.action === "SET" ? "Valor corporativo" : h.action === "OVERRIDE" ? `Excepción en ${bmap.get(h.branchId ?? "")}` : `Excepción eliminada en ${bmap.get(h.branchId ?? "")}`}
                {" · "}<span className="text-muted">{h.changedById ? umap.get(h.changedById) : "Sistema"} · {formatDateTime(h.createdAt)}{h.reason ? ` · ${h.reason}` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
