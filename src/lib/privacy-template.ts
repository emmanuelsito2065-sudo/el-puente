/**
 * Plantilla de aviso de privacidad integral para candidatos (LFPDPPP, México).
 * Los espacios [ENTRE CORCHETES] los llena la dirección. Debe revisarlo un abogado antes de usarlo.
 */
export const PRIVACY_TEMPLATE = `AVISO DE PRIVACIDAD INTEGRAL PARA CANDIDATOS

[NOMBRE O RAZÓN SOCIAL DEL RESPONSABLE] (en adelante, «El Puente»), con domicilio en [CALLE, NÚMERO, COLONIA, CIUDAD, ESTADO, C.P.], es responsable del uso y protección de sus datos personales, conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares.

1. DATOS QUE RECABAMOS
Para el proceso de reclutamiento y selección recabamos: nombre, teléfono, correo electrónico, ciudad, escolaridad, experiencia laboral, disponibilidad de horario, sueldo que solicita, referencias laborales y la información que usted incluya en su solicitud o currículum. No solicitamos datos personales sensibles.

2. ¿PARA QUÉ USAMOS SUS DATOS?
Finalidades necesarias: (a) evaluar su perfil para la vacante; (b) contactarle para entrevistas y cuestionarios; (c) verificar sus referencias laborales; (d) en su caso, integrar su expediente si es contratado(a).
Finalidad adicional: conservar su solicitud hasta por [PLAZO, p. ej. 6 meses] para considerarle en futuras vacantes. Si no desea esta finalidad, indíquelo al correo [CORREO DE CONTACTO].

3. TRANSFERENCIAS
No compartimos sus datos con terceros, salvo las excepciones del artículo 37 de la Ley. Para verificar referencias, contactaremos únicamente a las personas que usted nos indique.

4. DERECHOS ARCO Y REVOCACIÓN DEL CONSENTIMIENTO
Usted puede acceder, rectificar, cancelar u oponerse al uso de sus datos (derechos ARCO), así como revocar su consentimiento, enviando una solicitud a [CORREO DE CONTACTO] o en [DOMICILIO / SUCURSAL], con su nombre, un medio para responderle, copia de una identificación y la descripción de lo que solicita. Le responderemos en un plazo máximo de 20 días hábiles.

5. CONSERVACIÓN
Si no es contratado(a), sus datos se conservan por [PLAZO] y después se eliminan de forma segura.

6. CAMBIOS AL AVISO
Cualquier cambio a este aviso se publicará en el formulario de solicitud de empleo. La versión vigente se identifica por su fecha.

Fecha de la última actualización: [FECHA]`;

/** Versión automática por fecha: «2026-12-08»; si ya hubo un cambio hoy, «2026-12-08.2», «.3»… */
export function nextNoticeVersion(current: string | null | undefined, today: string): string {
  if (!current || !current.startsWith(today)) return today;
  const n = Number(current.slice(today.length + 1) || "1");
  return `${today}.${(Number.isFinite(n) ? n : 1) + 1}`;
}
