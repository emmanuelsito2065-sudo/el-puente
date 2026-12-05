import { describe, it, expect, beforeAll } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";
import { ensureSeed, makeUser, adminCtx } from "./helpers";
import { saveAnalysis, saveSwotItem, savePestelFactor, saveObjective, recordProgress, saveActionPlan, saveRisk } from "@/modules/strategy/service";
import { saveIdentity, setIdentityStatus } from "@/modules/identity/service";
import { saveLogo, resolveLogo } from "@/modules/organization/logo";
import {
  swotReport, pestelReport, objectiveReport, objectivesReport, plansReport, risksReport, overviewReport, identityReport, strategicPlanReport,
} from "@/modules/reports/strategy";
import { renderReport } from "@/server/pdf/render";
import { pdfBrand } from "@/server/pdf/brand";
import type { AuthContext } from "@/server/authz";
import type { Report } from "@/modules/reports/types";
import { analysisSchema, swotItemSchema, pestelFactorSchema, objectiveSchema, progressSchema, actionPlanSchema, riskSchema } from "@/modules/strategy/schemas";
import { identitySchema } from "@/modules/identity/schemas";

/** Si SAMPLE_PDF_DIR está definido, se guardan los PDF generados para revisarlos a mano. */
const SAMPLES = process.env.SAMPLE_PDF_DIR;
async function render(r: Report, orgId: string, signatures = false, name?: string) {
  const buf = await renderReport(r, orgId, { signatures });
  expect(buf.subarray(0, 5).toString()).toBe("%PDF-");
  if (SAMPLES && name) { mkdirSync(SAMPLES, { recursive: true }); writeFileSync(path.join(SAMPLES, name), buf); }
  return buf;
}

function logoPng(rgb: [number, number, number]): File {
  const png = new PNG({ width: 120, height: 60 });
  for (let y = 0; y < 60; y++) for (let x = 0; x < 120; x++) {
    const i = (y * 120 + x) * 4;
    const inside = x > 10 && x < 110 && y > 10 && y < 50;
    png.data[i] = inside ? rgb[0] : 255; png.data[i + 1] = inside ? rgb[1] : 255; png.data[i + 2] = inside ? rgb[2] : 255; png.data[i + 3] = 255;
  }
  return new File([new Uint8Array(PNG.sync.write(png))], "logo.png", { type: "image/png" });
}

let admin: AuthContext;
let juarezMgr: AuthContext;
let orgId = "", juarezId = "", principalId = "";
const ids: Record<string, string> = {};
const today = "2026-12-05";

