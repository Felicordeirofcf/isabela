import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, tokenValido } from "@/lib/auth";

/**
 * Porteiro. Roda antes de qualquer pagina ou API de dados.
 * Sem cookie valido: pagina redireciona para /login, API devolve 401.
 */
export async function middleware(req: NextRequest) {
  const ok = await tokenValido(req.cookies.get(COOKIE)?.value).catch(() => false);
  if (ok) return NextResponse.next();

  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ erro: "nao autorizado" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/", "/api/painel"],
};
