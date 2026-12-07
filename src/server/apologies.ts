import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { delayApologyEmail } from "./email-templates";
import { getBrand, sendEmail } from "./notifications";

/**
 * Disculpas por demora: recargas pagadas que se entregaron tarde (más de 1 hora después del pago) o que siguen sin
 * entregarse. Cada pedido recibe la disculpa una sola vez (Notification única por pedido y plantilla).
 */
export const APOLOGY_TEMPLATE = "delay_apology";
const LATE_MS = 60 * 60_000;
/** Un pedido pagado y aún sin entregar cuenta como demorado pasados 30 minutos. */
const STUCK_MS = 30 * 60_000;

export type DelayRow = { number: string; status: string; minutes: number; delivered: boolean; apologized: boolean; reason: string | null };

export async function findDelayedOrders(days: number): Promise<DelayRow[]> {
  const since = new Date(Date.now() - days * 86_400_000);
  const orders = await db.order.findMany({
    where: { type: "TOPUP", isTest: false, paidAt: { not: null, gte: since }, status: { in: ["PAID", "PROCESSING", "DELIVERED", "DELIVERY_FAILED"] } },
    select: { id: true, number: true, status: true, paidAt: true, deliveredAt: true, notifications: { where: { template: APOLOGY_TEMPLATE }, select: { status: true } }, delivery: { select: { lastError: true, attempts: true } } },
    orderBy: { paidAt: "desc" },
  });
  const now = Date.now();
  return orders.flatMap((o) => {
    const delivered = o.status === "DELIVERED";
    const end = delivered ? (o.deliveredAt ?? o.paidAt!).getTime() : now;
    const ms = end - o.paidAt!.getTime();
    if (delivered ? ms <= LATE_MS : ms <= STUCK_MS) return [];
    return [{ number: o.number, status: o.status, minutes: Math.round(ms / 60_000), delivered, apologized: o.notifications.some((n) => n.status === "SENT"), reason: delivered ? null : (o.delivery?.lastError ?? "Sin entrega registrada").replace(/\d{6,}/g, "…").slice(0, 160) }];
  });
}

/** Envía la disculpa a los pedidos demorados que aún no la recibieron. Con dryRun solo cuenta. */
export async function sendDelayApologies({ days, dryRun }: { days: number; dryRun: boolean }) {
  const rows = await findDelayedOrders(days);
  const pending = rows.filter((r) => !r.apologized);
  const result = { rows, sent: 0, skipped: 0, failed: 0 };
  if (dryRun) return result;
  const brand = await getBrand();
  for (const r of pending) {
    const o = await db.order.findUnique({ where: { number: r.number }, select: { id: true, number: true, trackingToken: true, customerEmail: true, playerId: true, itemSnapshot: true } });
    if (!o) continue;
    // Reintento seguro: si ya existe la fila (envío anterior fallido u omitido), se reutiliza.
    let notification;
    try {
      notification = await db.notification.create({ data: { orderId: o.id, channel: "email", recipient: o.customerEmail, template: APOLOGY_TEMPLATE } });
    } catch (err) {
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")) throw err;
      notification = await db.notification.findFirst({ where: { orderId: o.id, template: APOLOGY_TEMPLATE } });
      if (!notification || notification.status === "SENT") continue;
    }
    const email = delayApologyEmail(brand, {
      number: o.number,
      item: (o.itemSnapshot as { name?: string }).name ?? "Diamantes Free Fire",
      playerId: o.playerId,
      link: `${env.appUrl}/pedido/${o.number}?t=${o.trackingToken}`,
      delivered: r.delivered,
    });
    const s = await sendEmail(o.customerEmail, APOLOGY_TEMPLATE, email);
    await db.notification.update({ where: { id: notification.id }, data: { status: s.status, sentAt: s.status === "SENT" ? new Date() : null, error: s.error ?? null } });
    if (s.status === "SENT") {
      result.sent++;
      r.apologized = true;
    } else if (s.status === "SKIPPED") result.skipped++;
    else result.failed++;
  }
  return result;
}
