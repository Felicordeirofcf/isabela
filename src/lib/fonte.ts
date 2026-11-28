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
import type { DadosPainel, Venda } from "./types";
import {
  classificarResultado,
  diaDe,
  diasDaSemana,
  hojeISO,
  roas,
  somaKits,
  somaMargem,
  somaValor,
  ultimosDias,
  custoPorVenda,
} from "./calc";
import {
  mockAnuncios,
  mockGastoHoje,
  mockSerie,
  mockUltimasVendas,
  mockVendas,
  mockVendasDeHoje,
} from "./mock";

export function usandoMock(): boolean {
  return process.env.USAR_MOCK !== "0";
}

type Cache = { dados: DadosPainel; expiraEm: number };
let cache: Cache | null = null;

export function invalidarCache() {
  cache = null;
}

export async function obterPainel(): Promise<DadosPainel> {
  if (cache && cache.expiraEm > Date.now()) return cache.dados;
  const dados = usandoMock() ? montarMock() : await montarReal();
  cache = {
    dados,
    expiraEm: Date.now() + INTEGRACAO.intervaloAnunciosMin * 60000,
  };
  return dados;
}

function montar(
  vendas14: Venda[],
  gastoHoje: number,
  anuncios: ReturnType<typeof mockAnuncios>,
  serie: ReturnType<typeof mockSerie>,
  ultimas: Venda[],
  avisos: string[],
  mock: boolean
): DadosPainel {
  const hoje = hojeISO();
  const diasSemana = diasDaSemana();

  const vendasHoje = vendas14.filter((v) => diaDe(v.criadoEm) === hoje);
  const vendasSemana = vendas14.filter((v) => diasSemana.includes(diaDe(v.criadoEm)));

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
    serie14Dias: serie,
    anuncios,
    ultimasVendas: ultimas,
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
    [],
    true
  );
}

async function montarReal(): Promise<DadosPainel> {
  const { buscarPedidos } = await import("./nuvemshop");
  const { anunciosDaSemana, gastoDeHoje } = await import("./meta");

  const dias14 = ultimosDias(14);
  const avisos: string[] = [];

  const [pedidos, gastoHoje, anuncios] = await Promise.all([
    buscarPedidos(dias14[0]).catch((e: Error) => {
      avisos.push(`Vendas: ${e.message}`);
      return [] as Venda[];
    }),
    gastoDeHoje().catch((e: Error) => {
      avisos.push(`Gasto de hoje: ${e.message}`);
      return 0;
    }),
    anunciosDaSemana().catch((e: Error) => {
      avisos.push(`Anuncios: ${e.message}`);
      return [];
    }),
  ]);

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

  return montar(pedidos, gastoHoje, anuncios, serie, ultimas, avisos, false);
}
