# Painel Lisboa Praia & Fitness

Painel de vendas e anúncios para a Isabella. Abre no celular, diz em um
relance se o dia está dando lucro.

## Como está organizado

| Arquivo | Para que serve |
|---|---|
| `src/config/negocio.ts` | **Todos** os números do negócio: preços, custos, margem, metas, regras de corte. É o único arquivo a editar quando algo muda. |
| `src/lib/calc.ts` | As contas: lucro, ROAS, custo por venda, qual criativo ganha, quais regras de corte dispararam. |
| `src/lib/mock.ts` | Dados de exemplo. Determinísticos: o mesmo dia gera sempre os mesmos números. |
| `src/lib/fonte.ts` | O interruptor entre mock e real, com cache de 15 min. |
| `src/lib/nuvemshop.ts` | Pedidos (só pagos e não cancelados). |
| `src/lib/meta.ts` | Gasto, cliques, checkouts e vendas por anúncio. |
| `src/lib/auth.ts` + `src/middleware.ts` | Senha única e o porteiro das rotas. |
| `src/components/` | Os 6 blocos do painel. |

## Rodar na sua máquina

```bash
cp .env.example .env.local   # preencher PAINEL_SENHA e SESSION_SECRET
npm install
npm run dev
```

Com `USAR_MOCK=1` não chama API nenhuma — o layout fica pronto sem token.

## Variáveis de ambiente

| Variável | Obrigatória | O que é |
|---|---|---|
| `PAINEL_SENHA` | sim | A senha que a Isabella digita. |
| `SESSION_SECRET` | sim | Assina o cookie. `openssl rand -hex 32`. |
| `USAR_MOCK` | sim | `1` = exemplo, `0` = dados reais. |
| `NUVEMSHOP_TOKEN` | com `USAR_MOCK=0` | Token do aplicativo sob medida. |
| `NUVEMSHOP_STORE_ID` | não | Id da loja. Já embutido no config: `8441939`. |
| `NUVEMSHOP_WEBHOOK_SECRET` | não | Valida a assinatura do webhook. |
| `META_ACCESS_TOKEN` | com `USAR_MOCK=0` | Token de longa duração com `ads_read`. |
| `META_API_VERSION` | não | Padrão `v21.0`. |
| `CRON_SECRET` | não | A Vercel preenche sozinha; protege a rota do cron. |

## Rastreio de ponta a ponta

O painel acompanha a pessoa do clique até o pagamento, em dois blocos:

**O caminho até a compra** — clicou no anúncio → abriu o site → olhou o
produto → pôs no carrinho → foi pagar → comprou. Cada etapa mostra quanta
gente chegou ali, que percentual veio da etapa anterior, e quanto custou
em anúncio cada pessoa. O painel aponta sozinho onde mais se perde gente.

Vem dos eventos do pixel `1661730485357817`: `LinkClick`,
`LandingPageView`, `ViewContent`, `AddToCart`, `InitiateCheckout`,
`Purchase`. **Etapa que o pixel não manda é omitida, não zerada** — zero
faria parecer que ninguém passou ali, quando na verdade ninguém está
medindo. Se faltar alguma etapa no painel, é o pixel que não está
disparando aquele evento no site.

**Carrinhos deixados pelo caminho** — vem do endpoint `/checkouts` da
Nuvemshop, que são carrinhos montados e não fechados. Mostra quanto ficou
na mesa e, principalmente, quantas dessas pessoas deixaram contato: essas
dá para chamar no WhatsApp, e recuperar não custa anúncio nenhum.
Carrinho que virou venda é filtrado duas vezes (pelo endpoint e por
`completed_at`) para não contar como perda o que foi ganho.

## De onde sai o token da Nuvemshop

Não precisa do Portal de Parceiros nem de OAuth. No painel da própria
loja: **Aplicativos → Aplicativos sob medida → Criar**. O app
`Painel de Vendas e Anuncios` já está criado, com uma única permissão:
**Ler pedidos**. Para pegar a chave: clicar no nome do app → *Revelar* →
*Copiar token*.

O token completo aparece **uma vez só**. Se perder, é revogar e gerar
outro em *Gerar novo token* — e trocar o valor na Vercel.

Limite da API: 2 requisições por segundo. O painel usa muito menos que
isso.

## Segurança

- A senha é comparada **no servidor**, em tempo constante, e nunca sai da
  variável de ambiente. O navegador só recebe um cookie `httpOnly`
  assinado com HMAC-SHA256, válido por 30 dias.
- Nenhum token de API aparece no bundle do front: `nuvemshop.ts` e
  `meta.ts` só são importados dentro de rotas de API.
- O webhook de pedido novo **não confia no corpo recebido**. Ele só serve
  de sinal: derruba o cache e deixa o próximo acesso buscar os dados na
  API da Nuvemshop. Assim ninguém inventa venda no painel mandando um
  POST falso.

## Decisões que valem saber

- **Margem, não `preço − custo`.** 149,90 − 70 = 79,90, mas a margem
  informada é 72,66. Os R$ 7,24 de diferença são as taxas. O painel usa
  sempre 72,66, para não mostrar lucro que não existe.
- **Teto de R$ 36 ≠ ponto de empate.** R$ 36 é a meta; o empate real é
  R$ 72,66 (a margem). Por isso a regra de corte dispara em R$ 72 e a
  comparação do bloco da semana usa R$ 36.
- **"A semana" são os últimos 7 dias corridos**, não de domingo a sábado.
  Ela pergunta "como foi a semana", não "como foi o calendário".
- **Criativo vencedor** é quem traz a venda mais barata. Sem nenhuma venda,
  é quem traz o checkout mais barato. Sem checkout nenhum, não há
  vencedor — o painel não premia quem só gastou.
- **Carrinhos com cache de 5 min.** Carrinho só é "abandonado" depois de
  um tempo parado, então não precisa da pressa das vendas.
- **Dois caches, duas velocidades.** Vendas valem 60 s (a Nuvemshop
  responde na hora); anúncios valem 15 min (a Meta demora para fechar os
  números de qualquer jeito). Por isso o webhook é um atalho, não a
  espinha dorsal: se ele falhar, o painel atrasa 1 minuto, não um dia.
- **Se uma API cair, o painel não quebra:** mostra o último dado bom que
  tinha em cache e registra o aviso no rodapé.

## Deploy na Vercel

1. Importar este repositório na Vercel.
2. Colar as variáveis de ambiente em Settings → Environment Variables.
3. Deixar `USAR_MOCK=1` no primeiro deploy, conferir o layout, e só então
   trocar para `0`.

O cron de 15 minutos já está em `vercel.json`.

### Webhook da Nuvemshop

Em Nuvemshop, apontar o webhook de `order/paid` e `order/created` para:

```
https://SEU-DOMINIO.vercel.app/api/webhooks/nuvemshop
```
