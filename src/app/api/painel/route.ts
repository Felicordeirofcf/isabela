import { NextResponse } from "next/server";
import { lerErrosCrus, obterPainel } from "@/lib/fonte";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const dados = await obterPainel();
    const diag = new URL(req.url).searchParams.get("diag") === "1";
    return NextResponse.json(diag ? { ...dados, errosCrus: lerErrosCrus() } : dados, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return NextResponse.json(
      { erro: e instanceof Error ? e.message : "falha ao montar o painel" },
      { status: 500 }
    );
  }
}
