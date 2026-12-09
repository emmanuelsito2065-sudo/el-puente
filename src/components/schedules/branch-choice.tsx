"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Store } from "lucide-react";
import { Card } from "@/components/ui";
import { setActiveBranch } from "@/app/actions/session";

/** Pide elegir sucursal: cada horario es de una sola sucursal (no se mezcla la gente de dos tiendas). */
export function BranchChoice({ branches }: { branches: { value: string; label: string }[] }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  return (
    <Card className="p-6">
      <p className="text-base font-semibold">¿De qué sucursal quiere ver el horario?</p>
      <p className="mt-1 text-sm text-muted">Cada sucursal tiene su propio horario y su propia gente. Elija una aquí (también puede cambiarla en el selector de sucursal de arriba).</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {branches.map((b) => (
          <button key={b.value} type="button" disabled={busy}
            onClick={async () => { setBusy(true); const r = await setActiveBranch({ branchId: b.value }); setBusy(false); if (!r.ok) { toast.error(r.error); return; } router.refresh(); }}
            className="flex items-center gap-3 rounded-lg border border-border p-4 text-left hover:border-brand hover:bg-canvas disabled:opacity-50">
            <Store className="h-5 w-5 text-brand" /> <span className="font-medium">{b.label}</span>
          </button>
        ))}
      </div>
    </Card>
  );
}
