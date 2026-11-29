/**
 * Seed idempotente: crea SOLO la estructura base necesaria para operar.
 * No crea empleados, movimientos financieros ni indicadores ficticios.
 *   - Organización y sucursales iniciales (Principal y Juárez)
 *   - Catálogo de permisos y roles del sistema
 *   - Superadministrador inicial (credenciales desde variables de entorno)
 *   - Catálogos: categorías financieras, configuraciones de IVA, categorías documentales,
 *     categorías de calendario, plantilla de evaluación y cuestionario inicial de 40 preguntas
 */
import "dotenv/config";
import { PrismaClient, type CategoryKind, type StatementGroup, type TaxTreatment } from "@prisma/client";
import { hashPassword, passwordPolicyErrors } from "../src/server/auth/password";
import { permissionCatalog, DEFAULT_ROLES } from "../src/lib/permissions";
import { DEFAULT_QUESTIONNAIRE } from "./seed-data/questionnaire";

const db = new PrismaClient();

export async function seed(prisma: PrismaClient = db, opts: { adminEmail?: string; adminPassword?: string; quiet?: boolean } = {}) {
  const log = (...a: unknown[]) => !opts.quiet && console.log(...a);

  // 1. Organización
  let org = await prisma.organization.findFirst();
  if (!org) {
    org = await prisma.organization.create({
      data: { name: "Dulcería y Abarrotes El Puente", timezone: "America/Mazatlan", currency: "MXN", locale: "es-MX" },
    });
    log("✔ Organización creada");
  }

  // 2. Sucursales iniciales
  const branches = [
    { code: "PRINCIPAL", name: "Dulcería y Abarrotes El Puente — Sucursal principal" },
    { code: "JUAREZ", name: "Dulcería y Abarrotes El Puente — Sucursal Juárez" },
  ];
  for (const b of branches) {
    await prisma.branch.upsert({
      where: { organizationId_code: { organizationId: org.id, code: b.code } },
      create: { organizationId: org.id, ...b },
      update: {},
    });
  }
  log("✔ Sucursales iniciales");

  // 3. Permisos
  const catalog = permissionCatalog();
  for (const p of catalog) {
    await prisma.permission.upsert({ where: { key: p.key }, create: p, update: { module: p.module, action: p.action, description: p.description } });
  }
  const perms = await prisma.permission.findMany();
  const permId = new Map(perms.map((p) => [p.key, p.id]));
  log(`✔ ${catalog.length} permisos sincronizados`);

  // 4. Roles del sistema (se sincronizan sus permisos con el catálogo)
  for (const r of DEFAULT_ROLES) {
    const role = await prisma.role.upsert({
      where: { organizationId_key: { organizationId: org.id, key: r.key } },
      create: { organizationId: org.id, key: r.key, name: r.name, description: r.description, level: r.level, isSystem: true },
      update: { name: r.name, description: r.description, level: r.level, isSystem: true },
    });
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({ data: r.permissions.map((k) => ({ roleId: role.id, permissionId: permId.get(k)! })) });
  }
  log(`✔ ${DEFAULT_ROLES.length} roles del sistema`);

  // 5. Superadministrador
  const adminEmail = (opts.adminEmail ?? process.env.SEED_ADMIN_EMAIL ?? "").toLowerCase();
  const adminPassword = opts.adminPassword ?? process.env.SEED_ADMIN_PASSWORD ?? "";
  if (adminEmail) {
    const exists = await prisma.user.findUnique({ where: { email: adminEmail } });
    if (!exists) {
      const errs = passwordPolicyErrors(adminPassword);
      if (errs.length) throw new Error(`SEED_ADMIN_PASSWORD no cumple la política: ${errs.join(" ")}`);
      const superRole = await prisma.role.findUniqueOrThrow({ where: { organizationId_key: { organizationId: org.id, key: "SUPERADMIN" } } });
      await prisma.user.create({
        data: {
          organizationId: org.id, email: adminEmail, name: "Superadministrador", passwordHash: await hashPassword(adminPassword),
          mustChangePassword: process.env.APP_ENV === "production",
          roles: { create: { roleId: superRole.id, branchId: null, scopeKey: "ORG" } },
        },
      });
      log(`✔ Superadministrador creado: ${adminEmail}`);
    }
  }

  // 6. Configuraciones fiscales (IVA). Ajustables por la dirección y su contador.
  const taxes: { name: string; treatment: TaxTreatment; rate: string; isDefault?: boolean; notes: string }[] = [
    { name: "IVA 16%", treatment: "TAXED", rate: "0.1600", isDefault: true, notes: "Tasa general." },
    { name: "IVA 8% región fronteriza", treatment: "TAXED", rate: "0.0800", notes: "Solo si la sucursal cumple los requisitos del estímulo fiscal de región fronteriza." },
    { name: "Tasa 0%", treatment: "ZERO_RATE", rate: "0", notes: "P. ej. ciertos alimentos no procesados. Verifique con su contador." },
    { name: "Exento", treatment: "EXEMPT", rate: "0", notes: "Operación exenta de IVA." },
    { name: "No objeto de impuesto", treatment: "NOT_SUBJECT", rate: "0", notes: "Operación no objeto de IVA (p. ej. sueldos, préstamos)." },
  ];
  for (const t of taxes) {
    const exists = await prisma.taxConfiguration.findFirst({ where: { organizationId: org.id, name: t.name } });
    if (!exists) await prisma.taxConfiguration.create({ data: { organizationId: org.id, ...t, isDefault: !!t.isDefault } });
  }

  // 7. Categorías financieras
  const cats: { name: string; kind: CategoryKind; group: StatementGroup }[] = [
    { name: "Ingresos por ventas (registro administrativo)", kind: "INCOME", group: "REVENUE" },
    { name: "Ventas de mayoreo (registro administrativo)", kind: "INCOME", group: "REVENUE" },
    { name: "Devoluciones y descuentos sobre ventas", kind: "INCOME", group: "SALES_RETURNS" },
    { name: "Otros ingresos", kind: "INCOME", group: "OTHER_INCOME" },
    { name: "Intereses ganados", kind: "INCOME", group: "OTHER_INCOME" },
    { name: "Compras de mercancía para reventa", kind: "EXPENSE", group: "COST_OF_SALES" },
    { name: "Fletes sobre compras", kind: "EXPENSE", group: "COST_OF_SALES" },
    { name: "Sueldos y compensaciones", kind: "EXPENSE", group: "OPERATING_EXPENSE" },
    { name: "Bonos al personal", kind: "EXPENSE", group: "OPERATING_EXPENSE" },
    { name: "Renta", kind: "EXPENSE", group: "OPERATING_EXPENSE" },
    { name: "Servicios", kind: "EXPENSE", group: "OPERATING_EXPENSE" },
    { name: "Electricidad", kind: "EXPENSE", group: "OPERATING_EXPENSE" },
    { name: "Agua", kind: "EXPENSE", group: "OPERATING_EXPENSE" },
    { name: "Internet y telefonía", kind: "EXPENSE", group: "OPERATING_EXPENSE" },
    { name: "Mantenimiento", kind: "EXPENSE", group: "OPERATING_EXPENSE" },
    { name: "Transporte", kind: "EXPENSE", group: "OPERATING_EXPENSE" },
    { name: "Publicidad", kind: "EXPENSE", group: "OPERATING_EXPENSE" },
    { name: "Papelería", kind: "EXPENSE", group: "OPERATING_EXPENSE" },
    { name: "Honorarios", kind: "EXPENSE", group: "OPERATING_EXPENSE" },
    { name: "Seguridad", kind: "EXPENSE", group: "OPERATING_EXPENSE" },
    { name: "Otros gastos administrativos", kind: "EXPENSE", group: "OPERATING_EXPENSE" },
    { name: "Comisiones bancarias", kind: "EXPENSE", group: "OTHER_EXPENSE" },
    { name: "Intereses pagados", kind: "EXPENSE", group: "OTHER_EXPENSE" },
    { name: "ISR / impuestos sobre la utilidad", kind: "EXPENSE", group: "INCOME_TAX" },
  ];
  for (const c of cats) {
    await prisma.financialCategory.upsert({
      where: { organizationId_kind_name: { organizationId: org.id, kind: c.kind, name: c.name } },
      create: { organizationId: org.id, name: c.name, kind: c.kind, statementGroup: c.group },
      update: {},
    });
  }

  // 8. Categorías documentales
  const docCats = [
    ["corporativos", "Corporativos"], ["legales", "Legales"], ["administrativos", "Administrativos"], ["recursos-humanos", "Recursos humanos"],
    ["finanzas", "Finanzas"], ["operaciones", "Operaciones"], ["procedimientos", "Procedimientos"], ["marketing", "Marketing"],
    ["estrategia", "Estrategia"], ["sucursales", "Sucursales"],
  ];
  for (const [slug, name] of docCats) {
    await prisma.documentCategory.upsert({ where: { organizationId_slug: { organizationId: org.id, slug: slug! } }, create: { organizationId: org.id, slug: slug!, name: name! }, update: {} });
  }

  // 9. Categorías de calendario (colores de referencia; personalizables)
  const calCats = [
    ["INCOME", "Ingresos", "#15803D"], ["EXPENSE", "Egresos", "#DC2626"], ["PENDING", "Pendientes", "#2563EB"], ["DUE_SOON", "Próximos vencimientos", "#D97706"],
    ["MEETING", "Reuniones", "#7C3AED"], ["MAINTENANCE", "Mantenimiento", "#0E7490"], ["INTERVIEW", "Entrevistas", "#DB2777"], ["CLOSING", "Cierres financieros", "#171717"],
    ["TRAINING", "Capacitación", "#65A30D"], ["CORPORATE", "Actividades corporativas", "#C62828"], ["TIME_OFF", "Vacaciones y descansos", "#6B7280"], ["REMINDER", "Recordatorios", "#0891B2"],
  ];
  for (const [key, name, color] of calCats) {
    await prisma.calendarCategory.upsert({
      where: { organizationId_key: { organizationId: org.id, key: key! } },
      create: { organizationId: org.id, key: key!, name: name!, color: color!, isSystem: true },
      update: {},
    });
  }

  // 10. Plantilla de evaluación de desempeño (editable)
  if (!(await prisma.evaluationTemplate.findFirst({ where: { organizationId: org.id } }))) {
    await prisma.evaluationTemplate.create({
      data: {
        organizationId: org.id, name: "Evaluación general de desempeño", description: "Plantilla inicial. Desactive los criterios que no apliquen al puesto.",
        criteria: {
          create: [
            "Cumplimiento de responsabilidades", "Puntualidad (con base en registros válidos)", "Calidad del trabajo", "Atención al cliente",
            "Trabajo en equipo", "Cumplimiento de procedimientos", "Productividad", "Objetivos individuales",
          ].map((name, i) => ({ name, weight: 1, sortOrder: i })),
        },
      },
    });
  }

  // 11. Cuestionario inicial de 40 preguntas
  if (!(await prisma.questionnaire.findFirst({ where: { organizationId: org.id } }))) {
    await prisma.questionnaire.create({
      data: {
        organizationId: org.id, name: DEFAULT_QUESTIONNAIRE.name, description: DEFAULT_QUESTIONNAIRE.description, isDefault: true,
        questions: {
          create: DEFAULT_QUESTIONNAIRE.questions.map((q, i) => ({
            criterion: q.criterion, text: q.text, type: q.options === undefined ? "TEXT" : "SINGLE_CHOICE", weight: 1, sortOrder: i,
            options: { create: q.options.map(([label, score], j) => ({ label, score, sortOrder: j })) },
          })),
        },
      },
    });
    log("✔ Cuestionario inicial de 40 preguntas");
  }

  log("Seed completado.");
  return org;
}

if (process.argv[1]?.includes("seed")) {
  seed()
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(() => db.$disconnect());
}
