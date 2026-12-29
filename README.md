# Convites

Páginas de convite para eventos, com lista de nomes, contagem regressiva, galeria de fotos e pagamento opcional pelo Mercado Pago. Tudo roda em um único Cloudflare Worker, com banco D1.

Cada evento tem o próprio endereço, por exemplo `convites.exemplo.com/festa-da-ana`. Os eventos são criados e editados por um único anfitrião, no painel protegido por chave de acesso.

## O que a plataforma faz

- **Página do convite**: capa com foto, contagem regressiva, texto sobre o evento, destaques, galeria, programação e formulário de inscrição.
- **Evento pago**: o convidado informa os nomes, escolhe Pix ou cartão parcelado e paga no Checkout Pro do Mercado Pago. Os nomes só entram na lista depois que o pagamento é confirmado na consulta à API.
- **Evento gratuito**: basta deixar o valor em branco. Os nomes entram na lista na hora, sem cobrança e sem pedir e-mail.
- **Taxa embutida**: o valor cobrado já inclui a taxa de cada forma de pagamento, para que o valor por pessoa chegue inteiro ao anfitrião.
- **Aviso de prazo**: nas últimas 24 horas antes do prazo, o convite mostra um selo e uma contagem. O aviso não fecha a lista.
- **Painel do anfitrião**: lista de eventos, criação e edição, envio de fotos, lista de nomes, inscrições lançadas por fora com controle de parcelas e opção de exibir ou ocultar a lista de quem vai.

## Estrutura

| Caminho | Conteúdo |
| --- | --- |
| `src/index.ts` | Rotas do Worker |
| `src/eventos.ts` | Tipo `Evento`, validação do formulário e acesso ao banco |
| `src/convite.ts` | Página do convite |
| `src/painel.ts` | Páginas do painel |
| `src/inscricoes.ts` | Inscrições e integração com o Mercado Pago |
| `src/imagens.ts` | Fotos guardadas no D1 |
| `src/pagamento.ts` | Taxas do Mercado Pago |
| `src/seguranca.ts` | Sessão do painel, conferência de origem e cabeçalhos de segurança |
| `public/` | Estilos, scripts do navegador e fonte |
| `migrations/` | Esquema do banco |

## Rotas

| Rota | Função |
| --- | --- |
| `/<evento>` | Página do convite |
| `/<evento>/inscricao` | Recebe os nomes e, em evento pago, abre a cobrança |
| `/retorno/<referência>` | Volta do checkout |
| `/mp/notificacao` | Webhook do Mercado Pago |
| `/img/<id>` | Fotos dos eventos |
| `/admin` | Painel do anfitrião |

## Rodando no computador

Requisitos: Node.js 20 ou mais recente.

```bash
npm install
cp .dev.vars.example .dev.vars
npm run db:local
npm run dev
```

Depois, abra `http://localhost:8787/admin`, entre com a chave definida em `.dev.vars` e crie o primeiro evento.

## Configuração

Os segredos nunca ficam no repositório. No computador, eles ficam em `.dev.vars`. Em produção, são gravados com `npx wrangler secret put NOME`.

| Variável | Obrigatória | Função |
| --- | --- | --- |
| `ADMIN_KEY` | Sim | Chave de acesso do painel, com pelo menos 8 caracteres. Em produção, use uma chave longa e aleatória. |
| `MP_ACCESS_TOKEN` | Só para eventos pagos | Access Token da aplicação no Mercado Pago. Sem ele, os eventos pagos ficam com a lista fechada. |
| `MP_WEBHOOK_SECRET` | Só para eventos pagos | Assinatura secreta dos Webhooks, usada para validar as notificações. |

A conta da Cloudflare usada na publicação fica em `.env`, que também não vai para o repositório:

```bash
cp .env.example .env
```

## Publicação

```bash
npx wrangler secret put ADMIN_KEY
npm run deploy
npm run db:remote
```

Na primeira publicação, o Wrangler cria o banco D1 com o nome definido em `wrangler.jsonc` ou usa o que já existir na conta.

Para eventos pagos, cadastre no Mercado Pago o Webhook `https://SEU-DOMINIO/mp/notificacao` com o evento **Order (Mercado Pago)** e grave os dois segredos do Mercado Pago.

## Taxas do Mercado Pago

As taxas em `src/pagamento.ts` dependem da conta e do prazo de recebimento escolhido nela. Antes de usar, confira as taxas da sua conta e ajuste os valores. Para que o checkout não some juros por cima do valor parcelado, a conta precisa oferecer o parcelamento por conta do vendedor.

## Fotos

As fotos são reduzidas no navegador do anfitrião antes do envio e ficam guardadas no próprio D1. A capa é gravada em JPEG, porque também é usada como imagem da prévia do link. A galeria é gravada em WebP, com miniatura. Cada evento aceita uma capa e até 12 fotos.

## Segurança

- A situação do pagamento vem sempre da consulta à API do Mercado Pago. Nada que chega pelo navegador ou pela notificação é aceito como prova de pagamento.
- As notificações têm a assinatura conferida com o segredo da aplicação.
- O painel bloqueia novas tentativas depois de várias chaves incorretas seguidas.
- Os formulários só aceitam envios da própria origem, e todas as respostas levam cabeçalhos de segurança e política de conteúdo.
- A lista pública mostra só o primeiro nome e a inicial do sobrenome.

## Licença

Código sob a licença MIT. A fonte Bricolage Grotesque, em `public/fontes`, é distribuída sob a SIL Open Font License 1.1.
