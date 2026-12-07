import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/crypto";
import { env } from "@/lib/env";
import { sendDelayApologies } from "@/server/apologies";

export const dynamic = "force-dynamic";

/**
 * Disculpas por demora para el flujo manual «Disculpas por demora». Cuerpo: { "days": 30, "dryRun": true }.
 * Requiere: Authorization: Bearer <CRON_SECRET>. La respuesta trae número de pedido, estado y minutos de demora
 * (ningún correo ni dato del cliente).
 */
export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (!env.cronSecret || !safeEqual(auth, `Bearer ${env.cronSecret}`)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as { days?: unknown; dryRun?: unknown };
  const days = typeof body.days === "number" && [7, 14, 30, 60, 90].includes(body.days) ? body.days : null;
  if (!days) return NextResponse.json({ error: "days (7, 14, 30, 60 o 90) es obligatorio." }, { status: 400 });
  const r = await sendDelayApologies({ days, dryRun: body.dryRun !== false });
  return NextResponse.json({ ok: true, dryRun: body.dryRun !== false, ...r });
}
