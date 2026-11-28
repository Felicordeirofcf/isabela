import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, tokenValido } from "@/lib/auth";

/**
 * Porteiro. Matcher NEGATIVO de proposito: tudo e privado por padrao, e
 * só as rotas listadas aqui ficam de fora. Com a lista positiva anterior
 * ("/" e "/api/painel"), qualquer pagina nova nascia publica sem ninguem
 * perceber.
 *
 * Cron e webhook ficam fora porque tem autenticacao propria (e obrigatoria).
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
  matcher: [
    "/((?!login|api/login|api/webhooks|api/cron|_next/static|_next/image|favicon.ico).*)",
  ],
};
