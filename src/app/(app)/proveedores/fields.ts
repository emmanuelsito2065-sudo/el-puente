import type { FieldDef, Option } from "@/components/shared/entity-form";

export const supplierFields = (b: Option[]): FieldDef[] => [
  { name: "name", label: "Nombre comercial", required: true }, { name: "legalName", label: "Razón social" }, { name: "rfc", label: "RFC" },
  { name: "branchId", label: "Ámbito", type: "select", options: b, required: true }, { name: "contactName", label: "Contacto principal" }, { name: "phone", label: "Teléfono", type: "tel" },
  { name: "email", label: "Correo", type: "email" }, { name: "website", label: "Sitio web" }, { name: "paymentTerms", label: "Condiciones de pago" }, { name: "creditDays", label: "Días de crédito", type: "number", min: 0 },
  { name: "address", label: "Dirección", full: true }, { name: "offerings", label: "Productos o servicios que ofrece (referencia)", type: "textarea" }, { name: "notes", label: "Notas", type: "textarea" },
  { name: "isActive", label: "Activo", type: "checkbox", placeholder: "Proveedor activo" },
];

export const quoteFields = (suppliers: Option[]): FieldDef[] => [
  { name: "supplierId", label: "Proveedor", type: "select", options: suppliers, required: true, full: true }, { name: "quoteNumber", label: "Folio de la cotización" },
  { name: "quoteDate", label: "Fecha", type: "date", required: true }, { name: "validUntil", label: "Vigencia", type: "date" }, { name: "deliveryDays", label: "Días de entrega", type: "number", min: 0 },
  { name: "subtotal", label: "Subtotal", type: "money", required: true }, { name: "taxAmount", label: "IVA", type: "money", required: true }, { name: "paymentTerms", label: "Condiciones" },
  { name: "notes", label: "Notas", type: "textarea" },
];
