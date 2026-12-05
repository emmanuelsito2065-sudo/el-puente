import { describe, expect, it } from "vitest";
import { formatIdentity, IDENTITY_GUIDE } from "@/lib/identity-format";
import { IDENTITY_TYPES } from "@/modules/identity/schemas";

describe("acomodo automático de la identidad corporativa", () => {
  it("cada tipo de elemento tiene guía de redacción", () => {
    for (const t of IDENTITY_TYPES) {
      expect(IDENTITY_GUIDE[t], t).toBeDefined();
      expect(IDENTITY_GUIDE[t]!.help.length).toBeGreaterThan(20);
    }
  });

  it("misión: el primer párrafo se destaca y el resto queda en párrafos", () => {
    const b = formatIdentity("MISSION", "Frase principal\ncontinúa aquí.\n\nExplicación 1.\n\nExplicación 2.");
    expect(b[0]).toEqual({ kind: "quote", text: "Frase principal continúa aquí." });
    expect(b[1]).toEqual({ kind: "paragraphs", items: ["Explicación 1.", "Explicación 2."] });
  });

  it("valores: cada renglón «Nombre: explicación» es una tarjeta (acepta viñetas y guiones)", () => {
    const b = formatIdentity("VALUES", "- Honestidad: decir la verdad\n• Servicio - atender con gusto\nLimpieza");
    expect(b).toEqual([{ kind: "cards", items: [
      { title: "Honestidad", text: "decir la verdad" }, { title: "Servicio", text: "atender con gusto" }, { title: "Limpieza", text: "" },
    ] }]);
  });

  it("código de conducta: lista numerada sin repetir la numeración escrita", () => {
    expect(formatIdentity("CODE_OF_CONDUCT", "1. Llegar puntual\n2) Tratar con respeto\n\n- Cuidar el inventario")).toEqual([
      { kind: "list", items: ["Llegar puntual", "Tratar con respeto", "Cuidar el inventario"] },
    ]);
  });

  it("historia: renglones con año forman línea del tiempo; los demás, texto", () => {
    const b = formatIdentity("HISTORY", "Introducción.\n1998 - Apertura\n2005: Segunda tienda\n2010-2012 - Remodelación");
    expect(b[0]).toEqual({ kind: "paragraphs", items: ["Introducción."] });
    expect(b[1]).toEqual({ kind: "timeline", items: [{ when: "1998", text: "Apertura" }, { when: "2005", text: "Segunda tienda" }, { when: "2010-2012", text: "Remodelación" }] });
    expect(formatIdentity("HISTORY", "Solo texto sin fechas.")).toEqual([{ kind: "paragraphs", items: ["Solo texto sin fechas."] }]);
  });

  it("colores: detecta el código hexadecimal y el uso", () => {
    expect(formatIdentity("COLORS", "Rojo: #c62828 - letreros\nCrema")).toEqual([{ kind: "colors", items: [
      { name: "Rojo", hex: "#C62828", note: "letreros" }, { name: "Crema", hex: null, note: "" },
    ] }]);
  });

  it("contenido vacío no produce bloques", () => {
    expect(formatIdentity("VALUES", "   ")).toEqual([]);
  });
});
