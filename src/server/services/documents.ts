/**
 * Centro de documentación: documentos versionados, privados y con control de acceso.
 * Reglas de acceso (canAccessDocument):
 *   - INTERNAL     : permiso de lectura del módulo dueño + ámbito de sucursal.
 *   - RESTRICTED   : además documents:view_restricted.
 *   - CONFIDENTIAL : además documents:view_confidential, o permiso específico del módulo dueño
 *                    (hr:documents para expedientes, recruitment:view para solicitudes).
 */
import type { Document, DocumentVisibility } from "@prisma/client";
import { db, type Tx } from "@/server/db";
import { audit } from "@/server/audit";
import { type AuthContext, can, assertWriteScope } from "@/server/authz";
import { AppError, ForbiddenError, NotFoundError } from "@/server/errors";
import { storage, newStorageKey, sha256 } from "@/server/storage";
import { validateUpload, type ValidatedFile } from "@/server/storage/validate";
import { getSetting } from "@/server/services/settings";

const MODULE_READ: Record<string, string> = {
  documents: "documents:view",
  hr: "hr:documents",
  recruitment: "recruitment:view",
  finance: "finance:view",
  maintenance: "maintenance:view",
  quality: "quality:view",
  suppliers: "suppliers:view",
  tasks: "tasks:view",
  marketing: "marketing:view",
  identity: "identity:view",
};

export function readPermissionFor(ownerModule: string) {
  return MODULE_READ[ownerModule] ?? "documents:view";
}

export function canAccessDocument(ctx: AuthContext, doc: Pick<Document, "branchId" | "visibility" | "ownerModule">, selfOwned = false): boolean {
  if (selfOwned) return true; // el propio empleado sobre su expediente (validado por el llamador)
  const perm = readPermissionFor(doc.ownerModule);
  const corporateVisible = doc.ownerModule === "documents" || doc.ownerModule === "identity";
  const inScope = doc.branchId === null && corporateVisible ? can(ctx, perm) : can(ctx, perm, doc.branchId);
  if (!inScope) return false;
  if (doc.visibility === "INTERNAL") return true;
  if (doc.visibility === "RESTRICTED") return can(ctx, "documents:view_restricted", doc.branchId) || doc.ownerModule !== "documents";
  // CONFIDENTIAL
  return can(ctx, "documents:view_confidential", doc.branchId) || (doc.ownerModule !== "documents" && can(ctx, perm, doc.branchId));
}

async function storeFile(f: ValidatedFile) {
  const key = newStorageKey("documents", f.ext);
  await storage().put(key, f.buffer, f.mimeType);
  return { key, hash: sha256(f.buffer) };
}

export interface UploadInput {
  file: File;
  title: string;
  description?: string | null;
  categoryId?: string | null;
  branchId: string | null;
  visibility: DocumentVisibility;
  ownerModule?: string;
  links?: { entityType: string; entityId: string; role?: string }[];
  allowedExt?: string[];
  /** permiso de escritura a verificar; por defecto documents:create */
  writePermission?: string;
  /** omitir verificación de permisos (formulario público de empleo) */
  publicUpload?: boolean;
}

export async function uploadDocument(ctx: AuthContext | null, orgId: string, input: UploadInput, tx?: Tx) {
  if (!input.publicUpload) {
    if (!ctx) throw new ForbiddenError();
    assertWriteScope(ctx, input.writePermission ?? "documents:create", input.branchId);
  }
  const maxMb = await getSetting(orgId, "documents.maxUploadMb");
  const f = await validateUpload(input.file, { maxMb, allowedExt: input.allowedExt });
  const stored = await storeFile(f);
  const run = async (t: Tx) => {
    const doc = await t.document.create({
      data: {
        organizationId: orgId, branchId: input.branchId, categoryId: input.categoryId ?? null, title: input.title.slice(0, 200),
        description: input.description ?? null, visibility: input.visibility, ownerModule: input.ownerModule ?? "documents", createdById: ctx?.user.id ?? null,
      },
    });
    const version = await t.documentVersion.create({
      data: { documentId: doc.id, version: 1, storageKey: stored.key, fileName: f.fileName, mimeType: f.mimeType, sizeBytes: f.size, sha256: stored.hash, uploadedById: ctx?.user.id ?? null },
    });
    await t.document.update({ where: { id: doc.id }, data: { currentVersionId: version.id } });
    for (const l of input.links ?? []) {
      await t.documentLink.create({ data: { documentId: doc.id, entityType: l.entityType, entityId: l.entityId, role: l.role ?? null } });
    }
    await audit(ctx, { action: "UPLOAD", entityType: "Document", entityId: doc.id, branchId: input.branchId, after: { title: doc.title, fileName: f.fileName, size: f.size, visibility: input.visibility, links: input.links } }, t);
    return { id: doc.id, versionId: version.id };
  };
  return tx ? run(tx) : db.$transaction(run);
}

