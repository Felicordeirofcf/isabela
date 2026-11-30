import { METAS } from "@/config/negocio";
import {
  alertasDeCorte,
  anuncioVencedor,
  custoPorCheckout,
  real,
  realCurto,
} from "@/lib/calc";
import type { Anuncio } from "@/lib/types";

export default function BlocoAnuncios({
  anuncios,
  conectada,
  falhaLeitura,
}: {
  anuncios: Anuncio[];
  conectada: boolean;
  falhaLeitura: boolean;
}) {
  // Tres estados diferentes, que antes viravam a mesma frase mentirosa
  // "Nenhum anuncio rodando nos ultimos 7 dias":
  // 1. nao conectado  2. conectado mas a leitura falhou  3. zero de verdade
  if (conectada && falhaLeitura) {
    return (
      <section className="bloco">
        <h2>Os anúncios</h2>
        <div className="cartao vazio">
          <strong style={{ display: "block", marginBottom: 6 }}>
            Não consegui ler os anúncios agora
          </strong>
          Isso não quer dizer que pararam. A conexão com a Meta falhou nesta
          leitura — as vendas acima continuam corretas.
        </div>
      </section>
    );
  }

  if (!conectada) {
    return (
      <section className="bloco">
        <h2>Os anúncios</h2>
        <div className="cartao vazio">
          <strong style={{ display: "block", marginBottom: 6 }}>
            Os anúncios ainda não estão ligados aqui
          </strong>
          A conexão com a Meta está sendo configurada. Enquanto isso, as
          vendas acima são reais — só o gasto em anúncio é que ainda não
          aparece.
        </div>
      </section>
    );
  }

  const vencedor = anuncioVencedor(anuncios);
  const totalImpressoes = anuncios.reduce((t, a) => t + a.impressoes, 0);
  const totalCliques = anuncios.reduce((t, a) => t + a.cliques, 0);
  const alertas = alertasDeCorte(anuncios);
  const idsComAlerta = new Set(alertas.map((a) => a.anuncioId));

  return (
    <section className="bloco">
      <h2>Os anúncios</h2>

      {anuncios.length > 0 && (
        <div className="grade2" style={{ marginBottom: 12 }}>
          <div className="cartao metrica">
            <span className="rotulo">Apareceu</span>
            <span className="numero">
              {totalImpressoes.toLocaleString("pt-BR")}
            </span>
            <span className="apoio">vezes na tela de alguém</span>
          </div>
          <div className="cartao metrica">
            <span className="rotulo">Levou ao site</span>
            <span className="numero">{totalCliques}</span>
            <span className="apoio">
              {totalImpressoes > 0
                ? `${((totalCliques / totalImpressoes) * 100).toFixed(1)}% de quem viu`
                : "ninguém clicou ainda"}
            </span>
          </div>
        </div>
      )}

      {alertas.map((a, i) => (
        <div className="alerta" key={`${a.anuncioId}-${i}`}>
          <span className="icone" aria-hidden>
            ⚠️
          </span>
          <div>
            <span className="titulo">
              {a.anuncioNome} · {a.regra}
            </span>
            <span className="detalhe">{a.detalhe} Vale pausar.</span>
          </div>
        </div>
      ))}

      {anuncios.length === 0 && (
        <div className="cartao vazio">Nenhum anúncio rodando nos últimos 7 dias.</div>
      )}

      {anuncios.map((a) => {
        const cpc = custoPorCheckout(a.gasto, a.checkouts);
        const ehVencedor = a.id === vencedor;
        return (
          <article
            className={`anuncio${ehVencedor ? " anuncio-vencedor" : ""}`}
            key={a.id}
          >
            <div className="anuncio-cabeca">
              <span className="anuncio-nome">{a.criativo || a.nome}</span>
              {ehVencedor && (
                <span className="selo selo-vencedor">
                  {a.vendas > 0 && a.gasto / a.vendas > METAS.tetoCustoPorVenda
                    ? "Melhor"
                    : "Ganhando"}
                </span>
              )}
              {!ehVencedor && idsComAlerta.has(a.id) && (
                <span className="selo selo-corte">Pausar</span>
              )}
            </div>

            <div className="anuncio-grade">
              <div className="anuncio-item">
                <span className="r">Gasto</span>
                <span className="v">{realCurto(a.gasto)}</span>
              </div>
              <div className="anuncio-item">
                <span className="r">Apareceu</span>
                <span className="v">{a.impressoes.toLocaleString("pt-BR")}</span>
              </div>
              <div className="anuncio-item">
                <span className="r">Cliques</span>
                <span className="v">{a.cliques}</span>
              </div>
              <div className="anuncio-item">
                <span className="r">Foram pagar</span>
                <span className="v">{a.checkouts}</span>
              </div>
              <div className="anuncio-item">
                <span className="r">Custo de cada</span>
                <span
                  className="v"
                  style={{
                    color:
                      cpc !== null && cpc > 15
                        ? "var(--coral-texto)"
                        : "var(--marrom)",
                  }}
                >
                  {cpc === null ? "–" : realCurto(cpc)}
                </span>
              </div>
            </div>

            <div
              className="linha-apoio"
              style={{ marginTop: 11, paddingTop: 10, borderTop: "1px solid var(--borda)" }}
            >
              <span>
                {a.vendas === 0
                  ? "nenhuma venda"
                  : `${a.vendas} venda${a.vendas > 1 ? "s" : ""}`}
              </span>
              <span>
                {a.vendas > 0
                  ? `${real(a.gasto / a.vendas)} por venda${
                      a.gasto / a.vendas > METAS.tetoCustoPorVenda ? " · acima do teto" : ""
                    }`
                  : ""}
              </span>
            </div>
          </article>
        );
      })}
    </section>
  );
}
