/**
 * Identidad corporativa. Cada cambio de contenido crea una nueva versión inmutable.
 * El sistema no redacta misión, visión ni valores: la dirección los construye y publica.
 */
import type { z } from "zod";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { type AuthContext, assertWriteScope } from "@/server/authz";
import { AppError, NotFoundError } from "@/server/errors";
import { parseBranchField } from "@/server/services/lookups";
import type { identitySchema, identityStatusSchema } from "./schemas";

export async function saveIdentity(ctx: AuthContext, input: z.infer<typeof identitySchema>) {
  const branchId = parseBranchField(input.branchId);
  if (!input.id) {
    assertWriteScope(ctx, "identity:create", branchId);
    return db.$transaction(async (tx) => {
      const item = await tx.identityItem.create({
        data: { organizationId: ctx.orgId, branchId, type: input.type, title: input.title, content: input.content, createdById: ctx.user.id, updatedById: ctx.user.id },
      });
      await tx.identityVersion.create({ data: { itemId: item.id, version: 1, title: item.title, content: item.content, status: "DRAFT", changeNote: input.changeNote ?? "Versión inicial", createdById: ctx.user.id } });
      await audit(ctx, { action: "CREATE", entityType: "IdentityItem", entityId: item.id, branchId, after: { type: item.type, title: item.title } }, tx);
      return { id: item.id };
    });
  }
  const item = await db.identityItem.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!item) throw new NotFoundError();
  assertWriteScope(ctx, "identity:edit", item.branchId);
  if (item.status === "ARCHIVED") throw new AppError("Restaure el elemento para editarlo.");
  if (item.title === input.title && item.content === input.content) throw new AppError("No hay cambios que guardar.");
  return db.$transaction(async (tx) => {
    const version = item.currentVersion + 1;
    // Editar un elemento publicado lo regresa a borrador hasta una nueva publicación aprobada
    await tx.identityItem.update({ where: { id: item.id }, data: { title: input.title, content: input.content, currentVersion: version, status: "DRAFT", updatedById: ctx.user.id } });
    await tx.identityVersion.create({ data: { itemId: item.id, version, title: input.title, content: input.content, status: "DRAFT", changeNote: input.changeNote, createdById: ctx.user.id } });
    await audit(ctx, { action: "UPDATE", entityType: "IdentityItem", entityId: item.id, branchId: item.branchId, after: { version, title: input.title }, context: input.changeNote ?? undefined }, tx);
    return { id: item.id };
  });
}

export async function setIdentityStatus(ctx: AuthContext, input: z.infer<typeof identityStatusSchema>) {
  const item = await db.identityItem.findFirst({ where: { id: input.id, organizationId: ctx.orgId } });
  if (!item) throw new NotFoundError();
  const perm = input.status === "PUBLISHED" ? "identity:approve" : input.status === "ARCHIVED" ? "identity:archive" : "identity:restore";
  assertWriteScope(ctx, perm, item.branchId);
  await db.$transaction(async (tx) => {
    await tx.identityItem.update({
      where: { id: item.id },
      data: {
        status: input.status,
        archivedAt: input.status === "ARCHIVED" ? new Date() : null,
        ...(input.status === "PUBLISHED" ? { publishedAt: new Date(), publishedById: ctx.user.id } : {}),
      },
    });
    await tx.identityVersion.update({ where: { itemId_version: { itemId: item.id, version: item.currentVersion } }, data: { status: input.status } });
    await audit(ctx, { action: input.status === "PUBLISHED" ? "PUBLISH" : input.status === "ARCHIVED" ? "ARCHIVE" : "RESTORE", entityType: "IdentityItem", entityId: item.id, branchId: item.branchId, after: { status: input.status, version: item.currentVersion }, context: input.reason }, tx);
  });
}
