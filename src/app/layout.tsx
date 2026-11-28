import type { Metadata, Viewport } from "next";
import { MARCA } from "@/config/negocio";
import "./globals.css";

export const metadata: Metadata = {
  title: `Painel - ${MARCA.nomeLoja}`,
  description: "Vendas e anuncios do dia",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#FFF5E9",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <head>
        {/* Rubik carregada por link, nao por next/font: o build nao fica
            dependendo da rede, e a fonte entra igual no navegador dela. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Rubik:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
