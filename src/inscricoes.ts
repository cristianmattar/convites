// Inscrições e pagamento pelo Checkout Pro do Mercado Pago, usando a API de Orders.
// Quem quer ir escreve os nomes, o Worker cria a ordem e manda a pessoa para o checkout.
// Os nomes só entram na lista depois que o pagamento é confirmado na consulta à API:
// nada que chega pelo navegador ou pela notificação é aceito como prova de pagamento.
// Em evento gratuito não há cobrança: os nomes entram na lista assim que são enviados.

import { type Evento, tituloDe } from "./eventos";
import type { Env } from "./index";
import { MAXIMO_DE_PESSOAS, PAGAMENTO } from "./pagamento";
import { hmacHex, iguais } from "./seguranca";

export type Situacao = "criado" | "pago" | "falhou" | "cancelado" | "estornado";

/** O que a pessoa escolhe ao pagar: o meio e, no cartão, em quantas vezes. */
export interface Opcao {
  meio: "pix" | "cartao";
  parcelas: number;
}

/** Como quem foi lançado por fora combinou de pagar o anfitrião. */
export const FORMAS = {
  pix: "Pix",
  dinheiro: "Dinheiro",
  transferencia: "Transferência",
  isento: "Sem cobrança",
} as const;
export type Forma = keyof typeof FORMAS;
export const MAXIMO_DE_PARCELAS_POR_FORA = 12;

export interface ParcelaPaga {
  numero: number;
  pago_em: number;
}

export interface Inscricao {
  id: number;
  /** Endereço (slug) do evento a que a inscrição pertence. */
  evento: string;
  referencia: string;
  ordem_id: string | null;
  meio: "pix" | "cartao" | "manual" | "gratis";
  /** Preenchida só nas inscrições por fora. */
  forma: Forma | null;
  parcelas: number;
  valor_centavos: number;
  situacao: Situacao;
  checkout_url: string | null;
  /** E-mail de quem abriu a cobrança. Vazio nas inscrições por fora. */
  email: string | null;
  criado_em: number;
  atualizado_em: number;
  nomes: string[];
  /** Parcelas já recebidas pelo anfitrião, só nas inscrições por fora. */
  pagas: ParcelaPaga[];
}

type Linha = Omit<Inscricao, "nomes" | "pagas"> & { nomes_json: string | null; pagas_json: string | null };

const SELECAO = `SELECT i.id, i.evento, i.referencia, i.ordem_id, i.meio, i.forma, i.parcelas, i.valor_centavos, i.situacao,
  i.checkout_url, i.email, i.criado_em, i.atualizado_em,
  (SELECT json_group_array(nome) FROM (SELECT nome FROM pessoas WHERE inscricao_id = i.id ORDER BY id)) AS nomes_json,
  (SELECT json_group_array(json_object('numero', numero, 'pago_em', pago_em))
     FROM (SELECT numero, pago_em FROM parcelas_por_fora WHERE inscricao_id = i.id ORDER BY numero)) AS pagas_json
  FROM inscricoes i`;

const API_PADRAO = "https://api.mercadopago.com";
export const FORMATO_REFERENCIA = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Cobranças sem resposta só são consultadas enquanto a ordem ainda pode ser paga.
export const VALIDADE_DA_ORDEM = 26 * 60 * 60;
// A página é pública: estes limites, somados entre todos os eventos, impedem que alguém abra inscrições sem parar.
const COBRANCAS_POR_ENDERECO_POR_HORA = 8;
const COBRANCAS_POR_DIA = 300;

// Em cada cobrança só fica disponível o meio escolhido, porque o valor embute a taxa dele.
const TIPOS_BLOQUEADOS: Record<Opcao["meio"], string[]> = {
  pix: ["credit_card", "debit_card", "prepaid_card", "ticket", "atm", "account_money", "digital_currency"],
  cartao: ["bank_transfer", "debit_card", "ticket", "atm", "account_money", "digital_currency"],
};

export function agoraEmSegundos(): number {
  return Math.floor(Date.now() / 1000);
}

export function quantidade(pessoas: number): string {
  return pessoas === 1 ? "1 pessoa" : `${pessoas} pessoas`;
}

export function reais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function decimal(centavos: number): string {
  return (centavos / 100).toFixed(2);
}

export function pagamentoConfigurado(env: Env): boolean {
  return (env.MP_ACCESS_TOKEN ?? "").length > 0;
}

// ---------------------------------------------------------------------------
// Opções e valores
// ---------------------------------------------------------------------------

