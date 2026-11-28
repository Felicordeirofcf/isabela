import { classificarResultado, real, realCurto, ROTULO_RESULTADO } from "@/lib/calc";
import type { DadosPainel } from "@/lib/types";

export default function BlocoHoje({ hoje }: { hoje: DadosPainel["hoje"] }) {
  // Sem o gasto do anuncio nao da para afirmar lucro. Dizer "no lucro"
  // com gasto zerado por falha de leitura e a pior mentira possivel aqui.
  const sabeLucro = hoje.lucro !== null;
  const estado = sabeLucro ? classificarResultado(hoje.lucro!) : null;
  const sinal = sabeLucro && hoje.lucro! >= 0 ? "+" : "−";

  return (
    <section className="bloco">
      <h2>Hoje</h2>

      {sabeLucro ? (
        <div className={`resultado resultado-${estado}`}>
          <div className="rotulo">Resultado de hoje</div>
          <div className="frase">{ROTULO_RESULTADO[estado!]}</div>
          <div className="valor">
            {sinal} {real(Math.abs(hoje.lucro!))}
          </div>
        </div>
      ) : (
        <div className="resultado resultado-indefinido">
          <div className="rotulo">Resultado de hoje</div>
          <div className="frase">Ainda não sei</div>
          <div className="valor">
            Não consegui ler quanto o anúncio gastou hoje, então não posso
            dizer se o dia está no lucro.
          </div>
        </div>
      )}

      <div className="grade2">
        <div className="cartao metrica">
          <span className="rotulo">Vendas</span>
          <span className="numero numero-ok">{hoje.vendasQtd}</span>
          <span className="apoio">{realCurto(hoje.vendasValor)} vendidos</span>
        </div>
        <div className="cartao metrica">
          <span className="rotulo">Gasto em anúncio</span>
          <span className="numero numero-destaque">
            {hoje.gastoAnuncio === null ? "—" : realCurto(hoje.gastoAnuncio)}
          </span>
          <span className="apoio">
            {hoje.gastoAnuncio === null
              ? "não consegui ler agora"
              : hoje.vendasQtd > 0
                ? `${realCurto(hoje.gastoAnuncio / hoje.vendasQtd)} por venda`
                : "nenhuma venda ainda"}
          </span>
        </div>
      </div>
    </section>
  );
}
