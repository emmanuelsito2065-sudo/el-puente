/**
 * Guía de redacción de Estrategia: explicación y ejemplo de formato de cada campo,
 * y el desglose de un objetivo en sus cinco criterios SMART. Funciones puras (pantalla y PDF).
 */

export const STRATEGY_HELP = {
  analysis: {
    title: { help: "Nombre corto que identifique el análisis y su periodo.", placeholder: "Ej.: Análisis FODA — temporada navideña 2026" },
    analysisDate: { help: "Fecha en que se hizo el análisis." },
    branchId: { help: "Toda la empresa o una sucursal. Una sucursal solo ve su información y la corporativa." },
    description: { help: "¿Por qué se hace este análisis y qué decisión se quiere tomar con él?" },
  },
  swot: {
    STRENGTH: { name: "Fortalezas", short: "F", side: "Interno · Positivo", help: "Lo que la empresa hace bien y depende de ella: ventajas propias frente a la competencia." },
    WEAKNESS: { name: "Debilidades", short: "D", side: "Interno · Negativo", help: "Lo que la empresa hace mal o le falta y depende de ella corregir." },
    OPPORTUNITY: { name: "Oportunidades", short: "O", side: "Externo · Positivo", help: "Situaciones de afuera que la empresa puede aprovechar (temporadas, tendencias, zonas nuevas)." },
    THREAT: { name: "Amenazas", short: "A", side: "Externo · Negativo", help: "Situaciones de afuera que pueden afectar a la empresa (competencia, precios, leyes)." },
  },
  swotItem: {
    description: "Describa el punto en una oración concreta y verificable.",
    impact: "1 = poco importante · 5 = muy importante para el negocio.",
    evidence: "Dato o hecho que lo respalda (cifra, queja, comparación).",
    actions: "Qué se hará al respecto: aprovecharlo, corregirlo o prevenirlo.",
  },
  pestel: {
    POLITICAL: { short: "P", help: "Decisiones de gobierno, programas, permisos, estabilidad." },
    ECONOMIC: { short: "E", help: "Inflación, precios de proveedores, poder de compra, tipo de cambio." },
    SOCIAL: { short: "S", help: "Hábitos de consumo, temporadas, población de la zona, tendencias." },
    TECHNOLOGICAL: { short: "T", help: "Pagos digitales, redes sociales, sistemas, equipos." },
    ECOLOGICAL: { short: "E", help: "Clima, temporada de lluvias o calor, regulaciones ambientales, empaques." },
    LEGAL: { short: "L", help: "Leyes laborales, fiscales, sanitarias y de protección al consumidor." },
  },
  pestelFactor: {
    description: "Describa el factor externo y cómo afecta al negocio.",
    impact: "1 = afecta poco · 5 = afecta mucho.",
    probability: "1 = poco probable · 5 = casi seguro.",
    response: "Qué se hará para aprovecharlo o protegerse.",
  },
  objective: {
    title: { help: "S · Específico: ¿qué exactamente se quiere lograr? Use un verbo de acción.", placeholder: "Ej.: Aumentar las ventas de dulces a granel en la sucursal Centro" },
    indicator: { help: "M · Medible: ¿con qué número se sabrá que se logró?", placeholder: "Ej.: Ventas mensuales" },
    unit: { help: "Unidad del indicador.", placeholder: "%, $, piezas, clientes…" },
    baselineValue: { help: "A · Alcanzable: valor de hoy, para comparar el avance." },
    targetValue: { help: "A · Alcanzable: meta realista con los recursos disponibles." },
    startDate: { help: "Cuándo empieza el esfuerzo." },
    dueDate: { help: "T · Tiempo: fecha límite para lograrlo." },
    description: { help: "R · Relevante: ¿por qué este objetivo es importante para el negocio y a qué meta mayor contribuye?" },
    ownerUserId: { help: "Persona que responde por el resultado." },
    parentId: { help: "Si este objetivo ayuda a cumplir otro más grande, selecciónelo." },
    status: { help: "Cómo va el objetivo. Vea «¿Qué significa cada estado?» en la lista." },
  },
  plan: {
    title: { help: "QUÉ: nombre del plan en una frase.", placeholder: "Ej.: Campaña de temporada Día del Niño" },
    objectiveId: { help: "Objetivo SMART al que contribuye." },
    ownerUserId: { help: "QUIÉN: responsable de que se cumpla." },
    startDate: { help: "CUÁNDO: inicio." },
    dueDate: { help: "CUÁNDO: fin." },
    budget: { help: "CUÁNTO: presupuesto estimado en pesos." },
    description: { help: "PARA QUÉ: resultado que se espera." },
    initiatives: { help: "CÓMO: una acción por renglón, en orden.", placeholder: "Acción 1\nAcción 2\nAcción 3" },
    risks: { help: "Qué podría impedir el plan (un punto por renglón)." },
    results: { help: "Resultados obtenidos al cerrar o revisar el plan." },
    status: { help: "Etapa del plan." },
  },
  risk: {
    title: { help: "Describa el riesgo como un evento que podría ocurrir.", placeholder: "Ej.: Desabasto de producto en temporada alta" },
    probability: { help: "1 = muy improbable · 5 = casi seguro." },
    impact: { help: "1 = consecuencia menor · 5 = consecuencia grave." },
    description: { help: "Causas y consecuencias." },
    mitigation: { help: "Qué se hará para evitarlo o reducir el daño (un punto por renglón)." },
    ownerUserId: { help: "Quién vigila y atiende el riesgo." },
    objectiveId: { help: "Objetivo que se vería afectado." },
    status: { help: "Situación actual del riesgo." },
  },
} as const;

