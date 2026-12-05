/**
 * Identidad corporativa: guía de redacción por tipo y acomodo automático del texto.
 * El contenido se guarda como texto; al mostrarlo (pantalla y PDF) se acomoda según el tipo:
 *   - "quote":     la primera parte se destaca (misión, visión, propósito…); lo demás, en párrafos.
 *   - "cards":     una tarjeta por renglón "Nombre: explicación" (valores, principios…).
 *   - "list":      lista numerada, un punto por renglón (código de conducta, políticas…).
 *   - "timeline":  renglones que empiezan con año "1998 - …" forman una línea del tiempo (historia).
 *   - "colors":    renglones "Nombre: #RRGGBB - uso" muestran muestras de color.
 *   - "paragraphs": párrafos.
 * Es una función pura: se usa igual en la pantalla y en el PDF.
 */

export type IdentityFormat = "quote" | "cards" | "list" | "timeline" | "colors" | "paragraphs";

export interface IdentityGuide {
  format: IdentityFormat;
  /** Pregunta que responde este elemento. */
  question: string;
  /** Cómo escribirlo (se muestra en el formulario). */
  help: string;
  /** Ejemplo de estructura (no es contenido propuesto: solo muestra el formato). */
  placeholder: string;
  /** Título sugerido para el elemento. */
  defaultTitle: string;
}

