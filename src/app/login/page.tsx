"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MARCA } from "@/config/negocio";

export default function Login() {
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const router = useRouter();

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setErro("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ senha }),
    });
    if (res.ok) {
      router.replace("/");
      router.refresh();
    } else {
      setErro("Senha incorreta.");
      setSenha("");
      setEnviando(false);
    }
  }

  return (
    <main className="login">
      <form className="caixa" onSubmit={entrar}>
        <h1>{MARCA.nomeLoja}</h1>
        <p>Painel de vendas</p>
        <input
          type="password"
          inputMode="text"
          autoComplete="current-password"
          placeholder="Senha"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          autoFocus
          required
        />
        <button type="submit" disabled={enviando || senha.length === 0}>
          {enviando ? "Entrando..." : "Entrar"}
        </button>
        {erro && <div className="erro">{erro}</div>}
      </form>
    </main>
  );
}
