import { NextResponse } from "next/server";
import { getAuthContext } from "@/server/context";
import { readEmployeePhoto } from "@/modules/hr/photo";

/** Foto del colaborador. Exige sesión y permiso sobre la sucursal del colaborador. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const { id } = await params;
  const photo = await readEmployeePhoto(ctx, id);
  if (!photo) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  return new NextResponse(new Uint8Array(photo.data), {
    headers: {
      "Content-Type": photo.mime,
      "Content-Length": String(photo.data.length),
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
