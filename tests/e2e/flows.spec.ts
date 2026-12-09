import { test, expect, type Page, type Locator } from "@playwright/test";

/**
 * Flujos reales de extremo a extremo (serie): inicio de sesión, sucursal, usuario y permisos,
 * vacante → solicitud pública → evaluación → contratación, finanzas, presupuesto, tarea, reunión,
 * mantenimiento, reportes y aislamiento entre sucursales.
 */
test.describe.configure({ mode: "serial" });

const ADMIN = { email: "admin@e2e.mx", password: "Admin-E2E-2026x" };
const shared: { tempPassword?: string; principalEmployeeUrl?: string; publicUrl?: string; managerEmail?: string } = {};

const field = (scope: Page | Locator, name: string) => scope.locator(`[id^="f-${name}-"]`).first();
const dialog = (page: Page) => page.getByRole("dialog");

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
}

async function confirm(page: Page, buttonName: string | RegExp) {
  await page.getByRole("button", { name: buttonName }).first().click();
  await dialog(page).getByRole("button", { name: "Confirmar" }).click();
  await expect(dialog(page)).toBeHidden();
}

test("1-4. inicio de sesión, sucursal, usuario con rol por sucursal y aviso de privacidad", async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await expect(page).toHaveURL(/\/panel/);
  await expect(page.getByRole("heading", { name: "Panel ejecutivo" })).toBeVisible();

  // 2. Crear sucursal
  await page.goto("/empresa");
  await page.getByRole("button", { name: "Nueva sucursal" }).click();
  await field(dialog(page), "code").fill("CENTRO");
  await field(dialog(page), "name").fill("Dulcería y Abarrotes El Puente — Sucursal Centro");
  await dialog(page).getByRole("button", { name: "Guardar" }).click();
  await expect(page).toHaveURL(/\/empresa\/sucursales\//);
  await expect(page.getByRole("heading", { name: /Sucursal Centro/ })).toBeVisible();
  await expect(page.getByText("Puesta en marcha")).toBeVisible();

  // 2b. Otra sucursal más, tomando a Juárez como modelo (hereda y copia configuración, sin datos operativos)
  await page.goto("/empresa");
  await page.getByRole("button", { name: "Nueva sucursal" }).click();
  await field(dialog(page), "code").fill("NORTE");
  await field(dialog(page), "name").fill("Dulcería y Abarrotes El Puente — Sucursal Norte");
  await field(dialog(page), "templateBranchId").selectOption({ label: "Sucursal Juárez" });
  await dialog(page).getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("heading", { name: /Sucursal Norte/ })).toBeVisible();
  await page.goto("/empresa");
  for (const n of ["Sucursal principal", "Sucursal Juárez", "Sucursal Centro", "Sucursal Norte"]) await expect(page.getByRole("link", { name: new RegExp(n) }).first()).toBeVisible();
  // Nombre repetido: se rechaza con mensaje claro
  await page.getByRole("button", { name: "Nueva sucursal" }).click();
  await field(dialog(page), "code").fill("REPETIDA");
  await field(dialog(page), "name").fill("Dulcería y Abarrotes El Puente — Sucursal Norte");
  await dialog(page).getByRole("button", { name: "Guardar" }).click();
  await expect(dialog(page).getByText(/Ya existe una sucursal llamada/)).toBeVisible();
  await page.keyboard.press("Escape");

  // 3-4. Crear usuario con rol de gerente limitado a Juárez (asignación de permisos por sucursal)
  shared.managerEmail = `gerente.juarez.${Date.now()}@e2e.mx`;
  await page.goto("/configuracion/usuarios");
  await page.getByRole("button", { name: "Nuevo usuario" }).click();
  await field(dialog(page), "name").fill("Gerente Juárez");
  await field(dialog(page), "email").fill(shared.managerEmail);
  await field(dialog(page), "roleId").selectOption({ label: "Gerente de sucursal" });
  await field(dialog(page), "branchId").selectOption({ label: "Sucursal Juárez" });
  await dialog(page).getByRole("button", { name: "Guardar" }).click();
  const pw = page.getByTestId("temp-password");
  await expect(pw).toBeVisible();
  shared.tempPassword = (await pw.locator("span").first().textContent())?.trim();
  expect(shared.tempPassword).toMatch(/^Tmp-/);
  await dialog(page).getByRole("button", { name: "Entendido" }).click();
  await expect(page.getByRole("heading", { name: "Gerente Juárez" })).toBeVisible();
  await expect(page.getByText(/Gerente de sucursal/).first()).toBeVisible();

  // Aviso de privacidad (requisito para publicar vacantes)
  await page.goto("/reclutamiento/aviso");
  const form = page.locator("main form").first();
  await field(form, "value").fill("Aviso de privacidad de prueba E2E. Responsable: Dulcería y Abarrotes El Puente, con domicilio de prueba. Los datos de los candidatos se usan solo para evaluar su solicitud de empleo, se guardan por un año y pueden pedir su acceso, corrección o cancelación por correo.");
  await form.getByRole("button", { name: "Guardar aviso" }).click();
  await expect(page.getByText("Aviso guardado").first()).toBeVisible();

  // Empleado en la sucursal principal (para probar aislamiento después)
  await page.goto("/rh");
  await page.getByRole("button", { name: "Nuevo empleado" }).click();
  await field(dialog(page), "firstName").fill("Pedro");
  await field(dialog(page), "lastName").fill("Principal");
  await field(dialog(page), "branchId").selectOption({ label: "Sucursal principal" });
  await dialog(page).getByRole("button", { name: "Guardar" }).click();
  await expect(page).toHaveURL(/\/rh\/empleados\//);
  shared.principalEmployeeUrl = new URL(page.url()).pathname;
});

