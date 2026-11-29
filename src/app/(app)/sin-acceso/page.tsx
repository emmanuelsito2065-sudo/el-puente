import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { buttonVariants } from "@/components/ui";

export const metadata = { title: "Sin acceso" };

export default function NoAccess() {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <ShieldAlert className="mx-auto h-10 w-10 text-brand" />
      <h1 className="mt-4 text-xl font-semibold">No tiene acceso a esta sección</h1>
      <p className="mt-2 text-sm text-muted">Su rol no incluye los permisos necesarios. Si considera que debería tener acceso, solicítelo a la administración.</p>
      <Link href="/panel" className={buttonVariants({ variant: "secondary", className: "mt-6" })}>Volver al inicio</Link>
    </div>
  );
}
