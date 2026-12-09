/** Etiquetas en español y tono visual para los enumerados del sistema. */
import type { BadgeTone } from "@/components/ui";

type L = Record<string, [string, BadgeTone]>;

export const LABELS = {
  BranchStatus: { ACTIVE: ["Activa", "positive"], SUSPENDED: ["Suspendida", "warning"], ARCHIVED: ["Archivada", "neutral"] },
  UserStatus: { ACTIVE: ["Activo", "positive"], SUSPENDED: ["Suspendido", "warning"] },
  PublishStatus: { DRAFT: ["En preparación (borrador)", "warning"], PUBLISHED: ["Oficial (publicado)", "positive"], ARCHIVED: ["Archivado (ya no vigente)", "neutral"] },
  EmploymentType: { FULL_TIME: ["Tiempo completo", "neutral"], PART_TIME: ["Medio tiempo", "neutral"], TEMPORARY: ["Temporal", "neutral"], PROBATION: ["Periodo de prueba", "warning"], CONTRACTOR: ["Prestador de servicios", "neutral"], INTERN: ["Practicante", "neutral"] },
  PayPeriod: { DAILY: ["Diario", "neutral"], WEEKLY: ["Semanal", "neutral"], BIWEEKLY: ["Quincenal", "neutral"], MONTHLY: ["Mensual", "neutral"] },
  EmployeeStatus: { ACTIVE: ["Activo", "positive"], ON_LEAVE: ["Con permiso", "info"], SUSPENDED: ["Suspendido", "warning"], TERMINATED: ["Baja", "neutral"] },
  EmployeeEventType: {
    HIRE: ["Contratación", "positive"], REHIRE: ["Recontratación", "positive"], POSITION_CHANGE: ["Cambio de puesto", "info"], BRANCH_CHANGE: ["Cambio de sucursal", "info"],
    COMPENSATION_CHANGE: ["Cambio de compensación", "warning"], SCHEDULE_CHANGE: ["Cambio de horario", "info"], STATUS_CHANGE: ["Cambio de estado", "info"],
    EVALUATION: ["Evaluación", "neutral"], TRAINING: ["Capacitación", "positive"], INCIDENT: ["Incidencia", "negative"], RECOGNITION: ["Reconocimiento", "positive"],
    TERMINATION: ["Terminación", "negative"], NOTE: ["Nota", "neutral"],
  },
  VacancyStatus: { DRAFT: ["Borrador", "neutral"], PUBLISHED: ["Publicada", "positive"], PAUSED: ["Pausada", "warning"], CLOSED: ["Cerrada", "neutral"], FILLED: ["Cubierta", "info"], CANCELLED: ["Cancelada", "neutral"] },
  ApplicationStatus: {
    RECEIVED: ["Recibido", "neutral"], IN_REVIEW: ["En revisión", "info"], SHORTLISTED: ["Preseleccionado", "info"], QUESTIONNAIRE_PENDING: ["Cuestionario pendiente", "warning"],
    INTERVIEW_SCHEDULED: ["Entrevista programada", "info"], IN_EVALUATION: ["En evaluación", "warning"], SELECTED: ["Seleccionado", "positive"],
    REJECTED: ["Rechazado", "negative"], HIRED: ["Contratado", "positive"], CANCELLED: ["Cancelado", "neutral"],
  },
  InterviewStatus: { SCHEDULED: ["Programada", "info"], COMPLETED: ["Realizada", "positive"], CANCELLED: ["Cancelada", "neutral"], NO_SHOW: ["No se presentó", "negative"] },
  ReferenceResult: { PENDING: ["Pendiente", "neutral"], POSITIVE: ["Positiva", "positive"], NEUTRAL: ["Neutral", "info"], NEGATIVE: ["Negativa", "negative"], UNREACHABLE: ["Sin contacto", "warning"] },
  DiscStyle: { D: ["D — Dominante: decidido, directo, le gustan los retos", "neutral"], I: ["I — Influyente: platicador, entusiasta, convence", "neutral"], S: ["S — Estable: paciente, constante, buen compañero", "neutral"], C: ["C — Cumplido: ordenado, cuidadoso, sigue reglas", "neutral"] },
  PublishChannel: { FACEBOOK: ["Facebook", "neutral"], SIGN: ["Letrero o cartel en la tienda", "neutral"], WHATSAPP: ["WhatsApp", "neutral"], LINK: ["Enlace de la vacante", "neutral"], REFERRAL: ["Recomendación de empleados", "neutral"], OTHER: ["Otro", "neutral"] },
  ApplicationSource: { PUBLIC: ["Enlace de la vacante", "neutral"], FACEBOOK: ["Facebook", "neutral"], SIGN: ["Letrero en la tienda", "neutral"], WHATSAPP: ["WhatsApp", "neutral"], REFERRAL: ["Recomendado", "neutral"], WALK_IN: ["Llegó a la tienda", "neutral"], OTHER: ["Otro", "neutral"] },
  TrialDuration: { "1M": ["1 mes", "neutral"], "2M": ["2 meses", "neutral"], "3M": ["3 meses", "neutral"], PROJECT: ["Lo que dure un proyecto", "neutral"], OTHER: ["Otro (ver notas)", "neutral"] },
  TrialMode: { NORMAL: ["Trabajo normal en el puesto", "neutral"], PROJECT: ["Por proyecto", "neutral"], SERVICES: ["Por servicios", "neutral"] },
  FormResult: { PASS: ["Cumple", "positive"], FAIL: ["No cumple", "negative"] },
  TrainingPlanStatus: { IN_PROGRESS: ["En capacitación", "info"], COMPLETED: ["Terminado", "positive"], CANCELLED: ["Cancelado", "neutral"] },
  TrainingResult: { PASS: ["Aprobó: se queda en el puesto", "positive"], EXTEND: ["Extender la prueba", "warning"], FAIL: ["No continúa", "negative"] },
  MaterialKind: { MANUAL: ["Manual", "neutral"], VIDEO: ["Video", "neutral"], IMAGE: ["Imagen o foto", "neutral"], DOCUMENT: ["Documento", "neutral"], LINK: ["Enlace", "neutral"], PROCEDURE: ["Paso a paso (procedimiento)", "neutral"] },
  MaterialAudience: { EMPLOYEE: ["Para el colaborador", "info"], TRAINER: ["Para quien capacita", "warning"] },
  Recommendation: { STRONG_YES: ["Muy recomendable", "positive"], YES: ["Recomendable", "positive"], MAYBE: ["Con reservas", "warning"], NO: ["No recomendable", "negative"] },
  DayOffType: { REST: ["Descanso", "neutral"], VACATION: ["Vacaciones", "info"], SICK: ["Incapacidad", "warning"], PERMIT: ["Permiso", "neutral"], HOLIDAY: ["Día festivo", "positive"] },
  ShiftKind: { NORMAL: ["Corrido", "info"], SPLIT: ["Partido (dos bloques)", "neutral"], SUPPORT: ["Apoyo (cubre a alguien)", "warning"] },
  ApprovalStatus: { REQUESTED: ["Solicitado", "warning"], APPROVED: ["Aprobado", "positive"], REJECTED: ["Rechazado", "negative"] },
  EvaluationStatus: { DRAFT: ["Borrador", "neutral"], SUBMITTED: ["Enviada", "info"], ACKNOWLEDGED: ["Revisada con el empleado", "positive"] },
  BonusPlanStatus: { DRAFT: ["Borrador", "neutral"], ACTIVE: ["Activo", "positive"], CLOSED: ["Cerrado", "neutral"] },
  BonusAwardStatus: { DRAFT: ["Borrador", "neutral"], PENDING_APPROVAL: ["Pendiente de aprobación", "warning"], APPROVED: ["Aprobado", "positive"], REJECTED: ["Rechazado", "negative"], PAID: ["Pagado", "info"] },
  AccountType: { CASH: ["Efectivo", "neutral"], BANK: ["Banco", "neutral"], CARD: ["Tarjeta", "neutral"], OTHER: ["Otra", "neutral"] },
  CategoryKind: { INCOME: ["Ingreso", "positive"], EXPENSE: ["Gasto", "negative"] },
  StatementGroup: {
    REVENUE: ["Ingresos", "positive"], SALES_RETURNS: ["Devoluciones y ajustes", "warning"], COST_OF_SALES: ["Costo de ventas", "negative"],
    OPERATING_EXPENSE: ["Gastos operativos", "negative"], OTHER_INCOME: ["Otros ingresos", "positive"], OTHER_EXPENSE: ["Otros gastos", "negative"], INCOME_TAX: ["Impuestos", "neutral"],
  },
  TaxTreatment: { TAXED: ["Gravado", "info"], ZERO_RATE: ["Tasa 0%", "neutral"], EXEMPT: ["Exento", "neutral"], NOT_SUBJECT: ["No objeto", "neutral"] },
  TransactionKind: {
    INCOME: ["Ingreso", "positive"], EXPENSE: ["Gasto", "negative"], TRANSFER: ["Transferencia entre cuentas", "neutral"], LOAN_RECEIVED: ["Préstamo recibido", "info"],
    LOAN_REPAYMENT: ["Pago de préstamo", "info"], CAPITAL_CONTRIBUTION: ["Aportación de capital", "info"], OWNER_WITHDRAWAL: ["Retiro de socios", "info"],
    ASSET_PURCHASE: ["Compra de activo", "info"], ADVANCE_RECEIVED: ["Anticipo recibido", "info"], ADVANCE_PAID: ["Anticipo otorgado", "info"],
    PAYABLE_PAYMENT: ["Pago a cuenta por pagar", "neutral"], RECEIVABLE_COLLECTION: ["Cobro de cuenta por cobrar", "neutral"],
  },
  Settlement: { PAID: ["Liquidado", "neutral"], CREDIT: ["A crédito", "warning"] },
  TransactionStatus: { DRAFT: ["Borrador", "neutral"], PENDING_APPROVAL: ["Pendiente de aprobación", "warning"], APPROVED: ["Aprobado", "positive"], REJECTED: ["Rechazado", "negative"] },
  PaymentMethod: { CASH: ["Efectivo", "neutral"], TRANSFER: ["Transferencia", "neutral"], CARD: ["Tarjeta", "neutral"], CHECK: ["Cheque", "neutral"], OTHER: ["Otro", "neutral"] },
  ObligationDirection: { PAYABLE: ["Por pagar", "negative"], RECEIVABLE: ["Por cobrar", "positive"] },
  ObligationStatus: { PENDING: ["Pendiente", "warning"], PARTIAL: ["Pago parcial", "info"], PAID: ["Liquidada", "positive"], CANCELLED: ["Cancelada", "neutral"] },
  BudgetStatus: { DRAFT: ["Borrador", "neutral"], APPROVED: ["Autorizado", "positive"], CLOSED: ["Cerrado", "neutral"] },
  ClosingStatus: { IN_REVIEW: ["En revisión", "warning"], CLOSED: ["Cerrado", "positive"], REOPENED: ["Reabierto", "negative"] },
  SwotQuadrant: { STRENGTH: ["Fortaleza", "positive"], WEAKNESS: ["Debilidad", "negative"], OPPORTUNITY: ["Oportunidad", "info"], THREAT: ["Amenaza", "warning"] },
  PestelCategory: { POLITICAL: ["Político", "neutral"], ECONOMIC: ["Económico", "neutral"], SOCIAL: ["Social", "neutral"], TECHNOLOGICAL: ["Tecnológico", "neutral"], ECOLOGICAL: ["Ecológico", "neutral"], LEGAL: ["Legal", "neutral"] },
  ObjectiveStatus: { NOT_STARTED: ["Sin iniciar", "neutral"], ON_TRACK: ["En curso", "positive"], AT_RISK: ["En riesgo", "warning"], OFF_TRACK: ["Desviado", "negative"], ACHIEVED: ["Logrado", "info"], CANCELLED: ["Cancelado", "neutral"] },
  WorkStatus: { PLANNED: ["Planeado", "neutral"], ACTIVE: ["Activo", "positive"], ON_HOLD: ["En pausa", "warning"], COMPLETED: ["Terminado", "info"], CANCELLED: ["Cancelado", "neutral"] },
  RiskStatus: { IDENTIFIED: ["Identificado", "warning"], MITIGATING: ["En mitigación", "info"], MONITORING: ["En monitoreo", "neutral"], CLOSED: ["Cerrado", "positive"] },
  TaskStatus: { TODO: ["Por hacer", "neutral"], IN_PROGRESS: ["En proceso", "info"], IN_REVIEW: ["En revisión", "warning"], BLOCKED: ["Bloqueada", "negative"], DONE: ["Terminada", "positive"], CANCELLED: ["Cancelada", "neutral"] },
  Priority: { LOW: ["Baja", "neutral"], MEDIUM: ["Media", "info"], HIGH: ["Alta", "warning"], URGENT: ["Urgente", "negative"] },
  MeetingStatus: { SCHEDULED: ["Programada", "info"], HELD: ["Realizada", "positive"], CANCELLED: ["Cancelada", "neutral"] },
  Recurrence: { NONE: ["Sin repetición", "neutral"], DAILY: ["Diaria", "neutral"], WEEKLY: ["Semanal", "neutral"], MONTHLY: ["Mensual", "neutral"], YEARLY: ["Anual", "neutral"] },
  NotificationPriority: { LOW: ["Baja", "neutral"], NORMAL: ["Normal", "info"], HIGH: ["Alta", "warning"], URGENT: ["Urgente", "negative"] },
  QuoteRequestStatus: { OPEN: ["Abierta", "info"], EVALUATING: ["En evaluación", "warning"], AWARDED: ["Adjudicada", "positive"], CANCELLED: ["Cancelada", "neutral"] },
  AssetCategory: {
    REFRIGERATION: ["Refrigeración", "neutral"], SECURITY: ["Seguridad / cámaras", "neutral"], LIGHTING: ["Iluminación", "neutral"], HVAC: ["Aire acondicionado", "neutral"],
    VENTILATION: ["Ventilación", "neutral"], ELECTRICAL: ["Instalación eléctrica", "neutral"], PLUMBING: ["Instalación hidráulica", "neutral"], FURNITURE: ["Mobiliario", "neutral"],
    OFFICE_EQUIPMENT: ["Equipo administrativo", "neutral"], OTHER: ["Otro", "neutral"],
  },
  AssetStatus: { OPERATIONAL: ["Operando", "positive"], NEEDS_ATTENTION: ["Requiere atención", "warning"], UNDER_MAINTENANCE: ["En mantenimiento", "info"], OUT_OF_SERVICE: ["Fuera de servicio", "negative"], RETIRED: ["Dado de baja", "neutral"] },
  MaintenanceType: { PREVENTIVE: ["Preventivo", "info"], CORRECTIVE: ["Correctivo", "warning"] },
  MaintenanceStatus: { REPORTED: ["Reportado", "warning"], SCHEDULED: ["Programado", "info"], IN_PROGRESS: ["En proceso", "info"], COMPLETED: ["Terminado", "positive"], CANCELLED: ["Cancelado", "neutral"] },
  Frequency: { DAILY: ["Diaria", "neutral"], WEEKLY: ["Semanal", "neutral"], BIWEEKLY: ["Quincenal", "neutral"], MONTHLY: ["Mensual", "neutral"], QUARTERLY: ["Trimestral", "neutral"], YEARLY: ["Anual", "neutral"], OCCASIONAL: ["Eventual", "neutral"] },
  ChecklistRunStatus: { PENDING: ["Pendiente", "warning"], COMPLETED: ["Completada", "positive"], CANCELLED: ["Cancelada", "neutral"] },
  CheckResult: { PASS: ["Cumple", "positive"], FAIL: ["No cumple", "negative"], NA: ["No aplica", "neutral"] },
  IncidentStatus: { OPEN: ["Abierta", "negative"], INVESTIGATING: ["En investigación", "warning"], ACTION_PENDING: ["Acción pendiente", "info"], CLOSED: ["Cerrada", "positive"] },
  Severity: { LOW: ["Baja", "neutral"], MEDIUM: ["Media", "info"], HIGH: ["Alta", "warning"], CRITICAL: ["Crítica", "negative"] },
  IncidentType: { SAFETY: ["Seguridad e higiene", "neutral"], QUALITY: ["Calidad", "neutral"], SECURITY: ["Seguridad patrimonial", "neutral"], CUSTOMER: ["Cliente", "neutral"], EMPLOYEE: ["Personal", "neutral"], FACILITY: ["Instalaciones", "neutral"], OTHER: ["Otro", "neutral"] },
  CampaignStatus: { PLANNED: ["Planeada", "neutral"], ACTIVE: ["Activa", "positive"], COMPLETED: ["Terminada", "info"], CANCELLED: ["Cancelada", "neutral"] },
  CampaignType: { CAMPAIGN: ["Campaña", "neutral"], PROMOTION: ["Promoción", "neutral"], EVENT: ["Evento", "neutral"] },
  ProcedureStatus: { DRAFT: ["Borrador", "neutral"], IN_REVIEW: ["En revisión", "warning"], APPROVED: ["Aprobado", "positive"], ARCHIVED: ["Archivado", "neutral"] },
  ProcedureKind: { PROCEDURE: ["Procedimiento", "neutral"], PROTOCOL: ["Protocolo", "neutral"], INSTRUCTION: ["Instructivo", "neutral"], STANDARD: ["Estándar de operación", "neutral"], CHECKLIST: ["Lista de verificación", "neutral"] },
  DocumentVisibility: { INTERNAL: ["Interno", "neutral"], RESTRICTED: ["Restringido", "warning"], CONFIDENTIAL: ["Confidencial", "negative"] },
  Inheritance: { CORPORATE: ["Corporativo (heredado)", "info"], BRANCH_OVERRIDE: ["Excepción de sucursal", "warning"], BRANCH_ONLY: ["Propio de sucursal", "neutral"] },
  SettingSource: { DEFAULT: ["Valor del sistema", "neutral"], CORPORATE: ["Corporativo", "info"], BRANCH_OVERRIDE: ["Excepción de sucursal", "warning"] },
  IdentityType: {
    HISTORY: ["Historia de la empresa", "neutral"], BACKGROUND: ["Antecedentes", "neutral"], PURPOSE: ["Propósito", "neutral"], MISSION: ["Misión", "neutral"], VISION: ["Visión", "neutral"],
    VALUES: ["Valores", "neutral"], PHILOSOPHY: ["Filosofía", "neutral"], CULTURE: ["Cultura organizacional", "neutral"], DNA: ["ADN empresarial", "neutral"], MANIFESTO: ["Manifiesto", "neutral"],
    CODE_OF_CONDUCT: ["Código de conducta", "neutral"], GENERAL_POLICIES: ["Políticas generales", "neutral"], SERVICE_PRINCIPLES: ["Principios de servicio", "neutral"],
    CORPORATE_OBJECTIVES: ["Objetivos corporativos", "neutral"], VISUAL_IDENTITY: ["Identidad visual", "neutral"], LOGO: ["Logotipo", "neutral"], COLORS: ["Colores", "neutral"],
    TYPOGRAPHY: ["Tipografía", "neutral"], BRAND_MANUAL: ["Manual de identidad", "neutral"],
  },
} satisfies Record<string, L>;

