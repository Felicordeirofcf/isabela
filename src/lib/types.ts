export type FormaPagamento = "Pix" | "Cartao" | "Boleto" | "Outro";

export type Venda = {
  id: string;
  /** ISO com fuso */
  criadoEm: string;
  produto: string;
  valor: number;
  /** Margem liquida desta venda (R$) */
  margem: number;
  formaPagamento: FormaPagamento;
  quantidadeKits: number;
};

export type Anuncio = {
  id: string;
  nome: string;
  /** Nome do criativo, quando a Meta devolve */
  criativo: string;
  ativo: boolean;
  gasto: number;
  cliques: number;
  checkouts: number;
  vendas: number;
  /** Dias seguidos com custo por venda acima do teto de corte */
  diasCustoVendaAlto: number;
  /** Dias seguidos com custo por checkout acima do teto de corte */
  diasCustoCheckoutAlto: number;
};

export type SerieDia = {
  /** YYYY-MM-DD */
  dia: string;
  vendas: number;
  valor: number;
  gasto: number;
};

export type DadosPainel = {
  /** ISO - quando os dados de anuncio foram lidos da Meta */
  atualizadoEm: string;
  /** true quando a resposta veio da camada mockada */
  mock: boolean;
  /** Avisos de integracao para mostrar discretamente no rodape */
  avisos: string[];
  hoje: {
    vendasQtd: number;
    vendasValor: number;
    gastoAnuncio: number;
    margemBruta: number;
    lucro: number;
  };
  semana: {
    kitsVendidos: number;
    valor: number;
    gasto: number;
    custoPorVenda: number | null;
    roas: number | null;
    lucro: number;
  };
  serie14Dias: SerieDia[];
  anuncios: Anuncio[];
  ultimasVendas: Venda[];
};

export type Alerta = {
  anuncioId: string;
  anuncioNome: string;
  regra: string;
  detalhe: string;
};
