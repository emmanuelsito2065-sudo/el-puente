"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui";
import { InfoTip } from "@/components/shared/info-tip";
import { initials } from "@/lib/org-chart";

type UploadAction = (fd: FormData) => Promise<{ ok: boolean; error?: string; message?: string }>;
type RemoveAction = (i: { id: string }) => Promise<{ ok: boolean; error?: string }>;

/** Foto del colaborador en su expediente: vista previa, cargar/cambiar y quitar. */
export function EmployeePhoto({ employeeId, firstName, lastName, hasPhoto, canEdit, upload, remove }: {
  employeeId: string; firstName: string; lastName: string; hasPhoto: boolean; canEdit: boolean; upload: UploadAction; remove: RemoveAction;
}) {
  const router = useRouter();
  const input = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);
  const [v, setV] = React.useState(0);
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) return void toast.error("La foto excede 3 MB.");
    const fd = new FormData();
    fd.set("file", file);
    fd.set("employeeId", employeeId);
    setBusy(true);
    const r = await upload(fd);
    setBusy(false);
    if (!r.ok) return void toast.error(r.error);
    toast.success(r.message ?? "Foto actualizada.");
    setV((x) => x + 1);
    router.refresh();
  }
  async function onRemove() {
    if (!window.confirm("¿Quitar la foto? En el organigrama se mostrarán sus iniciales.")) return;
    setBusy(true);
    const r = await remove({ id: employeeId });
    setBusy(false);
    if (!r.ok) return void toast.error(r.error);
    toast.success("Foto quitada.");
    router.refresh();
  }
  return (
    <div className="flex items-center gap-4">
      <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-brand text-2xl font-semibold text-white shadow-card">
        {hasPhoto
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={`/api/foto-empleado/${employeeId}?v=${v}`} alt={`Foto de ${firstName}`} className="h-full w-full object-cover" />
          : initials(firstName, lastName)}
      </div>
      <div className="space-y-2 text-sm">
        <p className="flex items-center gap-1 font-medium">Foto del colaborador <InfoTip text="Foto real de la persona (de frente, bien iluminada). Aparece en su cuadro del organigrama. Si no tiene foto, se muestran sus iniciales." /></p>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <input ref={input} type="file" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" className="hidden" onChange={onFile} />
            <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => input.current?.click()}>
              {busy ? <Loader2 className="animate-spin" /> : <Camera />} {hasPhoto ? "Cambiar foto" : "Subir foto"}
            </Button>
            {hasPhoto && <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onRemove}><Trash2 /> Quitar</Button>}
          </div>
        )}
        <p className="text-xs text-muted">PNG, JPG o WEBP, máximo 3 MB.</p>
      </div>
    </div>
  );
}
