"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Paperclip } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui";

type UploadAction = (fd: FormData) => Promise<{ ok: boolean; error?: string; message?: string }>;

/** Botón que abre el selector de archivos y sube de inmediato (sin formulario extra). */
export function FileButton({ action, hidden, label, accept, variant = "ghost", size = "sm" }: {
  action: UploadAction; hidden: Record<string, string>; label: string; accept: string; variant?: ButtonProps["variant"]; size?: ButtonProps["size"];
}) {
  const router = useRouter();
  const ref = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);
  return (
    <>
      <input ref={ref} type="file" accept={accept} className="hidden" aria-label={label}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          const fd = new FormData();
          fd.set("file", file);
          for (const [k, v] of Object.entries(hidden)) fd.set(k, v);
          setBusy(true);
          const r = await action(fd);
          setBusy(false);
          if (!r.ok) return void toast.error(r.error ?? "No se pudo subir el archivo.");
          toast.success(r.message ?? "Archivo agregado.");
          router.refresh();
        }} />
      <Button type="button" variant={variant} size={size} disabled={busy} onClick={() => ref.current?.click()}>
        {busy ? <Loader2 className="animate-spin" /> : <Paperclip />} {busy ? "Subiendo…" : label}
      </Button>
    </>
  );
}
