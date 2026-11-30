import type { FieldDef, Option } from "@/components/shared/entity-form";

export const meetingFields = (o: { branches: Option[]; users: Option[] }): FieldDef[] => [
  { name: "title", label: "Título", required: true, full: true }, { name: "startsAt", label: "Inicio", type: "datetime", required: true }, { name: "endsAt", label: "Término", type: "datetime", required: true },
  { name: "location", label: "Lugar o medio" }, { name: "organizerUserId", label: "Responsable", type: "select", options: o.users, emptyLabel: "Yo" },
  { name: "branchId", label: "Ámbito", type: "select", options: o.branches, required: true }, { name: "objective", label: "Objetivo", type: "textarea", rows: 2 },
  { name: "agenda", label: "Agenda (orden del día)", type: "textarea", rows: 5 }, { name: "participantIds", label: "Participantes", type: "multicheck", options: o.users },
  { name: "externalParticipants", label: "Participantes externos (separados por comas)", full: true },
];
