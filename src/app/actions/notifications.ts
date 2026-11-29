"use server";
import { idOnly, empty } from "@/modules/common-schemas";
import { action } from "@/server/action";
import { db } from "@/server/db";

export const markNotificationRead = action(idOnly, async ({ id }, ctx) => {
  // Solo el destinatario puede marcarla
  await db.notification.updateMany({ where: { id, userId: ctx.user.id, readAt: null }, data: { readAt: new Date() } });
});

export const markAllNotificationsRead = action(empty, async (_i, ctx) => {
  const r = await db.notification.updateMany({ where: { userId: ctx.user.id, readAt: null }, data: { readAt: new Date() } });
  return { count: r.count };
});
