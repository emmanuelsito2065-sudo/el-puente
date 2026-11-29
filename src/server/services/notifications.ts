/**
 * Centro de notificaciones.
 * Canal activo: IN_APP. Canales EMAIL y WHATSAPP: arquitectura preparada (ChannelProvider),
 * pero NO configurados. No se simula ningún envío externo: si un canal no tiene credenciales,
 * se reporta como NOT_CONFIGURED.
 * Las notificaciones nunca incluyen datos sensibles en el cuerpo: solo un enlace al registro,
 * donde se vuelven a validar permisos.
 */
import type { NotificationPriority } from "@prisma/client";
import { db, type Tx } from "@/server/db";
import { logger } from "@/server/logger";

export interface ChannelProvider {
  channel: "EMAIL" | "WHATSAPP";
  isConfigured(): boolean;
  describe(): string;
}

export const CHANNELS: ChannelProvider[] = [
  {
    channel: "EMAIL",
    isConfigured: () => !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_FROM),
    describe: () => "Correo electrónico (SMTP). Requiere SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD y SMTP_FROM, más la implementación del proveedor.",
  },
  {
    channel: "WHATSAPP",
    isConfigured: () => !!(process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN),
    describe: () => "WhatsApp Business Platform (API oficial de Meta). Requiere cuenta verificada, plantillas aprobadas, WHATSAPP_PHONE_NUMBER_ID y WHATSAPP_ACCESS_TOKEN.",
  },
];

export interface NotifyInput {
  type: string;
  title: string;
  body?: string;
  priority?: NotificationPriority;
  entityType?: string;
  entityId?: string;
  link?: string;
  /** evita duplicados por usuario (p. ej. "task-overdue:<id>:<fecha>") */
  dedupeKey?: string;
}

export async function notify(orgId: string, userIds: (string | null | undefined)[], input: NotifyInput, tx: Tx = db) {
  const unique = [...new Set(userIds.filter((u): u is string => !!u))];
  let created = 0;
  for (const userId of unique) {
    try {
      if (input.dedupeKey) {
        const exists = await tx.notification.findUnique({ where: { userId_dedupeKey: { userId, dedupeKey: input.dedupeKey } } });
        if (exists) continue;
      }
      await tx.notification.create({
        data: {
          organizationId: orgId, userId, type: input.type, title: input.title.slice(0, 200), body: input.body?.slice(0, 1000),
          priority: input.priority ?? "NORMAL", entityType: input.entityType, entityId: input.entityId, link: input.link, dedupeKey: input.dedupeKey,
          deliveries: { create: [{ channel: "IN_APP", status: "SENT" }] },
        },
      });
      created++;
    } catch (e) {
      logger.warn("notify_failed", { userId, type: input.type, err: e });
    }
  }
  return created;
}

/** Usuarios con un permiso en el ámbito de una sucursal (o corporativo). */
export async function usersWithPermission(orgId: string, perm: string, branchId: string | null) {
  const roles = await db.userRole.findMany({
    where: {
      user: { organizationId: orgId, status: "ACTIVE" },
      role: { permissions: { some: { permission: { key: perm } } } },
      OR: [{ branchId: null }, ...(branchId ? [{ branchId }] : [])],
    },
    select: { userId: true },
  });
  return [...new Set(roles.map((r) => r.userId))];
}