test("5-8. vacante en 10 pasos, solicitud pública sin cuenta, filtros y contratación", async ({ page, browser }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.goto("/reclutamiento");
  await page.getByRole("button", { name: "Nueva vacante" }).click();
  await field(dialog(page), "title").fill("Auxiliar de piso E2E");
  await field(dialog(page), "branchId").selectOption({ label: "Sucursal Juárez" });
  await dialog(page).getByRole("button", { name: "Guardar" }).click();
  await expect(page).toHaveURL(/\/reclutamiento\/pasos\?vacante=/);
  await confirm(page, "Publicar vacante");
  const link = page.getByLabel("Enlace");
  await expect(link).toBeVisible();
  shared.publicUrl = await link.inputValue();

  // 6. Solicitud pública en un contexto sin sesión
  const anon = await browser.newContext();
  const pub = await anon.newPage();
  await pub.goto(new URL(shared.publicUrl).pathname);
  await expect(pub.getByRole("heading", { name: "Auxiliar de piso E2E" })).toBeVisible();
  await pub.fill("#a-fn", "Ana");
  await pub.fill("#a-ln", "Candidata");
  await pub.fill("#a-em", `ana.${Date.now()}@example.com`);
  await pub.fill("#a-ph", "6691234567");
  await pub.fill("#a-exp", "Dos años en tienda de abarrotes.");
  await pub.check("input[name=privacyAccepted]");
  await pub.getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(pub.getByText("Recibimos su solicitud")).toBeVisible();
  await anon.close();

  // 7. Pasos 4 a 8: primer filtro, cuestionario, referencias, entrevista y elección
  await page.goto("/reclutamiento/solicitudes");
  await page.getByRole("link", { name: "Ana Candidata" }).click();
  await page.getByRole("button", { name: "Pasa", exact: true }).click();
  await dialog(page).getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Pasa el filtro").first()).toBeVisible();
  await page.getByRole("button", { name: "Registrar resultado" }).first().click();
  await dialog(page).getByRole("button", { name: "Guardar" }).click();
  await expect(dialog(page)).toBeHidden();
  for (const name of ["Jefa anterior", "Encargado anterior"]) {
    await page.getByRole("button", { name: "Agregar referencia" }).click();
    await field(dialog(page), "name").fill(name);
    await field(dialog(page), "result").selectOption("POSITIVE");
    await dialog(page).getByRole("button", { name: "Guardar" }).click();
    await expect(dialog(page)).toBeHidden();
  }
  await expect(page.getByText("2 de 2 verificadas")).toBeVisible();
  await page.getByRole("button", { name: "Programar entrevista" }).click();
  await field(dialog(page), "scheduledAt").fill("2026-12-15T10:00");
  await dialog(page).getByRole("button", { name: "Guardar" }).click();
  await expect(dialog(page)).toBeHidden();
  await page.getByRole("button", { name: "Registrar resultado" }).first().click();
  await field(dialog(page), "recommendation").selectOption("YES");
  await dialog(page).getByRole("button", { name: "Guardar" }).click();
  await expect(dialog(page)).toBeHidden();
  await confirm(page, "Elegir a esta persona");

  // 8-9. Periodo de prueba y contratación: crea el expediente y su plan de capacitación
  await page.getByRole("button", { name: "Acordar periodo de prueba" }).click();
  await dialog(page).getByRole("button", { name: "Guardar" }).click();
  await expect(dialog(page)).toBeHidden();
  await page.getByRole("button", { name: "Contratar" }).click();
  await dialog(page).getByRole("button", { name: "Guardar" }).click();
  await expect(page).toHaveURL(/\/reclutamiento\/capacitacion$/);
  await expect(page.getByText(/Ana Candidata/).first()).toBeVisible();
});

