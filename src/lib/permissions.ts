/**
 * Catálogo de permisos del sistema (módulo:acción) y roles iniciales.
 * Este archivo es la fuente para sincronizar la tabla Permission (ver prisma/seed.ts).
 * La autorización SIEMPRE se evalúa en el servidor (src/server/authz.ts).
 */

export const ACTIONS = {
  view: "Consultar",
  create: "Crear",
  edit: "Editar",
  approve: "Aprobar",
  reject: "Rechazar",
  export: "Exportar",
  archive: "Archivar",
  restore: "Restaurar",
  manage: "Administrar",
} as const;
export type Action = keyof typeof ACTIONS;

type ModuleDef = { label: string; actions: Action[]; extra?: Record<string, string> };

export const MODULES = {
  dashboard: { label: "Panel ejecutivo", actions: ["view"] },
  organization: { label: "Empresa y sucursales", actions: ["view", "create", "edit", "archive", "restore", "manage"] },
  identity: { label: "Identidad corporativa", actions: ["view", "create", "edit", "approve", "archive", "restore"] },
  structure: { label: "Organización (organigrama, departamentos, puestos)", actions: ["view", "create", "edit", "archive", "restore"] },
  hr: {
    label: "Recursos humanos",
    actions: ["view", "create", "edit", "archive", "export"],
    extra: {
      view_own: "Consultar su propio expediente",
      view_private: "Consultar datos personales sensibles (domicilio, RFC, CURP, NSS, contacto de emergencia)",
      view_compensation: "Consultar compensación",
      edit_compensation: "Modificar compensación",
      terminate: "Registrar terminación laboral",
      documents: "Gestionar expediente documental",
    },
  },
  recruitment: { label: "Reclutamiento y selección", actions: ["view", "create", "edit", "approve", "archive", "export"], extra: { hire: "Registrar contratación" } },
  schedules: { label: "Horarios", actions: ["view", "create", "edit", "approve"], extra: { view_own: "Consultar su propio horario" } },
  procedures: { label: "Responsabilidades y procedimientos", actions: ["view", "create", "edit", "approve", "archive"], extra: { override: "Crear excepciones de sucursal" } },
  finance: {
    label: "Finanzas",
    actions: ["view", "create", "edit", "approve", "reject", "export", "manage"],
    extra: { reverse: "Registrar reversos", close: "Cerrar y reabrir periodos", budget: "Gestionar presupuestos" },
  },
  analytics: { label: "Análisis y rentabilidad", actions: ["view", "export"] },
  marketing: { label: "Marketing", actions: ["view", "create", "edit", "archive"] },
  strategy: { label: "Estrategia y dirección", actions: ["view", "create", "edit", "archive"] },
  calendar: { label: "Calendario", actions: ["view", "create", "edit"] },
  performance: { label: "Desempeño", actions: ["view", "create", "edit", "approve"], extra: { view_own: "Consultar sus propias evaluaciones" } },
  bonuses: { label: "Bonos", actions: ["view", "create", "edit", "approve", "reject"], extra: { pay: "Registrar pago de bonos" } },
  suppliers: { label: "Proveedores y cotizaciones", actions: ["view", "create", "edit", "approve", "archive"] },
  maintenance: { label: "Mantenimiento y activos", actions: ["view", "create", "edit", "approve", "archive"] },
  quality: { label: "Calidad, seguridad e incidencias", actions: ["view", "create", "edit", "approve"] },
  tasks: { label: "Tareas y proyectos", actions: ["view", "create", "edit", "archive"], extra: { manage_all: "Gestionar tareas de otros usuarios" } },
  meetings: { label: "Reuniones y minutas", actions: ["view", "create", "edit"] },
  documents: { label: "Documentación", actions: ["view", "create", "edit", "archive", "restore"], extra: { view_restricted: "Consultar documentos restringidos", view_confidential: "Consultar documentos confidenciales" } },
  users: { label: "Usuarios, roles y permisos", actions: ["view", "create", "edit", "manage"] },
  settings: { label: "Configuración", actions: ["view", "manage"] },
  audit: { label: "Auditoría", actions: ["view", "export"] },
  backups: { label: "Respaldos", actions: ["view", "manage"] },
} satisfies Record<string, ModuleDef>;

export type ModuleKey = keyof typeof MODULES;
export type PermissionKey = `${ModuleKey}:${string}`;

export interface PermissionDef {
  key: string;
  module: string;
  action: string;
  description: string;
}

export function permissionCatalog(): PermissionDef[] {
  const list: PermissionDef[] = [];
  for (const [mod, def] of Object.entries(MODULES) as [string, ModuleDef][]) {
    for (const a of def.actions) list.push({ key: `${mod}:${a}`, module: mod, action: a, description: `${ACTIONS[a]} — ${def.label}` });
    for (const [a, desc] of Object.entries(def.extra ?? {})) list.push({ key: `${mod}:${a}`, module: mod, action: a, description: `${desc} — ${def.label}` });
  }
  return list;
}

export const ALL_PERMISSIONS = permissionCatalog().map((p) => p.key);
const ALL = new Set(ALL_PERMISSIONS);

function pick(...patterns: string[]): string[] {
  // "hr:*" => todos los permisos del módulo
  const out = new Set<string>();
  for (const p of patterns) {
    if (p.endsWith(":*")) {
      const mod = p.slice(0, -2);
      ALL_PERMISSIONS.filter((k) => k.startsWith(`${mod}:`)).forEach((k) => out.add(k));
    } else {
      if (!ALL.has(p)) throw new Error(`Permiso desconocido en rol por defecto: ${p}`);
      out.add(p);
    }
  }
  return [...out];
}

