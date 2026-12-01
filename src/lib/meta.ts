/**
 * Cliente da API de Marketing da Meta. Roda SO no servidor.
 * Token em META_ACCESS_TOKEN, enviado no header (nunca na query string,
 * que aparece em log de proxy e em mensagem de erro).
 *
 * Os numeros da Meta tem defasagem de 15 a 60 min. O painel sempre mostra
 * a hora da ultima leitura para nao parecer travado.
 */
import { INTEGRACAO, REGRAS_CORTE } from "@/config/negocio";
import type { Anuncio } from "./types";
import { ultimosDias } from "./calc";

type AcaoApi = { action_type: string; value: string };
type LinhaApi = {
  ad_id: string;
  ad_name: string;
  spend?: string;
  impressions?: string;
  clicks?: string;
  inline_link_clicks?: string;
  actions?: AcaoApi[];
  date_start?: string;
};

function token(): string {
  const t = process.env.META_ACCESS_TOKEN;
  if (!t) throw new Error("META_ACCESS_TOKEN ausente");
  return t;
}

/**
 * ATENCAO - a razao de isto ser Math.max e nao soma:
 *
 * A Meta devolve a MESMA conversao sob varios action_type ao mesmo tempo
 * ("purchase" e "offsite_conversion.fb_pixel_purchase" costumam vir juntos,
 * com o mesmo valor). Somar conta a venda duas vezes: 2 kits viram 4, o
 * custo por venda cai pela metade, o anuncio ruim parece bom e o alerta de
 * corte nunca dispara. Era exatamente esse o bug.
 *
 * Pegar o maior entre os candidatos devolve a contagem certa quando os
 * tipos se repetem, e ainda funciona quando so um deles existe na conta.
 */
function valorDaAcao(acoes: AcaoApi[] | undefined, tipos: string[]): number {
  if (!acoes) return 0;
  let maior = 0;
  for (const tipo of tipos) {
    const soma = acoes
      .filter((a) => a.action_type === tipo)
      .reduce((t, a) => t + (Number(a.value) || 0), 0);
    if (soma > maior) maior = soma;
  }
  return maior;
}

// Candidatos por metrica, do mais especifico para o mais generico.
const CHECKOUT = [
  "offsite_conversion.fb_pixel_initiate_checkout",
  "omni_initiated_checkout",
  "initiate_checkout",
];
const COMPRA = [
  "offsite_conversion.fb_pixel_purchase",
  "omni_purchase",
  "purchase",
];
const CARRINHO = [
  "offsite_conversion.fb_pixel_add_to_cart",
  "omni_add_to_cart",
  "add_to_cart",
];
const PRODUTO = [
  "offsite_conversion.fb_pixel_view_content",
  "omni_view_content",
  "view_content",
];
const SITE = ["landing_page_view"];
const CLIQUE_LINK = ["link_click"];

/** Cliques no link do anuncio. `clicks` inclui curtida e comentario. */
function cliquesNoLink(l: LinhaApi): number {
  const inline = Number(l.inline_link_clicks);
  if (Number.isFinite(inline) && inline > 0) return inline;
  const acao = valorDaAcao(l.actions, CLIQUE_LINK);
  return acao > 0 ? acao : Number(l.clicks) || 0;
}

/**
 * Chama insights seguindo a paginacao ate o fim. Sem isto, acima de ~28
 * anuncios a janela diaria e truncada em silencio e a contagem de dias
 * seguidos sai errada.
 */
async function insights(params: Record<string, string>): Promise<LinhaApi[]> {
  const url = new URL(
    `https://graph.facebook.com/${INTEGRACAO.metaApiVersion}/act_${INTEGRACAO.metaAdAccountId}/insights`
  );
  url.searchParams.set("level", "ad");
  url.searchParams.set(
    "fields",
    "ad_id,ad_name,spend,impressions,clicks,inline_link_clicks,actions"
  );
  url.searchParams.set("limit", "200");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const linhas: LinhaApi[] = [];
  let proxima: string | null = url.toString();

  for (let pagina = 0; proxima && pagina < 25; pagina++) {
    const res: Response = await fetch(proxima, {
      headers: { Authorization: `Bearer ${token()}` },
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`Meta ${res.status}: ${(await res.text()).slice(0, 160)}`);
    }
    const json = (await res.json()) as {
      data?: LinhaApi[];
      paging?: { next?: string };
    };
    linhas.push(...(json.data ?? []));
    proxima = json.paging?.next ?? null;
  }
  return linhas;
}

