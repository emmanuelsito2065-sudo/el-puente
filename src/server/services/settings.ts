/**
 * Servicio de configuración heredable (corporativa -> sucursal).
 * - set corporativo: actualiza a todas las sucursales que heredan; las excepciones se conservan.
 * - override: crea/actualiza excepción explícita de sucursal (solo si el parámetro es overridable).
 * - reset: elimina la excepción y la sucursal vuelve a heredar.
 * Todo cambio queda en SettingHistory (solo inserción) y AuditLog.
 */
import { db } from "@/server/db";
import { audit } from "@/server/audit";
import { type AuthContext, authorize } from "@/server/authz";
import { AppError } from "@/server/errors";
import { SETTINGS, SETTINGS_BY_KEY, resolveSetting, type ResolvedSetting, type SettingKey, type SettingValue } from "@/lib/settings-registry";
import type { Prisma } from "@prisma/client";

const scopeKeyOf = (branchId: string | null) => branchId ?? "ORG";

export async function getSetting<K extends SettingKey>(orgId: string, key: K, branchId: string | null = null): Promise<SettingValue<K>> {
  const stored = await db.setting.findMany({ where: { organizationId: orgId, key, scopeKey: { in: ["ORG", ...(branchId ? [branchId] : [])] } } });
  return resolveSetting(key, stored, branchId).value as SettingValue<K>;
}

export async function listResolvedSettings(orgId: string, branchId: string | null): Promise<(ResolvedSetting & { label: string; description: string; group: string; input: string; options?: { value: string; label: string }[] })[]> {
  const stored = await db.setting.findMany({ where: { organizationId: orgId, scopeKey: { in: ["ORG", ...(branchId ? [branchId] : [])] } } });
  return SETTINGS.map((d) => ({
    ...resolveSetting(d.key, stored, branchId),
    label: d.label,
    description: d.description,
    group: d.group,
    input: d.input,
    options: "options" in d ? d.options : undefined,
  }));
}

function validate(key: string, value: unknown) {
  const d = SETTINGS_BY_KEY[key];
  if (!d) throw new AppError(`Parámetro desconocido: ${key}`);
  const r = d.schema.safeParse(value);
  if (!r.success) throw new AppError(`Valor inválido para «${d.label}».`);
  return { def: d, value: r.data };
}

export async function setSetting(ctx: AuthContext, input: { key: string; value: unknown; branchId: string | null; reason?: string }) {
  const { def, value } = validate(input.key, input.value);
  authorize(ctx, "settings:manage", input.branchId);
  if (input.branchId && !def.overridable) throw new AppError(`«${def.label}» es un parámetro corporativo y no admite excepciones por sucursal.`);
  if (input.branchId) {
    const branch = await db.branch.findFirst({ where: { id: input.branchId, organizationId: ctx.orgId } });
    if (!branch) throw new AppError("Sucursal inválida.");
  }
  const scopeKey = scopeKeyOf(input.branchId);
  await db.$transaction(async (tx) => {
    const prev = await tx.setting.findUnique({ where: { organizationId_scopeKey_key: { organizationId: ctx.orgId, scopeKey, key: input.key } } });
    await tx.setting.upsert({
      where: { organizationId_scopeKey_key: { organizationId: ctx.orgId, scopeKey, key: input.key } },
      create: { organizationId: ctx.orgId, branchId: input.branchId, scopeKey, key: input.key, value: value as Prisma.InputJsonValue, reason: input.reason, updatedById: ctx.user.id },
      update: { value: value as Prisma.InputJsonValue, reason: input.reason, updatedById: ctx.user.id },
    });
    await tx.settingHistory.create({
      data: {
        organizationId: ctx.orgId, branchId: input.branchId, key: input.key, action: input.branchId ? "OVERRIDE" : "SET",
        oldValue: (prev?.value ?? undefined) as Prisma.InputJsonValue | undefined, newValue: value as Prisma.InputJsonValue, reason: input.reason, changedById: ctx.user.id,
      },
    });
    await audit(ctx, { action: input.branchId ? "SETTING_OVERRIDE" : "SETTING_SET", entityType: "Setting", entityId: input.key, branchId: input.branchId, before: prev?.value, after: value, context: input.reason }, tx);
  });
}

export async function resetBranchSetting(ctx: AuthContext, input: { key: string; branchId: string; reason?: string }) {
  authorize(ctx, "settings:manage", input.branchId);
  const scopeKey = scopeKeyOf(input.branchId);
  await db.$transaction(async (tx) => {
    const prev = await tx.setting.findUnique({ where: { organizationId_scopeKey_key: { organizationId: ctx.orgId, scopeKey, key: input.key } } });
    if (!prev) throw new AppError("La sucursal ya hereda este parámetro.");
    await tx.setting.delete({ where: { id: prev.id } });
    await tx.settingHistory.create({
      data: { organizationId: ctx.orgId, branchId: input.branchId, key: input.key, action: "RESET_TO_INHERITED", oldValue: prev.value as Prisma.InputJsonValue, reason: input.reason, changedById: ctx.user.id },
    });
    await audit(ctx, { action: "SETTING_RESET", entityType: "Setting", entityId: input.key, branchId: input.branchId, before: prev.value, context: input.reason }, tx);
  });
}

export async function settingHistory(orgId: string, key?: string) {
  return db.settingHistory.findMany({ where: { organizationId: orgId, ...(key ? { key } : {}) }, orderBy: { createdAt: "desc" }, take: 100 });
}
