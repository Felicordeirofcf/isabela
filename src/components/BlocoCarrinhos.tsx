import { desdeQuando, real, realCurto } from "@/lib/calc";
import type { DadosPainel } from "@/lib/types";

/**
 * Abre a conversa com a mensagem ja escrita. Tom de dona de loja falando
 * com cliente, nao de cobranca - quem abandonou carrinho nao deve nada a
 * ninguem.
 */
function linkWhatsApp(
  telefone: string,
  nome: string | null,
  produto: string
): string {
  const ola = nome ? `Oi, ${nome}!` : "Oi!";
  const texto = `${ola} Aqui é da Lisboa. Vi que você montou seu carrinho com o ${produto} e não chegou a finalizar. Ficou alguma dúvida sobre tamanho ou entrega? Posso te ajudar por aqui 💛`;
  return `https://wa.me/${telefone}?text=${encodeURIComponent(texto)}`;
}

/**
 * Carrinhos que ficaram pelo caminho. O numero que importa nao e a
 * quantidade, e quanto ficou na mesa - e quantas dessas pessoas deixaram
 * contato, porque essas da para chamar no WhatsApp.
 */
export default function BlocoCarrinhos({
  carrinhos,
}: {
  carrinhos: DadosPainel["carrinhos"];
}) {
  if (carrinhos.quantidade === 0) {
    return (
      <section className="bloco">
        <h2>Carrinhos deixados pelo caminho</h2>
        <div className="cartao vazio">
          Nenhum carrinho abandonado na semana.
        </div>
      </section>
    );
  }

  return (
    <section className="bloco">
      <h2>Carrinhos deixados pelo caminho</h2>

      <div className="grade2" style={{ marginBottom: 12 }}>
        <div className="cartao metrica">
          <span className="rotulo">Ficou na mesa</span>
          <span className="numero numero-alerta">
            {realCurto(carrinhos.valorPerdido)}
          </span>
          <span className="apoio">
            {carrinhos.quantidade} carrinho
            {carrinhos.quantidade > 1 ? "s" : ""} na semana
          </span>
        </div>
        <div className="cartao metrica">
          <span className="rotulo">Dá para chamar</span>
          <span className="numero numero-destaque">{carrinhos.comContato}</span>
          <span className="apoio">deixaram telefone ou e-mail</span>
        </div>
      </div>

      <div className="cartao" style={{ padding: "8px 18px" }}>
        {carrinhos.ultimos.map((c) => (
          <div className="carrinho" key={c.id}>
            <div className="venda" style={{ borderBottom: "none", paddingBottom: 6 }}>
              <span className="hora" style={{ width: 62 }}>
                {desdeQuando(c.abandonadoEm)}
              </span>
              <div className="corpo">
                <div className="produto">{c.cliente ?? "Sem nome"}</div>
                <div className="pgto">
                  {c.telefoneFormatado ?? c.email ?? "não deixou contato"}
                </div>
              </div>
              <span className="valor" style={{ color: "var(--coral-texto)" }}>
                {real(c.valor)}
              </span>
            </div>
            {c.telefone && (
              <a
                className="botao-zap"
                href={linkWhatsApp(c.telefone, c.cliente, c.produto)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Chamar no WhatsApp
              </a>
            )}
          </div>
        ))}
      </div>

      {carrinhos.comContato > 0 && (
        <div className="cartao cartao-rosa dica" style={{ marginTop: 12 }}>
          <strong>
            {carrinhos.comContato} pessoa{carrinhos.comContato > 1 ? "s" : ""}{" "}
            deixou contato
          </strong>{" "}
          e não terminou a compra. Uma mensagem no mesmo dia costuma recuperar
          parte disso — e não custa nada em anúncio.
        </div>
      )}
    </section>
  );
}
