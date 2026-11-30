import {
  FAIXA_RESULTADO,
  INICIO_CONTAGEM,
  MARGEM_PADRAO_PERCENTUAL,
  PRODUTOS,
  REGRAS_CORTE,
  INTEGRACAO,
} from "@/config/negocio";
import type { Alerta, Anuncio, Venda } from "./types";

/** Data de hoje no fuso da loja, no formato YYYY-MM-DD */
export function hojeISO(agora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: INTEGRACAO.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(agora);
}

/** Converte um instante para o dia (YYYY-MM-DD) no fuso da loja */
export function diaDe(iso: string): string {
  return hojeISO(new Date(iso));
}

/**
 * Os 7 dias ANTERIORES aos 7 atuais (dia 8 ao dia 14 para tras).
 * Com INICIO_CONTAGEM recente a janela de 14 dias encolhe junto com a de
 * 7, e um slice fixo devolveria os MESMOS dias da semana atual - o painel
 * compararia a semana com ela mesma e diria "igual" para sempre. Entao
 * tira explicitamente os dias da semana atual; se nao sobrar nada, nao ha
 * periodo anterior para comparar.
 */
export function diasSemanaAnterior(agora = new Date()): string[] {
  const atuais = new Set(diasDaSemana(agora));
  return ultimosDias(14, agora).filter((d) => !atuais.has(d));
}

/**
 * Lista dos ultimos N dias (YYYY-MM-DD), do mais antigo ao mais novo.
 * Nunca anda para tras de INICIO_CONTAGEM: antes dessa data a operacao
 * era outra, e misturar os dois periodos fazia o painel mostrar gasto e
 * venda que a Isabella nao reconhecia como dela.
 */
export function ultimosDias(n: number, agora = new Date()): string[] {
  const dias: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(agora.getTime() - i * 86400000);
    const dia = hojeISO(d);
    if (INICIO_CONTAGEM && dia < INICIO_CONTAGEM) continue;
    dias.push(dia);
  }
  // Se o corte comeu tudo (relogio adiantado, data mal posta), devolve ao
  // menos o dia de hoje - lista vazia viraria janela invalida na Meta.
  return dias.length > 0 ? dias : [hojeISO(agora)];
}

/**
 * Semana = ultimos 7 dias corridos, incluindo hoje.
 * Nao e semana de calendario: a Isabella pergunta "como foi a semana",
 * nao "como foi de domingo a sabado".
 */
export function diasDaSemana(agora = new Date()): string[] {
  return ultimosDias(7, agora);
}

/** Identifica o produto pelo nome do item do pedido */
export function margemDoItem(nomeItem: string, valor: number, qtd = 1): number {
  const alvo = nomeItem.toLowerCase();
  for (const produto of Object.values(PRODUTOS)) {
    // TODOS os termos, nao qualquer um: peca avulsa nao e o kit
    if (produto.identificadores.every((id) => alvo.includes(id))) {
      return produto.margem * qtd;
    }
  }
  return valor * MARGEM_PADRAO_PERCENTUAL;
}

export function somaMargem(vendas: Venda[]): number {
  return vendas.reduce((t, v) => t + v.margem, 0);
}

export function somaValor(vendas: Venda[]): number {
  return vendas.reduce((t, v) => t + v.valor, 0);
}

/**
 * Soma kits DO PRODUTO, nao itens quaisquer. Quando ela cadastrar um
 * segundo produto, um pedido com 1 kit e 2 biquinis nao pode contar 3
 * kits contra a meta semanal de 4.
 */
export function somaKits(vendas: Venda[]): number {
  return vendas.reduce((t, v) => t + v.quantidadeKits, 0);
}

export type Resultado = "lucro" | "empate" | "prejuizo";

export function classificarResultado(lucro: number): Resultado {
  if (lucro >= FAIXA_RESULTADO.lucro) return "lucro";
  if (lucro >= FAIXA_RESULTADO.empate) return "empate";
  return "prejuizo";
}

