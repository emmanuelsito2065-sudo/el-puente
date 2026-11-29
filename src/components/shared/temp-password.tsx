"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, KeyRound } from "lucide-react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui";
import { EntityForm, type FieldDef, type ServerAction, type ActionResultLike } from "@/components/shared/entity-form";

function Reveal({ password, onDone }: { password: string; onDone: () => void }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Comparta esta contraseña temporal por un medio seguro. Solo se muestra una vez; el usuario deberá cambiarla al iniciar sesión.</p>
      <div className="flex items-center gap-2 rounded-md border border-border bg-canvas px-3 py-2 font-mono text-sm" data-testid="temp-password">
        <span className="flex-1 break-all">{password}</span>
        <Button size="sm" variant="ghost" onClick={() => navigator.clipboard.writeText(password).then(() => toast.success("Copiada."))} aria-label="Copiar"><Copy /></Button>
      </div>
      <div className="flex justify-end"><Button onClick={onDone}>Entendido</Button></div>
    </div>
  );
}

/** Formulario que, al terminar, muestra una contraseña temporal devuelta por el servidor. */
export function CreateWithPasswordDialog({ fields, action, triggerLabel, title, redirectBase }: { fields: FieldDef[]; action: ServerAction; triggerLabel: string; title: string; redirectBase?: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [result, setResult] = React.useState<{ id?: string; tempPassword: string } | null>(null);
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setResult(null); }}>
      <DialogTrigger asChild><Button>{triggerLabel}</Button></DialogTrigger>
      <DialogContent title={title}>
        {result ? (
          <Reveal password={result.tempPassword} onDone={() => { setOpen(false); setResult(null); if (redirectBase && result.id) router.push(`${redirectBase}${result.id}`); else router.refresh(); }} />
        ) : (
          <EntityForm fields={fields} action={action} successMessage="Usuario creado." onSuccess={(d) => setResult(d as { id?: string; tempPassword: string })} />
        )}
      </DialogContent>
    </Dialog>
  );
}

export function ResetPasswordButton({ action, userId }: { action: ServerAction; userId: string }) {
  const [open, setOpen] = React.useState(false);
  const [pw, setPw] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setPw(null); }}>
      <DialogTrigger asChild><Button variant="secondary" size="sm"><KeyRound /> Restablecer contraseña</Button></DialogTrigger>
      <DialogContent title="Restablecer contraseña">
        {pw ? <Reveal password={pw} onDone={() => setOpen(false)} /> : (
          <>
            <p className="text-sm text-muted">Se generará una contraseña temporal y se cerrarán todas las sesiones activas del usuario.</p>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button disabled={busy} onClick={async () => {
                setBusy(true);
                const r = await (action as unknown as (i: unknown) => Promise<ActionResultLike>)({ id: userId });
                setBusy(false);
                if (!r.ok) return void toast.error(r.error);
                setPw((r.data as { tempPassword: string }).tempPassword);
              }}>Restablecer</Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