export const IDENTITY_GUIDE: Record<string, IdentityGuide> = {
  HISTORY: {
    format: "timeline", defaultTitle: "Nuestra historia",
    question: "¿Cómo nació la empresa y cuáles han sido sus momentos más importantes?",
    help: "Escriba un acontecimiento por renglón empezando con el año, por ejemplo «2010 - Abrimos la primera tienda». Se acomoda como línea del tiempo. Los renglones sin año se muestran como texto.",
    placeholder: "AAAA - Acontecimiento importante\nAAAA - Otro acontecimiento",
  },
  BACKGROUND: {
    format: "timeline", defaultTitle: "Antecedentes",
    question: "¿Qué situación o necesidad dio origen al negocio?",
    help: "Explique el contexto en párrafos. Si menciona fechas, escriba un renglón por fecha empezando con el año para verlo como línea del tiempo.",
    placeholder: "Párrafo con el contexto…",
  },
  PURPOSE: {
    format: "quote", defaultTitle: "Propósito",
    question: "¿Para qué existe la empresa, más allá de vender?",
    help: "Escriba una frase breve y clara en el primer párrafo (se destacará). Puede agregar una explicación en los párrafos siguientes.",
    placeholder: "Frase del propósito.\n\nExplicación opcional…",
  },
  MISSION: {
    format: "quote", defaultTitle: "Misión",
    question: "¿Qué hacemos, para quién lo hacemos y cómo lo hacemos?",
    help: "Primer párrafo: la misión en una o dos oraciones (se destacará). Responda: qué ofrecemos, a quién y qué nos distingue. Después puede explicar cada parte.",
    placeholder: "Ofrecemos … a … mediante …\n\nExplicación opcional…",
  },
  VISION: {
    format: "quote", defaultTitle: "Visión",
    question: "¿Qué queremos llegar a ser y en cuánto tiempo?",
    help: "Primer párrafo: la visión en una o dos oraciones, idealmente con un horizonte de tiempo (se destacará). Después puede explicar cómo se medirá.",
    placeholder: "Ser … en … para el año …\n\nExplicación opcional…",
  },
  VALUES: {
    format: "cards", defaultTitle: "Nuestros valores",
    question: "¿Qué principios guían el comportamiento de todos en la empresa?",
    help: "Un valor por renglón con el formato «Nombre: qué significa en el día a día». Cada renglón se convierte en una tarjeta.",
    placeholder: "Valor: qué significa en la práctica\nOtro valor: qué significa en la práctica",
  },
  PHILOSOPHY: {
    format: "quote", defaultTitle: "Filosofía",
    question: "¿Cuál es la forma de pensar y de trabajar que nos caracteriza?",
    help: "Primer párrafo: la idea central (se destacará). Luego los párrafos que la explican.",
    placeholder: "Idea central.\n\nExplicación…",
  },
  CULTURE: {
    format: "cards", defaultTitle: "Cultura organizacional",
    question: "¿Cómo convivimos y trabajamos día a día?",
    help: "Un rasgo por renglón con el formato «Rasgo: cómo se vive». Cada renglón se convierte en una tarjeta.",
    placeholder: "Rasgo: cómo se vive en la empresa\nOtro rasgo: cómo se vive",
  },
  DNA: {
    format: "quote", defaultTitle: "ADN empresarial",
    question: "¿Qué nos hace únicos y no debe cambiar nunca?",
    help: "Primer párrafo: la esencia en una frase (se destacará). Después, lo que la compone.",
    placeholder: "Nuestra esencia es …\n\nExplicación…",
  },
  MANIFESTO: {
    format: "paragraphs", defaultTitle: "Manifiesto",
    question: "¿En qué creemos y a qué nos comprometemos públicamente?",
    help: "Escriba en párrafos separados por un renglón en blanco.",
    placeholder: "Creemos en …\n\nNos comprometemos a …",
  },
  CODE_OF_CONDUCT: {
    format: "list", defaultTitle: "Código de conducta",
    question: "¿Qué conductas se esperan y cuáles no se permiten?",
    help: "Una regla por renglón. Se numeran automáticamente. Puede empezar con «Debemos…» o «No se permite…».",
    placeholder: "Regla de conducta\nOtra regla de conducta",
  },
  GENERAL_POLICIES: {
    format: "list", defaultTitle: "Políticas generales",
    question: "¿Qué reglas generales aplican a toda la empresa?",
    help: "Una política por renglón. Se numeran automáticamente.",
    placeholder: "Política\nOtra política",
  },
  SERVICE_PRINCIPLES: {
    format: "cards", defaultTitle: "Principios de servicio",
    question: "¿Cómo debemos atender a cada cliente?",
    help: "Un principio por renglón con el formato «Principio: cómo se aplica con el cliente». Cada renglón se convierte en una tarjeta.",
    placeholder: "Principio: cómo se aplica\nOtro principio: cómo se aplica",
  },
  CORPORATE_OBJECTIVES: {
    format: "list", defaultTitle: "Objetivos corporativos",
    question: "¿Qué grandes metas persigue la empresa?",
    help: "Un objetivo por renglón. Se numeran automáticamente. Para medir su avance use Estrategia › Objetivos SMART.",
    placeholder: "Objetivo general\nOtro objetivo general",
  },
  VISUAL_IDENTITY: {
    format: "paragraphs", defaultTitle: "Identidad visual",
    question: "¿Cómo debe verse la marca en tiendas, anuncios y documentos?",
    help: "Describa en párrafos los lineamientos visuales.",
    placeholder: "Lineamiento visual…",
  },
  LOGO: {
    format: "paragraphs", defaultTitle: "Uso del logotipo",
    question: "¿Cómo se usa correctamente el logotipo?",
    help: "Describa en párrafos los usos correctos e incorrectos. El archivo del logo se carga en Empresa y sucursales.",
    placeholder: "Usos correctos…\n\nUsos incorrectos…",
  },
  COLORS: {
    format: "colors", defaultTitle: "Colores institucionales",
    question: "¿Cuáles son los colores oficiales de la marca?",
    help: "Un color por renglón con el formato «Nombre: #RRGGBB - para qué se usa». Se mostrará una muestra de cada color.",
    placeholder: "Nombre del color: #RRGGBB - uso\nOtro color: #RRGGBB - uso",
  },
  TYPOGRAPHY: {
    format: "list", defaultTitle: "Tipografía",
    question: "¿Qué tipos de letra se usan y para qué?",
    help: "Una tipografía por renglón indicando su uso (títulos, textos, etc.).",
    placeholder: "Tipografía - uso\nOtra tipografía - uso",
  },
  BRAND_MANUAL: {
    format: "paragraphs", defaultTitle: "Manual de identidad",
    question: "¿Cuáles son las reglas generales para usar la marca?",
    help: "Escriba en párrafos separados por un renglón en blanco.",
    placeholder: "Regla general…",
  },
};