/** Lê a opção enviada pelo formulário: "pix" ou "cartao-N", com N de 1 ao máximo de parcelas do evento. */
export function lerOpcao(valor: unknown, maximoDeParcelas: number): Opcao | null {
  if (valor === "pix") return { meio: "pix", parcelas: 1 };
  const cartao = typeof valor === "string" ? valor.match(/^cartao-(\d)$/) : null;
  const parcelas = Number(cartao?.[1]);
  const maximo = Math.min(maximoDeParcelas, PAGAMENTO.taxasDoCartao.length);
  return parcelas >= 1 && parcelas <= maximo ? { meio: "cartao", parcelas } : null;
}

export function taxa({ meio, parcelas }: Opcao): number {
  return meio === "pix" ? PAGAMENTO.taxaDoPix : (PAGAMENTO.taxasDoCartao[parcelas - 1] ?? Number.NaN);
}

/** Valor cobrado, em centavos, para o anfitrião receber o valor cheio depois da taxa. */
export function valorCobrado(centavosPorPessoa: number, pessoas: number, opcao: Opcao): number {
  return Math.round((pessoas * centavosPorPessoa) / (1 - taxa(opcao)));
}

export function rotuloDoMeio({ meio, parcelas }: Pick<Inscricao, "meio" | "parcelas">): string {
  if (meio === "manual") return "pagamento por fora";
  if (meio === "gratis") return "confirmação sem cobrança";
  if (meio === "pix") return "Pix";
  return parcelas === 1 ? "cartão à vista" : `cartão em ${parcelas}x`;
}

// ---------------------------------------------------------------------------
// Nomes
// ---------------------------------------------------------------------------

function limparNome(valor: unknown): string {
  return String(valor ?? "")
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const NOME_COMPLETO = /^\p{L}[\p{L}\p{M}'’.-]*( [\p{L}\p{M}'’.-]+)+$/u;

/**
 * Confere os nomes de uma inscrição. Devolve a lista limpa ou a mensagem do que está errado.
 * Com "completo", cada nome precisa de nome e sobrenome.
 */
export function validarNomes(valores: unknown[], completo: boolean): string[] | string {
  const nomes = valores.map(limparNome).filter((nome) => nome !== "");
  if (nomes.length < 1 || nomes.length > MAXIMO_DE_PESSOAS) {
    return `Escreva de 1 a ${MAXIMO_DE_PESSOAS} nomes.`;
  }
  const vistos = new Set<string>();
  for (const nome of nomes) {
    if (nome.length > 60 || nome.length < (completo ? 5 : 2) || (completo && !NOME_COMPLETO.test(nome))) {
      return completo
        ? "Escreva o nome completo de cada pessoa, com nome e sobrenome, usando só letras."
        : "Cada nome precisa ter de 2 a 60 caracteres.";
    }
    const chave = nome.toLocaleLowerCase("pt-BR");
    if (vistos.has(chave)) return `O nome ${nome} aparece mais de uma vez. Cada pessoa entra uma vez só.`;
    vistos.add(chave);
  }
  return nomes;
}

// ---------------------------------------------------------------------------
// Banco de dados
// ---------------------------------------------------------------------------

function montar(linha: Linha): Inscricao {
  const { nomes_json, pagas_json, ...resto } = linha;
  let nomes: string[] = [];
  let pagas: ParcelaPaga[] = [];
  try {
    nomes = (JSON.parse(nomes_json ?? "[]") as unknown[]).map(String);
    pagas = JSON.parse(pagas_json ?? "[]") as ParcelaPaga[];
  } catch {
    nomes = [];
    pagas = [];
  }
  return { ...resto, nomes, pagas };
}

export async function listarInscricoes(env: Env, slug: string): Promise<Inscricao[]> {
  const { results } = await env.DB.prepare(`${SELECAO} WHERE i.evento = ? ORDER BY i.criado_em DESC, i.id DESC`)
    .bind(slug)
    .all<Linha>();
  return results.map(montar);
}

export async function inscricaoPorReferencia(env: Env, referencia: string | null): Promise<Inscricao | null> {
  if (!referencia || !FORMATO_REFERENCIA.test(referencia)) return null;
  const linha = await env.DB.prepare(`${SELECAO} WHERE i.referencia = ?`).bind(referencia).first<Linha>();
  return linha ? montar(linha) : null;
}

