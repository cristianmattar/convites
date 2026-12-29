// Eventos: cada um é uma página de convite, com textos, datas, valor e fotos próprios.
// Só o anfitrião cria e edita eventos, pelo painel.

import type { Env } from "./index";
import { PAGAMENTO } from "./pagamento";

export interface Foto {
  id: string;
  descricao: string;
}

export interface ItemDaAgenda {
  dia: string;
  texto: string;
}

export interface Evento {
  /** Trecho do endereço: convites.exemplo.com/<slug>. */
  slug: string;
  nome: string;
  /** Linha pequena acima do nome, por exemplo "Aniversário de 30 anos". */
  sobretitulo: string;
  /** Frase curta ao lado do valor, por exemplo "Bora?". */
  chamada: string;
  /** Texto da prévia do link em aplicativos de mensagem. */
  resumo: string;
  periodo: string;
  local: string;
  /** Momento do evento, alvo da contagem regressiva. */
  inicio: string;
  tituloDaContagem: string;
  /** Texto que substitui a contagem quando ela chega a zero. */
  tituloNoFim: string;
  /** Depois deste momento a lista fecha. */
  encerramento: string;
  /** Prazo pedido para entrar na lista. É só um aviso na página: a lista continua aberta depois dele. */
  prazo: string | null;
  /** Valor por pessoa. Zero significa evento gratuito, sem cobrança. */
  centavosPorPessoa: number;
  /** Dias de evento, usados no valor por dia. Com menos de 2, o valor por dia não aparece. */
  dias: number;
  maximoDeParcelas: number;
  sobre: string;
  destaques: string[];
  agenda: ItemDaAgenda[];
  capa: string | null;
  fotos: Foto[];
  /** Verdadeiro quando a lista de quem vai aparece na página do convite. */
  listaPublica: boolean;
}

export const FORMATO_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Endereços que já têm outro uso no site.
const SLUGS_RESERVADOS = new Set(["admin", "img", "mp", "retorno", "fontes", "novo", "api"]);
export const FORMATO_IMAGEM = /^[0-9a-f]{24}$/;
export const MAXIMO_DE_FOTOS = 12;

export function tituloDe(evento: Evento): string {
  return evento.sobretitulo ? `${evento.nome}: ${evento.sobretitulo}` : evento.nome;
}

export function gratuito(evento: Evento): boolean {
  return evento.centavosPorPessoa === 0;
}

// ---------------------------------------------------------------------------
// Datas: o painel trabalha com data e hora de Brasília, que não tem horário de verão.
// ---------------------------------------------------------------------------

