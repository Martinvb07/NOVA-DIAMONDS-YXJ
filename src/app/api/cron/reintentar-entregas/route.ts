import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { safeEqual } from "@/lib/crypto";
import { env } from "@/lib/env";
import { retryDelivery } from "@/server/orders";
import { supplierApi } from "@/server/integrations/topup/rechargegame";

export const dynamic = "force-dynamic";

/**
 * Reintento manual de las recargas pagadas con «Error de entrega» (por ejemplo, después de recargar saldo en el
 * proveedor, cuando el reintento automático ya agotó sus intentos). Usa el mismo «Reintentar entrega» del panel:
 * antes de comprar de nuevo confirma con el proveedor la transacción anterior, así nunca se entrega dos veces.
 * Cuerpo: { "days": 90 }. Requiere: Authorization: Bearer <CRON_SECRET>. La respuesta no trae datos del cliente.
 */
export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (!env.cronSecret || !safeEqual(auth, `Bearer ${env.cronSecret}`)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as { days?: unknown };
  const days = typeof body.days === "number" && [7, 14, 30, 60, 90].includes(body.days) ? body.days : 30;
  const balanceBefore = await supplierApi.balance().then((b) => b.balance_usdt).catch(() => null);
  const orders = await db.order.findMany({
    where: { type: "TOPUP", isTest: false, status: "DELIVERY_FAILED", paidAt: { gte: new Date(Date.now() - days * 86_400_000) } },
    select: { id: true, number: true },
    orderBy: { paidAt: "asc" },
  });
  const results: Array<{ number: string; ok: boolean; message: string }> = [];
  for (const o of orders) {
    const r = await retryDelivery(o.id, "SYSTEM:reintento-manual").catch((e) => ({ ok: false, message: (e as Error).message }));
    const after = await db.order.findUnique({ where: { id: o.id }, select: { status: true } });
    results.push({ number: o.number, ok: r.ok || after?.status === "DELIVERED", message: `${after?.status ?? "?"} · ${r.message}`.slice(0, 160) });
  }
  const balanceAfter = await supplierApi.balance().then((b) => b.balance_usdt).catch(() => null);
  return NextResponse.json({ ok: true, balanceBefore, balanceAfter, results });
}