/** Nomes de quem já está confirmado no evento, na ordem em que entraram na lista. */
export async function nomesNaLista(env: Env, slug: string): Promise<string[]> {
  const { results } = await env.DB.prepare(
    `SELECT p.nome AS nome FROM pessoas p JOIN inscricoes i ON i.id = p.inscricao_id
     WHERE i.evento = ? AND i.situacao = 'pago' ORDER BY i.atualizado_em, i.id, p.id`,
  )
    .bind(slug)
    .all<{ nome: string }>();
  return results.map((linha) => linha.nome);
}

/** Quantas pessoas estão confirmadas em cada evento, para a lista de eventos do painel. */
export async function pessoasPorEvento(env: Env): Promise<Map<string, number>> {
  const { results } = await env.DB.prepare(
    `SELECT i.evento AS evento, COUNT(p.id) AS pessoas FROM inscricoes i JOIN pessoas p ON p.inscricao_id = i.id
     WHERE i.situacao = 'pago' GROUP BY i.evento`,
  ).all<{ evento: string; pessoas: number }>();
  return new Map(results.map((linha) => [linha.evento, linha.pessoas]));
}

async function nomeJaNaLista(env: Env, slug: string, nomes: string[]): Promise<string | null> {
  const marcas = nomes.map(() => "?").join(", ");
  const linha = await env.DB.prepare(
    `SELECT p.nome AS nome FROM pessoas p JOIN inscricoes i ON i.id = p.inscricao_id
     WHERE i.evento = ? AND i.situacao = 'pago' AND p.nome IN (${marcas}) LIMIT 1`,
  )
    .bind(slug, ...nomes)
    .first<{ nome: string }>();
  return linha?.nome ?? null;
}

async function gravarInscricao(
  env: Env,
  dados: Pick<Inscricao, "evento" | "referencia" | "meio" | "parcelas" | "valor_centavos" | "situacao"> & {
    forma?: Forma;
    email?: string;
  },
  nomes: string[],
  ip: string,
): Promise<number> {
  const agora = agoraEmSegundos();
  const inserida = await env.DB.prepare(
    "INSERT INTO inscricoes (evento, referencia, meio, forma, parcelas, valor_centavos, situacao, email, ip, criado_em, atualizado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(
      dados.evento,
      dados.referencia,
      dados.meio,
      dados.forma ?? null,
      dados.parcelas,
      dados.valor_centavos,
      dados.situacao,
      dados.email ?? null,
      ip,
      agora,
      agora,
    )
    .run();
  const id = inserida.meta.last_row_id;
  await env.DB.batch(
    nomes.map((nome) => env.DB.prepare("INSERT INTO pessoas (inscricao_id, nome) VALUES (?, ?)").bind(id, nome)),
  );
  return id;
}

function apagarInscricao(env: Env, id: number): Promise<unknown> {
  return env.DB.batch([
    env.DB.prepare("DELETE FROM parcelas_por_fora WHERE inscricao_id = ?").bind(id),
    env.DB.prepare("DELETE FROM pessoas WHERE inscricao_id = ?").bind(id),
    env.DB.prepare("DELETE FROM inscricoes WHERE id = ?").bind(id),
  ]);
}

export interface Combinado {
  forma: Forma;
  parcelas: number;
  /** Quantas parcelas já foram recebidas no momento do lançamento. */
  pagas: number;
}

/** Lê o que o anfitrião informou sobre o pagamento por fora. Devolve nulo quando algo não confere. */
export function lerCombinado(forma: unknown, parcelas: unknown, pagas: unknown): Combinado | null {
  if (typeof forma !== "string" || !(forma in FORMAS)) return null;
  if (forma === "isento") return { forma, parcelas: 1, pagas: 0 };
  const total = Number(parcelas);
  const recebidas = Number(pagas);
  if (!Number.isInteger(total) || total < 1 || total > MAXIMO_DE_PARCELAS_POR_FORA) return null;
  if (!Number.isInteger(recebidas) || recebidas < 0 || recebidas > total) return null;
  return { forma: forma as Forma, parcelas: total, pagas: recebidas };
}

/**
 * Inscrição lançada pelo anfitrião, de quem paga por fora do site. Os nomes entram direto na lista,
 * e as parcelas recebidas ficam registradas uma a uma. Devolve o nome repetido, se houver.
 */
