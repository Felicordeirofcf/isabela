import { NextResponse } from "next/server";
import { invalidarCache, obterPainel } from "@/lib/fonte";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Chamado pelo cron da Vercel a cada 15 min. Deixa os dados quentes para o
 * painel abrir instantaneo no celular dela.
 */
export async function GET(req: Request) {
  const esperado = process.env.CRON_SECRET;
  if (esperado) {
    const auth = req.headers.get("authorization");
    if (auth !== `Bearer ${esperado}`) {
      return NextResponse.json({ erro: "nao autorizado" }, { status: 401 });
    }
  }
  invalidarCache();
  const dados = await obterPainel();
  return NextResponse.json({ ok: true, atualizadoEm: dados.atualizadoEm });
}
