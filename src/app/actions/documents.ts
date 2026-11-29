"use server";
import { z } from "zod";
import { requireActionContext } from "@/server/context";
import { toActionError, action, type ActionResult } from "@/server/action";
import { uploadDocument, addDocumentVersion, setDocumentArchived } from "@/server/services/documents";
import { resolveEntity } from "@/modules/documents/entity-resolver";
import { db } from "@/server/db";
import { parseBranchField } from "@/server/services/lookups";
import { archiveDocSchema } from "@/modules/documents/schemas";

const VIS = ["INTERNAL", "RESTRICTED", "CONFIDENTIAL"] as const;

/** Carga de archivo (FormData). Si viene entityType/entityId, el ámbito se deriva del registro. */
export async function uploadDocumentAction(fd: FormData): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await requireActionContext();
    const file = fd.get("file");
    if (!(file instanceof File)) return { ok: false, error: "Seleccione un archivo." };
    const title = String(fd.get("title") ?? "").trim() || file.name;
    const description = String(fd.get("description") ?? "").trim() || null;
    const entityType = String(fd.get("entityType") ?? "");
    const entityId = String(fd.get("entityId") ?? "");
    const role = String(fd.get("role") ?? "") || undefined;
    const visRaw = String(fd.get("visibility") ?? "");
    const visibility = (VIS as readonly string[]).includes(visRaw) ? (visRaw as (typeof VIS)[number]) : null;

    if (entityType && entityId) {
      const r = await resolveEntity(ctx.orgId, entityType, entityId);
      const cat = await db.documentCategory.findFirst({ where: { organizationId: ctx.orgId, slug: r.categorySlug } });
      const res = await uploadDocument(ctx, ctx.orgId, {
        file, title, description, branchId: r.branchId, visibility: visibility ?? r.defaultVisibility, ownerModule: r.ownerModule,
        categoryId: cat?.id ?? null, writePermission: r.writePermission, links: [{ entityType, entityId, role }],
      });
      return { ok: true, data: { id: res.id }, message: "Documento cargado." };
    }
    const categoryId = String(fd.get("categoryId") ?? "") || null;
    if (categoryId && !(await db.documentCategory.findFirst({ where: { id: categoryId, organizationId: ctx.orgId } }))) return { ok: false, error: "Categoría inválida." };
    const res = await uploadDocument(ctx, ctx.orgId, { file, title, description, categoryId, branchId: parseBranchField(String(fd.get("branchId") ?? "")), visibility: visibility ?? "INTERNAL" });
    return { ok: true, data: { id: res.id }, message: "Documento cargado." };
  } catch (e) {
    return toActionError(e);
  }
}

export async function newVersionAction(fd: FormData): Promise<ActionResult<{ version: number }>> {
  try {
    const ctx = await requireActionContext();
    const file = fd.get("file");
    const documentId = z.string().min(1).parse(fd.get("documentId"));
    if (!(file instanceof File)) return { ok: false, error: "Seleccione un archivo." };
    const r = await addDocumentVersion(ctx, documentId, file, String(fd.get("changeNote") ?? "") || undefined);
    return { ok: true, data: { version: r.version }, message: `Versión ${r.version} cargada.` };
  } catch (e) {
    return toActionError(e);
  }
}

export const archiveDocumentAction = action(archiveDocSchema, async (i, ctx) => setDocumentArchived(ctx, i.id, i.archived));
