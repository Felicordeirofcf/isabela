import { CUSTO_POR_VENDA_EMPATE, METAS, ROAS_EMPATE } from "@/config/negocio";
import { real, realCurto } from "@/lib/calc";
import type { DadosPainel } from "@/lib/types";
import Grafico from "./Grafico";

export default function BlocoSemana({
  semana,
  serie,
  comparativo,
}: {
  semana: DadosPainel["semana"];
  serie: DadosPainel["serie14Dias"];
  comparativo: DadosPainel["comparativo"];
}) {
  const meta = METAS.metaSemanalKits;
  const percentual = Math.min(100, (semana.kitsVendidos / meta) * 100);
  const bateu = semana.kitsVendidos >= meta;
  const faltam = Math.max(0, meta - semana.kitsVendidos);

  const cpv = semana.custoPorVenda;
  const acimaDoTeto = cpv !== null && cpv > METAS.tetoCustoPorVenda;

  return (
    <section className="bloco">
      <h2>A semana</h2>

      <div className="cartao" style={{ marginBottom: 12 }}>
        <span className="rotulo" style={{ fontSize: 12.5, color: "var(--marrom-medio)" }}>
          Kits vendidos na semana
        </span>
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 8,
            marginTop: 2,
          }}
        >
          <span className="numero" style={{ fontSize: 32, fontWeight: 700 }}>
            {semana.kitsVendidos}
          </span>
          <span style={{ fontSize: 15, color: "var(--marrom-medio)" }}>de {meta}</span>
        </div>

        <div className={`progresso${bateu ? " progresso-cheia" : ""}`}>
          <span style={{ width: `${percentual}%` }} />
        </div>

        <div className="linha-apoio">
          <span>{bateu ? "Meta batida 🎉" : `Faltam ${faltam} para a meta`}</span>
          <span>{realCurto(semana.valor)} vendidos</span>
        </div>

        {comparativo.existe && (
        <div className="comparativo">
          Semana passada:{" "}
          <strong>
            {comparativo.kitsAnterior} kit
            {comparativo.kitsAnterior === 1 ? "" : "s"}
          </strong>
          {comparativo.variacaoKits !== null && (
            <span
              className={
                comparativo.variacaoKits >= 0 ? "variacao-sobe" : "variacao-desce"
              }
            >
              {comparativo.variacaoKits >= 0 ? " ↑ " : " ↓ "}
              {Math.abs(comparativo.variacaoKits).toFixed(0)}%
            </span>
          )}
        </div>
        )}
      </div>

      <div className="grade2" style={{ marginBottom: 12 }}>
        <div className="cartao metrica">
          <span className="rotulo">Custo por venda</span>
          <span className={`numero ${acimaDoTeto ? "numero-alerta" : "numero-ok"}`}>
            {cpv === null ? "—" : realCurto(cpv)}
          </span>
          <span className="apoio">
            {cpv === null
              ? semana.gasto === null
                ? "não consegui ler o gasto"
                : "sem vendas na semana"
              : acimaDoTeto
                ? `acima do teto de ${realCurto(METAS.tetoCustoPorVenda)}`
                : `dentro do teto de ${realCurto(METAS.tetoCustoPorVenda)}`}
          </span>
        </div>
        <div className="cartao metrica">
          <span className="rotulo">Retorno do anúncio</span>
          <span
            className={`numero ${
              semana.roas !== null && semana.roas < ROAS_EMPATE ? "numero-alerta" : "numero-ok"
            }`}
          >
            {semana.roas === null ? "—" : `${semana.roas.toFixed(1)}x`}
          </span>
          <span className="apoio">
            {semana.roas === null
              ? semana.gasto === null
                ? "não consegui ler o gasto"
                : "sem gasto na semana"
              : semana.roas < ROAS_EMPATE
                ? `abaixo de ${ROAS_EMPATE.toFixed(1)}x o anúncio não se paga`
                : `acima de ${ROAS_EMPATE.toFixed(1)}x, que é onde se paga`}
          </span>
        </div>
      </div>

      <div className="cartao" style={{ marginBottom: 12 }}>
        <span className="rotulo" style={{ fontSize: 12.5, color: "var(--marrom-medio)" }}>
          Sobrou na semana
        </span>
        {semana.lucro === null ? (
          <>
            <div className="numero" style={{ fontSize: 26, fontWeight: 700 }}>
              Ainda não sei
            </div>
            <div className="linha-apoio" style={{ marginTop: 4 }}>
              <span>não consegui ler o gasto do anúncio</span>
            </div>
          </>
        ) : (
          <>
            <div
              className="numero"
              style={{
                fontSize: 30,
                fontWeight: 700,
                color: semana.lucro >= 0 ? "var(--marrom)" : "var(--coral-texto)",
              }}
            >
              {semana.lucro >= 0 ? "" : "−"}
              {real(Math.abs(semana.lucro))}
            </div>
            <div className="linha-apoio" style={{ marginTop: 4 }}>
              <span>depois de descontar o anúncio</span>
              <span>{realCurto(semana.gasto ?? 0)} gastos</span>
            </div>
          </>
        )}
        <div className="comparativo">
          Cada venda só começa a dar prejuízo acima de{" "}
          <strong>{real(CUSTO_POR_VENDA_EMPATE)}</strong> de custo.
        </div>
      </div>

      <div className="cartao">
        <span className="rotulo" style={{ fontSize: 12.5, color: "var(--marrom-medio)" }}>
          Vendas por dia — últimos 14 dias
        </span>
        <Grafico serie={serie} />
      </div>
    </section>
  );
}