/** Nivel de riesgo (probabilidad × impacto, 1–25) con texto, para que no dependa del color. */
export function riskLevel(score: number): { label: "Alto" | "Medio" | "Bajo"; tone: "negative" | "warning" | "positive" } {
  if (score >= 15) return { label: "Alto", tone: "negative" };
  if (score >= 8) return { label: "Medio", tone: "warning" };
  return { label: "Bajo", tone: "positive" };
}

export interface SmartObjectiveInput {
  title: string;
  indicator: string;
  unit: string | null;
  baselineValue: string;
  targetValue: string;
  currentValue: string;
  description: string | null;
  startDate: string | null;
  dueDate: string;
  ownerName: string | null;
}

/** Desglose de un objetivo en los criterios S-M-A-R-T, con la pregunta que responde cada uno. */
export function smartRows(o: SmartObjectiveInput): { letter: string; name: string; question: string; answer: string }[] {
  const unit = o.unit ? ` ${o.unit}` : "";
  return [
    { letter: "S", name: "Específico", question: "¿Qué se quiere lograr?", answer: o.title },
    { letter: "M", name: "Medible", question: "¿Cómo se mide?", answer: `${o.indicator}${o.unit ? ` (${o.unit})` : ""}. Actual: ${o.currentValue}${unit}.` },
    { letter: "A", name: "Alcanzable", question: "¿De dónde partimos y a dónde llegamos?", answer: `De ${o.baselineValue}${unit} a ${o.targetValue}${unit}.${o.ownerName ? ` Responsable: ${o.ownerName}.` : ""}` },
    { letter: "R", name: "Relevante", question: "¿Por qué es importante?", answer: o.description?.trim() || "Sin justificación registrada." },
    { letter: "T", name: "Temporal", question: "¿Para cuándo?", answer: `${o.startDate ? `Del ${o.startDate} al ${o.dueDate}` : `Fecha límite: ${o.dueDate}`}.` },
  ];
}

/** Separa un texto en puntos (un renglón = un punto; quita viñetas escritas a mano). */
export function toPoints(text: string | null | undefined): string[] {
  return (text ?? "").replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/^\s*(?:[-*•·]|\d{1,3}[.)-])\s+/, "").trim()).filter(Boolean);
}
