import type { FieldDef, Option } from "@/components/shared/entity-form";
import { options } from "@/lib/labels";

export const assetFields = (o: { branches: Option[]; employees: Option[] }): FieldDef[] => [
  { name: "code", label: "Código interno", required: true, placeholder: "P. ej. REF-001" }, { name: "name", label: "Nombre", required: true },
  { name: "category", label: "Categoría", type: "select", options: options("AssetCategory"), required: true }, { name: "branchId", label: "Sucursal", type: "select", options: o.branches, required: true },
  { name: "location", label: "Ubicación" }, { name: "status", label: "Estado", type: "select", options: options("AssetStatus"), required: true },
  { name: "brand", label: "Marca" }, { name: "model", label: "Modelo" }, { name: "serialNumber", label: "Número de serie" }, { name: "acquiredAt", label: "Fecha de adquisición", type: "date" },
  { name: "acquisitionCost", label: "Costo de adquisición", type: "money" }, { name: "responsibleEmployeeId", label: "Responsable", type: "select", options: o.employees, emptyLabel: "—" },
  { name: "warrantyUntil", label: "Garantía hasta", type: "date" }, { name: "warrantyNotes", label: "Condiciones de garantía" }, { name: "description", label: "Descripción", type: "textarea" },
];

export const requestFields = (o: { branches: Option[]; assets: Option[]; users: Option[]; suppliers: Option[] }): FieldDef[] => [
  { name: "title", label: "Título / falla reportada", required: true, full: true }, { name: "branchId", label: "Sucursal", type: "select", options: o.branches, required: true },
  { name: "assetId", label: "Activo", type: "select", options: o.assets, emptyLabel: "Instalación general / sin activo" }, { name: "type", label: "Tipo", type: "select", options: options("MaintenanceType"), required: true },
  { name: "priority", label: "Prioridad", type: "select", options: options("Priority"), required: true }, { name: "assignedUserId", label: "Responsable interno", type: "select", options: o.users, emptyLabel: "—" },
  { name: "supplierId", label: "Proveedor de servicio", type: "select", options: o.suppliers, emptyLabel: "—" }, { name: "scheduledAt", label: "Fecha programada", type: "datetime" },
  { name: "description", label: "Descripción", type: "textarea" },
];
