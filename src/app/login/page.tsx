import { redirect } from "next/navigation";
import { getAuthContext } from "@/server/context";
import { LoginForm } from "./login-form";

export const metadata = { title: "Iniciar sesión" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getAuthContext()) redirect("/panel");
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between bg-ink p-10 text-white lg:flex">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-md bg-brand font-bold">EP</span>
          <span className="font-semibold">El Puente Business Management</span>
        </div>
        <div>
          <p className="text-3xl font-semibold leading-tight">Dirección, administración y control<br />de toda la empresa en un solo lugar.</p>
          <p className="mt-4 max-w-md text-sm text-gray-300">Sucursales, personas, finanzas, estrategia y operación, con información confiable y trazable.</p>
        </div>
        <p className="text-xs text-gray-400">Dulcería y Abarrotes El Puente</p>
        <div className="absolute bottom-0 left-0 h-1 w-full bg-brand" />
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-md bg-brand font-bold text-white">EP</span>
          </div>
          <h1 className="text-2xl font-semibold">Iniciar sesión</h1>
          <p className="mt-1 text-sm text-muted">Ingrese con la cuenta asignada por la administración.</p>
          <div className="mt-8">
            <LoginForm />
          </div>
        </div>
      </div>
    </div>
  );
}
