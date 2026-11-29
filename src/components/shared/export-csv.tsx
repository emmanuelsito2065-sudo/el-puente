"use client";
import { Download } from "lucide-react";
import { Button } from "@/components/ui";

function esc(v: string) {
  // Previene inyección de fórmulas en hojas de cálculo
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Exporta a CSV (UTF-8 con BOM para Excel) datos ya autorizados y calculados en el servidor. */
export function ExportCsvButton({ rows, filename, label = "Exportar CSV" }: { rows: (string | number)[][]; filename: string; label?: string }) {
  return (
    <Button
      variant="secondary"
      onClick={() => {
        const csv = rows.map((r) => r.map((c) => esc(String(c ?? ""))).join(",")).join("\r\n");
        const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
      }}
    >
      <Download /> {label}
    </Button>
  );
}
