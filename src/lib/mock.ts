import { METAS, PRODUTOS } from "@/config/negocio";
import type {
  Anuncio,
  CarrinhoAbandonado,
  FormaPagamento,
  SerieDia,
  Venda,
} from "./types";
import { diaDe, formatarTelefone, hojeISO, ultimosDias } from "./calc";

/** PRNG com semente - mesmo dia gera sempre os mesmos numeros */
function rng(semente: string) {
  let h = 2166136261;
  for (let i = 0; i < semente.length; i++) {
    h ^= semente.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 100000) / 100000;
  };
}

const PAGAMENTOS: FormaPagamento[] = ["Pix", "Cartao", "Pix", "Cartao", "Boleto"];

const KIT = PRODUTOS.kit2cortininhas;

function vendasDoDia(dia: string): Venda[] {
  const r = rng(`v-${dia}`);
  const qtd = Math.floor(r() * 3.4); // 0 a 3 vendas por dia
  const vendas: Venda[] = [];
  for (let i = 0; i < qtd; i++) {
    const hora = 9 + Math.floor(r() * 13);
    const minuto = Math.floor(r() * 60);
    const kits = r() > 0.85 ? 2 : 1;
    vendas.push({
      id: `${dia.replace(/-/g, "")}-${i + 1}`,
      criadoEm: `${dia}T${String(hora).padStart(2, "0")}:${String(minuto).padStart(
        2,
        "0"
      )}:00-03:00`,
      produto: KIT.nome,
      valor: KIT.preco * kits,
      margem: KIT.margem * kits,
      formaPagamento: PAGAMENTOS[Math.floor(r() * PAGAMENTOS.length)],
      quantidadeKits: kits,
    });
  }
  return vendas.sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
}

function gastoDoDia(dia: string): number {
  const r = rng(`g-${dia}`);
  // gira em torno do orcamento diario, nunca muito acima
  return Number((METAS.orcamentoDiario * (0.82 + r() * 0.22)).toFixed(2));
}

export function mockVendas(dias: string[]): Venda[] {
  return dias.flatMap(vendasDoDia);
}

export function mockSerie(dias: string[]): SerieDia[] {
  return dias.map((dia) => {
    const v = vendasDoDia(dia);
    return {
      dia,
      vendas: v.length,
      valor: v.reduce((t, x) => t + x.valor, 0),
      gasto: gastoDoDia(dia),
    };
  });
}

export function mockGastoHoje(): number {
  // o dia esta em andamento - gasta proporcional a hora
  const agora = new Date();
  const horaLocal = Number(
    new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      hour12: false,
    }).format(agora)
  );
  const fracao = Math.min(1, Math.max(0.08, horaLocal / 22));
  return Number((gastoDoDia(hojeISO()) * fracao).toFixed(2));
}

/** Funil de exemplo, com as perdas tipicas de uma loja de moda */
export function mockFunil(): Array<{ id: string; pessoas: number }> {
  const anuncios = mockAnuncios();
  const cliques = anuncios.reduce((t, a) => t + a.cliques, 0);
  const checkouts = anuncios.reduce((t, a) => t + a.checkouts, 0);
  const vendas = anuncios.reduce((t, a) => t + a.vendas, 0);
  return [
    { id: "clique", pessoas: cliques },
    { id: "site", pessoas: Math.round(cliques * 0.84) },
    { id: "produto", pessoas: Math.round(cliques * 0.52) },
    { id: "carrinho", pessoas: Math.round(cliques * 0.13) },
    { id: "checkout", pessoas: checkouts },
    { id: "compra", pessoas: vendas },
  ];
}

/** Contato de exemplo - numeros da faixa reservada para ficcao (9xxx-00xx) */
function contatoExemplo(r: () => number) {
  if (r() < 0.45) {
    return { temContato: false, telefone: null, telefoneFormatado: null, email: null };
  }
  const ddd = [21, 21, 11, 31][Math.floor(r() * 4)];
  const fim = String(Math.floor(r() * 100)).padStart(2, "0");
  const digitos = `55${ddd}9${String(Math.floor(r() * 9000) + 1000)}00${fim}`;
  return {
    temContato: true,
    telefone: digitos,
    telefoneFormatado: formatarTelefone(digitos),
    email: null,
  };
}

