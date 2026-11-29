/**
 * Cuestionario inicial de evaluación laboral (40 preguntas) — EDITABLE desde el sistema.
 * Principios:
 *  - Preguntas situacionales y de conocimiento pertinentes a puestos de tienda (dulcería/abarrotes).
 *  - NO es una prueba psicológica ni diagnostica personalidad.
 *  - Sin preguntas sobre edad, estado civil, embarazo, religión, origen, salud, orientación, etc.
 *  - El puntaje es un insumo de apoyo; la decisión de contratación la toma una persona.
 */
type Q = { criterion: string; text: string; options: [string, number][] };

const scale: [string, number][] = [
  ["Nunca", 0],
  ["Pocas veces", 1],
  ["Frecuentemente", 2],
  ["Siempre", 3],
];

export const DEFAULT_QUESTIONNAIRE: { name: string; description: string; questions: Q[] } = {
  name: "Evaluación inicial — Personal de tienda",
  description:
    "Cuestionario situacional de 40 preguntas sobre servicio, responsabilidad, trabajo en equipo, orden, higiene y seguridad. Es una herramienta de apoyo: no diagnostica personalidad ni sustituye la entrevista. Revise y adapte las preguntas al puesto.",
  questions: [
    // Atención al cliente (8)
    { criterion: "Atención al cliente", text: "Un cliente pregunta por un producto que no conoce. ¿Qué haría?", options: [["Le digo que no sé", 0], ["Le indico un pasillo aproximado", 1], ["Busco el producto o pregunto a un compañero para ayudarle", 3], ["Le sugiero que regrese otro día", 0]] },
    { criterion: "Atención al cliente", text: "Un cliente está molesto porque un producto se agotó. ¿Cómo responde?", options: [["Le explico con amabilidad y le ofrezco una alternativa o aviso cuando llegue", 3], ["Le digo que no es mi culpa", 0], ["Lo ignoro hasta que se calme", 0], ["Le pido que hable con el gerente sin escucharlo", 1]] },
    { criterion: "Atención al cliente", text: "Hay fila y un cliente le hace una pregunta larga. ¿Qué hace?", options: [["Le pido amablemente un momento y pido apoyo o lo atiendo al terminar", 3], ["Lo atiendo y dejo la fila esperando", 1], ["Le digo que no tengo tiempo", 0], ["Le respondo cualquier cosa rápido", 0]] },
    { criterion: "Atención al cliente", text: "¿Con qué frecuencia saluda y se despide de los clientes en su trabajo?", options: scale },
    { criterion: "Atención al cliente", text: "Un cliente mayorista pide un precio especial que usted no puede autorizar. ¿Qué hace?", options: [["Lo autorizo para no perder la venta", 0], ["Le explico que lo consultaré con el responsable", 3], ["Le digo que no sin más explicación", 1], ["Le invento un precio", 0]] },
    { criterion: "Atención al cliente", text: "Un niño quiere comprar dulces y no le alcanza el dinero. ¿Cómo actúa?", options: [["Le ayudo a elegir opciones dentro de su presupuesto", 3], ["Le pido que se retire", 0], ["Le regalo los dulces sin autorización", 0], ["No le hago caso", 0]] },
    { criterion: "Atención al cliente", text: "Si un cliente olvida un objeto en la tienda, usted:", options: [["Lo guardo y aviso al encargado según el procedimiento", 3], ["Lo dejo donde estaba", 1], ["Me lo quedo si nadie lo reclama", 0], ["Lo tiro", 0]] },
    { criterion: "Atención al cliente", text: "¿Con qué frecuencia ofrece ayuda a un cliente que parece no encontrar algo?", options: scale },
    // Responsabilidad y puntualidad (6)
    { criterion: "Responsabilidad", text: "Va a llegar tarde a su turno por un imprevisto. ¿Qué hace?", options: [["Aviso a mi responsable lo antes posible", 3], ["Llego tarde sin avisar", 0], ["No me presento", 0], ["Aviso a un compañero y espero que él informe", 1]] },
    { criterion: "Responsabilidad", text: "Terminó sus tareas antes de lo previsto. ¿Qué hace?", options: [["Pregunto qué más se necesita o apoyo en orden y limpieza", 3], ["Espero sin hacer nada", 0], ["Uso el teléfono hasta que termine el turno", 0], ["Me retiro antes", 0]] },
    { criterion: "Responsabilidad", text: "Cometió un error en una tarea asignada. ¿Qué hace?", options: [["Lo informo y propongo cómo corregirlo", 3], ["Lo oculto", 0], ["Culpo a otra persona", 0], ["Lo corrijo sin avisar aunque afecte a otros", 1]] },
    { criterion: "Responsabilidad", text: "¿Con qué frecuencia cumple con los horarios acordados en sus empleos o actividades?", options: scale },
    { criterion: "Responsabilidad", text: "Le asignan una tarea que no sabe hacer. ¿Qué hace?", options: [["Pido que me expliquen y la realizo", 3], ["No la hago", 0], ["La hago como creo, sin preguntar", 1], ["Se la paso a otro compañero", 0]] },
    { criterion: "Responsabilidad", text: "Al terminar su turno hay una tarea a medias. ¿Qué hace?", options: [["Informo el estado al siguiente turno o a mi responsable", 3], ["Me voy sin decir nada", 0], ["La dejo como está", 0], ["La termino de cualquier forma", 1]] },
    // Trabajo en equipo (6)
    { criterion: "Trabajo en equipo", text: "Un compañero está saturado de trabajo. ¿Qué hace?", options: [["Le ofrezco apoyo si mis tareas lo permiten", 3], ["No es mi problema", 0], ["Le digo al gerente que no puede", 0], ["Lo ayudo descuidando mis tareas urgentes", 1]] },
    { criterion: "Trabajo en equipo", text: "Tiene un desacuerdo con un compañero. ¿Cómo lo resuelve?", options: [["Lo hablo con respeto y, si no se resuelve, lo comento con el responsable", 3], ["Discuto frente a los clientes", 0], ["Dejo de hablarle", 0], ["Me quejo con otros compañeros", 0]] },
    { criterion: "Trabajo en equipo", text: "¿Con qué frecuencia comparte información útil con sus compañeros de trabajo?", options: scale },
    { criterion: "Trabajo en equipo", text: "Su responsable le da una indicación con la que no está de acuerdo. ¿Qué hace?", options: [["La cumplo y expreso mi opinión con respeto en el momento adecuado", 3], ["No la cumplo", 0], ["La cumplo de mala gana", 1], ["Me quejo con los clientes", 0]] },
    { criterion: "Trabajo en equipo", text: "Un compañero nuevo no sabe dónde están las cosas. Usted:", options: [["Le explico y le muestro", 3], ["Le digo que pregunte a otro", 1], ["Lo ignoro", 0], ["Me burlo", 0]] },
    { criterion: "Trabajo en equipo", text: "Durante un día muy ocupado, ¿qué prefiere?", options: [["Coordinarme con el equipo para cubrir lo más urgente", 3], ["Hacer solo lo mío", 1], ["Esperar instrucciones sin moverme", 0], ["Tomar un descanso", 0]] },
    // Orden, limpieza e higiene (8)
    { criterion: "Orden e higiene", text: "Encuentra un producto lácteo con la fecha de caducidad vencida en el refrigerador. ¿Qué hace?", options: [["Lo retiro y lo reporto según el procedimiento", 3], ["Lo dejo", 0], ["Lo muevo al fondo", 0], ["Lo vendo con descuento sin autorización", 0]] },
    { criterion: "Orden e higiene", text: "Al manipular frutas y verduras, lo correcto es:", options: [["Lavarme las manos, retirar piezas en mal estado y mantener el área limpia", 3], ["Solo acomodarlas", 1], ["Dejar las piezas dañadas para que el cliente elija", 0], ["No es importante la limpieza", 0]] },
    { criterion: "Orden e higiene", text: "¿Con qué frecuencia mantiene limpio y ordenado su espacio de trabajo?", options: scale },
    { criterion: "Orden e higiene", text: "Se derrama un líquido en un pasillo. ¿Qué hace?", options: [["Señalizo y limpio de inmediato o aviso para que se limpie", 3], ["Lo dejo, alguien más lo limpiará", 0], ["Lo cubro con cartón", 1], ["Sigo con mis tareas", 0]] },
    { criterion: "Orden e higiene", text: "Al acomodar productos en anaqueles, ¿qué criterio aplica?", options: [["Primero en caducar, primero en salir, y etiquetas visibles", 3], ["Los nuevos al frente", 0], ["Donde haya espacio", 1], ["No sigo un criterio", 0]] },
    { criterion: "Orden e higiene", text: "Nota que el refrigerador no está enfriando bien. ¿Qué hace?", options: [["Lo reporto de inmediato al responsable de mantenimiento", 3], ["Espero a ver si se arregla solo", 0], ["Lo apago", 0], ["No digo nada", 0]] },
    { criterion: "Orden e higiene", text: "En el área de cremería, ¿con qué frecuencia revisaría la limpieza de utensilios?", options: scale },
    { criterion: "Orden e higiene", text: "Un cliente señala que un producto está en mal estado. Usted:", options: [["Agradezco, retiro el producto y lo reporto", 3], ["Le digo que así llegó", 0], ["Lo regreso al anaquel", 0], ["Lo discuto con el cliente", 0]] },
    // Honestidad e integridad (6)
    { criterion: "Integridad", text: "Observa que un compañero toma mercancía sin pagar. ¿Qué hace?", options: [["Lo informo al responsable de forma discreta", 3], ["No digo nada", 0], ["Le pido que me comparta", 0], ["Lo comento con otros compañeros", 1]] },
    { criterion: "Integridad", text: "Un proveedor le ofrece un regalo para que recomiende sus productos. ¿Qué hace?", options: [["Lo rechazo e informo a mi responsable", 3], ["Lo acepto", 0], ["Lo acepto si es pequeño", 1], ["Lo acepto sin decir nada", 0]] },
    { criterion: "Integridad", text: "Al cerrar su turno encuentra una diferencia en el dinero a su cargo. ¿Qué hace?", options: [["La reporto tal cual y apoyo para aclararla", 3], ["La completo de mi bolsillo sin avisar", 1], ["La oculto", 0], ["Culpo a otro turno", 0]] },
    { criterion: "Integridad", text: "¿Con qué frecuencia sigue las reglas aunque nadie lo esté supervisando?", options: scale },
    { criterion: "Integridad", text: "Un familiar le pide un descuento que no está autorizado. Usted:", options: [["Le explico que no puedo hacerlo", 3], ["Se lo doy", 0], ["Se lo doy si nadie ve", 0], ["Le pido al gerente que lo autorice como favor", 1]] },
    { criterion: "Integridad", text: "Recibe información confidencial de la empresa. ¿Qué hace con ella?", options: [["La mantengo en reserva y la uso solo para mi trabajo", 3], ["La comparto con amigos", 0], ["La publico en redes", 0], ["La comento con clientes", 0]] },
    // Seguridad (4)
    { criterion: "Seguridad", text: "Detecta un cable eléctrico dañado en la tienda. ¿Qué hace?", options: [["Alejo a las personas del área y lo reporto de inmediato", 3], ["Lo reparo yo mismo con cinta", 0], ["Lo ignoro", 0], ["Lo cubro con una caja", 0]] },
    { criterion: "Seguridad", text: "Para levantar cajas pesadas lo correcto es:", options: [["Doblar las rodillas, mantener la espalda recta y pedir ayuda si es necesario", 3], ["Levantarlas rápido con la espalda", 0], ["Arrastrarlas siempre", 1], ["No importa la forma", 0]] },
    { criterion: "Seguridad", text: "¿Sabe qué hacer en caso de sismo o incendio en un lugar de trabajo?", options: [["Sí, seguir rutas de evacuación y las indicaciones del responsable", 3], ["Más o menos", 1], ["No", 0], ["Saldría corriendo sin importar a los demás", 0]] },
    { criterion: "Seguridad", text: "Una persona sospechosa merodea la tienda. ¿Qué hace?", options: [["Aviso discretamente al responsable y sigo el protocolo", 3], ["La enfrento", 0], ["No hago nada", 0], ["Grito para alertar a todos", 1]] },
    // Aprendizaje y disposición (2)
    { criterion: "Aprendizaje", text: "Le proponen una capacitación sobre un procedimiento nuevo. ¿Qué opina?", options: [["Me interesa y la aprovecho", 3], ["La tomo si es obligatoria", 1], ["Prefiero no tomarla", 0], ["No la necesito", 0]] },
    { criterion: "Aprendizaje", text: "¿Con qué frecuencia busca aprender algo nuevo que mejore su trabajo?", options: scale },
  ],
};