const FUSO = "-03:00";
const DATA_LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** "2027-01-01T00:00" (campo do formulário) vira "2027-01-01T00:00:00-03:00". */
function paraIso(valor: string): string | null {
  if (!DATA_LOCAL.test(valor)) return null;
  const iso = `${valor}:00${FUSO}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

/** O caminho inverso, para preencher o campo do formulário. */
export function paraCampo(iso: string | null): string {
  return iso ? iso.slice(0, 16) : "";
}

// ---------------------------------------------------------------------------
// Leitura do formulário do painel
// ---------------------------------------------------------------------------

function texto(valor: unknown, maximo: number): string {
  return String(valor ?? "")
    .normalize("NFC")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]+/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim()
    .slice(0, maximo);
}

function linhas(valor: unknown, maximoDeLinhas: number, maximoPorLinha: number): string[] {
  return String(valor ?? "")
    .split(/\r?\n/)
    .map((linha) => texto(linha, maximoPorLinha))
    .filter((linha) => linha !== "")
    .slice(0, maximoDeLinhas);
}

/** "390" ou "390,50" vira centavos. Devolve nulo quando o valor não é um número válido. */
function centavos(valor: string): number | null {
  const limpo = valor.replace(/\s|R\$/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  if (limpo === "") return 0;
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(limpo)) return null;
  return Math.round(Number(limpo) * 100);
}

type Campos = Omit<Evento, "capa" | "fotos" | "listaPublica">;

/**
 * Confere os campos do formulário de evento. Devolve os dados limpos ou a mensagem do que está errado.
 * As fotos e a visibilidade da lista têm telas próprias e não passam por aqui.
 */
export function lerEvento(formulario: URLSearchParams, slugFixo?: string): Campos | string {
  const slug = slugFixo ?? texto(formulario.get("slug"), 40).toLowerCase();
  if (slug.length < 3 || !FORMATO_SLUG.test(slug) || SLUGS_RESERVADOS.has(slug)) {
    return "O endereço do evento precisa ter de 3 a 40 caracteres, só com letras minúsculas sem acento, números e hífen, por exemplo festa-da-ana.";
  }

  const nome = texto(formulario.get("nome"), 40);
  if (nome.length < 2) return "Informe o nome do evento, com pelo menos 2 caracteres.";
  const periodo = texto(formulario.get("periodo"), 60);
  if (periodo === "") return "Informe quando o evento acontece, por exemplo Sábado, 16 de janeiro, 20h.";
  const local = texto(formulario.get("local"), 60);
  if (local === "") return "Informe onde o evento acontece.";

  const inicio = paraIso(String(formulario.get("inicio") ?? ""));
  if (!inicio) return "Informe a data e a hora de início do evento.";
  const encerramento = paraIso(String(formulario.get("encerramento") ?? ""));
  if (!encerramento) return "Informe a data e a hora em que a lista fecha.";
  const prazoInformado = String(formulario.get("prazo") ?? "");
  const prazo = prazoInformado === "" ? null : paraIso(prazoInformado);
  if (prazoInformado !== "" && !prazo) return "A data do prazo não é válida. Corrija a data ou deixe o campo em branco.";
  if (prazo && Date.parse(prazo) > Date.parse(encerramento)) {
    return "O prazo precisa ser anterior ao fechamento da lista.";
  }

  const centavosPorPessoa = centavos(String(formulario.get("valor") ?? ""));
  if (centavosPorPessoa === null || (centavosPorPessoa > 0 && centavosPorPessoa < 100)) {
    return "Informe o valor por pessoa em reais, por exemplo 390 ou 390,50. Para evento gratuito, deixe em branco ou informe 0.";
  }
  const dias = Number(formulario.get("dias") ?? "1");
  if (!Number.isInteger(dias) || dias < 1 || dias > 60) return "Informe a duração do evento em dias, de 1 a 60.";
  const maximoDeParcelas = Number(formulario.get("parcelas") ?? "1");
  if (!Number.isInteger(maximoDeParcelas) || maximoDeParcelas < 1 || maximoDeParcelas > PAGAMENTO.taxasDoCartao.length) {
    return `Informe o máximo de parcelas no cartão, de 1 a ${PAGAMENTO.taxasDoCartao.length}.`;
  }

  const agenda: ItemDaAgenda[] = [];
  for (const linha of linhas(formulario.get("agenda"), 12, 140)) {
    const corte = linha.indexOf("|");
    if (corte < 1 || corte === linha.length - 1) {
      return `A linha da programação "${linha}" precisa ter o dia, uma barra vertical e o texto, por exemplo: Sáb, 16/01 | Chegada a partir das 20h.`;
    }
    agenda.push({ dia: linha.slice(0, corte).trim(), texto: linha.slice(corte + 1).trim() });
  }

  return {
    slug,
    nome,
    sobretitulo: texto(formulario.get("sobretitulo"), 40),
    chamada: texto(formulario.get("chamada"), 24),
    resumo: texto(formulario.get("resumo"), 160),
    periodo,
    local,
    inicio,
    tituloDaContagem: texto(formulario.get("tituloDaContagem"), 40) || "Falta pouco",
    tituloNoFim: texto(formulario.get("tituloNoFim"), 40) || "Chegou a hora!",
    encerramento,
    prazo,
    centavosPorPessoa,
    dias,
    maximoDeParcelas,
    sobre: String(formulario.get("sobre") ?? "")
      .split(/\r?\n/)
      .map((linha) => texto(linha, 600))
      .join("\n")
      .trim()
      .slice(0, 2000),
    destaques: linhas(formulario.get("destaques"), 12, 40),
    agenda,
  };
}

// ---------------------------------------------------------------------------
// Banco de dados
// ---------------------------------------------------------------------------

interface Linha {
  slug: string;
  dados: string;
  lista_publica: number;
}

function montar(linha: Linha): Evento | null {
  try {
    const dados = JSON.parse(linha.dados) as Omit<Evento, "slug" | "listaPublica">;
    return { ...dados, slug: linha.slug, listaPublica: linha.lista_publica === 1 };
  } catch {
    console.error("Os dados do evento estão ilegíveis", linha.slug);
    return null;
  }
}

function agora(): number {
  return Math.floor(Date.now() / 1000);
}

export async function listarEventos(env: Env): Promise<Evento[]> {
  const { results } = await env.DB.prepare("SELECT slug, dados, lista_publica FROM eventos ORDER BY criado_em DESC").all<Linha>();
  return results.map(montar).filter((evento): evento is Evento => evento !== null);
}

export async function eventoPorSlug(env: Env, slug: string): Promise<Evento | null> {
  if (!FORMATO_SLUG.test(slug)) return null;
  const linha = await env.DB.prepare("SELECT slug, dados, lista_publica FROM eventos WHERE slug = ?").bind(slug).first<Linha>();
  return linha ? montar(linha) : null;
}

function dadosDe(evento: Omit<Evento, "listaPublica">): string {
  const { slug: _slug, ...dados } = evento;
  return JSON.stringify(dados);
}

/** Cria o evento. Devolve falso quando o endereço já está em uso. */
export async function criarEvento(env: Env, campos: Campos): Promise<boolean> {
  const momento = agora();
  const resultado = await env.DB.prepare(
    "INSERT OR IGNORE INTO eventos (slug, dados, lista_publica, criado_em, atualizado_em) VALUES (?, ?, 0, ?, ?)",
  )
    .bind(campos.slug, dadosDe({ ...campos, capa: null, fotos: [] }), momento, momento)
    .run();
  return resultado.meta.changes > 0;
}

/** Grava os dados do evento, incluindo capa e fotos. */
export async function salvarEvento(env: Env, evento: Evento): Promise<void> {
  await env.DB.prepare("UPDATE eventos SET dados = ?, atualizado_em = ? WHERE slug = ?")
    .bind(dadosDe(evento), agora(), evento.slug)
    .run();
}

export async function definirListaPublica(env: Env, slug: string, visivel: boolean): Promise<void> {
  await env.DB.prepare("UPDATE eventos SET lista_publica = ?, atualizado_em = ? WHERE slug = ?")
    .bind(visivel ? 1 : 0, agora(), slug)
    .run();
}