export type IdentityBlock =
  | { kind: "quote"; text: string }
  | { kind: "paragraphs"; items: string[] }
  | { kind: "cards"; items: { title: string; text: string }[] }
  | { kind: "list"; items: string[] }
  | { kind: "timeline"; items: { when: string; text: string }[] }
  | { kind: "colors"; items: { name: string; hex: string | null; note: string }[] };

const BULLET = /^\s*(?:[-*•·]|\d{1,3}[.)-])\s+/;

function lines(content: string): string[] {
  return content.replace(/\r\n?/g, "\n").split("\n").map((l) => l.trim()).filter(Boolean);
}

function paragraphs(content: string): string[] {
  return content.replace(/\r\n?/g, "\n").split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean);
}

/** Separa "Nombre: explicación" (también acepta " - " como separador). */
function splitTitle(line: string): { title: string; text: string } {
  const clean = line.replace(BULLET, "");
  const m = clean.match(/^([^:]{1,80}):\s*(.*)$/) ?? clean.match(/^(.{1,80}?)\s+[-–—]\s+(.*)$/);
  return m ? { title: m[1]!.trim(), text: m[2]!.trim() } : { title: clean, text: "" };
}

/** Acomoda el contenido según el tipo de elemento. */
export function formatIdentity(type: string, content: string): IdentityBlock[] {
  const format = IDENTITY_GUIDE[type]?.format ?? "paragraphs";
  const text = content ?? "";
  if (!text.trim()) return [];
  switch (format) {
    case "quote": {
      const ps = paragraphs(text);
      const out: IdentityBlock[] = [{ kind: "quote", text: ps[0]! }];
      if (ps.length > 1) out.push({ kind: "paragraphs", items: ps.slice(1) });
      return out;
    }
    case "cards":
      return [{ kind: "cards", items: lines(text).map(splitTitle) }];
    case "list":
      return [{ kind: "list", items: lines(text).map((l) => l.replace(BULLET, "")) }];
    case "timeline": {
      const ls = lines(text);
      const dated = ls.map((l) => l.match(/^\s*((?:19|20)\d{2}(?:\s*[-–]\s*(?:19|20)\d{2})?)\s*[-–—:.]\s*(.+)$/));
      if (dated.filter(Boolean).length === 0) return [{ kind: "paragraphs", items: paragraphs(text) }];
      const out: IdentityBlock[] = [];
      let tl: { when: string; text: string }[] = [];
      let free: string[] = [];
      const flush = () => {
        if (tl.length) out.push({ kind: "timeline", items: tl });
        if (free.length) out.push({ kind: "paragraphs", items: free });
        tl = [];
        free = [];
      };
      ls.forEach((l, i) => {
        const m = dated[i];
        if (m) {
          if (free.length) flush();
          tl.push({ when: m[1]!.replace(/\s+/g, ""), text: m[2]!.trim() });
        } else {
          if (tl.length) flush();
          free.push(l);
        }
      });
      flush();
      return out;
    }
    case "colors":
      return [{
        kind: "colors",
        items: lines(text).map((l) => {
          const { title, text: rest } = splitTitle(l);
          const hex = (rest.match(/#[0-9a-fA-F]{6}\b/) ?? title.match(/#[0-9a-fA-F]{6}\b/))?.[0]?.toUpperCase() ?? null;
          const note = rest.replace(/#[0-9a-fA-F]{6}\b/, "").replace(/^\s*[-–—,:]\s*/, "").trim();
          return { name: title.replace(/#[0-9a-fA-F]{6}\b/, "").trim() || "Color", hex, note };
        }),
      }];
    default:
      return [{ kind: "paragraphs", items: paragraphs(text) }];
  }
}
