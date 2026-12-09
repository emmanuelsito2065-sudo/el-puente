"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus, Pencil } from "lucide-react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button, type ButtonProps, Textarea } from "@/components/ui";
import { EntityForm, type EntityFormProps, type ActionResultLike, type ServerAction } from "@/components/shared/entity-form";

export function FormDialog({
  title, description, triggerLabel, triggerIcon = "plus", triggerVariant = "primary", triggerSize, wide, ...formProps
}: EntityFormProps & { title: string; description?: string; triggerLabel: string; triggerIcon?: "plus" | "edit" | "none"; triggerVariant?: ButtonProps["variant"]; triggerSize?: ButtonProps["size"]; wide?: boolean }) {
  const [open, setOpen] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={triggerVariant} size={triggerSize}>
          {triggerIcon === "plus" && <Plus />}
          {triggerIcon === "edit" && <Pencil />}
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent title={title} description={description} wide={wide}>
        <EntityForm
          {...formProps}
          onSuccess={(d) => {
            setOpen(false);
            formProps.onSuccess?.(d);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/** Acción con confirmación explícita (archivar, aprobar, rechazar, revertir...). */
export function ConfirmAction({
  action, payload, label, title, message, confirmLabel = "Confirmar", variant = "secondary", size = "sm", reason, reasonRequired, reasonLabel = "Motivo", icon, redirectTo, redirectWithId,
}: {
  action: ServerAction;
  payload: Record<string, unknown>;
  label: string;
  title: string;
  message: string;
  confirmLabel?: string;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  reason?: boolean;
  reasonRequired?: boolean;
  reasonLabel?: string;
  icon?: React.ReactNode;
  redirectTo?: string;
  /** Agrega al final de redirectTo el id que devuelve la acción. */
  redirectWithId?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [text, setText] = React.useState("");
  async function run() {
    if (reasonRequired && !text.trim()) {
      toast.error(`${reasonLabel} es obligatorio.`);
      return;
    }
    setBusy(true);
    const res = await (action as unknown as (i: unknown) => Promise<ActionResultLike>)({ ...payload, reason: text || undefined });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(res.message ?? "Operación realizada.");
    setOpen(false);
    setText("");
    const newId = (res as { data?: { id?: string } }).data?.id;
    if (redirectTo) router.push(redirectWithId && newId ? `${redirectTo}${newId}` : redirectTo);
    else router.refresh();
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant} size={size}>
          {icon}
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent title={title}>
        <p className="text-sm text-muted">{message}</p>
        {reason && (
          <div className="mt-4">
            <label className="field-label" htmlFor="confirm-reason">{reasonLabel} {reasonRequired && <span className="text-brand">*</span>}</label>
            <Textarea id="confirm-reason" value={text} onChange={(e) => setText(e.target.value)} rows={3} />
          </div>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancelar</Button>
          <Button variant={variant === "danger" ? "danger" : "primary"} onClick={run} disabled={busy}>
            {busy && <Loader2 className="animate-spin" />}
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Botón que ejecuta una acción sin confirmación (operaciones no destructivas). */
export function ActionButton({ action, payload, label, variant = "secondary", size = "sm", successMessage }: { action: ServerAction; payload: Record<string, unknown>; label: string; variant?: ButtonProps["variant"]; size?: ButtonProps["size"]; successMessage?: string }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  return (
    <Button
      variant={variant}
      size={size}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const res = await (action as unknown as (i: unknown) => Promise<ActionResultLike>)(payload);
        setBusy(false);
        if (!res.ok) return void toast.error(res.error);
        toast.success(res.message ?? successMessage ?? "Listo.");
        router.refresh();
      }}
    >
      {busy && <Loader2 className="animate-spin" />}
      {label}
    </Button>
  );
}
