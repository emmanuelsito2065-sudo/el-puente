"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ImageIcon, Loader2, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui";

type UploadAction = (fd: FormData) => Promise<{ ok: boolean; error?: string; message?: string }>;
type RemoveAction = (i: { branchId: string | null }) => Promise<{ ok: boolean; error?: string }>;

/** Vista previa y carga del logo de la empresa o de una sucursal (PNG/JPG, máx. 2 MB). */
export function LogoUpload({ url, branchId, canEdit, upload, remove, ownLogo, fallbackNote }: {
  url: string | null;
  branchId: string | null;
  canEdit: boolean;
  upload: UploadAction;
  remove: RemoveAction;
  /** Si el logo mostrado pertenece a este ámbito (y no es el heredado de la empresa). */
  ownLogo: boolean;
  fallbackNote?: string;
}) {
  const router = useRouter();
  const input = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) return void toast.error("La imagen excede 2 MB.");
    const fd = new FormData();
    fd.set("file", file);
    if (branchId) fd.set("branchId", branchId);
    setBusy(true);
    const r = await upload(fd);
    setBusy(false);
    if (!r.ok) return void toast.error(r.error);
    toast.success(r.message ?? "Logo actualizado.");
    router.refresh();
  }

  async function onRemove() {
    if (!window.confirm("¿Quitar el logo? Se dejará de mostrar en el sistema y en los PDF.")) return;
    setBusy(true);
    const r = await remove({ branchId });
    setBusy(false);
    if (!r.ok) return void toast.error(r.error);
    toast.success("Logo quitado.");
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="flex h-20 w-40 items-center justify-center overflow-hidden rounded-md border border-border bg-white p-2">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="Logo" className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="flex flex-col items-center text-xs text-muted"><ImageIcon className="mb-1 h-5 w-5" />Sin logo</span>
        )}
      </div>
      <div className="space-y-2 text-sm">
        {!ownLogo && url && fallbackNote && <p className="text-muted">{fallbackNote}</p>}
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <input ref={input} type="file" accept=".png,.jpg,.jpeg,image/png,image/jpeg" className="hidden" onChange={onFile} />
            <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => input.current?.click()}>
              {busy ? <Loader2 className="animate-spin" /> : <Upload />} {ownLogo ? "Cambiar logo" : "Cargar logo"}
            </Button>
            {ownLogo && (
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onRemove}><Trash2 /> Quitar</Button>
            )}
          </div>
        )}
        <p className="text-xs text-muted">PNG o JPG, máximo 2 MB. Se muestra arriba a la izquierda del sistema y en los PDF.</p>
      </div>
    </div>
  );
}
