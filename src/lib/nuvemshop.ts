/**
 * Cliente da API da Nuvemshop. Roda SO no servidor.
 * Token em NUVEMSHOP_TOKEN, id da loja em NUVEMSHOP_STORE_ID.
 */
import type { CarrinhoAbandonado, FormaPagamento, Venda } from "./types";
import { formatarTelefone, margemDoItem, telefoneWhatsApp } from "./calc";
import { PRODUTOS } from "@/config/negocio";
import { INTEGRACAO } from "@/config/negocio";

type PedidoApi = {
  id: number;
  created_at: string;
  total: string;
  payment_status?: string;
  status?: string;
  gateway_name?: string | null;
  payment_details?: { method?: string | null } | null;
  products?: Array<{ name: string; quantity: number; price: string }>;
};

function credenciais() {
  const token = process.env.NUVEMSHOP_TOKEN;
  if (!token) throw new Error("NUVEMSHOP_TOKEN ausente");
  return { token, loja: INTEGRACAO.nuvemshopStoreId };
}

function formaPagamento(p: PedidoApi): FormaPagamento {
  const bruto = `${p.gateway_name ?? ""} ${p.payment_details?.method ?? ""}`.toLowerCase();
  if (bruto.includes("pix")) return "Pix";
  if (bruto.includes("boleto") || bruto.includes("ticket")) return "Boleto";
  if (bruto.includes("card") || bruto.includes("cart")) return "Cartao";
  return "Outro";
}

/** Converte um pedido da Nuvemshop no formato do painel */
/** true se o nome do item casa com algum produto cadastrado */
function ehProdutoCadastrado(nome: string): boolean {
  const alvo = (nome ?? "").toLowerCase();
  return Object.values(PRODUTOS).some((pr) =>
    pr.identificadores.every((id) => alvo.includes(id.toLowerCase()))
  );
}

export function paraVenda(p: PedidoApi): Venda {
  const itens = p.products ?? [];
  const valor = Number(p.total) || 0;
  const margem = itens.length
    ? itens.reduce((t, i) => {
        // preco ou quantidade ausentes virariam NaN e imprimiriam "R$ NaN"
        const preco = Number(i.price) || 0;
        const qtd = Number(i.quantity) || 1;
        return t + margemDoItem(i.name, preco * qtd, qtd);
      }, 0)
    : margemDoItem("", valor);
  // so conta como kit o item que e o produto; pedido sem item reconhecido
  // conta 1 para nao sumir da contagem de vendas
  const kitsReconhecidos = itens
    .filter((i) => ehProdutoCadastrado(i.name))
    .reduce((t, i) => t + (Number(i.quantity) || 0), 0);
  const kits = kitsReconhecidos || (itens.length === 0 ? 1 : 0);
  return {
    id: String(p.id),
    criadoEm: p.created_at,
    produto: itens[0]?.name ?? "Pedido",
    valor,
    margem: Number.isFinite(margem) ? margem : 0,
    formaPagamento: formaPagamento(p),
    quantidadeKits: kits,
  };
}

/**
 * Busca pedidos pagos criados a partir de `desde` (YYYY-MM-DD).
 * Pedido cancelado ou nao pago nao entra - senao o painel mostra lucro que
 * nao existe.
 */
