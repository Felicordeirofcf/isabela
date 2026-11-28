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

export function usandoMock(): boolean {
  return process.env.USAR_MOCK !== "0";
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
  gastoHoje: number;
  funil: EtapaFunil[];
  em: string;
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
  const dados = await buscarCarrinhosAbandonados(diasDaSemana()[0]).catch(
    (e: Error) => {
      avisos.push(`Carrinhos: ${e.message}`);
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
    avisos.push(`Vendas: ${e.message}`);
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
  if (cacheAnuncios && cacheAnuncios.expiraEm > Date.now()) return cacheAnuncios.dados;
  if (!metaConectada()) {
    // sem token nao ha o que buscar - e nao e erro, e etapa pendente
    return { anuncios: [], gastoHoje: 0, funil: [], em: new Date().toISOString() };
  }
  const { anunciosDaSemana, funilDaSemana, gastoDeHoje } = await import("./meta");
  const [anuncios, gastoHoje, funilBruto] = await Promise.all([
    anunciosDaSemana().catch((e: Error) => {
      avisos.push(`Anuncios: ${e.message}`);
      return cacheAnuncios?.dados.anuncios ?? [];
    }),
    gastoDeHoje().catch((e: Error) => {
      avisos.push(`Gasto de hoje: ${e.message}`);
      return cacheAnuncios?.dados.gastoHoje ?? 0;
    }),
    funilDaSemana().catch((e: Error) => {
      avisos.push(`Funil: ${e.message}`);
      return { etapas: [], gasto: 0 };
    }),
  ]);
  const funil = funilBruto.etapas.length
    ? montarFunil(funilBruto.etapas, funilBruto.gasto)
    : (cacheAnuncios?.dados.funil ?? []);
  const dados = { anuncios, gastoHoje, funil, em: new Date().toISOString() };
  cacheAnuncios = {
    dados,
    expiraEm: Date.now() + INTEGRACAO.intervaloAnunciosMin * 60000,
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
  gastoHoje: number,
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
  const lucroHoje = margemHoje - gastoHoje;

  const gastoSemana = serie
    .filter((d) => diasSemana.includes(d.dia))
    .reduce((t, d) => t + d.gasto, 0);
  const valorSemana = somaValor(vendasSemana);
  const kitsSemana = somaKits(vendasSemana);

  return {
    atualizadoEm: new Date().toISOString(),
    mock,
    avisos,
    conexoes,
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
      custoPorVenda: custoPorVenda(gastoSemana, vendasSemana.length),
      roas: roas(valorSemana, gastoSemana),
      lucro: somaMargem(vendasSemana) - gastoSemana,
    },
    comparativo: {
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
    montarFunil(mockFunil(), serie.reduce((t, d) => t + d.gasto, 0)),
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

  // serie de 14 dias montada das vendas reais; o gasto por dia vem rateado
  // do total da semana quando a Meta responde, 0 quando nao responde
  const gastoSemanaTotal = anuncios.reduce((t, a) => t + a.gasto, 0);
  const serie = dias14.map((dia) => {
    const doDia = pedidos.filter((p) => diaDe(p.criadoEm) === dia);
    const naSemana = diasDaSemana().includes(dia);
    return {
      dia,
      vendas: doDia.length,
      valor: somaValor(doDia),
      gasto: naSemana ? gastoSemanaTotal / 7 : 0,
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