export function mockCarrinhos(): CarrinhoAbandonado[] {
  const r = rng(`c-${hojeISO()}`);
  const nomes = ["Bruna", "Carla", "Juliana", "Marina", null, "Patricia", "Leticia"];
  const qtd = 5 + Math.floor(r() * 4);
  const agora = Date.now();
  const lista: CarrinhoAbandonado[] = [];
  for (let i = 0; i < qtd; i++) {
    const horasAtras = Math.round(r() * 100) + i * 5;
    const kits = r() > 0.8 ? 2 : 1;
    lista.push({
      id: `cart-${i + 1}`,
      abandonadoEm: new Date(agora - horasAtras * 3600000).toISOString(),
      valor: KIT.preco * kits,
      produto: KIT.nome,
      cliente: nomes[Math.floor(r() * nomes.length)] ?? null,
      ...contatoExemplo(r),
    });
  }
  return lista.sort((a, b) => b.abandonadoEm.localeCompare(a.abandonadoEm));
}

export function mockAnuncios(): Anuncio[] {
  const dias = ultimosDias(7);
  const vendasSemana = mockVendas(dias);
  // hoje ja esta em `dias`; somar mockGastoHoje() de novo inflava a semana
  const hoje = hojeISO();
  const gastoSemana =
    dias.filter((d) => d !== hoje).reduce((t, d) => t + gastoDoDia(d), 0) +
    mockGastoHoje();

  // 3 criativos: um bom, um medio, um para cortar
  const reparticao = [0.46, 0.33, 0.21];
  const vendasPorAnuncio = [
    Math.ceil(vendasSemana.length * 0.62),
    Math.floor(vendasSemana.length * 0.38),
    0,
  ];

  const base: Array<Omit<Anuncio, "gasto" | "vendas">> = [
    {
      id: "ad_7781",
      nome: "Cortininha - video praia",
      criativo: "Video 15s praia",
      ativo: true,
      impressoes: 9840,
      cliques: 214,
      checkouts: 11,
      carrinhos: 28,
      gastoTotal: 412.4,
      checkoutsTotal: 34,
      vendasTotal: 17,
      diasCustoVendaAlto: 0,
      diasCustoCheckoutAlto: 0,
    },
    {
      id: "ad_7782",
      nome: "Cortininha - carrossel cores",
      criativo: "Carrossel 4 cores",
      ativo: true,
      impressoes: 6210,
      cliques: 148,
      checkouts: 6,
      carrinhos: 17,
      gastoTotal: 268.9,
      checkoutsTotal: 15,
      vendasTotal: 6,
      diasCustoVendaAlto: 0,
      diasCustoCheckoutAlto: 3,
    },
    {
      id: "ad_7783",
      nome: "Cortininha - foto estudio",
      criativo: "Foto estudio",
      ativo: true,
      impressoes: 3105,
      cliques: 61,
      checkouts: 0,
      carrinhos: 2,
      gastoTotal: 263.1,
      checkoutsTotal: 0,
      vendasTotal: 0,
      diasCustoVendaAlto: 0,
      diasCustoCheckoutAlto: 0,
    },
  ];

  return base.map((a, i) => ({
    ...a,
    gasto: Number((gastoSemana * reparticao[i]).toFixed(2)),
    vendas: vendasPorAnuncio[i],
  }));
}

export function mockUltimasVendas(limite = 10): Venda[] {
  const agora = new Date();
  return mockVendas(ultimosDias(14))
    .filter((v) => new Date(v.criadoEm) <= agora)
    .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))
    .slice(0, limite);
}

export function mockVendasDeHoje(): Venda[] {
  const hoje = hojeISO();
  const agora = new Date();
  // so conta as vendas cuja hora ja passou
  return vendasDoDia(hoje).filter((v) => new Date(v.criadoEm) <= agora);
}

export { diaDe };
