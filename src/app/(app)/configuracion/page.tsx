import { redirect } from "next/navigation";
import { requireUser } from "@/server/context";
import { can } from "@/server/authz";

export default async function ConfigIndex() {
  const ctx = await requireUser();
  if (can(ctx, "settings:view")) redirect("/configuracion/parametros");
  if (can(ctx, "users:view")) redirect("/configuracion/usuarios");
  if (can(ctx, "audit:view")) redirect("/configuracion/auditoria");
  redirect("/configuracion/respaldos");
}
