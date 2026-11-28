import { NextResponse } from "next/server";
import { invalidarCache } from "@/lib/fonte";
import crypto from "node:crypto";

export const runtime = "nodejs";

/**
 * Webhook de pedido novo da Nuvemshop.
 * Nao confia no corpo recebido: so usa o webhook como sinal de "chegou algo",
 * derruba o cache e deixa o proximo acesso buscar os dados na API. Assim um
 * corpo falso nao consegue inventar venda no painel.
 */
export async function POST(req: Request) {
  const bruto = await req.text();
  const segredo = process.env.NUVEMSHOP_WEBHOOK_SECRET;

  if (segredo) {
    const enviada = req.headers.get("x-linkedstore-hmac-sha256") ?? "";
    const esperada = crypto
      .createHmac("sha256", segredo)
      .update(bruto)
      .digest("base64");
    const a = Buffer.from(enviada);
    const b = Buffer.from(esperada);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return NextResponse.json({ erro: "assinatura invalida" }, { status: 401 });
    }
  }

  invalidarCache();
  return NextResponse.json({ ok: true });
}
