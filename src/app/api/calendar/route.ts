import { NextResponse } from "next/server";
import { getAuthContext } from "@/server/context";
import { can } from "@/server/authz";
import { calendarFeed } from "@/modules/work/calendar-feed";

export const dynamic = "force-dynamic";

/** Fuente JSON para FullCalendar. Valida sesión y permisos; rango máximo de 400 días. */
export async function GET(req: Request) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  if (!can(ctx, "calendar:view")) return NextResponse.json({ error: "Sin acceso" }, { status: 403 });
  const url = new URL(req.url);
  const from = new Date(url.searchParams.get("start") ?? "");
  const to = new Date(url.searchParams.get("end") ?? "");
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from || to.getTime() - from.getTime() > 400 * 86400000) {
    return NextResponse.json({ error: "Rango inválido" }, { status: 400 });
  }
  const sources = url.searchParams.get("fuentes")?.split(",").filter(Boolean);
  const events = await calendarFeed(ctx, from, to, sources);
  return NextResponse.json(events, { headers: { "Cache-Control": "private, no-store" } });
}
