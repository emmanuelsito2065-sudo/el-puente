/**
 * Foto del colaborador (RH2). Se guarda como documento del expediente (vinculado con rol PHOTO)
 * y se muestra en el organigrama y en su expediente. Solo imágenes PNG/JPG/WEBP, máx. 3 MB.
 */
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { type AuthContext, assertWriteScope, can } from "@/server/authz";
import { AppError, NotFoundError } from "@/server/errors";
import { storage, sha256 } from "@/server/storage";
import { uploadDocument } from "@/server/services/documents";
import { IMAGE_EXT } from "@/server/storage/validate";

export async function setEmployeePhoto(ctx: AuthContext, employeeId: string, file: File) {
  const e = await db.employee.findFirst({ where: { id: employeeId, organizationId: ctx.orgId } });
  if (!e) throw new NotFoundError();
  assertWriteScope(ctx, "hr:edit", e.branchId);
  if (file.size > 3 * 1024 * 1024) throw new AppError("La foto excede 3 MB. Use una imagen más ligera.");
  await db.$transaction(async (tx) => {
    const doc = await uploadDocument(ctx, ctx.orgId, {
      file, title: `Foto — ${e.firstName} ${e.lastName}`, branchId: e.branchId, visibility: "INTERNAL", ownerModule: "hr",
      links: [{ entityType: "Employee", entityId: e.id, role: "PHOTO" }], allowedExt: IMAGE_EXT, writePermission: "hr:edit",
    }, tx);
    await tx.employee.update({ where: { id: e.id }, data: { photoDocumentId: doc.id } });
    await audit(ctx, { action: "UPDATE", entityType: "Employee", entityId: e.id, branchId: e.branchId, context: "Foto del colaborador actualizada" }, tx);
  });
}

export async function removeEmployeePhoto(ctx: AuthContext, employeeId: string) {
  const e = await db.employee.findFirst({ where: { id: employeeId, organizationId: ctx.orgId } });
  if (!e) throw new NotFoundError();
  assertWriteScope(ctx, "hr:edit", e.branchId);
  await db.$transaction(async (tx) => {
    await tx.employee.update({ where: { id: e.id }, data: { photoDocumentId: null } });
    await audit(ctx, { action: "UPDATE", entityType: "Employee", entityId: e.id, branchId: e.branchId, context: "Foto del colaborador quitada (el archivo se conserva en su expediente)" }, tx);
  });
}

/** Lee la foto para mostrarla: requiere ver el organigrama o el expediente de esa sucursal (o ser el propio colaborador). */
export async function readEmployeePhoto(ctx: AuthContext, employeeId: string) {
  const e = await db.employee.findFirst({ where: { id: employeeId, organizationId: ctx.orgId }, select: { id: true, branchId: true, photoDocumentId: true } });
  if (!e || !e.photoDocumentId) return null;
  const allowed = can(ctx, "structure:view", e.branchId) || can(ctx, "hr:view", e.branchId) || ctx.user.employeeId === e.id;
  if (!allowed) return null;
  const doc = await db.document.findFirst({ where: { id: e.photoDocumentId, organizationId: ctx.orgId }, include: { currentVersion: true } });
  const v = doc?.currentVersion;
  if (!v || !v.mimeType.startsWith("image/")) return null;
  const data = await storage().get(v.storageKey);
  if (sha256(data) !== v.sha256) return null;
  return { data, mime: v.mimeType };
}