export type LabelGroup = keyof typeof LABELS;

export function label(group: LabelGroup, value: string | null | undefined): string {
  if (!value) return "—";
  return (LABELS[group] as L)[value]?.[0] ?? value;
}

export function tone(group: LabelGroup, value: string | null | undefined): BadgeTone {
  if (!value) return "neutral";
  return (LABELS[group] as L)[value]?.[1] ?? "neutral";
}

export function options(group: LabelGroup, only?: string[]) {
  return Object.entries(LABELS[group] as L)
    .filter(([v]) => !only || only.includes(v))
    .map(([value, [l]]) => ({ value, label: l }));
}

/**
 * Explicación en lenguaje sencillo de cada estado: qué significa, quién lo ve y qué pasa al cambiarlo.
 * Se muestra junto a los filtros y formularios que usan estos estados.
 */
export const STATUS_HELP: Partial<Record<LabelGroup, Record<string, string>>> = {
  PublishStatus: {
    DRAFT: "Se está redactando o revisando. Solo lo ve la dirección (y quien tenga permiso de editar). Se puede modificar libremente.",
    PUBLISHED: "Es la versión oficial y vigente. La ve todo el personal con acceso. Si se edita, se crea una versión nueva que vuelve a quedar en preparación hasta aprobarse otra vez; las versiones anteriores quedan en el historial.",
    ARCHIVED: "Ya no está vigente. Deja de mostrarse al personal, pero nunca se borra: queda en el historial y se puede restaurar.",
  },
  ObjectiveStatus: {
    NOT_STARTED: "Definido, pero aún no se empieza a trabajar en él.",
    ON_TRACK: "Avanza según lo planeado.",
    AT_RISK: "Avanza, pero hay señales de que podría no cumplirse a tiempo.",
    OFF_TRACK: "Va atrasado o lejos de la meta; requiere acciones correctivas.",
    ACHIEVED: "La meta se cumplió.",
    CANCELLED: "Se decidió no continuar. Se conserva como referencia.",
  },
  WorkStatus: {
    PLANNED: "Programado, todavía sin iniciar.",
    ACTIVE: "En ejecución.",
    ON_HOLD: "Detenido temporalmente.",
    COMPLETED: "Terminado.",
    CANCELLED: "Se decidió no realizarlo. Se conserva como referencia.",
  },
  RiskStatus: {
    IDENTIFIED: "Detectado; aún no se toman medidas.",
    MITIGATING: "Se están aplicando medidas para reducirlo.",
    MONITORING: "Controlado; se vigila por si cambia.",
    CLOSED: "Ya no representa un riesgo.",
  },
};