export async function buscarPedidos(desde: string): Promise<Venda[]> {
  const { token, loja } = credenciais();
  const vendas: Venda[] = [];

  for (let pagina = 1; pagina <= 10; pagina++) {
    const url = new URL(
      `https://api.tiendanube.com/${INTEGRACAO.nuvemshopApiVersion}/${loja}/orders`
    );
    url.searchParams.set("created_at_min", `${desde}T00:00:00-03:00`);
    url.searchParams.set("per_page", "50");
    url.searchParams.set("page", String(pagina));
    url.searchParams.set("status", "any");

    const res = await fetch(url, {
      headers: {
        // app sob medida aceita Authorization; o formato antigo continua
        // valendo nas versoes v1 - mandar os dois cobre as duas
        Authorization: `Bearer ${token}`,
        Authentication: `bearer ${token}`,
        "User-Agent": "Painel Lisboa Moda (contato@lisboamoda.com.br)",
        "Content-Type": "application/json",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      const corpo = (await res.text()).slice(0, 200);
      // A Nuvemshop responde 404 "Last page is 0" quando a busca nao tem
      // NENHUM resultado - nao e falha, e lista vazia. Tratar como erro
      // fazia o painel dizer "nao consegui ler as vendas" justamente nos
      // periodos sem venda, escondendo o fato atras de um problema tecnico.
      if (res.status === 404 && /last page is 0/i.test(corpo)) break;
      throw new Error(`Nuvemshop ${res.status}: ${corpo}`);
    }

    const lote = (await res.json()) as PedidoApi[];
    for (const p of lote) {
      const cancelado = p.status === "cancelled";
      const pago = p.payment_status === "paid" || p.payment_status === "authorized";
      if (!cancelado && pago) vendas.push(paraVenda(p));
    }
    if (lote.length < 50) break;
  }

  return vendas.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
}

type CheckoutApi = {
  id: number;
  created_at: string;
  updated_at?: string;
  completed_at?: string | null;
  total?: string;
  abandoned_checkout_url?: string | null;
  contact_name?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  customer?: { name?: string | null } | null;
  products?: Array<{ name: string; quantity: number }>;
};

/**
 * Carrinhos que ficaram pelo caminho.
 *
 * Na Nuvemshop um carrinho abandonado e um "checkout" sem pedido fechado:
 * a pessoa chegou a montar a compra e nao terminou. O endpoint so devolve
 * os que nao foram concluidos, mas filtramos por completed_at de novo por
 * seguranca - carrinho que virou venda nao pode contar como perda.
 */
export async function buscarCarrinhosAbandonados(
  desde: string
): Promise<CarrinhoAbandonado[]> {
  const { token, loja } = credenciais();
  const url = new URL(
    `https://api.tiendanube.com/${INTEGRACAO.nuvemshopApiVersion}/${loja}/checkouts`
  );
  // O endpoint de checkouts NAO aceita created_at_min (so created_at_max,
  // since_id e paginacao) e devolve ate 30 dias. Sem filtrar em codigo, o
  // cartao dizia "N carrinhos na semana" somando um mes inteiro - um
  // prejuizo quatro vezes maior do que o rotulo prometia.
  url.searchParams.set("per_page", "200");

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Authentication: `bearer ${token}`,
      "User-Agent": "Painel Lisboa Moda (contato@lisboamoda.com.br)",
      "Content-Type": "application/json",
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const corpo = (await res.text()).slice(0, 160);
    // Mesmo caso dos pedidos: 404 "Last page is 0" e busca vazia, nao falha.
    // Hoje nao aparece porque ha carrinhos, mas quebraria na primeira semana
    // sem nenhum - e justo quando a tela precisa dizer "nenhum carrinho".
    if (res.status === 404 && /last page is 0/i.test(corpo)) return [];
    throw new Error(
      `Nuvemshop carrinhos ${res.status}: ${corpo}`
    );
  }

  const lote = (await res.json()) as CheckoutApi[];

  const corte = new Date(`${desde}T00:00:00-03:00`).getTime();

  return lote
    .filter((c) => !c.completed_at)
    .filter((c) => {
      const quando = new Date(c.updated_at ?? c.created_at).getTime();
      return Number.isFinite(quando) && quando >= corte;
    })
    .map((c) => {
      const nome = c.contact_name ?? c.customer?.name ?? null;
      const tel = telefoneWhatsApp(c.contact_phone);
      return {
        id: String(c.id),
        abandonadoEm: c.updated_at ?? c.created_at,
        valor: Number(c.total) || 0,
        produto: c.products?.[0]?.name ?? "Carrinho",
        cliente: nome ? nome.split(" ")[0] : null,
        temContato: Boolean(c.contact_email || tel),
        telefone: tel,
        telefoneFormatado: formatarTelefone(tel),
        email: c.contact_email ?? null,
      };
    })
    .sort((a, b) => b.abandonadoEm.localeCompare(a.abandonadoEm));
}
