"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { toggleItemAction } from "@/app/actions/training";
import { cn } from "@/lib/utils";

/** Casilla para palomear un tema aprendido (la marca queda con fecha y quién la puso). */
export function CheckItem({ id, done, title, detail, disabled }: { id: string; done: boolean; title: string; detail?: string; disabled?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [checked, setChecked] = React.useState(done);
  React.useEffect(() => setChecked(done), [done]);
  return (
    <label className={cn("flex items-start gap-3 py-2", !disabled && "cursor-pointer")}>
      <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#15803D]" checked={checked} disabled={disabled || busy}
        onChange={async (e) => {
          const next = e.target.checked;
          setChecked(next);
          setBusy(true);
          const r = await toggleItemAction({ id, done: next });
          setBusy(false);
          if (!r.ok) { setChecked(!next); toast.error(r.error); return; }
          router.refresh();
        }} />
      <span className="min-w-0">
        <span className={cn("block text-sm", checked && "text-muted line-through")}>{title}</span>
        {detail && <span className="block text-xs text-muted">{detail}</span>}
      </span>
    </label>
  );
}
