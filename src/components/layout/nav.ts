/** Navegación principal. Cada entrada se muestra solo si el usuario tiene alguno de los permisos. */
export interface NavItem {
  href: string;
  label: string;
  icon: string;
  perms: string[];
}
export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV: NavGroup[] = [
  {
    label: "Dirección",
    items: [
      { href: "/panel", label: "Panel ejecutivo", icon: "LayoutDashboard", perms: ["dashboard:view"] },
      { href: "/empresa", label: "Empresa y sucursales", icon: "Building2", perms: ["organization:view"] },
      { href: "/identidad", label: "Identidad corporativa", icon: "BadgeCheck", perms: ["identity:view"] },
      { href: "/estrategia", label: "Estrategia", icon: "Target", perms: ["strategy:view"] },
      { href: "/analisis", label: "Análisis y rentabilidad", icon: "LineChart", perms: ["analytics:view"] },
    ],
  },
  {
    label: "Personas",
    items: [
      { href: "/organizacion", label: "Organización", icon: "Network", perms: ["structure:view"] },
      { href: "/rh", label: "Recursos humanos", icon: "Users", perms: ["hr:view", "hr:view_own"] },
      { href: "/reclutamiento", label: "Reclutamiento", icon: "UserPlus", perms: ["recruitment:view"] },
      { href: "/horarios", label: "Horarios", icon: "Clock", perms: ["schedules:view", "schedules:view_own"] },
      { href: "/responsabilidades", label: "Responsabilidades", icon: "ListChecks", perms: ["structure:view", "procedures:view"] },
      { href: "/desempeno", label: "Desempeño y bonos", icon: "Award", perms: ["performance:view", "performance:view_own", "bonuses:view"] },
    ],
  },
  {
    label: "Finanzas",
    items: [
      { href: "/finanzas", label: "Finanzas", icon: "Wallet", perms: ["finance:view"] },
      { href: "/marketing", label: "Marketing", icon: "Megaphone", perms: ["marketing:view"] },
      { href: "/proveedores", label: "Proveedores", icon: "Truck", perms: ["suppliers:view"] },
    ],
  },
  {
    label: "Operación",
    items: [
      { href: "/calendario", label: "Calendario", icon: "CalendarDays", perms: ["calendar:view"] },
      { href: "/tareas", label: "Tareas y proyectos", icon: "KanbanSquare", perms: ["tasks:view"] },
      { href: "/reuniones", label: "Reuniones", icon: "MessagesSquare", perms: ["meetings:view"] },
      { href: "/procedimientos", label: "Procedimientos", icon: "FileCheck2", perms: ["procedures:view"] },
      { href: "/mantenimiento", label: "Mantenimiento", icon: "Wrench", perms: ["maintenance:view"] },
      { href: "/calidad", label: "Calidad e incidencias", icon: "ShieldCheck", perms: ["quality:view"] },
      { href: "/documentos", label: "Documentación", icon: "FolderOpen", perms: ["documents:view"] },
    ],
  },
  {
    label: "Sistema",
    items: [{ href: "/configuracion", label: "Seguridad y configuración", icon: "Settings", perms: ["settings:view", "users:view", "audit:view", "backups:view"] }],
  },
];
