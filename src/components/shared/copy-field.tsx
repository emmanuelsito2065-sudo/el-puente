"use client";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button, Input } from "@/components/ui";

export function CopyField({ value }: { value: string }) {
  return (
    <div className="flex gap-2">
      <Input readOnly value={value} aria-label="Enlace" onFocus={(e) => e.currentTarget.select()} />
      <Button variant="secondary" onClick={() => navigator.clipboard.writeText(value).then(() => toast.success("Enlace copiado."))}><Copy /> Copiar</Button>
    </div>
  );
}
