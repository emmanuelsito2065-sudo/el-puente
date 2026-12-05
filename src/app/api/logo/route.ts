import { NextResponse } from "next/server";
import { getAuthContext } from "@/server/context";
import { accessibleBranches } from "@/server/authz";
import { loadLogo } from "@/modules/organization/logo";

/**
 * Logo del ámbito solicitado (?sucursal=<id>; sin parámetro = empresa).
 * Exige sesión y acceso a la sucursal: nadie obtiene el logo de una sucursal ajena.
 */
export async function GET(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const branchId = new URL(req.url).searchParams.get("sucursal");
  if (branchId && !(await accessibleBranches(ctx)).some((b) => b.id === branchId)) {
    return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  }
  const logo = await loadLogo(ctx.orgId, branchId || null);
  if (!logo) return NextResponse.json({ error: "Sin logo" }, { status: 404 });
  return new NextResponse(new Uint8Array(logo.buffer), {
    headers: {
      "Content-Type": logo.mime,
      "Content-Length": String(logo.buffer.length),
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
