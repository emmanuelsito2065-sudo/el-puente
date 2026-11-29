import { z } from "zod";
import { reqStr, optStr, optId, optDate, optMoney, optDateTime, dateTimeStr, emailOpt, phoneOpt, intStr, boolish, reqId } from "@/lib/zod-helpers";
import { EMPLOYMENT_TYPES } from "@/modules/hr/schemas";

export const vacancySchema = z.object({
  id: z.string().optional(),
  title: reqStr("El nombre del puesto", 150),
  branchId: reqId("Seleccione la sucursal."),
  departmentId: optId,
  positionId: optId,
  description: z.string().trim().min(10, "Describa la vacante (mínimo 10 caracteres).").max(10000),
  responsibilities: optStr(10000),
  requirements: optStr(10000),
  candidateProfile: optStr(5000),
  schedule: optStr(500),
  employmentType: z.enum(EMPLOYMENT_TYPES),
  salaryMin: optMoney,
  salaryMax: optMoney,
  showSalary: boolish,
  openings: intStr(1, 100),
  closesAt: optDate,
  ownerUserId: optId,
  questionnaireId: optId,
});

export const vacancyStatusSchema = z.object({ id: z.string().min(1), status: z.enum(["DRAFT", "PUBLISHED", "PAUSED", "CLOSED", "CANCELLED"]), reason: z.string().optional() });

export const publicApplicationSchema = z.object({
  slug: z.string().min(1).max(120),
  firstName: reqStr("El nombre", 80),
  lastName: reqStr("Los apellidos", 120),
  email: z.string().trim().toLowerCase().email("Correo inválido.").max(200),
  phone: z.string().trim().regex(/^[+\d][\d\s()-]{6,20}$/, "Teléfono inválido."),
  city: optStr(120),
  experience: optStr(5000),
  education: optStr(2000),
  availability: optStr(1000),
  expectedSalary: optMoney,
  coverLetter: optStr(5000),
  privacyAccepted: z.literal(true, { errorMap: () => ({ message: "Debe aceptar el aviso de privacidad para continuar." }) }),
  website: z.string().max(0).optional(), // trampa anti-bots: debe venir vacío
});

export const applicationStatusSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["IN_REVIEW", "SHORTLISTED", "QUESTIONNAIRE_PENDING", "INTERVIEW_SCHEDULED", "IN_EVALUATION", "SELECTED", "REJECTED", "CANCELLED"]),
  reason: z.string().trim().max(2000).optional(),
});

export const screeningSchema = z.object({ id: z.string().min(1), screeningNotes: optStr(5000) });

export const interviewSchema = z.object({
  id: z.string().optional(),
  applicationId: z.string().min(1),
  scheduledAt: dateTimeStr,
  durationMinutes: intStr(10, 480),
  location: optStr(200),
  interviewerUserId: optId,
  guide: optStr(5000),
});

export const INTERVIEW_CRITERIA = ["Experiencia relacionada", "Conocimientos del puesto", "Orientación al servicio", "Comunicación", "Responsabilidad y disponibilidad"] as const;

export const interviewResultSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["COMPLETED", "CANCELLED", "NO_SHOW"]),
  notes: optStr(10000),
  recommendation: z.enum(["STRONG_YES", "YES", "MAYBE", "NO"]).optional().nullable().or(z.literal("").transform(() => null)),
  ...Object.fromEntries(INTERVIEW_CRITERIA.map((_, i) => [`score${i}`, z.string().optional().nullable()])),
});

export const referenceSchema = z.object({
  id: z.string().optional(),
  applicationId: z.string().min(1),
  name: reqStr("El nombre", 150),
  company: optStr(150),
  relationship: optStr(150),
  phone: phoneOpt,
  email: emailOpt,
  result: z.enum(["PENDING", "POSITIVE", "NEUTRAL", "NEGATIVE", "UNREACHABLE"]).default("PENDING"),
  notes: optStr(3000),
});

export const hireSchema = z.object({
  applicationId: z.string().min(1),
  hireDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida."),
  positionId: optId,
  departmentId: optId,
  employmentType: z.enum(EMPLOYMENT_TYPES),
  salary: optMoney,
  payPeriod: z.enum(["DAILY", "WEEKLY", "BIWEEKLY", "MONTHLY"]).optional().nullable().or(z.literal("").transform(() => null)),
});

export const questionnaireSchema = z.object({ id: z.string().optional(), name: reqStr("El nombre", 150), description: optStr(2000), isActive: boolish });

export const questionSchema = z.object({
  id: z.string().optional(),
  questionnaireId: z.string().min(1),
  criterion: reqStr("El criterio", 100),
  text: reqStr("La pregunta", 1000),
  type: z.enum(["SINGLE_CHOICE", "SCALE", "TEXT"]),
  weight: z.string().trim().regex(/^\d{1,3}(\.\d{1,2})?$/, "Ponderación inválida."),
  required: boolish,
  isActive: boolish,
  /** Opciones: una por línea con el formato «texto | puntaje» */
  optionsText: z.string().max(5000).optional().nullable(),
});

export const publicQuestionnaireSchema = z.object({
  token: z.string().min(20).max(100),
  answers: z.record(z.string(), z.string().max(3000)),
});

export const sendQuestionnaireSchema = z.object({ id: z.string().min(1) });
export const optDT = optDateTime;
