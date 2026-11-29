import { NextResponse, type NextRequest } from "next/server";

const PUBLIC = ["/login", "/empleo", "/cuestionario", "/api/health", "/_next", "/favicon"];

/**
 * Filtro rápido: sin cookie de sesión no se entra a rutas privadas.
 * La validación real de la sesión y los permisos ocurre en el servidor (context.ts / authz.ts).
 */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const headers = new Headers(req.headers);
  headers.set("x-pathname", pathname);
  if (PUBLIC.some((p) => pathname.startsWith(p))) return NextResponse.next({ request: { headers } });
  if (!req.cookies.get("ep_session")) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