export async function addDocumentVersion(ctx: AuthContext, documentId: string, file: File, changeNote?: string) {
  const doc = await db.document.findFirst({ where: { id: documentId, organizationId: ctx.orgId }, include: { versions: { orderBy: { version: "desc" }, take: 1 } } });
  if (!doc) throw new NotFoundError();
  if (doc.archivedAt) throw new AppError("El documento está archivado; restáurelo para agregar versiones.");
  assertWriteScope(ctx, doc.ownerModule === "documents" ? "documents:edit" : readPermissionFor(doc.ownerModule), doc.branchId);
  const maxMb = await getSetting(ctx.orgId, "documents.maxUploadMb");
  const f = await validateUpload(file, { maxMb });
  const stored = await storeFile(f);
  const next = (doc.versions[0]?.version ?? 0) + 1;
  return db.$transaction(async (t) => {
    const v = await t.documentVersion.create({
      data: { documentId, version: next, storageKey: stored.key, fileName: f.fileName, mimeType: f.mimeType, sizeBytes: f.size, sha256: stored.hash, changeNote: changeNote ?? null, uploadedById: ctx.user.id },
    });
    await t.document.update({ where: { id: documentId }, data: { currentVersionId: v.id } });
    await audit(ctx, { action: "NEW_VERSION", entityType: "Document", entityId: documentId, branchId: doc.branchId, after: { version: next, fileName: f.fileName, changeNote } }, t);
    return { versionId: v.id, version: next };
  });
}

export async function setDocumentArchived(ctx: AuthContext, documentId: string, archived: boolean) {
  const doc = await db.document.findFirst({ where: { id: documentId, organizationId: ctx.orgId } });
  if (!doc) throw new NotFoundError();
  assertWriteScope(ctx, archived ? "documents:archive" : "documents:restore", doc.branchId);
  await db.$transaction(async (t) => {
    await t.document.update({ where: { id: documentId }, data: { archivedAt: archived ? new Date() : null } });
    await audit(ctx, { action: archived ? "ARCHIVE" : "RESTORE", entityType: "Document", entityId: documentId, branchId: doc.branchId }, t);
  });
}

/** Lee un archivo verificando permisos. Usado por /api/files/[versionId]. */
export async function readDocumentVersion(ctx: AuthContext, versionId: string) {
  const v = await db.documentVersion.findUnique({ where: { id: versionId }, include: { document: { include: { links: true } } } });
  if (!v || v.document.organizationId !== ctx.orgId) throw new NotFoundError();
  // El empleado puede descargar documentos vinculados a su propio expediente
  const selfOwned = !!ctx.user.employeeId && can(ctx, "hr:view_own") && v.document.visibility !== "CONFIDENTIAL" &&
    v.document.links.some((l) => l.entityType === "Employee" && l.entityId === ctx.user.employeeId);
  if (!canAccessDocument(ctx, v.document, selfOwned)) throw new ForbiddenError("No tiene acceso a este documento.");
  const data = await storage().get(v.storageKey);
  if (sha256(data) !== v.sha256) throw new AppError("La verificación de integridad del archivo falló.", 500);
  await audit(ctx, { action: "DOWNLOAD", entityType: "Document", entityId: v.documentId, branchId: v.document.branchId, context: `v${v.version}` });
  return { data, fileName: v.fileName, mimeType: v.mimeType };
}

export async function linkedDocuments(ctx: AuthContext, entityType: string, entityId: string) {
  const links = await db.documentLink.findMany({
    where: { entityType, entityId, document: { organizationId: ctx.orgId } },
    include: { document: { include: { currentVersion: true, category: true } } },
    orderBy: { createdAt: "desc" },
  });
  return links.filter((l) => canAccessDocument(ctx, l.document, entityType === "Employee" && entityId === ctx.user.employeeId && l.document.visibility !== "CONFIDENTIAL"));
}
