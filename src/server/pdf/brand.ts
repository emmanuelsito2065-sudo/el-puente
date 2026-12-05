/**
 * Identidad gráfica de un PDF: logo del ámbito (sucursal → empresa) y color principal derivado del logo.
 */
import "server-only";
import { PNG } from "pngjs";
import jpeg from "jpeg-js";
import { loadLogo } from "@/modules/organization/logo";
import { brandColorFromPixels, DEFAULT_PDF_COLOR } from "@/lib/pdf-color";

export interface PdfBrand {
  logo: { data: Buffer; format: "png" | "jpg" } | null;
  color: string;
}

function pixels(buf: Buffer, mime: string): { data: ArrayLike<number>; count: number } | null {
  try {
    if (mime === "image/png") {
      const png = PNG.sync.read(buf);
      return { data: png.data, count: png.width * png.height };
    }
    if (mime === "image/jpeg") {
      const img = jpeg.decode(buf, { useTArray: true, maxMemoryUsageInMB: 256 });
      return { data: img.data, count: img.width * img.height };
    }
  } catch {
    /* imagen no decodificable: se usa el color institucional */
  }
  return null;
}

export async function pdfBrand(orgId: string, branchId: string | null): Promise<PdfBrand> {
  const logo = await loadLogo(orgId, branchId);
  if (!logo) return { logo: null, color: DEFAULT_PDF_COLOR };
  const px = pixels(logo.buffer, logo.mime);
  // Se muestrean como máximo ~40 000 píxeles para que sea rápido con logos grandes.
  const color = px ? brandColorFromPixels(px.data, Math.max(1, Math.floor(px.count / 40000))) : DEFAULT_PDF_COLOR;
  return { logo: { data: logo.buffer, format: logo.mime === "image/png" ? "png" : "jpg" }, color };
}
