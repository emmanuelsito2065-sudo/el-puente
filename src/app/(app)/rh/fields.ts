import type { FieldDef, Option, QuickCreate } from "@/components/shared/entity-form";
import { options } from "@/lib/labels";

/** Altas rápidas (+ Crear nuevo) de departamento y puesto desde el formulario del empleado. */
export interface EmployeeQuick {
  department?: QuickCreate;
  position?: QuickCreate;
}

export function employeeFields(o: { branches: Option[]; departments: Option[]; positions: Option[]; managers: Option[]; canPrivate: boolean; canComp: boolean; edit?: boolean; quick?: EmployeeQuick }): FieldDef[] {
  const f: FieldDef[] = [
    { name: "firstName", label: "Nombre(s)", required: true, info: "Escriba el nombre o los nombres tal como aparecen en su identificación (INE). Se usa en el organigrama, horarios y documentos." },
    { name: "lastName", label: "Primer apellido", required: true, info: "Apellido paterno, como en su identificación. En el organigrama se muestra solo la inicial (p. ej. «Mario R.»)." },
    { name: "secondLastName", label: "Segundo apellido", info: "Apellido materno (opcional). Sirve para distinguir a dos personas con el mismo nombre." },
    { name: "employeeNumber", label: "Número de empleado", help: o.edit ? undefined : "Si se deja vacío se asigna automáticamente.", info: "Clave única de cada colaborador (p. ej. EMP-0007). Si lo deja vacío, el sistema le asigna el siguiente número disponible." },
    { name: "email", label: "Correo", type: "email", info: "Correo personal o de trabajo del colaborador. Sirve para contactarlo y, si después se le crea un usuario, para que entre al sistema." },
    { name: "phone", label: "Teléfono", type: "tel", info: "Celular del colaborador (10 dígitos). Sirve para avisarle cambios de horario o comunicarse con él." },
    { name: "branchId", label: "Sucursal", type: "select", options: o.branches, required: true, info: "Sucursal donde trabaja. Define en qué organigrama, horarios y reportes aparece. La información de una sucursal nunca se mezcla con otra." },
    {
      name: "departmentId", label: "Departamento", type: "select", options: o.departments, emptyLabel: "Sin departamento", filterBy: "branchId",
      info: "Área de trabajo a la que pertenece (p. ej. Caja, Almacén, Reparto). Solo se muestran las áreas de la sucursal elegida y las de toda la empresa. Si no existe, use «+ Crear nuevo».",
      emptyHint: { text: "Aún no hay departamentos para esta sucursal.", href: "/organizacion/departamentos", linkLabel: "Crearlos en Organización" }, quickCreate: o.quick?.department,
    },
    {
      name: "positionId", label: "Puesto", type: "select", options: o.positions, emptyLabel: "Sin puesto", filterBy: "branchId",
      info: "Puesto que ocupa (p. ej. Cajera, Repartidor). Con esto aparece en su cuadro del organigrama, se le asignan sus responsabilidades y el horario sabe qué tipo de personal es.",
      emptyHint: { text: "Aún no hay puestos para esta sucursal.", href: "/organizacion", linkLabel: "Crearlos en el organigrama" }, quickCreate: o.quick?.position,
    },
    {
      name: "managerId", label: "Responsable directo", type: "select", options: o.managers, emptyLabel: "Sin responsable", filterBy: "branchId",
      info: "Su jefe inmediato: quien le asigna tareas, lo capacita y lo evalúa. Solo aparecen colaboradores de la misma sucursal.",
      emptyHint: { text: "Aún no hay otros colaboradores registrados en esta sucursal." },
    },
    { name: "hireDate", label: "Fecha de contratación", type: "date", required: true, info: "Día en que empezó a trabajar. Sirve para calcular su antigüedad y su periodo de prueba." },
    { name: "employmentType", label: "Tipo de relación laboral", type: "select", options: options("EmploymentType"), required: true, info: "Forma en que está contratado: tiempo completo, medio tiempo, temporal, periodo de prueba, prestador de servicios o practicante." },
    { name: "scheduleNotes", label: "Horario de referencia", placeholder: "P. ej. Lunes a sábado 6:30–10:30 y 15:00–19:00", full: true, info: "Nota breve de su horario habitual. El horario oficial y semanal se arma en el módulo Horarios; esto es solo una referencia en su expediente." },
  ];
  if (o.canComp) f.push(
    { name: "salary", label: "Salario o compensación", type: "money", info: "Cuánto gana por cada periodo de pago (sin comas, p. ej. 2500.00). Solo lo ven las personas autorizadas." },
    { name: "payPeriod", label: "Periodicidad", type: "select", options: options("PayPeriod"), emptyLabel: "—", info: "Cada cuándo se le paga ese salario: diario, semanal, quincenal o mensual." },
  );
  if (o.canPrivate) f.push(
    { name: "birthDate", label: "Fecha de nacimiento", type: "date", help: "Solo si es necesaria para trámites laborales.", info: "Solo si se necesita para trámites (IMSS, contrato). Es un dato privado." },
    { name: "rfc", label: "RFC", info: "Registro Federal de Contribuyentes (13 caracteres). Se usa para trámites fiscales y de nómina." },
    { name: "curp", label: "CURP", info: "Clave Única de Registro de Población (18 caracteres), como aparece en su INE o acta." },
    { name: "nss", label: "NSS", info: "Número de Seguridad Social del IMSS (11 dígitos). Sirve para darlo de alta en el seguro." },
    { name: "address", label: "Domicilio", full: true, info: "Calle, número, colonia y ciudad donde vive. Dato privado para trámites y emergencias." },
    { name: "emergencyContactName", label: "Contacto de emergencia", info: "Nombre de la persona a quien llamar si le pasa algo en el trabajo." },
    { name: "emergencyContactPhone", label: "Teléfono de emergencia", type: "tel", info: "Teléfono de esa persona de contacto." },
    { name: "emergencyRelation", label: "Parentesco / relación", info: "Qué es de él o ella (mamá, esposo, hermana…)." },
  );
  if (o.edit) f.push({ name: "changeReason", label: "Motivo del cambio (se registra en el historial)", full: true, info: "Explique brevemente por qué cambia el dato (p. ej. «Ascenso a encargada»). Queda guardado en su historial laboral." });
  return f;
}