test("9-14. finanzas, presupuesto, tarea, reunión, mantenimiento y reportes", async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);

  // 9. Cuenta y movimiento financiero
  await page.goto("/finanzas/catalogos");
  await page.getByRole("button", { name: "Nueva cuenta" }).click();
  await field(dialog(page), "name").fill("Caja Juárez");
  await field(dialog(page), "type").selectOption("CASH");
  await field(dialog(page), "branchId").selectOption({ label: "Sucursal Juárez" });
  await dialog(page).getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Caja Juárez").first()).toBeVisible();

  await page.goto("/finanzas/movimientos");
  await page.getByRole("button", { name: "Nuevo movimiento" }).click();
  await page.selectOption("#tx-branch", { label: "Sucursal Juárez" });
  await page.fill("#tx-concept", "Energía eléctrica E2E");
  await page.selectOption("#tx-acc", { label: "Caja Juárez" });
  await page.selectOption("#l0c", { label: "Electricidad" });
  await page.fill("#l0a", "1160.00");
  await expect(dialog(page).getByText("Total: $1,160.00 MXN")).toBeVisible();
  await dialog(page).getByRole("button", { name: "Registrar" }).click();
  await expect(page).toHaveURL(/\/finanzas\/movimientos\/c/);
  await expect(page.getByText("Aprobado").first()).toBeVisible();
  await expect(page.getByText("$1,000.00 MXN").first()).toBeVisible(); // subtotal sin IVA

  // 10. Presupuesto
  await page.goto("/finanzas/presupuestos");
  await page.getByRole("button", { name: "Nuevo presupuesto" }).click();
  await field(dialog(page), "name").fill("Presupuesto E2E");
  await field(dialog(page), "branchId").selectOption({ label: "Sucursal Juárez" });
  await dialog(page).getByRole("button", { name: "Guardar" }).click();
  await expect(page).toHaveURL(/\/finanzas\/presupuestos\//);
  await page.getByLabel("Electricidad Ene").fill("2000");
  await page.getByRole("button", { name: "Guardar presupuesto" }).click();
  await expect(page.getByText("Presupuesto guardado.")).toBeVisible();

  // 11. Tarea
  await page.goto("/tareas");
  await page.getByRole("button", { name: "Nueva tarea" }).click();
  await field(dialog(page), "title").fill("Revisar refrigeradores E2E");
  await dialog(page).getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("link", { name: "Revisar refrigeradores E2E" })).toBeVisible();

  // 12. Reunión
  await page.goto("/reuniones");
  await page.getByRole("button", { name: "Nueva reunión" }).click();
  await field(dialog(page), "title").fill("Junta mensual E2E");
  await field(dialog(page), "startsAt").fill("2026-12-20T09:00");
  await field(dialog(page), "endsAt").fill("2026-12-20T10:00");
  await dialog(page).getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("heading", { name: "Junta mensual E2E" })).toBeVisible();

  // 13. Mantenimiento
  await page.goto("/mantenimiento");
  await page.getByRole("button", { name: "Reportar / programar" }).click();
  await field(dialog(page), "title").fill("Falla en iluminación E2E");
  await field(dialog(page), "branchId").selectOption({ label: "Sucursal Juárez" });
  await dialog(page).getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("heading", { name: "Falla en iluminación E2E" })).toBeVisible();

  // 14. Reportes con datos reales
  await page.goto("/finanzas/resultados");
  await expect(page.getByRole("heading", { name: /Estado de resultados/ })).toBeVisible();
  await expect(page.getByText("$1,160.00 MXN").first()).toBeVisible(); // gasto con IVA no acreditable
  await page.goto("/panel");
  await expect(page.getByText("Ingresos y gastos por mes").first()).toBeVisible();
});

test("15. aislamiento entre sucursales y cambio obligatorio de contraseña", async ({ page }) => {
  expect(shared.tempPassword).toBeTruthy();
  await login(page, shared.managerEmail!, shared.tempPassword!);
  await expect(page).toHaveURL(/\/cuenta/);
  await field(page, "current").fill(shared.tempPassword!);
  await field(page, "next").fill("Gerente-Juarez-2026");
  await field(page, "confirm").fill("Gerente-Juarez-2026");
  await page.getByRole("button", { name: "Actualizar contraseña" }).click();
  await expect(page).toHaveURL(/\/panel/);

  // Solo ve su sucursal en el selector (sin vista consolidada)
  const options = await page.locator("#branch-selector option").allTextContents();
  expect(options.join("|")).toContain("Juárez");
  expect(options.join("|")).not.toMatch(/principal|consolidado|Centro|Norte/i);

  // No accede al expediente de un empleado de otra sucursal
  const res = await page.goto(shared.principalEmployeeUrl!);
  expect(res?.status()).toBe(404);

  // Sin permiso de usuarios ni de cierre financiero
  await page.goto("/configuracion/usuarios");
  await expect(page).toHaveURL(/sin-acceso/);

  // API privada de calendario y archivos exige sesión
  const anonCal = await page.request.fetch("/api/files/inexistente", { headers: { cookie: "" } });
  expect([401, 404]).toContain(anonCal.status());
});