export const ROTULO_RESULTADO: Record<Resultado, string> = {
  lucro: "No lucro",
  empate: "Empatando",
  prejuizo: "No prejuizo",
};

export function custoPorVenda(gasto: number, vendas: number): number | null {
  return vendas > 0 ? gasto / vendas : null;
}

export function custoPorCheckout(gasto: number, checkouts: number): number | null {
  return checkouts > 0 ? gasto / checkouts : null;
}

export function roas(valorVendido: number, gasto: number): number | null {
  return gasto > 0 ? valorVendido / gasto : null;
}

/**
 * Qual criativo esta ganhando.
 * Critica: ganha quem traz venda mais barata. Sem nenhuma venda em nenhum
 * anuncio, ganha quem traz checkout mais barato. Sem checkout, nao ha
 * vencedor - nao inventa destaque para quem so gastou.
 */
export function anuncioVencedor(anuncios: Anuncio[]): string | null {
  const ativos = anuncios.filter((a) => a.gasto > 0);
  const comVenda = ativos.filter((a) => a.vendas > 0);
  if (comVenda.length > 0) {
    return comVenda.reduce((melhor, a) =>
      a.gasto / a.vendas < melhor.gasto / melhor.vendas ? a : melhor
    ).id;
  }
  const comCheckout = ativos.filter((a) => a.checkouts > 0);
  if (comCheckout.length > 0) {
    return comCheckout.reduce((melhor, a) =>
      a.gasto / a.checkouts < melhor.gasto / melhor.checkouts ? a : melhor
    ).id;
  }
  return null;
}

/** Avalia as 4 regras de corte para cada anuncio */
export function alertasDeCorte(anuncios: Anuncio[]): Alerta[] {
  const alertas: Alerta[] = [];
  const r = REGRAS_CORTE;

  for (const a of anuncios) {
    // gasto acumulado desde que o anuncio existe, nao o da semana: com
    // R$ 30/dia a semana inteira nunca chega a R$ 250
    if (a.checkoutsTotal === 0 && a.gastoTotal >= r.gastoSemCheckout) {
      alertas.push({
        anuncioId: a.id,
        anuncioNome: a.nome,
        regra: "Sem checkout",
        detalhe: `Já gastou ${real(a.gastoTotal)} e ninguém chegou a iniciar a compra.`,
      });
    }
    if (a.vendasTotal === 0 && a.gastoTotal >= r.gastoSemVenda) {
      alertas.push({
        anuncioId: a.id,
        anuncioNome: a.nome,
        regra: "Sem venda",
        detalhe: `Já gastou ${real(a.gastoTotal)} sem nenhuma venda.`,
      });
    }
    if (a.diasCustoVendaAlto >= r.custoPorVendaAlto.dias) {
      alertas.push({
        anuncioId: a.id,
        anuncioNome: a.nome,
        regra: "Venda caro demais",
        detalhe: `Cada venda está custando mais de ${real(
          r.custoPorVendaAlto.valor
        )} há ${a.diasCustoVendaAlto} dias.`,
      });
    }
    if (a.diasCustoCheckoutAlto >= r.custoPorCheckoutAlto.dias) {
      alertas.push({
        anuncioId: a.id,
        anuncioNome: a.nome,
        regra: "Checkout caro demais",
        detalhe: `Cada pessoa que inicia a compra está custando mais de ${real(
          r.custoPorCheckoutAlto.valor
        )} há ${a.diasCustoCheckoutAlto} dias.`,
      });
    }
  }
  return alertas;
}

export function real(v: number): string {
  if (!Number.isFinite(v)) return "—";
  return v.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  });
}

/** R$ sem centavos, para numeros grandes no painel */
export function realCurto(v: number): string {
  if (!Number.isFinite(v)) return "—";
  return v.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  });
}

