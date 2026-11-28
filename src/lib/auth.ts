/**
 * Senha unica, validada no servidor. A senha NUNCA vai para o navegador:
 * o front manda a senha digitada para /api/login, o servidor compara com a
 * variavel de ambiente e devolve apenas um cookie assinado.
 *
 * Funciona tanto no runtime Node (rotas de API) quanto no Edge (middleware),
 * porque usa Web Crypto, disponivel nos dois.
 */

export const COOKIE = "lm_sessao";
export const DURACAO_DIAS = 30;

function segredo(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) {
    throw new Error("SESSION_SECRET ausente ou curto demais (min 16 caracteres)");
  }
  return s;
}

async function assinar(dados: string): Promise<string> {
  const chave = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(segredo()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    chave,
    new TextEncoder().encode(dados)
  );
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Comparacao em tempo constante, para nao vazar a senha por timing */
function igualSeguro(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function senhaCorreta(digitada: string): boolean {
  const esperada = process.env.PAINEL_SENHA;
  if (!esperada) return false;
  return igualSeguro(digitada, esperada);
}

export async function criarToken(): Promise<string> {
  const expira = Date.now() + DURACAO_DIAS * 86400000;
  const payload = String(expira);
  return `${payload}.${await assinar(payload)}`;
}

export async function tokenValido(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;
  const expira = Number(payload);
  if (!Number.isFinite(expira) || expira < Date.now()) return false;
  return igualSeguro(sig, await assinar(payload));
}
