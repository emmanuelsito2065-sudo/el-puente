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
    // Con `next start` detrás de un proxy (Caddy), `req.nextUrl` apunta a localhost:
    // la redirección se arma con el host y protocolo que recibió el proxy.
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? req.nextUrl.protocol.replace(":", "");
    const location = host ? `${proto}://${host}/login` : "/login";
    return new NextResponse(null, { status: 307, headers: { Location: location } });
  }
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