export function horaCurta(iso: string): string {
  if (Number.isNaN(new Date(iso).getTime())) return "--:--";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: INTEGRACAO.timezone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function diaCurto(dia: string): string {
  const [a, m, d] = dia.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(a, m - 1, d));
}

export function diaSemanaCurto(dia: string): string {
  const [a, m, d] = dia.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", { weekday: "short" })
    .format(new Date(a, m - 1, d))
    .replace(".", "")
    .slice(0, 3);
}

/** "agora", "há 8 min", "há 1 h 20 min" */
export function desdeQuando(iso: string, agora = new Date()): string {
  const min = Math.floor((agora.getTime() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(min) || min < 0) return "agora";
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  const resto = min % 60;
  return resto === 0 ? `há ${h} h` : `há ${h} h ${resto} min`;
}

/** Como cada etapa do funil aparece para ela, sem jargao de tráfego */
export const ROTULO_ETAPA: Record<string, string> = {
  clique: "Clicaram no anúncio",
  site: "Abriram o site",
  produto: "Olharam o produto",
  carrinho: "Puseram no carrinho",
  checkout: "Foram pagar",
  compra: "Compraram",
};

/**
 * Monta o funil com as taxas entre etapas.
 *
 * Etapa com zero pessoas e descartada, porque quase sempre significa que
 * o pixel nao esta mandando aquele evento - e nao que ninguem passou ali.
 * Mostrar zero faria ela achar que o site esta quebrado. A compra fica
 * sempre, mesmo zerada.
 */
export function montarFunil(
  etapas: Array<{ id: string; pessoas: number }>,
  gasto: number
): import("./types").EtapaFunil[] {
  const validas = etapas.filter((e, i) => e.pessoas > 0 || i === etapas.length - 1);

  return validas.map((e, i) => {
    const anterior = i > 0 ? validas[i - 1].pessoas : null;
    return {
      id: e.id as import("./types").EtapaFunil["id"],
      rotulo: ROTULO_ETAPA[e.id] ?? e.id,
      pessoas: e.pessoas,
      taxa: anterior && anterior > 0 ? (e.pessoas / anterior) * 100 : null,
      custoPorPessoa: e.pessoas > 0 && gasto > 0 ? gasto / e.pessoas : null,
    };
  });
}

/**
 * Onde o funil mais vaza: a passagem com a pior taxa de aproveitamento,
 * ignorando a primeira etapa (que nao tem anterior).
 * So aponta se houver gente suficiente para a conta significar algo.
 */
export function maiorVazamento(
  funil: import("./types").EtapaFunil[]
): { de: string; para: string; taxa: number } | null {
  let pior: { de: string; para: string; taxa: number } | null = null;
  for (let i = 1; i < funil.length; i++) {
    const etapa = funil[i];
    if (etapa.taxa === null || funil[i - 1].pessoas < 10) continue;
    if (!pior || etapa.taxa < pior.taxa) {
      pior = { de: funil[i - 1].rotulo, para: etapa.rotulo, taxa: etapa.taxa };
    }
  }
  return pior;
}

/**
 * Deixa o telefone pronto para o link do WhatsApp: so digitos, com o 55
 * na frente. Devolve null se o que sobrou nao parece um celular brasileiro
 * - melhor nao mostrar botao nenhum do que mandar ela para uma conversa
 * que nao existe.
 */
export function telefoneWhatsApp(bruto: string | null | undefined): string | null {
  if (!bruto) return null;
  let d = bruto.replace(/\D/g, "");
  if (d.startsWith("55")) d = d.slice(2);
  d = d.replace(/^0+/, "");
  // 10 digitos (fixo com DDD) ou 11 (celular com DDD e o 9)
  if (d.length < 10 || d.length > 11) return null;
  return `55${d}`;
}

/** (21) 99999-8888 */
export function formatarTelefone(soDigitos: string | null): string | null {
  if (!soDigitos) return null;
  const d = soDigitos.startsWith("55") ? soDigitos.slice(2) : soDigitos;
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}
