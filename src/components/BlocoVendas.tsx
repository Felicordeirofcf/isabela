import { horaCurta, diaCurto, diaDe, hojeISO, real } from "@/lib/calc";
import type { Venda } from "@/lib/types";

const ROTULO_PGTO: Record<string, string> = {
  Pix: "Pix",
  Cartao: "Cartão",
  Boleto: "Boleto",
  Outro: "Outro",
};

export default function BlocoVendas({ vendas }: { vendas: Venda[] }) {
  const hoje = hojeISO();

  return (
    <section className="bloco">
      <h2>Últimas vendas</h2>
      <div className="cartao" style={{ padding: "8px 18px" }}>
        {vendas.length === 0 && <div className="vazio">Nenhuma venda ainda.</div>}
        {vendas.map((v) => {
          const dia = diaDe(v.criadoEm);
          return (
            <div className="venda" key={v.id}>
              <span className="hora">
                {dia === hoje ? horaCurta(v.criadoEm) : diaCurto(dia)}
              </span>
              <div className="corpo">
                <div className="produto">{v.produto}</div>
                <div className="pgto">
                  {ROTULO_PGTO[v.formaPagamento] ?? v.formaPagamento}
                  {dia === hoje ? "" : ` · ${horaCurta(v.criadoEm)}`}
                </div>
              </div>
              <span className="valor">{real(v.valor)}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
