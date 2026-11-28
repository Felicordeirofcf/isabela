import { NextResponse } from "next/server";
import { invalidarCache, obterPainel } from "@/lib/fonte";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Chamado pelo cron da Vercel a cada 15 min. Deixa os dados quentes para o
 * painel abrir instantaneo no celular dela.
 */
export async function GET(req: Request) {
  // Falha FECHADO. Sem segredo, esta rota ficava aberta na internet e
  // qualquer um podia chama-la em laco, queimando o limite de requisicoes
  // da Meta e da Nuvemshop e derrubando os dados dela.
  const esperado = process.env.CRON_SECRET;
  if (!esperado) {
    return NextResponse.json(
      { erro: "CRON_SECRET nao configurado" },
      { status: 503 }
    );
  }
  if (req.headers.get("authorization") !== `Bearer ${esperado}`) {
    return NextResponse.json({ erro: "nao autorizado" }, { status: 401 });
  }
  invalidarCache();
  const dados = await obterPainel();
  return NextResponse.json({ ok: true, atualizadoEm: dados.atualizadoEm });
}
