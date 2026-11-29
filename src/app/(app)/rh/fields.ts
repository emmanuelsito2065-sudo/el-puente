import type { FieldDef, Option } from "@/components/shared/entity-form";
import { options } from "@/lib/labels";

export function employeeFields(o: { branches: Option[]; departments: Option[]; positions: Option[]; managers: Option[]; canPrivate: boolean; canComp: boolean; edit?: boolean }): FieldDef[] {
  const f: FieldDef[] = [
    { name: "firstName", label: "Nombre(s)", required: true },
    { name: "lastName", label: "Primer apellido", required: true },
    { name: "secondLastName", label: "Segundo apellido" },
    { name: "employeeNumber", label: "Número de empleado", help: o.edit ? undefined : "Si se deja vacío se asigna automáticamente." },
    { name: "email", label: "Correo", type: "email" },
    { name: "phone", label: "Teléfono", type: "tel" },
    { name: "branchId", label: "Sucursal", type: "select", options: o.branches, required: true },
    { name: "departmentId", label: "Departamento", type: "select", options: o.departments, emptyLabel: "Sin departamento" },
    { name: "positionId", label: "Puesto", type: "select", options: o.positions, emptyLabel: "Sin puesto" },
    { name: "managerId", label: "Responsable directo", type: "select", options: o.managers, emptyLabel: "Sin responsable" },
    { name: "hireDate", label: "Fecha de contratación", type: "date", required: true },
    { name: "employmentType", label: "Tipo de relación laboral", type: "select", options: options("EmploymentType"), required: true },
    { name: "scheduleNotes", label: "Horario de referencia", placeholder: "P. ej. Lunes a sábado 8:00–16:00", full: true },
  ];
  if (o.canComp) f.push(
    { name: "salary", label: "Salario o compensación", type: "money" },
    { name: "payPeriod", label: "Periodicidad", type: "select", options: options("PayPeriod"), emptyLabel: "—" },
  );
  if (o.canPrivate) f.push(
    { name: "birthDate", label: "Fecha de nacimiento", type: "date", help: "Solo si es necesaria para trámites laborales." },
    { name: "rfc", label: "RFC" },
    { name: "curp", label: "CURP" },
    { name: "nss", label: "NSS" },
    { name: "address", label: "Domicilio", full: true },
    { name: "emergencyContactName", label: "Contacto de emergencia" },
    { name: "emergencyContactPhone", label: "Teléfono de emergencia", type: "tel" },
    { name: "emergencyRelation", label: "Parentesco / relación" },
  );
  if (o.edit) f.push({ name: "changeReason", label: "Motivo del cambio (se registra en el historial)", full: true });
  return f;
}
