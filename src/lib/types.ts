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
  /** Quantas vezes o anuncio apareceu na tela de alguem (impressoes) */
  impressoes: number;
  cliques: number;
  checkouts: number;
  vendas: number;
  /** Pessoas que adicionaram ao carrinho */
  carrinhos: number;
  /** Gasto acumulado desde que o anuncio existe (regras de R$ 150 / R$ 250) */
  gastoTotal: number;
  checkoutsTotal: number;
  vendasTotal: number;
  /** Dias seguidos com custo por venda acima do teto de corte */
  diasCustoVendaAlto: number;
  /** Dias seguidos com custo por checkout acima do teto de corte */
  diasCustoCheckoutAlto: number;
};

/** Uma etapa do caminho ate a compra */
export type EtapaFunil = {
  /** Chave interna */
  id: "clique" | "site" | "produto" | "carrinho" | "checkout" | "compra";
  /** Como aparece para ela, sem jargao */
  rotulo: string;
  /** Quantas pessoas chegaram aqui */
  pessoas: number;
  /** % que veio da etapa anterior (null na primeira) */
  taxa: number | null;
  /** Quanto custou, em anuncio, cada pessoa que chegou aqui */
  custoPorPessoa: number | null;
};

export type CarrinhoAbandonado = {
  id: string;
  /** ISO - quando a pessoa parou */
  abandonadoEm: string;
  valor: number;
  produto: string;
  /** Primeiro nome, quando a Nuvemshop tem */
  cliente: string | null;
  /** true se ela chegou a preencher dados de contato */
  temContato: boolean;
  /** So digitos, pronto para o link do WhatsApp. null se nao deixou */
  telefone: string | null;
  /** Como mostrar o telefone na tela */
  telefoneFormatado: string | null;
  email: string | null;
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
  /**
   * O que esta de fato ligado. Sem isto o painel diz "nenhum anuncio
   * rodando" quando a verdade e "a Meta ainda nao foi conectada" - e ela
   * acha que os anuncios pararam.
   */
  conexoes: { meta: boolean; nuvemshop: boolean };
  /** true quando a Meta esta configurada mas a leitura falhou */
  falhaLeituraMeta: boolean;
  hoje: {
    vendasQtd: number;
    vendasValor: number;
    /** null quando nao deu para ler o gasto - diferente de zero */
    gastoAnuncio: number | null;
    margemBruta: number;
    /** null quando o gasto e desconhecido: sem gasto nao ha lucro a afirmar */
    lucro: number | null;
  };
  semana: {
    kitsVendidos: number;
    valor: number;
    /** null quando nao deu para ler o gasto da Meta */
    gasto: number | null;
    custoPorVenda: number | null;
    roas: number | null;
    /** null quando o gasto e desconhecido */
    lucro: number | null;
  };
  /** Os 7 dias anteriores aos 7 atuais, para dizer se melhorou ou piorou */
  comparativo: {
    /** false quando ainda nao ha periodo anterior (INICIO_CONTAGEM recente) */
    existe: boolean;
    kitsAnterior: number;
    valorAnterior: number;
    /** Variacao percentual de kits. null quando a semana anterior foi zero */
    variacaoKits: number | null;
  };
  serie14Dias: SerieDia[];
  anuncios: Anuncio[];
  ultimasVendas: Venda[];
  /** O caminho da pessoa ate a compra, nos ultimos 7 dias */
  funil: EtapaFunil[];
  carrinhos: {
    /** Quantos carrinhos ficaram pelo caminho nos ultimos 7 dias */
    quantidade: number;
    /** Soma do que ficou na mesa */
    valorPerdido: number;
    /** Quantos deixaram contato (da para chamar no WhatsApp) */
    comContato: number;
    /** Os mais recentes */
    ultimos: CarrinhoAbandonado[];
  };
};

export type Alerta = {
  anuncioId: string;
  anuncioNome: string;
  regra: string;
  detalhe: string;
};
