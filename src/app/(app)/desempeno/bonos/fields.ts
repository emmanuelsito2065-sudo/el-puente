import type { FieldDef } from "@/components/shared/entity-form";
import { options } from "@/lib/labels";

export function planFields(bopts: { value: string; label: string }[]): FieldDef[] {
  return [
    { name: "name", label: "Nombre del plan", required: true, full: true }, { name: "branchId", label: "Ámbito", type: "select", options: bopts, required: true },
    { name: "status", label: "Estado", type: "select", options: options("BonusPlanStatus"), required: true },
    { name: "periodStart", label: "Inicio del periodo", type: "date", required: true }, { name: "periodEnd", label: "Fin del periodo", type: "date", required: true },
    { name: "baseAmount", label: "Monto base por empleado", type: "money", required: true, help: "Monto al 100% de cumplimiento." },
    { name: "minAchievement", label: "Cumplimiento mínimo para otorgar (%)", required: true }, { name: "description", label: "Descripción y criterios", type: "textarea" },
  ];
}