beforeAll(async () => {
  const s = await ensureSeed();
  orgId = s.org.id; juarezId = s.juarez.id; principalId = s.principal.id;
  admin = await adminCtx();
  juarezMgr = { ...(await makeUser("BRANCH_MANAGER", juarezId)), activeBranchId: juarezId };

  await saveLogo(admin, null, logoPng([30, 60, 150]));
  await saveLogo(admin, juarezId, logoPng([200, 40, 40]));

  // Información de cada ámbito: corporativa, Juárez y Principal (esta última nunca debe verla Juárez)
  for (const [key, branch] of [["corp", "CORPORATE"], ["juarez", juarezId], ["principal", principalId]] as const) {
    const label = key === "corp" ? "Corporativo" : key === "juarez" ? "Juárez" : "Principal";
    const swot = await saveAnalysis(admin, "SWOT", analysisSchema.parse({ title: `FODA ${label}`, description: `Análisis de temporada para ${label}.`, analysisDate: today, branchId: branch }));
    ids[`swot_${key}`] = swot.id;
    const items: [string, string][] = [["STRENGTH", "Surtido amplio de dulces a granel"], ["STRENGTH", "Ubicación céntrica con alto flujo"], ["WEAKNESS", "Poco personal en horas pico"], ["OPPORTUNITY", "Temporada navideña y posadas"], ["THREAT", "Nueva tienda de conveniencia en la esquina"]];
    for (const [q, d] of items) await saveSwotItem(admin, swotItemSchema.parse({ analysisId: swot.id, quadrant: q as "STRENGTH", description: `${d} (${label})`, impact: "4", ownerUserId: null, evidence: "Ventas del último trimestre", actions: "Reforzar exhibición" }));
    const pestel = await saveAnalysis(admin, "PESTEL", analysisSchema.parse({ title: `PESTEL ${label}`, description: null, analysisDate: today, branchId: branch }));
    ids[`pestel_${key}`] = pestel.id;
    const cats = ["POLITICAL", "ECONOMIC", "SOCIAL", "TECHNOLOGICAL", "ECOLOGICAL", "LEGAL"] as const;
    for (const [n, c] of cats.entries()) await savePestelFactor(admin, pestelFactorSchema.parse({ analysisId: pestel.id, category: c, description: `Factor ${c.toLowerCase()} ${label}`, impact: String((n % 5) + 1), probability: String(5 - (n % 5)), response: "Monitorear mensualmente", ownerUserId: null }));
    const obj = await saveObjective(admin, objectiveSchema.parse({ title: `Aumentar ventas ${label}`, description: "Crecer en temporada alta.", indicator: "Ventas mensuales", unit: "$", baselineValue: "100000", targetValue: "150000", startDate: "2026-01-01", dueDate: "2026-12-31", ownerUserId: null, branchId: branch, departmentId: null, parentId: null, status: "ON_TRACK" }));
    ids[`obj_${key}`] = obj.id;
    await recordProgress(admin, progressSchema.parse({ objectiveId: obj.id, value: "125000", note: "Corte de noviembre" }));
    await saveActionPlan(admin, actionPlanSchema.parse({ title: `Campaña navideña ${label}`, description: "Subir ticket promedio", initiatives: "1. Exhibir canastas\n2. Promoción 3x2\n3. Volantes en la colonia", objectiveId: obj.id, ownerUserId: null, startDate: "2026-11-15", dueDate: "2026-12-31", budget: "15000.00", risks: "Desabasto de proveedor", results: null, branchId: branch, status: "ACTIVE" }));
    await saveRisk(admin, riskSchema.parse({ title: `Desabasto en temporada ${label}`, description: "Proveedor principal saturado.", probability: "4", impact: "5", mitigation: "Proveedor alterno\nPedido anticipado", ownerUserId: null, objectiveId: obj.id, projectId: null, branchId: branch, status: "MITIGATING" }));
    await saveRisk(admin, riskSchema.parse({ title: `Robo hormiga ${label}`, description: null, probability: "2", impact: "2", mitigation: "Inventario cíclico", ownerUserId: null, objectiveId: null, projectId: null, branchId: branch, status: "MONITORING" }));
    const mission = await saveIdentity(admin, identitySchema.parse({ type: "MISSION", title: `Misión ${label}`, content: `Endulzar los momentos de las familias de ${label}.\n\nOfrecemos surtido, precio justo y servicio amable.`, branchId: branch, changeNote: null }));
    await setIdentityStatus(admin, { id: mission.id, status: "PUBLISHED" });
    ids[`mission_${key}`] = mission.id;
    const draft = await saveIdentity(admin, identitySchema.parse({ type: "VALUES", title: `Valores borrador ${label}`, content: "Honestidad: decir la verdad\nServicio: atender con gusto", branchId: branch, changeNote: null }));
    ids[`draft_${key}`] = draft.id;
  }
  const values = await saveIdentity(admin, identitySchema.parse({ type: "VALUES", title: "Nuestros valores", content: "Honestidad: decimos la verdad siempre\nServicio: atendemos con gusto\nLimpieza: tienda impecable\nTrabajo en equipo: nos apoyamos", branchId: "CORPORATE", changeNote: null }));
  await setIdentityStatus(admin, { id: values.id, status: "PUBLISHED" });
  const history = await saveIdentity(admin, identitySchema.parse({ type: "HISTORY", title: "Nuestra historia", content: "Una empresa familiar.\n1998 - Apertura de la primera tienda\n2005 - Segunda sucursal\n2026 - Sistema de gestión", branchId: "CORPORATE", changeNote: null }));
  await setIdentityStatus(admin, { id: history.id, status: "PUBLISHED" });
  const colors = await saveIdentity(admin, identitySchema.parse({ type: "COLORS", title: "Colores", content: "Rojo Puente: #C62828 - letreros\nCrema: #FFF3E0 - fondos\nCafé: #4E342E - textos", branchId: "CORPORATE", changeNote: null }));
  await setIdentityStatus(admin, { id: colors.id, status: "PUBLISHED" });
  ids.values = values.id;
});

const text = (r: Report) => JSON.stringify(r);

