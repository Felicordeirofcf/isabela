/**
 * Fonte unica de dados do painel.
 *
 * USAR_MOCK=1  -> dados falsos (layout pronto antes dos tokens)
 * USAR_MOCK=0  -> Nuvemshop + Meta de verdade
 *
 * Se uma das duas APIs falhar, o painel NAO quebra: devolve o que conseguiu
 * e registra um aviso. Melhor ela ver as vendas sem o gasto do que uma tela
 * de erro.
 */
import { INTEGRACAO } from "@/config/negocio";
import type {
  Anuncio,
  CarrinhoAbandonado,
  DadosPainel,
  EtapaFunil,
  Venda,
} from "./types";
import {
  classificarResultado,
  diaDe,
  diasDaSemana,
  diasSemanaAnterior,
  hojeISO,
  montarFunil,
  roas,
  somaKits,
  somaMargem,
  somaValor,
  ultimosDias,
  custoPorVenda,
} from "./calc";
import {
  mockAnuncios,
  mockCarrinhos,
  mockFunil,
  mockGastoHoje,
  mockSerie,
  mockUltimasVendas,
  mockVendas,
  mockVendasDeHoje,
} from "./mock";

/**
 * Mock SO quando pedido explicitamente.
 *
 * Antes era `!== "0"`, entao esquecer a variavel num ambiente novo da
 * Vercel fazia o painel exibir vendas e lucro inventados como se fossem
 * reais. Inverter o padrao faz a falta de configuracao aparecer como
 * aviso honesto, e nao como numero bonito e falso.
 */
/**
 * Ultimos erros crus, para diagnostico. A tela so mostra a versao amigavel;
 * isto aqui existe para quando a mensagem generica nao basta e e preciso
 * saber o que a API respondeu de verdade. So sai em /api/painel?diag=1,
 * que esta atras do login.
 */
const errosCrus: string[] = [];
export function lerErrosCrus(): string[] {
  return errosCrus.slice(-10);
}

/** Mensagem de erro em portugues de gente, sem corpo cru de API */
function amigavel(oQue: string, e: Error): string {
  errosCrus.push(`[${new Date().toISOString()}] ${oQue}: ${e.message}`);
  if (errosCrus.length > 20) errosCrus.splice(0, errosCrus.length - 20);
  const m = e.message;
  if (m.includes("ausente")) return `Ainda não dá para mostrar ${oQue}: falta conectar.`;
  if (/\b(401|403)\b/.test(m)) return `Não consegui ler ${oQue}: o acesso expirou.`;
  if (/\b429\b/.test(m)) return `Não consegui ler ${oQue} agora: muitas consultas seguidas.`;
  return `Não consegui atualizar ${oQue} agora. Tento de novo em instantes.`;
}

export function usandoMock(): boolean {
  return process.env.USAR_MOCK === "1";
}

/**
 * Dois caches, com validades diferentes:
 * - vendas: 60 s. A Nuvemshop responde na hora, entao a venda aparece no
 *   painel quase junto com o "pedido recebido" no celular dela.
 * - anuncios: 15 min. A Meta leva 15 a 60 min para fechar os numeros;
 *   bater mais que isso so gasta chamada sem trazer dado novo.
 *
 * Com isso o webhook deixa de ser essencial: e um atalho, nao a espinha
 * dorsal. Se ele falhar, o painel atrasa 1 minuto, nao um dia.
 */
type Cache<T> = { dados: T; expiraEm: number };

let cacheVendas: Cache<Venda[]> | null = null;
let cacheAnuncios: Cache<{
  anuncios: Anuncio[];
  /** gasto real por dia (YYYY-MM-DD), vindo da Meta com time_increment=1 */
  gastoPorDia: Map<string, number>;
  gastoHoje: number | null;
  funil: EtapaFunil[];
  em: string;
  /** avisos da leitura que gerou este cache - sem isto, o erro sumia da
      tela nas requisicoes seguintes e a pessoa via dado quebrado sem
      nenhuma explicacao */
  avisos: string[];
}> | null = null;
let cacheCarrinhos: Cache<CarrinhoAbandonado[]> | null = null;
let cacheMock: Cache<DadosPainel> | null = null;

export function invalidarCache() {
  cacheVendas = null;
  cacheCarrinhos = null;
  cacheMock = null;
}

/**
 * Carrinho abandonado so e "abandonado" depois de um tempo parado, entao
 * nao precisa da mesma pressa das vendas. 5 min e suficiente.
 */
