import { diaSemanaCurto, hojeISO } from "@/lib/calc";
import type { SerieDia } from "@/lib/types";

/**
 * Barras de vendas por dia. Sem eixo Y, sem grade: a quantidade vai escrita
 * em cima da barra. Ela quer ver o desenho, nao ler um grafico.
 */
export default function Grafico({ serie }: { serie: SerieDia[] }) {
  const hoje = hojeISO();
  const maximo = Math.max(1, ...serie.map((d) => d.vendas));

  return (
    <>
      <div className="grafico" role="img" aria-label="Vendas por dia nos ultimos 14 dias">
        {serie.map((d) => {
          const altura = d.vendas === 0 ? 3 : Math.max(10, (d.vendas / maximo) * 100);
          const classe =
            d.vendas === 0 ? "barra barra-vazia" : d.dia === hoje ? "barra barra-hoje" : "barra";
          return (
            <div className="coluna" key={d.dia}>
              <span className="qtd">{d.vendas > 0 ? d.vendas : ""}</span>
              <div
                className={classe}
                style={{ height: `${altura}%` }}
                title={`${d.dia}: ${d.vendas} venda(s)`}
              />
            </div>
          );
        })}
      </div>
      <div className="grafico-eixo" aria-hidden>
        {serie.map((d, i) => (
          <span key={d.dia}>{i % 2 === 0 || d.dia === hoje ? diaSemanaCurto(d.dia) : ""}</span>
        ))}
      </div>
    </>
  );
}
