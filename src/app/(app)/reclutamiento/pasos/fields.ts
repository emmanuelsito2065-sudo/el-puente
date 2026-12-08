import type { FieldDef, Option } from "@/components/shared/entity-form";
import { options } from "@/lib/labels";

const done: FieldDef = { name: "completed", label: "Paso terminado", type: "checkbox", placeholder: "Marcar este paso como terminado", info: "Márquelo cuando ya quedó listo. Puede volver a editarlo después." };

export const step1Fields = (positions: Option[]): FieldDef[] => [
  { name: "functions", label: "¿Qué hará la persona?", type: "textarea", rows: 5, required: true, full: true, placeholder: "P. ej. Atender a los clientes en caja, cobrar en efectivo y tarjeta, acomodar la mercancía del mostrador y hacer el corte al final del turno.", info: "Explique el trabajo con palabras sencillas, como se lo contaría al candidato. Esto se publica en la página de la vacante." },
  { name: "requirements", label: "Requisitos reales del trabajo", type: "textarea", rows: 4, required: true, full: true, placeholder: "P. ej. Saber sumar y dar cambio rápido. Poder estar de pie 8 horas. Disponibilidad para trabajar sábados.", info: "No pida género, edad, estado civil ni apariencia (es discriminación). Escriba lo que de verdad se necesita: «cargar cajas de hasta 25 kg», «manejar efectivo», «tener licencia de manejo»." },
  { name: "offer", label: "¿Qué le ofrecemos? (opcional)", type: "textarea", rows: 3, full: true, placeholder: "P. ej. Sueldo semanal, prestaciones de ley, bonos por desempeño, capacitación pagada.", info: "Lo que hace atractivo trabajar en El Puente. También se publica." },
  { name: "positionId", label: "Puesto del organigrama (opcional)", type: "select", options: positions, emptyLabel: "Ninguno", info: "Si lo elige, al contratar la persona queda en ese puesto y su plan de capacitación se arma con las responsabilidades del puesto." },
  done,
];

export const step2Fields: FieldDef[] = [
  { name: "education", label: "Escolaridad", placeholder: "P. ej. Secundaria terminada", info: "La escolaridad mínima que de verdad necesita el puesto." },
  { name: "experience", label: "Experiencia", placeholder: "P. ej. 6 meses en caja o atención a clientes (deseable)", info: "Escriba si es indispensable o solo deseable." },
  { name: "skills", label: "Habilidades", type: "textarea", rows: 3, full: true, placeholder: "P. ej. Rapidez con números, trato amable, uso básico de celular.", info: "Lo que la persona debe saber hacer." },
  { name: "attitudes", label: "Actitudes y valores", type: "textarea", rows: 2, full: true, placeholder: "P. ej. Honestidad, puntualidad, buena actitud con el cliente.", info: "Cómo queremos que se comporte. Use los valores de la identidad de El Puente." },
  { name: "disc", label: "Estilo de comportamiento ideal (DISC)", type: "select", options: options("DiscStyle"), emptyLabel: "Sin definir", full: true, info: "DISC describe 4 estilos de comportamiento. Cajera: suele convenir «S» (paciente) o «I» (amable y platicadora). Encargado: «D» (decidido). Almacén o compras: «C» (ordenado). Es una guía, no un examen." },
  done,
];

export const step3Fields: FieldDef[] = [
  { name: "channels", label: "¿Dónde se publicó?", type: "multicheck", options: options("PublishChannel"), full: true, info: "Marque todos los medios usados. Así sabrá después por dónde llegan los mejores candidatos." },
  { name: "postText", label: "Texto de la publicación", type: "textarea", rows: 8, full: true, info: "Ya viene una propuesta armada con los pasos 1 y 2. Corríjala a su gusto y cópiela en Facebook o WhatsApp." },
  { name: "publishedOn", label: "Fecha en que se publicó", type: "date" },
  { name: "notes", label: "Notas (opcional)", type: "textarea", rows: 2, full: true, placeholder: "P. ej. Se pegó el cartel en la puerta y en la caja." },
  done,
];

export const step10Fields: FieldDef[] = [
  { name: "notes", label: "Notas de la capacitación (opcional)", type: "textarea", rows: 3, full: true },
  done,
];
