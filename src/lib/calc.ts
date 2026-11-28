import {
  FAIXA_RESULTADO,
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

/** Lista dos ultimos N dias (YYYY-MM-DD), do mais antigo ao mais novo */
export function ultimosDias(n: number, agora = new Date()): string[] {
  const dias: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(agora.getTime() - i * 86400000);
    dias.push(hojeISO(d));
  }
  return dias;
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
    if (produto.identificadores.some((id) => alvo.includes(id))) {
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
    if (a.checkouts === 0 && a.gasto >= r.gastoSemCheckout) {
      alertas.push({
        anuncioId: a.id,
        anuncioNome: a.nome,
        regra: "Sem checkout",
        detalhe: `Já gastou ${real(a.gasto)} e ninguém chegou a iniciar a compra.`,
      });
    }
    if (a.vendas === 0 && a.gasto >= r.gastoSemVenda) {
      alertas.push({
        anuncioId: a.id,
        anuncioNome: a.nome,
        regra: "Sem venda",
        detalhe: `Já gastou ${real(a.gasto)} sem nenhuma venda.`,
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
  return v.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  });
}

/** R$ sem centavos, para numeros grandes no painel */
export function realCurto(v: number): string {
  return v.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  });
}

export function horaCurta(iso: string): string {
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
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  const resto = min % 60;
  return resto === 0 ? `há ${h} h` : `há ${h} h ${resto} min`;
}