export async function adicionarPorFora(env: Env, evento: Evento, nomes: string[], combinado: Combinado): Promise<string | null> {
  const repetido = await nomeJaNaLista(env, evento.slug, nomes);
  if (repetido) return repetido;
  const id = await gravarInscricao(
    env,
    {
      evento: evento.slug,
      referencia: crypto.randomUUID(),
      meio: "manual",
      forma: combinado.forma,
      parcelas: combinado.parcelas,
      // Por fora não há taxa: o combinado é o valor cheio por pessoa.
      valor_centavos: combinado.forma === "isento" ? 0 : nomes.length * evento.centavosPorPessoa,
      situacao: "pago",
    },
    nomes,
    "",
  );
  for (let numero = 1; numero <= combinado.pagas; numero += 1) await marcarParcela(env, evento.slug, id, numero, true);
  return null;
}

/** Marca ou desmarca uma parcela recebida de uma inscrição por fora. */
export async function marcarParcela(env: Env, slug: string, id: number, numero: number, paga: boolean): Promise<boolean> {
  const linha = await env.DB.prepare("SELECT meio, forma, parcelas FROM inscricoes WHERE id = ? AND evento = ?")
    .bind(id, slug)
    .first<Pick<Inscricao, "meio" | "forma" | "parcelas">>();
  if (!linha || linha.meio !== "manual" || linha.forma === "isento") return false;
  if (!Number.isInteger(numero) || numero < 1 || numero > linha.parcelas) return false;

  await (paga
    ? env.DB.prepare("INSERT OR IGNORE INTO parcelas_por_fora (inscricao_id, numero, pago_em) VALUES (?, ?, ?)").bind(
        id,
        numero,
        agoraEmSegundos(),
      )
    : env.DB.prepare("DELETE FROM parcelas_por_fora WHERE inscricao_id = ? AND numero = ?").bind(id, numero)
  ).run();
  return true;
}

/** Remove uma inscrição. A que foi paga pelo Mercado Pago só sai depois de estornada. */
export async function removerInscricao(env: Env, slug: string, id: number): Promise<"removida" | "paga" | "inexistente"> {
  const linha = await env.DB.prepare("SELECT meio, situacao FROM inscricoes WHERE id = ? AND evento = ?")
    .bind(id, slug)
    .first<Pick<Inscricao, "meio" | "situacao">>();
  if (!linha) return "inexistente";
  if (linha.situacao === "pago" && (linha.meio === "pix" || linha.meio === "cartao")) return "paga";
  await apagarInscricao(env, id);
  return "removida";
}

// ---------------------------------------------------------------------------
// Mercado Pago
// ---------------------------------------------------------------------------

