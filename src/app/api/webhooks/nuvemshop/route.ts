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

  // Falha fechado: sem segredo, qualquer um na internet derruba o cache.
  if (!segredo) {
    return NextResponse.json(
      { erro: "NUVEMSHOP_WEBHOOK_SECRET nao configurado" },
      { status: 503 }
    );
  }

  const enviada = req.headers.get("x-linkedstore-hmac-sha256") ?? "";
  const hmac = crypto.createHmac("sha256", segredo).update(bruto).digest();
  // A Nuvemshop assina em hex; aceitar base64 tambem evita quebrar se
  // mudarem. Antes so comparava base64 contra hex, entao TODO webhook
  // legitimo levava 401 e o recurso ficava morto em silencio.
  const confere = [hmac.toString("hex"), hmac.toString("base64")].some((esperada) => {
    const a = Buffer.from(enviada);
    const b = Buffer.from(esperada);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  });

  if (!confere) {
    return NextResponse.json({ erro: "assinatura invalida" }, { status: 401 });
  }

  invalidarCache();
  return NextResponse.json({ ok: true });
}
