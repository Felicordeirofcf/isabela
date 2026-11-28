/**
 * Cliente da API de Marketing da Meta. Roda SO no servidor.
 * Token em META_ACCESS_TOKEN.
 *
 * Os numeros da Meta tem defasagem de 15 a 60 min. O painel sempre mostra
 * a hora da ultima leitura para nao parecer travado.
 */
import { INTEGRACAO, REGRAS_CORTE } from "@/config/negocio";
import type { Anuncio } from "./types";

type AcaoApi = { action_type: string; value: string };
type LinhaApi = {
  ad_id: string;
  ad_name: string;
  spend?: string;
  clicks?: string;
  actions?: AcaoApi[];
  date_start?: string;
};

function token(): string {
  const t = process.env.META_ACCESS_TOKEN;
  if (!t) throw new Error("META_ACCESS_TOKEN ausente");
  return t;
}

function valorDaAcao(acoes: AcaoApi[] | undefined, tipos: string[]): number {
  if (!acoes) return 0;
  return acoes
    .filter((a) => tipos.includes(a.action_type))
    .reduce((t, a) => t + (Number(a.value) || 0), 0);
}

const CHECKOUT = [
  "initiate_checkout",
  "offsite_conversion.fb_pixel_initiate_checkout",
  "onsite_web_initiate_checkout",
];
const COMPRA = [
  "purchase",
  "offsite_conversion.fb_pixel_purchase",
  "onsite_web_purchase",
];
const CARRINHO = [
  "add_to_cart",
  "offsite_conversion.fb_pixel_add_to_cart",
  "onsite_web_add_to_cart",
];
const PRODUTO = [
  "view_content",
  "offsite_conversion.fb_pixel_view_content",
];
const SITE = ["landing_page_view"];
const CLIQUE_LINK = ["link_click"];

async function insights(params: Record<string, string>): Promise<LinhaApi[]> {
  const url = new URL(
    `https://graph.facebook.com/${INTEGRACAO.metaApiVersion}/act_${INTEGRACAO.metaAdAccountId}/insights`
  );
  url.searchParams.set("level", "ad");
  url.searchParams.set(
    "fields",
    "ad_id,ad_name,spend,clicks,impressions,actions"
  );
  url.searchParams.set("limit", "200");
  url.searchParams.set("access_token", token());
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Meta ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  const json = (await res.json()) as { data?: LinhaApi[] };
  return json.data ?? [];
}

/**
 * O caminho da pessoa ate a compra, nos ultimos 7 dias, somado na conta.
 *
 * Cada etapa so aparece se o pixel estiver mandando aquele evento. Etapa
 * que nunca disparou e omitida em vez de mostrar zero - zero faria parecer
 * que ninguem passou ali, quando na verdade ninguem esta medindo.
 * A excecao e a compra, que fica sempre, mesmo em zero: e a pergunta que
 * ela veio responder.
 */
export async function funilDaSemana(): Promise<{
  etapas: Array<{ id: string; pessoas: number }>;
  gasto: number;
}> {
  const linhas = await insights({ date_preset: "last_7d" });
  const gasto = linhas.reduce((t, l) => t + (Number(l.spend) || 0), 0);
  const soma = (tipos: string[]) =>
    linhas.reduce((t, l) => t + valorDaAcao(l.actions, tipos), 0);

  const cliques =
    soma(CLIQUE_LINK) || linhas.reduce((t, l) => t + (Number(l.clicks) || 0), 0);

  return {
    etapas: [
      { id: "clique", pessoas: cliques },
      { id: "site", pessoas: soma(SITE) },
      { id: "produto", pessoas: soma(PRODUTO) },
      { id: "carrinho", pessoas: soma(CARRINHO) },
      { id: "checkout", pessoas: soma(CHECKOUT) },
      { id: "compra", pessoas: soma(COMPRA) },
    ],
    gasto,
  };
}

/** Gasto de hoje, somado em toda a conta */
export async function gastoDeHoje(): Promise<number> {
  const linhas = await insights({ date_preset: "today" });
  return linhas.reduce((t, l) => t + (Number(l.spend) || 0), 0);
}

/**
 * Metricas dos ultimos 7 dias por anuncio + contagem de dias seguidos
 * acima dos tetos de corte.
 */
export async function anunciosDaSemana(): Promise<Anuncio[]> {
  const [agregado, porDia] = await Promise.all([
    insights({ date_preset: "last_7d" }),
    insights({ date_preset: "last_7d", time_increment: "1" }),
  ]);

  const diasAltos = contarDiasSeguidosAltos(porDia);

  return agregado.map((l) => {
    const d = diasAltos.get(l.ad_id) ?? { venda: 0, checkout: 0 };
    return {
      id: l.ad_id,
      nome: l.ad_name,
      criativo: l.ad_name,
      ativo: true,
      gasto: Number(l.spend) || 0,
      cliques: Number(l.clicks) || 0,
      checkouts: valorDaAcao(l.actions, CHECKOUT),
      vendas: valorDaAcao(l.actions, COMPRA),
      carrinhos: valorDaAcao(l.actions, CARRINHO),
      diasCustoVendaAlto: d.venda,
      diasCustoCheckoutAlto: d.checkout,
    };
  });
}

/**
 * Conta, do dia mais recente para tras, quantos dias SEGUIDOS cada anuncio
 * ficou acima do teto. Dia sem gasto corta a sequencia.
 * Importado por REGRAS_CORTE em calc.ts, aqui so conta.
 */
function contarDiasSeguidosAltos(
  linhas: LinhaApi[]
): Map<string, { venda: number; checkout: number }> {
  const porAnuncio = new Map<string, LinhaApi[]>();
  for (const l of linhas) {
    const lista = porAnuncio.get(l.ad_id) ?? [];
    lista.push(l);
    porAnuncio.set(l.ad_id, lista);
  }

  const saida = new Map<string, { venda: number; checkout: number }>();

  for (const [id, lista] of porAnuncio) {
    const ordenado = lista.sort((a, b) =>
      (b.date_start ?? "").localeCompare(a.date_start ?? "")
    );
    let venda = 0;
    let checkout = 0;
    let contandoVenda = true;
    let contandoCheckout = true;

    for (const dia of ordenado) {
      const gasto = Number(dia.spend) || 0;
      if (gasto <= 0) break;
      const vendas = valorDaAcao(dia.actions, COMPRA);
      const checkouts = valorDaAcao(dia.actions, CHECKOUT);

      const cpv = vendas > 0 ? gasto / vendas : Infinity;
      const cpc = checkouts > 0 ? gasto / checkouts : Infinity;

      if (contandoVenda && cpv > REGRAS_CORTE.custoPorVendaAlto.valor) venda++;
      else contandoVenda = false;

      if (contandoCheckout && cpc > REGRAS_CORTE.custoPorCheckoutAlto.valor) checkout++;
      else contandoCheckout = false;

      if (!contandoVenda && !contandoCheckout) break;
    }
    saida.set(id, { venda, checkout });
  }
  return saida;
}
