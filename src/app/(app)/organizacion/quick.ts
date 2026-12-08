import type { Option, QuickCreate } from "@/components/shared/entity-form";
import { quickDepartmentAction, quickPositionAction } from "@/app/actions/structure";

/** "+ Crear nuevo" de departamento y puesto, reutilizable en Recursos humanos, Reclutamiento y Organización. */
export function structureQuick(o: { branches: Option[]; departments?: Option[] }): { department: QuickCreate; position: QuickCreate } {
  return {
    department: {
      title: "Nuevo departamento",
      action: quickDepartmentAction,
      copy: { branchId: "branchId" },
      fields: [
        { name: "name", label: "Nombre del departamento", required: true, placeholder: "P. ej. Caja", info: "Área de trabajo, p. ej. Caja, Almacén, Reparto, Administración." },
        { name: "branchId", label: "Sucursal", type: "select", options: o.branches, required: true, info: "Sucursal a la que pertenece. «Corporativo» = sirve para todas las sucursales." },
      ],
    },
    position: {
      title: "Nuevo puesto",
      action: quickPositionAction,
      copy: { branchId: "branchId", departmentId: "departmentId" },
      fields: [
        { name: "title", label: "Nombre del puesto", required: true, placeholder: "P. ej. Cajera", info: "Cómo se llama el puesto, p. ej. Cajera, Repartidor, Encargado de sucursal." },
        { name: "branchId", label: "Sucursal", type: "select", options: o.branches, required: true, info: "Sucursal del puesto. Aparecerá en el organigrama de esa sucursal." },
        { name: "departmentId", label: "Departamento", type: "select", options: o.departments ?? [], emptyLabel: "Sin departamento", filterBy: "branchId", info: "Área a la que pertenece el puesto (opcional)." },
      ],
    },
  };
}
