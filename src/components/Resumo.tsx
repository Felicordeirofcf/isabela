import { METAS } from "@/config/negocio";
import { real, realCurto } from "@/lib/calc";
import type { DadosPainel } from "@/lib/types";

/**
 * O painel inteiro em uma frase, em portugues de gente.
 * Se ela ler so isto e fechar o app, ja soube o que precisava saber.
 */
export default function Resumo({ dados }: { dados: DadosPainel }) {
  const { hoje, semana, comparativo } = dados;

  const frases: string[] = [];

  if (hoje.vendasQtd === 0) {
    frases.push(
      hoje.gastoAnuncio !== null && hoje.gastoAnuncio > 0 && dados.conexoes.meta
        ? `Hoje ainda não saiu venda. O anúncio já gastou ${realCurto(hoje.gastoAnuncio)}.`
        : "O dia está começando."
    );
  } else {
    frases.push(
      `Hoje saíram ${hoje.vendasQtd} venda${hoje.vendasQtd > 1 ? "s" : ""}, ` +
        `${realCurto(hoje.vendasValor)} no total.`
    );
  }

  const faltam = METAS.metaSemanalKits - semana.kitsVendidos;
  if (faltam <= 0) {
    frases.push(
      `A meta da semana já foi batida: ${semana.kitsVendidos} de ${METAS.metaSemanalKits} kits.`
    );
  } else {
    frases.push(
      `Faltam ${faltam} kit${faltam > 1 ? "s" : ""} para a meta da semana.`
    );
  }

  if (comparativo.variacaoKits !== null) {
    const v = comparativo.variacaoKits;
    if (v >= 10) frases.push(`Está vendendo ${v.toFixed(0)}% mais que na semana passada.`);
    else if (v <= -10)
      frases.push(`Está vendendo ${Math.abs(v).toFixed(0)}% menos que na semana passada.`);
    else frases.push("O ritmo está parecido com o da semana passada.");
  }

  return <div className="resumo">{frases.join(" ")}</div>;
}
