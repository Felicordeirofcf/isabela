"use client";

import { useCallback, useEffect, useState } from "react";
import { INTEGRACAO, MARCA } from "@/config/negocio";
import { desdeQuando } from "@/lib/calc";
import type { DadosPainel } from "@/lib/types";
import Resumo from "./Resumo";
import BlocoHoje from "./BlocoHoje";
import BlocoSemana from "./BlocoSemana";
import BlocoAnuncios from "./BlocoAnuncios";
import BlocoFunil from "./BlocoFunil";
import BlocoCarrinhos from "./BlocoCarrinhos";
import BlocoVendas from "./BlocoVendas";

const RECARGA_MS = 60000;

export default function Painel() {
  const [dados, setDados] = useState<DadosPainel | null>(null);
  const [erro, setErro] = useState("");
  const [agora, setAgora] = useState(() => new Date());

  const buscar = useCallback(async () => {
    try {
      const res = await fetch("/api/painel", { cache: "no-store" });
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      if (!res.ok) throw new Error("falha ao carregar");
      setDados((await res.json()) as DadosPainel);
      setErro("");
    } catch {
      setErro("Não deu para atualizar agora. Tentando de novo em 1 minuto.");
    }
  }, []);

  useEffect(() => {
    buscar();
    const t = setInterval(buscar, RECARGA_MS);
    const r = setInterval(() => setAgora(new Date()), 30000);
    const aoVoltar = () => {
      if (document.visibilityState === "visible") buscar();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      clearInterval(t);
      clearInterval(r);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [buscar]);

  const dataHoje = new Intl.DateTimeFormat("pt-BR", {
    timeZone: INTEGRACAO.timezone,
    weekday: "long",
    day: "2-digit",
    month: "short",
  }).format(agora);

  if (!dados) {
    return (
      <main className="pagina">
        <div className="topo">
          <h1>{MARCA.nomeLoja}</h1>
        </div>
        <div className="esqueleto" style={{ height: 150, marginBottom: 12 }} />
        <div className="grade2">
          <div className="esqueleto" style={{ height: 100 }} />
          <div className="esqueleto" style={{ height: 100 }} />
        </div>
        <div className="esqueleto" style={{ height: 180, marginTop: 30 }} />
        {erro && <div className="rodape aviso">{erro}</div>}
      </main>
    );
  }

  return (
    <main className="pagina">
      <div className="topo">
        <h1>{MARCA.nomeLoja}</h1>
        <span className="data">{dataHoje}</span>
      </div>

      {dados.mock && <div className="selo-mock">Dados de exemplo</div>}

      <Resumo dados={dados} />
      <BlocoHoje hoje={dados.hoje} />
      <BlocoSemana
        semana={dados.semana}
        serie={dados.serie14Dias}
        comparativo={dados.comparativo}
      />
      <BlocoAnuncios
        anuncios={dados.anuncios}
        conectada={dados.conexoes.meta}
        falhaLeitura={dados.falhaLeituraMeta}
      />
      <BlocoFunil funil={dados.funil} conectada={dados.conexoes.meta} />
      <BlocoCarrinhos carrinhos={dados.carrinhos} />
      <BlocoVendas vendas={dados.ultimasVendas} />

      <div className="rodape">
        <div>
          Números dos anúncios atualizados {desdeQuando(dados.atualizadoEm, agora)}
        </div>
        <div>
          A Meta leva de 15 a 60 minutos para fechar os números, então o gasto de
          agora pode aparecer um pouco depois.
        </div>
        {erro && <div className="aviso">{erro}</div>}
        {dados.avisos.map((a, i) => (
          <div className="aviso" key={i}>
            {a}
          </div>
        ))}
        <button
          className="sair"
          onClick={async () => {
            await fetch("/api/login", { method: "DELETE" });
            window.location.href = "/login";
          }}
        >
          Sair deste aparelho
        </button>
      </div>
    </main>
  );
}
