import { NextResponse } from "next/server";
import { obterPainel } from "@/lib/fonte";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await obterPainel(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return NextResponse.json(
      { erro: e instanceof Error ? e.message : "falha ao montar o painel" },
      { status: 500 }
    );
  }
}
