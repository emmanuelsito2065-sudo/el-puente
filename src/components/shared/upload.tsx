"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Upload } from "lucide-react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button, Input, Select, Textarea, type ButtonProps } from "@/components/ui";

type UploadAction = (fd: FormData) => Promise<{ ok: boolean; error?: string; message?: string }>;

export function UploadDialog({
  action, hidden, title = "Cargar documento", triggerLabel = "Cargar documento", triggerVariant = "secondary", triggerSize = "sm",
  categories, branches, showVisibility = true, defaultVisibility, accept = ".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx,.pptx,.txt,.csv", versionMode,
}: {
  action: UploadAction;
  hidden?: Record<string, string>;
  title?: string;
  triggerLabel?: string;
  triggerVariant?: ButtonProps["variant"];
  triggerSize?: ButtonProps["size"];
  categories?: { value: string; label: string }[];
  branches?: { value: string; label: string }[];
  showVisibility?: boolean;
  defaultVisibility?: string;
  accept?: string;
  versionMode?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={triggerVariant} size={triggerSize}><Upload /> {triggerLabel}</Button>
      </DialogTrigger>
      <DialogContent title={title} description="Formatos permitidos: PDF, imágenes, Office, texto. El archivo se almacena de forma privada y se valida su contenido.">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            for (const [k, v] of Object.entries(hidden ?? {})) fd.set(k, v);
            setBusy(true);
            const r = await action(fd);
            setBusy(false);
            if (!r.ok) return void toast.error(r.error);
            toast.success(r.message ?? "Archivo cargado.");
            setOpen(false);
            router.refresh();
          }}
        >
          <div>
            <label className="field-label" htmlFor="up-file">Archivo <span className="text-brand">*</span></label>
            <Input id="up-file" name="file" type="file" accept={accept} required className="h-auto py-1.5" />
          </div>
          {versionMode ? (
            <div><label className="field-label" htmlFor="up-note">Nota de la versión</label><Input id="up-note" name="changeNote" /></div>
          ) : (
            <>
              <div><label className="field-label" htmlFor="up-title">Título</label><Input id="up-title" name="title" placeholder="Si se deja vacío se usa el nombre del archivo" /></div>
              <div><label className="field-label" htmlFor="up-desc">Descripción</label><Textarea id="up-desc" name="description" rows={2} /></div>
              {categories && (
                <div><label className="field-label" htmlFor="up-cat">Categoría</label>
                  <Select id="up-cat" name="categoryId"><option value="">Sin categoría</option>{categories.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</Select></div>
              )}
              {branches && (
                <div><label className="field-label" htmlFor="up-br">Ámbito</label>
                  <Select id="up-br" name="branchId" required>{branches.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</Select></div>
              )}
              {showVisibility && (
                <div><label className="field-label" htmlFor="up-vis">Confidencialidad</label>
                  <Select id="up-vis" name="visibility" defaultValue={defaultVisibility ?? ""}>
                    <option value="">Predeterminada del módulo</option>
                    <option value="INTERNAL">Interno</option>
                    <option value="RESTRICTED">Restringido</option>
                    <option value="CONFIDENTIAL">Confidencial</option>
                  </Select></div>
              )}
            </>
          )}
          <div className="flex justify-end">
            <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Cargar</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