describe("PDF: nunca se mezcla información entre sucursales", () => {
  it("un gerente de Juárez no puede descargar registros de otra sucursal", async () => {
    await expect(swotReport(juarezMgr, ids.swot_principal!)).rejects.toThrow();
    await expect(pestelReport(juarezMgr, ids.pestel_principal!)).rejects.toThrow();
    await expect(objectiveReport(juarezMgr, ids.obj_principal!)).rejects.toThrow();
    await expect(identityReport(juarezMgr, ids.mission_principal!)).rejects.toThrow();
  });

  it("sí puede descargar lo suyo y lo corporativo", async () => {
    expect(text(await swotReport(juarezMgr, ids.swot_juarez!))).toContain("Juárez");
    expect(text(await swotReport(juarezMgr, ids.swot_corp!))).toContain("Corporativo");
  });

  it("las listas y el plan completo solo contienen Juárez + corporativo", async () => {
    for (const r of [await objectivesReport(juarezMgr), await plansReport(juarezMgr), await risksReport(juarezMgr), await overviewReport(juarezMgr), await strategicPlanReport(juarezMgr)]) {
      const t = text(r);
      expect(t).not.toContain("Principal");
      expect(t).toContain("Juárez");
      expect(r.meta.logoBranchId).toBe(juarezId);
    }
  });

  it("en vista consolidada se usa el logo de la empresa; en sucursal, el de la sucursal", async () => {
    const consolidated = await objectivesReport(admin);
    expect(consolidated.meta.logoBranchId).toBeNull();
    expect(consolidated.meta.scopeLabel).toBe("Toda la empresa");
    expect((await resolveLogo(orgId, juarezId))?.ownerBranchId).toBe(juarezId);
    // Principal no tiene logo propio: usa el de la empresa
    expect((await resolveLogo(orgId, principalId))?.ownerBranchId).toBeNull();
    const red = await pdfBrand(orgId, juarezId);
    const blue = await pdfBrand(orgId, null);
    expect(red.color).not.toBe(blue.color);
  });

  it("el plan estratégico incluye solo identidad oficial (publicada)", async () => {
    const t = text(await strategicPlanReport(juarezMgr));
    expect(t).toContain("Misión Juárez");
    expect(t).not.toContain("Valores borrador");
  });

  it("un borrador solo lo descarga quien puede gestionarlo y va marcado como no oficial", async () => {
    const r = await identityReport(admin, ids.draft_corp!);
    expect(r.meta.draft).toBe(true);
    const employee = { ...(await makeUser("EMPLOYEE", juarezId)), activeBranchId: juarezId };
    await expect(identityReport(employee, ids.draft_corp!)).rejects.toThrow();
  });
});

describe("logos: cada sucursal el suyo", () => {
  it("un gerente no puede cambiar el logo de otra sucursal ni el de la empresa", async () => {
    await expect(saveLogo(juarezMgr, principalId, logoPng([0, 0, 0]))).rejects.toThrow();
    await expect(saveLogo(juarezMgr, null, logoPng([0, 0, 0]))).rejects.toThrow();
    expect((await resolveLogo(orgId, principalId))?.ownerBranchId).toBeNull();
  });

  it("rechaza archivos que no son imagen PNG/JPG aunque digan serlo", async () => {
    const fake = new File([new TextEncoder().encode("<svg>no soy png</svg>")], "logo.png", { type: "image/png" });
    await expect(saveLogo(admin, principalId, fake)).rejects.toThrow();
  });
});

describe("PDF: se generan correctamente", () => {
  it("todos los formatos producen un PDF válido, con y sin firmas", async () => {
    await render(await swotReport(juarezMgr, ids.swot_juarez!), orgId, true, "01-FODA.pdf");
    await render(await pestelReport(juarezMgr, ids.pestel_juarez!), orgId, false, "02-PESTEL.pdf");
    await render(await objectiveReport(juarezMgr, ids.obj_juarez!), orgId, true, "03-Objetivo-SMART.pdf");
    await render(await objectivesReport(juarezMgr), orgId, false, "04-Objetivos-SMART.pdf");
    await render(await plansReport(juarezMgr), orgId, false, "05-Planes-de-accion.pdf");
    await render(await risksReport(juarezMgr), orgId, false, "06-Riesgos.pdf");
    await render(await overviewReport(juarezMgr), orgId, false, "07-Avance-estrategico.pdf");
    await render(await identityReport(admin, ids.values!), orgId, false, "08-Identidad-Valores.pdf");
    await render(await identityReport(admin, ids.mission_corp!), orgId, true, "09-Identidad-Mision.pdf");
    await render(await strategicPlanReport(admin), orgId, true, "10-Plan-estrategico-empresa.pdf");
    await render(await strategicPlanReport(juarezMgr), orgId, false, "11-Plan-estrategico-Juarez.pdf");
  }, 120000);
});
