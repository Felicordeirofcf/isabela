import { classificarResultado, real, realCurto, ROTULO_RESULTADO } from "@/lib/calc";
import type { DadosPainel } from "@/lib/types";

export default function BlocoHoje({ hoje }: { hoje: DadosPainel["hoje"] }) {
  const estado = classificarResultado(hoje.lucro);
  const sinal = hoje.lucro >= 0 ? "+" : "−";

  return (
    <section className="bloco">
      <h2>Hoje</h2>

      <div className={`resultado resultado-${estado}`}>
        <div className="rotulo">Resultado de hoje</div>
        <div className="frase">{ROTULO_RESULTADO[estado]}</div>
        <div className="valor">
          {sinal} {real(Math.abs(hoje.lucro))}
        </div>
      </div>

      <div className="grade2">
        <div className="cartao metrica">
          <span className="rotulo">Vendas</span>
          <span className="numero numero-ok">{hoje.vendasQtd}</span>
          <span className="apoio">{realCurto(hoje.vendasValor)} vendidos</span>
        </div>
        <div className="cartao metrica">
          <span className="rotulo">Gasto em anúncio</span>
          <span className="numero numero-destaque">{realCurto(hoje.gastoAnuncio)}</span>
          <span className="apoio">
            {hoje.vendasQtd > 0
              ? `${realCurto(hoje.gastoAnuncio / hoje.vendasQtd)} por venda`
              : "nenhuma venda ainda"}
          </span>
        </div>
      </div>
    </section>
  );
}
