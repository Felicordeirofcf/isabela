import { diasDaSemana, maiorVazamento, realCurto } from "@/lib/calc";
import type { EtapaFunil } from "@/lib/types";

/**
 * Quantos dias o funil esta realmente medindo. Com INICIO_CONTAGEM recente
 * a janela e menor que 7, e um texto fixo "nos ultimos 7 dias" mentiria.
 */
function rotuloPeriodo(): string {
  const n = diasDaSemana().length;
  if (n <= 1) return "hoje";
  if (n === 2) return "ontem e hoje";
  return `nos últimos ${n} dias`;
}

/**
 * O caminho da pessoa ate a compra. Barras que vao afunilando, com quantas
 * pessoas passaram em cada etapa e quanto caiu de uma para a outra.
 */
export default function BlocoFunil({
  funil,
  conectada,
}: {
  funil: EtapaFunil[];
  conectada: boolean;
}) {
  if (!conectada) {
    return (
      <section className="bloco">
        <h2>O caminho até a compra</h2>
        <div className="cartao vazio">
          <strong style={{ display: "block", marginBottom: 6 }}>
            Ainda não está ligado
          </strong>
          Depois que a Meta for conectada, aqui aparece quanta gente clicou no
          anúncio, abriu o site, pôs no carrinho e comprou — e em que ponto
          elas desistem.
        </div>
      </section>
    );
  }

  if (funil.length < 2) {
    return (
      <section className="bloco">
        <h2>O caminho até a compra</h2>
        <div className="cartao vazio">
          Ainda não dá para montar o caminho. Assim que o site começar a
          registrar as visitas e os carrinhos, ele aparece aqui.
        </div>
      </section>
    );
  }

  const topo = Math.max(1, funil[0].pessoas);
  const vazamento = maiorVazamento(funil);

  return (
    <section className="bloco">
      <h2>O caminho até a compra</h2>
      <p className="periodo-bloco">{rotuloPeriodo()}</p>

      <div className="cartao">
        {funil.map((e, i) => {
          const largura = Math.max(6, (e.pessoas / topo) * 100);
          const pior =
            vazamento !== null && e.rotulo === vazamento.para && e.taxa !== null;
          return (
            <div className="etapa" key={e.id}>
              <div className="etapa-topo">
                <span className="etapa-nome">{e.rotulo}</span>
                <span className="etapa-qtd">{e.pessoas}</span>
              </div>
              <div className="etapa-barra-fundo">
                <div
                  className={`etapa-barra${pior ? " etapa-barra-vaza" : ""}`}
                  style={{ width: `${largura}%` }}
                />
              </div>
              {e.taxa !== null && (
                <div className="etapa-queda">
                  {e.taxa >= 99.5 ? "quase todas" : `${Math.min(100, e.taxa).toFixed(0)}%`} de
                  quem {funil[i - 1].rotulo.toLowerCase()}
                  {e.custoPorPessoa !== null && (
                    <> · {realCurto(e.custoPorPessoa)} cada</>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {vazamento && (
        <div className="cartao cartao-rosa dica">
          <strong>Onde mais se perde gente:</strong> entre{" "}
          {vazamento.de.toLowerCase()} e {vazamento.para.toLowerCase()}. Só{" "}
          {vazamento.taxa.toFixed(0)}% seguem em frente. É aí que mexer dá mais
          resultado.
        </div>
      )}
    </section>
  );
}
