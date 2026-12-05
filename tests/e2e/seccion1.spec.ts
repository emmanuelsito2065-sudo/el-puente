import { test, expect, type Page } from "@playwright/test";
import { PNG } from "pngjs";
import { readFileSync } from "node:fs";

/** Sección 1 (Dirección): logo, identidad guiada, formatos PDF con firmas, matriz de riesgos y gráfica de ventas. */
test.describe.configure({ mode: "serial" });
const ADMIN = { email: "admin@e2e.mx", password: "Admin-E2E-2026x" };
const SHOTS = process.env.E2E_SHOTS_DIR;
const dialog = (page: Page) => page.getByRole("dialog");
const field = (page: Page, name: string) => dialog(page).locator(`[id^="f-${name}-"]`).first();

async function login(page: Page) {
  await page.goto("/login");
  await page.fill("#email", ADMIN.email);
  await page.fill("#password", ADMIN.password);
  await page.click("button[type=submit]");
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
}

function pngBuffer(): Buffer {
  const png = new PNG({ width: 160, height: 80 });
  for (let i = 0; i < png.data.length; i += 4) { const x = (i / 4) % 160; png.data[i] = x < 80 ? 198 : 255; png.data[i + 1] = x < 80 ? 40 : 200; png.data[i + 2] = 40; png.data[i + 3] = 255; }
  return PNG.sync.write(png);
}

async function downloadPdf(page: Page, buttonName: string | RegExp, signatures: boolean) {
  await page.getByRole("button", { name: buttonName }).first().click();
  if (signatures) await dialog(page).getByLabel(/Incluir firmas/).check();
  const [dl] = await Promise.all([page.waitForEvent("download"), dialog(page).getByRole("button", { name: "Descargar" }).click()]);
  const file = await dl.path();
  expect(readFileSync(file!).subarray(0, 5).toString()).toBe("%PDF-");
  expect(dl.suggestedFilename()).toMatch(/\.pdf$/);
  return dl;
}

test("logo de la empresa: se sube y aparece arriba a la izquierda", async ({ page }) => {
  await login(page);
  await page.goto("/empresa");
  await page.locator('input[type=file][accept*="png"]').first().setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: pngBuffer() });
  await expect(page.locator('aside img[alt="Logo"]').first()).toBeVisible({ timeout: 20_000 });
  const src = await page.locator('aside img[alt="Logo"]').first().getAttribute("src");
  const res = await page.request.get(src!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/png");
  // Sin sesión no se entrega el logo
  const anon = await page.request.fetch(src!, { headers: { cookie: "" } });
  expect(anon.status()).toBe(401);
});

test("identidad guiada: redactar la misión, verla acomodada y descargar su PDF con firmas", async ({ page }) => {
  await login(page);
  await page.goto("/identidad");
  const details = page.locator("details", { hasText: "Redactar un elemento" });
  if (!(await details.evaluate((d) => (d as HTMLDetailsElement).open))) await details.locator("summary").click();
  await details.locator('[data-identity-type="MISSION"]').getByRole("button", { name: "Redactar" }).click();
  await expect(dialog(page)).toContainText("¿Qué hacemos, para quién lo hacemos");
  await field(page, "content").fill("Endulzar los momentos importantes de las familias de la región.\n\nOfrecemos surtido, buen precio y trato amable.");
  await dialog(page).getByRole("button", { name: "Guardar" }).click();
  await page.waitForURL(/\/identidad\/[a-z0-9]+/);
  await expect(page.locator("blockquote")).toContainText("Endulzar los momentos importantes");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/identidad-mision.png`, fullPage: true });
  await downloadPdf(page, "Descargar PDF", true);
});

test("estrategia: matriz de riesgos en pantalla y PDF de plan estratégico completo", async ({ page }) => {
  await login(page);
  await page.goto("/estrategia/riesgos");
  await expect(page.getByText("Cómo leer la matriz")).toBeVisible();
  await expect(page.getByText("25 · Alto")).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/riesgos.png`, fullPage: true });
  await downloadPdf(page, "Descargar PDF", false);
  await downloadPdf(page, /Plan estratégico completo/, true);
});

test("panel ejecutivo: gráfica de ventas con rango libre y agrupación", async ({ page }) => {
  await login(page);
  await page.goto("/panel?ventas_desde=2026-01-01&ventas_hasta=2026-12-31&ventas_por=month");
  await expect(page.getByRole("heading", { name: "Ventas" })).toBeVisible();
  await expect(page.locator('select[name="ventas_por"]')).toHaveValue("month");
  await expect(page.locator('input[name="ventas_desde"]')).toHaveValue("2026-01-01");
  // La base E2E tiene o no ventas aprobadas: se muestra la gráfica o el aviso, nunca datos inventados
  const empty = page.getByText("Sin ventas registradas en este periodo");
  const chart = page.locator('[role="img"][aria-label*="Ventas"]');
  await expect(empty.or(chart)).toBeVisible();
  // Un rango demasiado largo por días avisa en lugar de dibujar 1,000 barras
  await page.goto("/panel?ventas_desde=2026-01-01&ventas_hasta=2029-12-31&ventas_por=day");
  await expect(page.getByText(/El periodo es muy largo/)).toBeVisible();
  if (SHOTS) { await page.goto("/panel?ventas_desde=2026-01-01&ventas_hasta=2026-12-31&ventas_por=month"); await page.screenshot({ path: `${SHOTS}/panel-ventas.png`, fullPage: true }); }
});
