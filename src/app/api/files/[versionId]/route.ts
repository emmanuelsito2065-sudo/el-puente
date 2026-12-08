import { NextResponse } from "next/server";
import { getAuthContext } from "@/server/context";
import { readDocumentVersion } from "@/server/services/documents";
import { AppError } from "@/server/errors";
import { logger } from "@/server/logger";

/** Descarga privada: valida sesión y permisos en cada solicitud. No hay enlaces públicos permanentes. */
export async function GET(req: Request, { params }: { params: Promise<{ versionId: string }> }) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const { versionId } = await params;
  try {
    const f = await readDocumentVersion(ctx, versionId);
    const inline = new URL(req.url).searchParams.get("inline") === "1" && (f.mimeType.startsWith("image/") || f.mimeType.startsWith("video/") || f.mimeType === "application/pdf");
    return new NextResponse(new Uint8Array(f.data), {
      headers: {
        "Content-Type": f.mimeType,
        "Content-Length": String(f.data.length),
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.fileName)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: e.message }, { status: e.status });
    logger.error("file_download_failed", { versionId, err: e });
    return NextResponse.json({ error: "Error al obtener el archivo" }, { status: 500 });
  }
}