async function carrinhosComCache(avisos: string[]): Promise<CarrinhoAbandonado[]> {
  if (cacheCarrinhos && cacheCarrinhos.expiraEm > Date.now()) return cacheCarrinhos.dados;
  const { buscarCarrinhosAbandonados } = await import("./nuvemshop");
  // 7 dias corridos de verdade, SEM o corte de INICIO_CONTAGEM: carrinho
  // abandonado nao e contabilidade, e lista de gente para chamar. Quem
  // montou carrinho dia 25 continua existindo e pode comprar hoje.
  const desde = hojeISO(new Date(Date.now() - 6 * 86400000));
  const dados = await buscarCarrinhosAbandonados(desde).catch(
    (e: Error) => {
      avisos.push(amigavel("os carrinhos", e));
      return cacheCarrinhos?.dados ?? [];
    }
  );
  cacheCarrinhos = { dados, expiraEm: Date.now() + 300000 };
  return dados;
}

async function vendasComCache(
  avisos: string[]
): Promise<Venda[]> {
  if (cacheVendas && cacheVendas.expiraEm > Date.now()) return cacheVendas.dados;
  const { buscarPedidos } = await import("./nuvemshop");
  const dados = await buscarPedidos(ultimosDias(14)[0]).catch((e: Error) => {
    avisos.push(amigavel("as vendas", e));
    return cacheVendas?.dados ?? [];
  });
  cacheVendas = {
    dados,
    expiraEm: Date.now() + INTEGRACAO.intervaloVendasSeg * 1000,
  };
  return dados;
}

export function metaConectada(): boolean {
  return Boolean(process.env.META_ACCESS_TOKEN);
}

async function anunciosComCache(avisos: string[]) {
  if (cacheAnuncios && cacheAnuncios.expiraEm > Date.now()) {
    avisos.push(...cacheAnuncios.dados.avisos);
    return cacheAnuncios.dados;
  }
  if (!metaConectada()) {
    // sem token nao ha o que buscar - e nao e erro, e etapa pendente
    return {
      anuncios: [],
      gastoPorDia: new Map<string, number>(),
      gastoHoje: null as number | null,
      funil: [],
      em: new Date().toISOString(),
      avisos: [],
    };
  }
  const avisosAntes = avisos.length;
  const { anunciosDaSemana, funilDaSemana, gastoDeHoje } = await import("./meta");
  const [dadosAnuncios, gastoHoje, funilBruto] = await Promise.all([
    anunciosDaSemana().catch((e: Error) => {
      avisos.push(amigavel("os anúncios", e));
      return {
        anuncios: cacheAnuncios?.dados.anuncios ?? [],
        gastoPorDia: cacheAnuncios?.dados.gastoPorDia ?? new Map<string, number>(),
      };
    }),
    // null, nao 0: gasto desconhecido nao pode virar "lucro"
    gastoDeHoje().catch((e: Error) => {
      avisos.push(amigavel("o gasto do anúncio", e));
      return cacheAnuncios?.dados.gastoHoje ?? null;
    }),
    funilDaSemana().catch((e: Error) => {
      avisos.push(amigavel("o caminho até a compra", e));
      return { etapas: [], gasto: 0 };
    }),
  ]);
  const funil = funilBruto.etapas.length
    ? montarFunil(funilBruto.etapas, funilBruto.gasto)
    : (cacheAnuncios?.dados.funil ?? []);
  const falhou = avisos.length > avisosAntes;
  const dados = {
    anuncios: dadosAnuncios.anuncios,
    gastoPorDia: dadosAnuncios.gastoPorDia,
    gastoHoje,
    funil,
    avisos: avisos.slice(avisosAntes),
    // em erro, preserva a hora da ultima leitura BOA: dizer "atualizado
    // agora" sobre dado velho e a forma mais silenciosa de mentir
    em: falhou && cacheAnuncios ? cacheAnuncios.dados.em : new Date().toISOString(),
  };
  cacheAnuncios = {
    dados,
    // falhou? tenta de novo em 1 min, nao em 15 - senao a foto velha se
    // re-cacheia indefinidamente
    expiraEm: Date.now() + (falhou ? 60000 : INTEGRACAO.intervaloAnunciosMin * 60000),
  };
  return dados;
}

export async function obterPainel(): Promise<DadosPainel> {
  if (usandoMock()) {
    if (cacheMock && cacheMock.expiraEm > Date.now()) return cacheMock.dados;
    const dados = montarMock();
    cacheMock = { dados, expiraEm: Date.now() + 60000 };
    return dados;
  }
  return montarReal();
}

