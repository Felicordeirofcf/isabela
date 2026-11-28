/**
 * Cliente da API da Nuvemshop. Roda SO no servidor.
 * Token em NUVEMSHOP_TOKEN, id da loja em NUVEMSHOP_STORE_ID.
 */
import type { FormaPagamento, Venda } from "./types";
import { margemDoItem } from "./calc";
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
export function paraVenda(p: PedidoApi): Venda {
  const itens = p.products ?? [];
  const valor = Number(p.total) || 0;
  const margem = itens.length
    ? itens.reduce(
        (t, i) => t + margemDoItem(i.name, Number(i.price) * i.quantity, i.quantity),
        0
      )
    : margemDoItem("", valor);
  const kits = itens.reduce((t, i) => t + (i.quantity || 0), 0) || 1;
  return {
    id: String(p.id),
    criadoEm: p.created_at,
    produto: itens[0]?.name ?? "Pedido",
    valor,
    margem,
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
      throw new Error(`Nuvemshop ${res.status}: ${(await res.text()).slice(0, 200)}`);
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