function chamarMercadoPago(env: Env, caminho: string, init: RequestInit = {}): Promise<Response> {
  const base = (env.MP_API_BASE || API_PADRAO).replace(/\/+$/, "");
  return fetch(`${base}${caminho}`, {
    ...init,
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${env.MP_ACCESS_TOKEN ?? ""}`,
      ...(init.headers as Record<string, string> | undefined),
    },
  });
}

export type Cobranca =
  | { ok: true; url: string; referencia: string }
  | { ok: false; mensagem: string; status: number };

const FALHA_NO_MERCADO_PAGO: Cobranca = {
  ok: false,
  status: 502,
  mensagem: "Não deu pra abrir o pagamento no Mercado Pago agora. Espere um pouquinho e tente de novo.",
};

interface Pedido {
  nomes: string[];
  opcao: Opcao;
  email: string;
  origem: string;
  ip: string;
}

const MUITAS_INSCRICOES: Cobranca = {
  ok: false,
  status: 429,
  mensagem: "Foram abertas muitas inscrições em pouco tempo. Espere uma hora e tente de novo, ou fala com quem tá organizando.",
};

/** Diz se este endereço, ou o site como um todo, passou do limite de inscrições abertas pela página. */
async function limiteAtingido(env: Env, ip: string): Promise<boolean> {
  const agora = agoraEmSegundos();
  const abertas = await env.DB.prepare(
    "SELECT COALESCE(SUM(ip = ?1 AND criado_em > ?2), 0) AS do_endereco, COUNT(*) AS do_dia FROM inscricoes WHERE criado_em > ?3 AND meio <> 'manual'",
  )
    .bind(ip, agora - 3600, agora - 86400)
    .first<{ do_endereco: number; do_dia: number }>();
  return (abertas?.do_endereco ?? 0) >= COBRANCAS_POR_ENDERECO_POR_HORA || (abertas?.do_dia ?? 0) >= COBRANCAS_POR_DIA;
}

export type Confirmacao = { ok: true; referencia: string } | { ok: false; mensagem: string; status: number };

/** Evento gratuito: os nomes entram na lista na hora, sem cobrança. */
export async function confirmarSemCobranca(env: Env, evento: Evento, nomes: string[], ip: string): Promise<Confirmacao> {
  const repetido = await nomeJaNaLista(env, evento.slug, nomes);
  if (repetido) {
    return { ok: false, status: 409, mensagem: `${repetido} já tá na lista. Tire esse nome pra continuar.` };
  }
  if (await limiteAtingido(env, ip)) return MUITAS_INSCRICOES;

  const referencia = crypto.randomUUID();
  await gravarInscricao(
    env,
    { evento: evento.slug, referencia, meio: "gratis", parcelas: 1, valor_centavos: 0, situacao: "pago" },
    nomes,
    ip,
  );
  return { ok: true, referencia };
}

/** Grava a inscrição, abre a cobrança no Mercado Pago e devolve o endereço do checkout. */
export async function criarInscricao(env: Env, evento: Evento, { nomes, opcao, email, origem, ip }: Pedido): Promise<Cobranca> {
  if (!pagamentoConfigurado(env)) {
    return { ok: false, status: 503, mensagem: "A lista ainda não abriu. Fala com quem tá organizando." };
  }

  const valor = valorCobrado(evento.centavosPorPessoa, nomes.length, opcao);
  if (!Number.isFinite(valor) || valor <= 0) {
    return { ok: false, status: 422, mensagem: "Escolha como você quer pagar: Pix ou cartão." };
  }

  const repetido = await nomeJaNaLista(env, evento.slug, nomes);
  if (repetido) {
    return {
      ok: false,
      status: 409,
      mensagem: `${repetido} já tá na lista com o pagamento confirmado. Tire esse nome pra continuar.`,
    };
  }
  if (await limiteAtingido(env, ip)) return MUITAS_INSCRICOES;

  const referencia = crypto.randomUUID();
  const titulo = tituloDe(evento);
  const id = await gravarInscricao(
    env,
    {
      evento: evento.slug,
      referencia,
      meio: opcao.meio,
      parcelas: opcao.parcelas,
      valor_centavos: valor,
      situacao: "criado",
      email,
    },
    nomes,
    ip,
  );

  const retorno = `${origem}/retorno/${referencia}`;
  const total = decimal(valor);
  const ordem = {
    type: "online",
    processing_mode: "manual",
    total_amount: total,
    external_reference: referencia,
    description: titulo,
    payer: { email },
    items: [{ title: `${titulo} (${quantidade(nomes.length)})`, unit_price: total, quantity: 1 }],
    config: {
      online: { success_url: retorno, pending_url: retorno, failure_url: retorno, auto_return: "approved" },
      payment_method: {
        not_allowed_types: TIPOS_BLOQUEADOS[opcao.meio],
        // O valor já inclui a taxa do parcelamento. O checkout só não cobra juros por cima dele
        // se a conta oferecer "Parcelado vendedor": a API de Orders recusa essa configuração por cobrança.
        max_installments: opcao.parcelas,
      },
    },
  };

  let resposta: Response;
  try {
    resposta = await chamarMercadoPago(env, "/v1/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Idempotency-Key": referencia },
      body: JSON.stringify(ordem),
    });
  } catch (erro) {
    console.error("Falha de rede ao criar a ordem no Mercado Pago", erro);
    await apagarInscricao(env, id);
    return FALHA_NO_MERCADO_PAGO;
  }

  if (!resposta.ok) {
    const motivo = (await resposta.text()).slice(0, 800);
    console.error("O Mercado Pago recusou a ordem", resposta.status, motivo);
    await apagarInscricao(env, id);
    // Acontece quando a conta não tem o meio escolhido, por exemplo Pix sem chave cadastrada.
    if (motivo.includes("cannot exclude all payments methods")) {
      return {
        ok: false,
        status: 502,
        mensagem:
          opcao.meio === "pix"
            ? "O Pix não tá disponível agora. Dá pra pagar no cartão ou falar com quem tá organizando."
            : "O cartão não tá disponível agora. Dá pra pagar no Pix ou falar com quem tá organizando.",
      };
    }
    return FALHA_NO_MERCADO_PAGO;
  }

  const criada = (await resposta.json().catch(() => null)) as { id?: unknown; checkout_url?: unknown } | null;
  const ordemId = typeof criada?.id === "string" ? criada.id : "";
  const checkout = typeof criada?.checkout_url === "string" ? criada.checkout_url : "";
  if (!ordemId || !/^https?:\/\//.test(checkout)) {
    console.error("A resposta do Mercado Pago veio sem o identificador ou sem o endereço do checkout");
    await apagarInscricao(env, id);
    return FALHA_NO_MERCADO_PAGO;
  }

  await env.DB.prepare("UPDATE inscricoes SET ordem_id = ?, checkout_url = ?, atualizado_em = ? WHERE id = ?")
    .bind(ordemId, checkout, agoraEmSegundos(), id)
    .run();
  return { ok: true, url: checkout, referencia };
}

interface OrdemDoMercadoPago {
  status?: string;
  status_detail?: string;
  external_reference?: string;
  total_paid_amount?: string;
}

function situacaoDaOrdem(ordem: OrdemDoMercadoPago, inscricao: Inscricao): Situacao {
  if (ordem.external_reference !== inscricao.referencia) {
    console.error("A ordem consultada não pertence a esta inscrição", inscricao.id);
    return inscricao.situacao;
  }
  switch (ordem.status) {
    case "processed": {
      // Estorno parcial: a inscrição continua paga e o acerto fica com o anfitrião.
      if (ordem.status_detail === "partially_refunded") return "pago";
      const pago = Math.round(Number(ordem.total_paid_amount) * 100);
      if (Number.isFinite(pago) && pago >= inscricao.valor_centavos) return "pago";
      console.error("Ordem processada com valor pago menor que o cobrado", inscricao.id);
      return inscricao.situacao;
    }
    case "refunded":
      return "estornado";
    case "canceled":
      return "cancelado";
    case "failed":
      return "falhou";
    default:
      return inscricao.situacao === "pago" ? "pago" : "criado";
  }
}

/** Consulta a ordem no Mercado Pago e grava a situação atual da inscrição. */
export async function sincronizarInscricao(env: Env, inscricao: Inscricao): Promise<Situacao> {
  if (!inscricao.ordem_id || !pagamentoConfigurado(env)) return inscricao.situacao;

  const resposta = await chamarMercadoPago(env, `/v1/orders/${encodeURIComponent(inscricao.ordem_id)}`);
  if (!resposta.ok) throw new Error(`O Mercado Pago respondeu ${resposta.status} ao consultar a ordem.`);

  const situacao = situacaoDaOrdem((await resposta.json()) as OrdemDoMercadoPago, inscricao);
  if (situacao !== inscricao.situacao) {
    await env.DB.prepare("UPDATE inscricoes SET situacao = ?, atualizado_em = ? WHERE id = ?")
      .bind(situacao, agoraEmSegundos(), inscricao.id)
      .run();
    inscricao.situacao = situacao;
  }
  return situacao;
}

/** Atualiza a inscrição ligada a uma ordem. Não faz nada quando a ordem não é daqui. */
export async function sincronizarOrdem(env: Env, ordemId: string): Promise<void> {
  const linha = await env.DB.prepare(`${SELECAO} WHERE i.ordem_id = ?`).bind(ordemId).first<Linha>();
  if (linha) await sincronizarInscricao(env, montar(linha));
}

/** Uma inscrição ainda sem resposta, dentro do prazo em que a ordem pode ser paga. */
export function emAberto(inscricao: Inscricao): boolean {
  return (
    inscricao.situacao === "criado" &&
    inscricao.ordem_id !== null &&
    agoraEmSegundos() - inscricao.criado_em < VALIDADE_DA_ORDEM
  );
}

/**
 * Confere a assinatura da notificação. O Mercado Pago assina, com o segredo da aplicação,
 * o texto "id:<data.id em minúsculas>;request-id:<x-request-id>;ts:<ts>;".
 */
export async function notificacaoAutentica(request: Request, url: URL, segredo: string): Promise<boolean> {
  let ts = "";
  let v1 = "";
  for (const parte of (request.headers.get("x-signature") ?? "").split(",")) {
    const [chave, valor] = parte.split("=", 2);
    if (chave?.trim() === "ts") ts = valor?.trim() ?? "";
    if (chave?.trim() === "v1") v1 = valor?.trim() ?? "";
  }
  if (!ts || !v1) return false;

  const dataId = (url.searchParams.get("data.id") ?? "").toLowerCase();
  const requestId = request.headers.get("x-request-id") ?? "";
  const manifesto =
    (dataId ? `id:${dataId};` : "") + (requestId ? `request-id:${requestId};` : "") + `ts:${ts};`;
  return iguais(await hmacHex(segredo, manifesto), v1.toLowerCase());
}
