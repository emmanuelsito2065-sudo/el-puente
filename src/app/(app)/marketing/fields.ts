import type { FieldDef, Option } from "@/components/shared/entity-form";
import { options } from "@/lib/labels";

export const CHANNELS = ["Redes sociales", "WhatsApp (manual)", "Volantes", "Carteles en tienda", "Perifoneo", "Radio local", "Prensa local", "Eventos", "Recomendación", "Otro"].map((c) => ({ value: c, label: c }));

export const campaignFields = (o: { branches: Option[]; users: Option[] }): FieldDef[] => [
  { name: "name", label: "Nombre", required: true, full: true }, { name: "type", label: "Tipo", type: "select", options: options("CampaignType"), required: true },
  { name: "status", label: "Estado", type: "select", options: options("CampaignStatus"), required: true }, { name: "startDate", label: "Inicio", type: "date", required: true },
  { name: "endDate", label: "Fin", type: "date", required: true }, { name: "budget", label: "Presupuesto", type: "money", required: true },
  { name: "ownerUserId", label: "Responsable", type: "select", options: o.users, emptyLabel: "Yo" }, { name: "branchId", label: "Ámbito", type: "select", options: o.branches, required: true },
  { name: "objective", label: "Objetivo", type: "textarea", rows: 2, required: true }, { name: "audience", label: "Público", type: "textarea", rows: 2 }, { name: "message", label: "Mensaje", type: "textarea", rows: 2 },
  { name: "channels", label: "Canales", type: "multicheck", options: CHANNELS }, { name: "kpis", label: "Indicadores a medir", type: "textarea", rows: 2 }, { name: "results", label: "Resultados obtenidos", type: "textarea" },
];
