/**
 * NUMEROS FIXOS DO NEGOCIO - Lisboa Praia & Fitness
 *
 * Este e o unico arquivo que precisa ser editado quando precos, metas ou
 * regras de corte mudarem. Nada de numero de negocio espalhado pelo codigo.
 */

export type Produto = {
  /** Nome como aparece no painel */
  nome: string;
  /** Preco de venda ao cliente (R$) */
  preco: number;
  /** Custo do produto (R$) */
  custo: number;
  /**
   * Margem liquida por unidade vendida (R$).
   * Ja descontadas taxas de pagamento / plataforma.
   * ATENCAO: preco - custo = 79,90, mas a margem informada e 72,66.
   * A diferenca de R$ 7,24 por venda sao as taxas. O painel usa SEMPRE
   * a margem, nunca preco - custo, para nao inflar o lucro.
   */
  margem: number;
  /**
   * Termos que o nome do item precisa conter, TODOS eles, para ser este
   * produto.
   *
   * Historia deste campo, para nao repetir o erro: ja foi "basta um
   * casar", e ai "Biquini Cortininha azul" (uma peca avulsa de R$ 79)
   * recebia a margem de R$ 72,66 do kit - 91% de margem, impossivel.
   * Exigir "kit" E "cortininha" separa o kit das pecas avulsas.
   */
  identificadores: string[];
};

export const PRODUTOS: Record<string, Produto> = {
  kit2cortininhas: {
    nome: "Kit 2 Cortininhas",
    preco: 149.9,
    custo: 70,
    margem: 72.66,
    identificadores: ["kit", "cortininha"],
  },
};

/**
 * Margem usada quando o produto vendido nao esta no mapa acima.
 * Percentual sobre o valor da venda. Serve de rede de seguranca para
 * quando a Isabella anunciar um item novo antes de cadastrar aqui.
 * 48,5% = a mesma proporcao do Kit (72,66 / 149,90).
 */
export const MARGEM_PADRAO_PERCENTUAL = 0.485;

/**
 * Data em que a operacao atual comecou a ser ajustada (YYYY-MM-DD).
 * Nada antes disso entra na conta do painel: gasto de anuncio antigo e
 * venda atribuida a criativo que nao roda mais sujavam o resultado e
 * faziam aparecer venda que a Isabella nao reconhecia.
 * Para voltar a contar tudo, deixe uma string vazia.
 */
export const INICIO_CONTAGEM = "2026-11-28";

export const METAS = {
  /** Teto desejado de custo por venda (R$). Acima disso a venda fica magra. */
  tetoCustoPorVenda: 36,
  /** Meta de kits vendidos por semana */
  metaSemanalKits: 4,
  /** Orcamento diario de anuncio (R$) */
  orcamentoDiario: 30,
} as const;

/**
 * Ponto de empate: gastar mais que a margem por venda significa prejuizo.
 * Derivado, nao digitado - se a margem mudar, isso acompanha.
 */
export const CUSTO_POR_VENDA_EMPATE = PRODUTOS.kit2cortininhas.margem;

/**
 * ROAS de equilibrio: abaixo disto a semana perde dinheiro, por mais que
 * pareca que esta vendendo. preco / margem = 149,90 / 72,66.
 */
export const ROAS_EMPATE =
  PRODUTOS.kit2cortininhas.preco / PRODUTOS.kit2cortininhas.margem;

/** Regras de corte de anuncio. Atingida qualquer uma, o painel alerta. */
export const REGRAS_CORTE = {
  /** Gasto acumulado sem nenhum checkout iniciado (R$) */
  gastoSemCheckout: 150,
  /** Gasto acumulado sem nenhuma venda (R$) */
  gastoSemVenda: 250,
  /** Custo por venda acima deste valor (R$) por N dias seguidos */
  custoPorVendaAlto: { valor: 72, dias: 3 },
  /** Custo por checkout acima deste valor (R$) por N dias seguidos */
  custoPorCheckoutAlto: { valor: 15, dias: 3 },
} as const;

/** Zona do indicador grande de lucro do dia */
export const FAIXA_RESULTADO = {
  /** Lucro acima deste valor (R$) = no lucro */
  lucro: 15,
  /** Lucro entre -15 e +15 = empatando */
  empate: -15,
} as const;

export const INTEGRACAO = {
  /** Intervalo de atualizacao dos dados de anuncio (minutos) */
  intervaloAnunciosMin: 15,
  /** Intervalo de atualizacao das vendas (segundos) - a Nuvemshop e
      instantanea, nao faz sentido segurar venda por 15 min */
  intervaloVendasSeg: 60,
  /** Id numerico da loja na Nuvemshop (nao e segredo) */
  nuvemshopStoreId: process.env.NUVEMSHOP_STORE_ID ?? "8441939",
  /** Versao da API da Nuvemshop */
  nuvemshopApiVersion: process.env.NUVEMSHOP_API_VERSION ?? "v1",
  /** Conta de anuncios da Meta */
  metaAdAccountId: "1890300862351890",
  /** Pixel da Meta */
  metaPixelId: "1661730485357817",
  /** Versao da Graph API */
  metaApiVersion: process.env.META_API_VERSION ?? "v21.0",
  /** Fuso usado para fechar "hoje" e "a semana" */
  timezone: "America/Sao_Paulo",
} as const;

export const MARCA = {
  nomeLoja: "Lisboa Praia & Fitness",
  site: "lisboamoda.com.br",
} as const;
