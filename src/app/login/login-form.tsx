"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button, Input } from "@/components/ui";
import { loginAction } from "@/app/actions/session";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setBusy(true);
        setError(null);
        const r = await loginAction({ email: String(fd.get("email") ?? ""), password: String(fd.get("password") ?? "") });
        setBusy(false);
        if (!r.ok) return setError(r.error);
        router.push(r.data?.mustChangePassword ? "/cuenta?forzar=1" : "/panel");
        router.refresh();
      }}
    >
      <div>
        <label htmlFor="email" className="field-label">Correo electrónico</label>
        <Input id="email" name="email" type="email" autoComplete="username" required />
      </div>
      <div>
        <label htmlFor="password" className="field-label">Contraseña</label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {error && <p role="alert" className="rounded-md bg-negative-soft px-3 py-2 text-sm text-negative">{error}</p>}
      <Button type="submit" className="w-full" size="lg" disabled={busy}>
        {busy && <Loader2 className="animate-spin" />} Entrar
      </Button>
    </form>
  );
}
