/**
 * Logotipos: uno de la organización y, opcionalmente, uno por sucursal.
 * - Solo PNG o JPG (validados por contenido), máximo 2 MB. Son los formatos que admite la generación de PDF.
 * - Se guardan en el almacenamiento privado; se entregan por /api/logo tras validar la sesión y el acceso a la sucursal.
 * - Resolución: logo de la sucursal → logo de la organización → sin logo.
 */
import "server-only";
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { type AuthContext, authorize } from "@/server/authz";
import { AppError, NotFoundError } from "@/server/errors";
import { storage, newStorageKey } from "@/server/storage";
import { validateUpload } from "@/server/storage/validate";

export const LOGO_MAX_MB = 2;
export const LOGO_EXT = ["png", "jpg", "jpeg"];

export interface LogoMeta {
  /** Sucursal dueña del logo, o null si es el de la organización. */
  ownerBranchId: string | null;
  updatedAt: Date;
}

export interface LogoData {
  buffer: Buffer;
  mime: string;
}

async function target(ctx: AuthContext, branchId: string | null) {
  if (branchId) {
    const b = await db.branch.findFirst({ where: { id: branchId, organizationId: ctx.orgId }, select: { id: true, name: true, logoKey: true } });
    if (!b) throw new NotFoundError("La sucursal no existe.");
    authorize(ctx, "organization:edit", b.id, "No tiene permiso para cambiar el logo de esta sucursal.");
    return { kind: "branch" as const, id: b.id, name: b.name, hasLogo: !!b.logoKey };
  }
  authorize(ctx, "organization:edit", null, "Solo usuarios corporativos pueden cambiar el logo de la empresa.");
  const o = await db.organization.findUniqueOrThrow({ where: { id: ctx.orgId }, select: { id: true, name: true, logoKey: true } });
  return { kind: "org" as const, id: o.id, name: o.name, hasLogo: !!o.logoKey };
}

export async function saveLogo(ctx: AuthContext, branchId: string | null, file: File) {
  const t = await target(ctx, branchId);
  const f = await validateUpload(file, { maxMb: LOGO_MAX_MB, allowedExt: LOGO_EXT });
  const key = newStorageKey(`logos/${ctx.orgId}`, f.ext === "jpeg" ? "jpg" : f.ext);
  await storage().put(key, f.buffer, f.mimeType);
  const data = { logoKey: key, logoMime: f.mimeType, logoUpdatedAt: new Date() };
  await db.$transaction(async (tx) => {
    if (t.kind === "branch") await tx.branch.update({ where: { id: t.id }, data });
    else await tx.organization.update({ where: { id: t.id }, data });
    await audit(ctx, { action: "UPDATE", entityType: t.kind === "branch" ? "Branch" : "Organization", entityId: t.id, branchId: t.kind === "branch" ? t.id : null, after: { logo: f.fileName, size: f.size } }, tx);
  });
  return { ok: true };
}

export async function removeLogo(ctx: AuthContext, branchId: string | null) {
  const t = await target(ctx, branchId);
  if (!t.hasLogo) throw new AppError("No hay logo cargado.");
  const data = { logoKey: null, logoMime: null, logoUpdatedAt: new Date() };
  await db.$transaction(async (tx) => {
    if (t.kind === "branch") await tx.branch.update({ where: { id: t.id }, data });
    else await tx.organization.update({ where: { id: t.id }, data });
    await audit(ctx, { action: "UPDATE", entityType: t.kind === "branch" ? "Branch" : "Organization", entityId: t.id, branchId: t.kind === "branch" ? t.id : null, after: { logo: null } }, tx);
  });
  return { ok: true };
}

/** Qué logo corresponde a un ámbito (sin leer el archivo). `branchId` null = toda la empresa. */
export async function resolveLogo(orgId: string, branchId: string | null): Promise<(LogoMeta & { key: string; mime: string }) | null> {
  if (branchId) {
    const b = await db.branch.findFirst({ where: { id: branchId, organizationId: orgId }, select: { id: true, logoKey: true, logoMime: true, logoUpdatedAt: true } });
    if (b?.logoKey && b.logoMime) return { ownerBranchId: b.id, key: b.logoKey, mime: b.logoMime, updatedAt: b.logoUpdatedAt ?? new Date(0) };
  }
  const o = await db.organization.findUnique({ where: { id: orgId }, select: { logoKey: true, logoMime: true, logoUpdatedAt: true } });
  if (o?.logoKey && o.logoMime) return { ownerBranchId: null, key: o.logoKey, mime: o.logoMime, updatedAt: o.logoUpdatedAt ?? new Date(0) };
  return null;
}

/** Lee el archivo del logo que corresponde al ámbito. Devuelve null si no hay o no se pudo leer. */
export async function loadLogo(orgId: string, branchId: string | null): Promise<LogoData | null> {
  const meta = await resolveLogo(orgId, branchId);
  if (!meta) return null;
  try {
    return { buffer: await storage().get(meta.key), mime: meta.mime };
  } catch {
    return null;
  }
}

/** URL para mostrar el logo en la interfaz (con versión para refrescar la caché al cambiarlo). */
export function logoUrl(branchId: string | null, meta: LogoMeta | null): string | null {
  if (!meta) return null;
  const q = new URLSearchParams({ v: String(meta.updatedAt.getTime()) });
  if (branchId) q.set("sucursal", branchId);
  return `/api/logo?${q.toString()}`;
}