/**
 * Janela explicita de datas em vez de date_preset.
 * date_preset e resolvido no fuso da CONTA DE ANUNCIOS, que pode nao ser o
 * de Sao Paulo - ai o "gasto de hoje" e as "vendas de hoje" olhariam dias
 * diferentes e o lucro do dia misturaria duas datas.
 */
function janela(dias: number) {
  const lista = ultimosDias(dias);
  return JSON.stringify({ since: lista[0], until: lista[lista.length - 1] });
}

/** Gasto de hoje, somado em toda a conta */
export async function gastoDeHoje(): Promise<number> {
  const linhas = await insights({ time_range: janela(1) });
  return linhas.reduce((t, l) => t + (Number(l.spend) || 0), 0);
}

/** O caminho da pessoa ate a compra, nos ultimos 7 dias, somado na conta. */
export async function funilDaSemana(): Promise<{
  etapas: Array<{ id: string; pessoas: number }>;
  gasto: number;
}> {
  const linhas = await insights({ time_range: janela(7) });
  const gasto = linhas.reduce((t, l) => t + (Number(l.spend) || 0), 0);
  const soma = (tipos: string[]) =>
    linhas.reduce((t, l) => t + valorDaAcao(l.actions, tipos), 0);

  return {
    etapas: [
      { id: "clique", pessoas: linhas.reduce((t, l) => t + cliquesNoLink(l), 0) },
      { id: "site", pessoas: soma(SITE) },
      { id: "produto", pessoas: soma(PRODUTO) },
      { id: "carrinho", pessoas: soma(CARRINHO) },
      { id: "checkout", pessoas: soma(CHECKOUT) },
      { id: "compra", pessoas: soma(COMPRA) },
    ],
    gasto,
  };
}

/**
 * Metricas por anuncio.
 *
 * Tres janelas, de proposito:
 * - 7 dias agregados: o que a tabela mostra
 * - 7 dias por dia: para contar dias SEGUIDOS acima do teto
 * - desde sempre: para as regras de "R$ 150 sem checkout" e "R$ 250 sem
 *   venda". Com orcamento de R$ 30/dia, 7 dias nunca chegam a R$ 250 -
 *   essas duas regras ficavam matematicamente impossiveis de disparar.
 */
export async function anunciosDaSemana(): Promise<{
  anuncios: Anuncio[];
  gastoPorDia: Map<string, number>;
}> {
  const [agregado, porDia, desdeSempre, status] = await Promise.all([
    insights({ time_range: janela(7) }),
    insights({ time_range: janela(7), time_increment: "1" }),
    insights({ date_preset: "maximum" }).catch(() => [] as LinhaApi[]),
    statusDosAnuncios().catch(() => new Map<string, boolean>()),
  ]);

  // gasto REAL por dia. Antes a serie do painel rateava o total da semana
  // em partes iguais, o que desenhava um grafico reto e escondia os dias
  // em que a entrega parou.
  const gastoPorDia = new Map<string, number>();
  for (const l of porDia) {
    if (!l.date_start) continue;
    gastoPorDia.set(
      l.date_start,
      (gastoPorDia.get(l.date_start) ?? 0) + (Number(l.spend) || 0)
    );
  }

  const diasAltos = contarDiasSeguidosAltos(porDia);

  const acumulado = new Map<string, { gasto: number; checkouts: number; vendas: number }>();
  for (const l of desdeSempre) {
    const atual = acumulado.get(l.ad_id) ?? { gasto: 0, checkouts: 0, vendas: 0 };
    atual.gasto += Number(l.spend) || 0;
    atual.checkouts += valorDaAcao(l.actions, CHECKOUT);
    atual.vendas += valorDaAcao(l.actions, COMPRA);
    acumulado.set(l.ad_id, atual);
  }

  const anuncios = agregado.map((l) => {
    const d = diasAltos.get(l.ad_id) ?? { venda: 0, checkout: 0 };
    const gasto = Number(l.spend) || 0;
    const total = acumulado.get(l.ad_id) ?? {
      gasto,
      checkouts: valorDaAcao(l.actions, CHECKOUT),
      vendas: valorDaAcao(l.actions, COMPRA),
    };
    return {
      id: l.ad_id,
      nome: l.ad_name,
      criativo: l.ad_name,
      // status REAL, vindo do endpoint /ads. Estava fixo em true, entao um
      // anuncio pausado continuava aparecendo como ativo no painel.
      ativo: status.get(l.ad_id) ?? false,
      gasto,
      impressoes: Number(l.impressions) || 0,
      cliques: cliquesNoLink(l),
      checkouts: valorDaAcao(l.actions, CHECKOUT),
      vendas: valorDaAcao(l.actions, COMPRA),
      carrinhos: valorDaAcao(l.actions, CARRINHO),
      gastoTotal: total.gasto,
      checkoutsTotal: total.checkouts,
      vendasTotal: total.vendas,
      diasCustoVendaAlto: d.venda,
      diasCustoCheckoutAlto: d.checkout,
    };
  });

  return { anuncios, gastoPorDia };
}