export interface RoleDef {
  key: string;
  name: string;
  description: string;
  level: number;
  permissions: string[];
}

const BUSINESS_MODULES = [
  "dashboard", "organization", "identity", "structure", "hr", "recruitment", "schedules", "procedures", "finance",
  "analytics", "marketing", "strategy", "calendar", "performance", "bonuses", "suppliers", "maintenance", "quality",
  "tasks", "meetings", "documents",
].map((m) => `${m}:*`);

export const DEFAULT_ROLES: RoleDef[] = [
  { key: "SUPERADMIN", name: "Superadministrador", description: "Control total del sistema, incluida configuración técnica y respaldos.", level: 100, permissions: [...ALL_PERMISSIONS] },
  {
    key: "DIRECTOR", name: "Director general", description: "Vista consolidada y autoridad sobre todas las áreas de negocio.", level: 90,
    permissions: pick(...BUSINESS_MODULES, "users:view", "settings:view", "settings:manage", "audit:view", "audit:export", "backups:view"),
  },
  {
    key: "CORPORATE_ADMIN", name: "Administrador corporativo", description: "Administración general de la organización y sus sucursales.", level: 80,
    permissions: pick(
      "dashboard:*", "organization:*", "identity:*", "structure:*", "procedures:*", "calendar:*", "tasks:*", "meetings:*", "documents:*",
      "suppliers:*", "maintenance:*", "quality:*", "marketing:*", "strategy:view", "analytics:view", "finance:view", "finance:create",
      "hr:view", "schedules:view", "users:view", "users:create", "users:edit", "settings:view", "settings:manage", "audit:view",
    ),
  },
  {
    key: "BRANCH_MANAGER", name: "Gerente de sucursal", description: "Dirige la operación de su sucursal. Se asigna con ámbito de sucursal.", level: 60,
    permissions: pick(
      "dashboard:view", "organization:view", "identity:view", "structure:view", "hr:view", "hr:view_compensation", "hr:create", "hr:edit",
      "recruitment:view", "recruitment:create", "recruitment:edit", "schedules:*", "procedures:view", "procedures:create", "procedures:edit", "procedures:override",
      "finance:view", "finance:create", "finance:export", "analytics:view", "marketing:view", "marketing:create", "marketing:edit", "strategy:view",
      "calendar:*", "performance:view", "performance:create", "performance:edit", "bonuses:view", "bonuses:create", "suppliers:view", "suppliers:create", "suppliers:edit",
      "maintenance:*", "quality:*", "tasks:*", "meetings:*", "documents:view", "documents:create", "documents:edit", "documents:view_restricted",
    ),
  },
  {
    key: "SUPERVISOR", name: "Supervisor", description: "Supervisa turnos, tareas y cumplimiento operativo.", level: 40,
    permissions: pick(
      "dashboard:view", "identity:view", "structure:view", "hr:view", "schedules:view", "schedules:create", "schedules:edit", "schedules:view_own",
      "procedures:view", "calendar:view", "calendar:create", "performance:view", "performance:create", "maintenance:view", "maintenance:create",
      "quality:view", "quality:create", "quality:edit", "tasks:view", "tasks:create", "tasks:edit", "meetings:view", "meetings:create", "documents:view",
    ),
  },
  {
    key: "HR", name: "Recursos humanos", description: "Gestión del personal, reclutamiento, horarios y desempeño.", level: 70,
    permissions: pick(
      "dashboard:view", "identity:view", "structure:*", "hr:*", "recruitment:*", "schedules:*", "procedures:view", "procedures:create", "procedures:edit",
      "performance:*", "bonuses:view", "bonuses:create", "bonuses:edit", "calendar:*", "tasks:view", "tasks:create", "tasks:edit", "meetings:*",
      "documents:view", "documents:create", "documents:edit", "documents:view_restricted", "documents:view_confidential",
    ),
  },
  {
    key: "FINANCE", name: "Finanzas", description: "Registro, aprobación y análisis financiero dentro de su ámbito.", level: 70,
    permissions: pick(
      "dashboard:view", "identity:view", "finance:*", "analytics:*", "bonuses:view", "bonuses:approve", "bonuses:reject", "bonuses:pay",
      "suppliers:*", "maintenance:view", "marketing:view", "calendar:*", "tasks:view", "tasks:create", "tasks:edit", "meetings:*",
      "documents:view", "documents:create", "documents:edit", "documents:view_restricted", "hr:view", "hr:view_compensation",
    ),
  },
  {
    key: "AREA_LEAD", name: "Responsable de área", description: "Coordina las actividades de un área o departamento.", level: 30,
    permissions: pick(
      "dashboard:view", "identity:view", "structure:view", "schedules:view_own", "procedures:view", "calendar:view", "calendar:create",
      "maintenance:view", "maintenance:create", "quality:view", "quality:create", "tasks:view", "tasks:create", "tasks:edit",
      "meetings:view", "meetings:create", "documents:view", "performance:view_own", "hr:view_own",
    ),
  },
  {
    key: "EMPLOYEE", name: "Empleado", description: "Consulta su propia información, sus tareas, horario y procedimientos.", level: 10,
    permissions: pick("identity:view", "procedures:view", "calendar:view", "tasks:view", "hr:view_own", "schedules:view_own", "performance:view_own", "documents:view"),
  },
];