function montar(
  vendas14: Venda[],
  gastoHoje: number | null,
  anuncios: ReturnType<typeof mockAnuncios>,
  serie: ReturnType<typeof mockSerie>,
  ultimas: Venda[],
  funil: EtapaFunil[],
  carrinhos: CarrinhoAbandonado[],
  avisos: string[],
  mock: boolean,
  conexoes: { meta: boolean; nuvemshop: boolean } = { meta: true, nuvemshop: true }
): DadosPainel {
  const hoje = hojeISO();
  const diasSemana = diasDaSemana();

  const vendasHoje = vendas14.filter((v) => diaDe(v.criadoEm) === hoje);
  const vendasSemana = vendas14.filter((v) => diasSemana.includes(diaDe(v.criadoEm)));
  const diasAnteriores = diasSemanaAnterior();
  const vendasAnterior = vendas14.filter((v) =>
    diasAnteriores.includes(diaDe(v.criadoEm))
  );
  const kitsAnterior = somaKits(vendasAnterior);

  const margemHoje = somaMargem(vendasHoje);
  const lucroHoje = gastoHoje === null ? null : margemHoje - gastoHoje;

  // Sem leitura da Meta o gasto da semana e DESCONHECIDO, nao zero.
  // Zero fazia o painel dizer "custo por venda R$ 0, dentro do teto" e
  // "sobrou R$ 72,66" - conforto falso em cima de dado que nao existe.
  const gastoSemana = gastoHoje === null && !mock
    ? null
    : serie.filter((d) => diasSemana.includes(d.dia)).reduce((t, d) => t + d.gasto, 0);
  const valorSemana = somaValor(vendasSemana);
  const kitsSemana = somaKits(vendasSemana);

  return {
    atualizadoEm: new Date().toISOString(),
    mock,
    avisos,
    conexoes,
    falhaLeituraMeta: conexoes.meta && gastoHoje === null,
    hoje: {
      vendasQtd: vendasHoje.length,
      vendasValor: somaValor(vendasHoje),
      gastoAnuncio: gastoHoje,
      margemBruta: margemHoje,
      lucro: lucroHoje,
    },
    semana: {
      kitsVendidos: kitsSemana,
      valor: valorSemana,
      gasto: gastoSemana,
      custoPorVenda:
        gastoSemana === null ? null : custoPorVenda(gastoSemana, vendasSemana.length),
      roas: gastoSemana === null ? null : roas(valorSemana, gastoSemana),
      lucro: gastoSemana === null ? null : somaMargem(vendasSemana) - gastoSemana,
    },
    comparativo: {
      existe: diasAnteriores.length > 0,
      kitsAnterior,
      valorAnterior: somaValor(vendasAnterior),
      variacaoKits:
        kitsAnterior > 0
          ? ((kitsSemana - kitsAnterior) / kitsAnterior) * 100
          : null,
    },
    serie14Dias: serie,
    anuncios,
    ultimasVendas: ultimas,
    funil,
    carrinhos: {
      quantidade: carrinhos.length,
      valorPerdido: carrinhos.reduce((t, c) => t + c.valor, 0),
      comContato: carrinhos.filter((c) => c.temContato).length,
      ultimos: carrinhos.slice(0, 6),
    },
  };
}

function montarMock(): DadosPainel {
  const dias14 = ultimosDias(14);
  const serie = mockSerie(dias14);
  const hoje = hojeISO();
  const gastoHoje = mockGastoHoje();

  // o gasto de hoje na serie e parcial, o dia nao fechou
  const serieAjustada = serie.map((d) =>
    d.dia === hoje ? { ...d, gasto: gastoHoje } : d
  );

  const vendas14 = [
    ...mockVendas(dias14.filter((d) => d !== hoje)),
    ...mockVendasDeHoje(),
  ];

  return montar(
    vendas14,
    gastoHoje,
    mockAnuncios(),
    serieAjustada,
    mockUltimasVendas(10),
    montarFunil(
      mockFunil(),
      serieAjustada
        .filter((d) => diasDaSemana().includes(d.dia))
        .reduce((t, d) => t + d.gasto, 0)
    ),
    mockCarrinhos(),
    [],
    true,
    { meta: true, nuvemshop: true }
  );
}

async function montarReal(): Promise<DadosPainel> {
  const dias14 = ultimosDias(14);
  const avisos: string[] = [];

  const [pedidos, dadosAnuncio, carrinhos] = await Promise.all([
    vendasComCache(avisos),
    anunciosComCache(avisos),
    carrinhosComCache(avisos),
  ]);
  const { anuncios, gastoHoje } = dadosAnuncio;

  // serie de 14 dias: vendas reais da Nuvemshop + gasto REAL por dia da
  // Meta. Antes o gasto era o total da semana dividido em partes iguais,
  // o que desenhava uma linha reta e escondia o dia em que a entrega caiu.
  const serie = dias14.map((dia) => {
    const doDia = pedidos.filter((p) => diaDe(p.criadoEm) === dia);
    return {
      dia,
      vendas: doDia.length,
      valor: somaValor(doDia),
      gasto: dadosAnuncio.gastoPorDia.get(dia) ?? 0,
    };
  });

  const ultimas = pedidos.slice(0, 10);

  const painel = montar(
    pedidos,
    gastoHoje,
    anuncios,
    serie,
    ultimas,
    dadosAnuncio.funil,
    carrinhos,
    avisos,
    false,
    { meta: metaConectada(), nuvemshop: Boolean(process.env.NUVEMSHOP_TOKEN) }
  );
  // a hora mostrada no rodape e a da leitura da Meta, nao a de agora
  painel.atualizadoEm = dadosAnuncio.em;
  return painel;
}
