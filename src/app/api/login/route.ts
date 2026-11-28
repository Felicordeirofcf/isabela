import { NextResponse } from "next/server";
import { COOKIE, DURACAO_DIAS, criarToken, senhaCorreta } from "@/lib/auth";

export const runtime = "nodejs";

/** Espera entre tentativas, para nao deixar tentar senha em rajada */
const ESPERA_MS = 700;

export async function POST(req: Request) {
  let senha = "";
  try {
    const corpo = (await req.json()) as { senha?: unknown };
    senha = typeof corpo.senha === "string" ? corpo.senha : "";
  } catch {
    senha = "";
  }

  await new Promise((r) => setTimeout(r, ESPERA_MS));

  if (!senhaCorreta(senha)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, await criarToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DURACAO_DIAS * 86400,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
