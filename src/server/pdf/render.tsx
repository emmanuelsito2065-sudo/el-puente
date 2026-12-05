import "server-only";
import * as React from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import type { Report } from "@/modules/reports/types";
import { pdfBrand, type PdfBrand } from "./brand";
import { ReportDocument } from "./documents";
import { deepPdfSafe } from "./text";

/** Convierte un reporte (ya filtrado por permisos) en PDF con el logo y color del ámbito. */
export async function renderReport(report: Report, orgId: string, opts: { signatures: boolean; brand?: PdfBrand }): Promise<Buffer> {
  const brand = opts.brand ?? (await pdfBrand(orgId, report.meta.logoBranchId));
  const safe = deepPdfSafe(report) as Report;
  return renderToBuffer(<ReportDocument report={safe} brand={brand} signatures={opts.signatures} />);
}
