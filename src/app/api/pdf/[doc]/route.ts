import { NextResponse } from "next/server";
import { getAuthContext } from "@/server/context";
import { AppError } from "@/server/errors";
import { logger } from "@/server/logger";
import { renderReport } from "@/server/pdf/render";
import {
  identityReport, objectiveReport, objectivesReport, overviewReport, pestelReport, plansReport, risksReport, strategicPlanReport, swotReport,
} from "@/modules/reports/strategy";
import { trainingReport, jobPosterReport, orgChartReport, positionDescriptionReport, scheduleIndividualReport, scheduleGeneralReport, responsibilitiesReport } from "@/modules/reports/people";
import type { AuthContext } from "@/server/authz";
import type { Report } from "@/modules/reports/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Loader = (ctx: AuthContext, id: string, q: URLSearchParams, receipt: boolean) => Promise<Report>;
const LOADERS: Record<string, { needsId: boolean; load: Loader }> = {
  foda: { needsId: true, load: swotReport },
  pestel: { needsId: true, load: pestelReport },
  objetivo: { needsId: true, load: objectiveReport },
  objetivos: { needsId: false, load: (c) => objectivesReport(c) },
  planes: { needsId: false, load: (c) => plansReport(c) },
  riesgos: { needsId: false, load: (c) => risksReport(c) },
  avance: { needsId: false, load: (c) => overviewReport(c) },
  identidad: { needsId: true, load: identityReport },
  "plan-estrategico": { needsId: false, load: (c) => strategicPlanReport(c) },
  // Sección 2 (Personas)
  organigrama: { needsId: false, load: (c) => orgChartReport(c) },
  capacitacion: { needsId: true, load: (c, id, _q, r) => trainingReport(c, id, r) },
  "cartel-vacante": { needsId: true, load: (c, id) => jobPosterReport(c, id) },
  responsabilidades: { needsId: true, load: (c, id, _q, r) => responsibilitiesReport(c, id, r) },
  "horario-individual": { needsId: true, load: scheduleIndividualReport },
  "horario-general": { needsId: false, load: (c, _id, q) => scheduleGeneralReport(c, q) },
  "descripcion-puesto": { needsId: false, load: (c, _id, q, r) => positionDescriptionReport(c, q, r) },
};

/**
 * Descarga de formatos PDF. Exige sesión; cada cargador aplica permisos y ámbito de sucursal,
 * así que un PDF nunca contiene información de otra sucursal.
 */
export async function GET(req: Request, { params }: { params: Promise<{ doc: string }> }) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const { doc } = await params;
  const entry = LOADERS[doc];
  if (!entry) return NextResponse.json({ error: "Formato no encontrado" }, { status: 404 });
  const url = new URL(req.url);
  const id = url.searchParams.get("id") ?? "";
  if (entry.needsId && !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return NextResponse.json({ error: "Falta el registro" }, { status: 400 });
  try {
    const report = await entry.load(ctx, id, url.searchParams, url.searchParams.get("recibi") === "1");
    const pdf = await renderReport(report, ctx.orgId, { signatures: url.searchParams.get("firmas") === "1" });
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Length": String(pdf.length),
        "Content-Disposition": `attachment; filename="${report.meta.fileName}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: e.message }, { status: e.status });
    logger.error("pdf_render_failed", { doc, error: e instanceof Error ? e.message : String(e) });
    return NextResponse.json({ error: "No se pudo generar el PDF" }, { status: 500 });
  }
}