/** effective_status por anuncio. ACTIVE e o unico que conta como ativo. */
async function statusDosAnuncios(): Promise<Map<string, boolean>> {
  const url = new URL(
    `https://graph.facebook.com/${INTEGRACAO.metaApiVersion}/act_${INTEGRACAO.metaAdAccountId}/ads`
  );
  url.searchParams.set("fields", "id,effective_status");
  url.searchParams.set("limit", "200");
  const mapa = new Map<string, boolean>();
  let proxima: string | null = url.toString();
  for (let pagina = 0; proxima && pagina < 25; pagina++) {
    const res: Response = await fetch(proxima, {
      headers: { Authorization: `Bearer ${token()}` },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Meta ${res.status}`);
    const json = (await res.json()) as {
      data?: { id: string; effective_status?: string }[];
      paging?: { next?: string };
    };
    for (const a of json.data ?? []) mapa.set(a.id, a.effective_status === "ACTIVE");
    proxima = json.paging?.next ?? null;
  }
  return mapa;
}

/**
 * Conta, do dia mais recente para tras, quantos dias SEGUIDOS cada anuncio
 * ficou acima do teto.
 *
 * "Seguidos" e conferido contra o calendario: dia sem entrega nao vem na
 * resposta da Meta, entao segunda + quinta + sabado nao podem contar como
 * tres dias seguidos.
 *
 * E so conta dia caro quando HOUVE venda cara. Antes, dia sem venda dava
 * custo infinito, que e maior que qualquer teto - o alerta "cada venda
 * esta custando mais de R$ 72" aparecia justamente para quem nao vendeu
 * nada, o que e falso. Gastar sem vender tem regra propria.
 */
function contarDiasSeguidosAltos(
  linhas: LinhaApi[]
): Map<string, { venda: number; checkout: number }> {
  const calendario = ultimosDias(7).slice().reverse(); // do mais recente para tras
  const porAnuncio = new Map<string, Map<string, LinhaApi>>();

  for (const l of linhas) {
    const mapa = porAnuncio.get(l.ad_id) ?? new Map<string, LinhaApi>();
    if (l.date_start) mapa.set(l.date_start, l);
    porAnuncio.set(l.ad_id, mapa);
  }

  const saida = new Map<string, { venda: number; checkout: number }>();

  for (const [id, porData] of porAnuncio) {
    let venda = 0;
    let checkout = 0;
    let contandoVenda = true;
    let contandoCheckout = true;

    for (const dia of calendario) {
      const linha = porData.get(dia);
      const gasto = linha ? Number(linha.spend) || 0 : 0;
      if (gasto <= 0) break; // lacuna no calendario corta a sequencia

      const vendas = valorDaAcao(linha!.actions, COMPRA);
      const checkouts = valorDaAcao(linha!.actions, CHECKOUT);

      const vendaCara = vendas > 0 && gasto / vendas > REGRAS_CORTE.custoPorVendaAlto.valor;
      const checkoutCaro =
        checkouts > 0 && gasto / checkouts > REGRAS_CORTE.custoPorCheckoutAlto.valor;

      if (contandoVenda && vendaCara) venda++;
      else contandoVenda = false;

      if (contandoCheckout && checkoutCaro) checkout++;
      else contandoCheckout = false;

      if (!contandoVenda && !contandoCheckout) break;
    }
    saida.set(id, { venda, checkout });
  }
  return saida;
}
