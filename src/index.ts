import { paginaDoConvite } from "./convite";
import {
  type Evento,
  FORMATO_IMAGEM,
  FORMATO_SLUG,
  MAXIMO_DE_FOTOS,
  criarEvento,
  definirListaPublica,
  eventoPorSlug,
  gratuito,
  lerEvento,
  listarEventos,
  salvarEvento,
} from "./eventos";
import { paginaDeAviso, respostaHtml } from "./html";
import { LIMITE_DA_FOTO, LIMITE_DA_MINIATURA, guardarImagem, removerImagem, servirImagem, tipoDaImagem } from "./imagens";
import {
  FORMATO_REFERENCIA,
  adicionarPorFora,
  confirmarSemCobranca,
  criarInscricao,
  emAberto,
  inscricaoPorReferencia,
  lerCombinado,
  lerOpcao,
  listarInscricoes,
  marcarParcela,
  nomesNaLista,
  notificacaoAutentica,
  pagamentoConfigurado,
  pessoasPorEvento,
  removerInscricao,
  sincronizarInscricao,
  sincronizarOrdem,
  validarNomes,
} from "./inscricoes";
import {
  paginaDeEdicao,
  paginaDeEntrada,
  paginaDoNovoEvento,
  paginaDoPainel,
  paginaDosEventos,
  valoresDe,
} from "./painel";
import { CABECALHOS_DE_SEGURANCA, assinaturaDoPainel, iguais, lerCookie, mesmaOrigem } from "./seguranca";

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ADMIN_KEY?: string;
  /** Access Token da aplicação no Mercado Pago. Sem ele, os eventos pagos ficam com a lista fechada. */
  MP_ACCESS_TOKEN?: string;
  /** Assinatura secreta dos Webhooks da aplicação, usada para validar as notificações. */
  MP_WEBHOOK_SECRET?: string;
  /** Endereço alternativo da API, usado só em testes locais. */
  MP_API_BASE?: string;
}

const TAMANHO_MINIMO_DA_CHAVE = 8;
// Limite de erros de chave do painel: por endereço e no total, dentro da janela.
const JANELA_DE_TENTATIVAS = 15 * 60;
const TENTATIVAS_POR_ENDERECO = 5;
const TENTATIVAS_NO_TOTAL = 40;
const LIMITE_DO_CORPO = 8 * 1024;
// O formulário de evento leva textos mais longos.
const LIMITE_DO_CORPO_NO_PAINEL = 32 * 1024;
const LIMITE_DO_ENVIO_DE_FOTO = LIMITE_DA_FOTO + LIMITE_DA_MINIATURA + 16 * 1024;
const ATUALIZACOES_POR_VEZ = 25;

// ---------------------------------------------------------------------------
// Utilidades de resposta
// ---------------------------------------------------------------------------

function json(dados: unknown, status = 200, extras: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(dados), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...CABECALHOS_DE_SEGURANCA,
      ...extras,
    },
  });
}

function redirecionar(destino: string, cookies: string[] = []): Response {
  const headers = new Headers({ Location: destino, "Cache-Control": "no-store", ...CABECALHOS_DE_SEGURANCA });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
}

function naoEncontrado(): Response {
  return respostaHtml(
    paginaDeAviso("Página não encontrada", "Esse endereço não existe. Confira o link do convite que você recebeu."),
    404,
  );
}

async function lerCorpo(request: Request, limite = LIMITE_DO_CORPO): Promise<string | null> {
  const declarado = Number(request.headers.get("Content-Length") ?? "0");
  if (declarado > limite) return null;
  const texto = await request.text();
  return texto.length > limite ? null : texto;
}

function enderecoDe(request: Request): string {
  return request.headers.get("CF-Connecting-IP") ?? "desconhecido";
}

/** Guarda no navegador a referência da última inscrição no evento, para mostrar a situação dela na página. */
function cookieDaInscricao(slug: string, referencia: string): string {
  return `inscricao=${referencia}; Path=/${slug}; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`;
}

// ---------------------------------------------------------------------------
// Página do convite e inscrição
// ---------------------------------------------------------------------------

async function rotaDaPagina(request: Request, env: Env, url: URL, evento: Evento): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  }

  let inscricao = await inscricaoPorReferencia(env, lerCookie(request, "inscricao"));
  if (inscricao && inscricao.evento !== evento.slug) inscricao = null;
  if (inscricao && emAberto(inscricao)) {
    // Um Pix pago depois de sair do checkout aparece aqui mesmo que a notificação atrase.
    try {
      await sincronizarInscricao(env, inscricao);
    } catch (erro) {
      console.error("Não foi possível consultar a inscrição ao abrir a página", inscricao.id, erro);
    }
  }

  return respostaHtml(
    paginaDoConvite({
      evento,
      nomes: evento.listaPublica ? await nomesNaLista(env, evento.slug) : null,
      inscricao,
      acabouDeEntrar: url.searchParams.has("volta"),
      pagamentoConfigurado: pagamentoConfigurado(env),
      agora: Date.now(),
      origem: url.origin,
    }),
  );
}

const FORMATO_EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

/**
 * Recebe os nomes. Em evento pago, abre a cobrança no Mercado Pago e manda a pessoa para o checkout.
 * Em evento gratuito, confirma a presença na hora.
 */
async function rotaDaInscricao(request: Request, env: Env, origem: string, evento: Evento): Promise<Response> {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });

  const semCobranca = gratuito(evento);
  const titulo = semCobranca ? "Não deu pra confirmar a presença" : "Não deu pra abrir o pagamento";
  const pedeJson = (request.headers.get("Content-Type") ?? "").includes("application/json");
  const falhar = (mensagem: string, status: number): Response =>
    pedeJson ? json({ ok: false, mensagem }, status) : respostaHtml(paginaDeAviso(titulo, mensagem), status);

  if (!mesmaOrigem(request)) {
    return falhar("O pedido não veio da página do convite. Abra a página e tente de novo.", 403);
  }
  if (Date.now() > Date.parse(evento.encerramento)) return falhar("A lista já fechou.", 409);

  const corpo = await lerCorpo(request);
  let nomes: unknown[] = [];
  let email: unknown = "";
  let escolha: unknown = "";
  try {
    if (corpo === null) throw new Error("corpo grande demais");
    if (pedeJson) {
      const dados = JSON.parse(corpo) as { nomes?: unknown; email?: unknown; opcao?: unknown } | null;
      if (dados === null || typeof dados !== "object" || !Array.isArray(dados.nomes)) throw new Error("corpo inválido");
      ({ nomes, email, opcao: escolha } = dados);
    } else {
      const dados = new URLSearchParams(corpo);
      nomes = dados.getAll("nome");
      email = dados.get("email");
      // Sem script, o formulário manda o meio e as parcelas em campos separados.
      escolha = dados.get("opcao") ?? (dados.get("meio") === "pix" ? "pix" : `cartao-${String(dados.get("parcelas") ?? "")}`);
    }
  } catch {
    return falhar("Não deu pra ler os dados enviados. Recarregue a página e tente de novo.", 400);
  }

  const validados = validarNomes(nomes, true);
  if (typeof validados === "string") return falhar(validados, 422);

  if (semCobranca) {
    const confirmacao = await confirmarSemCobranca(env, evento, validados, enderecoDe(request));
    if (!confirmacao.ok) return falhar(confirmacao.mensagem, confirmacao.status);
    const destino = `/${evento.slug}?volta=1#lista`;
    const cookie = cookieDaInscricao(evento.slug, confirmacao.referencia);
    return pedeJson ? json({ ok: true, url: destino }, 200, { "Set-Cookie": cookie }) : redirecionar(destino, [cookie]);
  }

  const opcao = lerOpcao(escolha, evento.maximoDeParcelas);
  if (!opcao) return falhar("Escolha como você quer pagar: Pix ou cartão.", 422);
  const endereco = typeof email === "string" ? email.trim() : "";
  if (endereco.length > 128 || !FORMATO_EMAIL.test(endereco)) {
    return falhar("Informe um e-mail válido pra abrir o pagamento, por exemplo voce@exemplo.com.", 422);
  }

  const cobranca = await criarInscricao(env, evento, {
    nomes: validados,
    opcao,
    email: endereco,
    origem,
    ip: enderecoDe(request),
  });
  if (!cobranca.ok) return falhar(cobranca.mensagem, cobranca.status);

  const cookie = cookieDaInscricao(evento.slug, cobranca.referencia);
  return pedeJson ? json({ ok: true, url: cobranca.url }, 200, { "Set-Cookie": cookie }) : redirecionar(cobranca.url, [cookie]);
}

// ---------------------------------------------------------------------------
// Mercado Pago: volta do checkout e notificações
// ---------------------------------------------------------------------------

/** Endereço para onde o Mercado Pago devolve quem pagou. */
async function rotaDoRetorno(request: Request, env: Env, referencia: string): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  const inscricao = await inscricaoPorReferencia(env, referencia);
  if (!inscricao) return naoEncontrado();

  // Os parâmetros que o checkout coloca no endereço são ignorados: a situação vem da consulta.
  try {
    await sincronizarInscricao(env, inscricao);
  } catch (erro) {
    console.error("Não foi possível consultar a cobrança na volta do checkout", inscricao.id, erro);
  }
  return redirecionar(`/${inscricao.evento}?volta=1#lista`, [cookieDaInscricao(inscricao.evento, inscricao.referencia)]);
}

/** Notificação do Mercado Pago. Ela só avisa que a ordem mudou: a situação vem da consulta à API. */
async function rotaDaNotificacao(request: Request, env: Env, url: URL): Promise<Response> {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });

  const segredo = env.MP_WEBHOOK_SECRET ?? "";
  if (!segredo) return new Response("Notificações não configuradas.", { status: 503 });
  if (!(await notificacaoAutentica(request, url, segredo))) {
    return new Response("Assinatura inválida.", { status: 401 });
  }

  let corpo: { type?: unknown; data?: { id?: unknown } } = {};
  try {
    corpo = JSON.parse((await lerCorpo(request)) ?? "{}") as typeof corpo;
  } catch {
    corpo = {};
  }
  const tipo = url.searchParams.get("type") ?? (typeof corpo?.type === "string" ? corpo.type : "");
  const ordemId = url.searchParams.get("data.id") ?? (typeof corpo?.data?.id === "string" ? corpo.data.id : "");

  // Uma falha na consulta devolve erro de propósito, para o Mercado Pago reenviar a notificação.
  if (tipo === "order" && ordemId) await sincronizarOrdem(env, ordemId);
  return new Response("ok");
}

// ---------------------------------------------------------------------------
// Painel do anfitrião
// ---------------------------------------------------------------------------

const ERROS: Record<string, string> = {
  nomes:
    "Os nomes não foram adicionados. Escreva de 1 a 10 nomes completos, um por linha, com nome e sobrenome e sem repetições.",
  repetido: "Os nomes não foram adicionados porque pelo menos um deles já está na lista.",
  combinado:
    "Os nomes não foram adicionados porque o pagamento informado não confere. Escolha a forma de pagamento, informe de 1 a 12 parcelas e confira se as parcelas já pagas não passam do total.",
  parcela: "A parcela não foi atualizada porque não pertence a uma inscrição lançada por fora.",
  pago: "A inscrição não foi removida porque tem pagamento aprovado. Faça o estorno no Mercado Pago e use o botão Atualizar pagamentos antes de remover.",
  pagamentos:
    "Não foi possível consultar o Mercado Pago agora. Os pagamentos continuam como estavam. Tente novamente em alguns minutos.",
  foto: "A foto não foi encontrada neste evento. Recarregue a página e tente novamente.",
};

const AVISOS: Record<string, string> = {
  adicionados: "Os nomes foram adicionados à lista.",
  parcela: "O registro da parcela foi atualizado.",
  pagamentos: "As cobranças em aberto foram consultadas no Mercado Pago e a lista está atualizada.",
  removida: "A inscrição foi removida.",
  listaVisivel: "A lista de quem vai passou a aparecer na página do convite.",
  listaOculta: "A lista de quem vai foi ocultada da página do convite.",
  criado: "O evento foi criado. Envie a foto de capa e as fotos da galeria para completar o convite.",
  salvo: "As alterações do evento foram salvas.",
  fotoEnviada: "As fotos foram enviadas.",
  fotoRemovida: "A foto foi removida.",
  descricao: "A descrição da foto foi salva.",
};

/** Recebe uma foto já reduzida pelo navegador do painel e a liga ao evento, como capa ou na galeria. */
async function rotaDoEnvioDeFoto(request: Request, env: Env, evento: Evento): Promise<Response> {
  const recusar = (mensagem: string, status = 422): Response => json({ ok: false, mensagem }, status);
  if (Number(request.headers.get("Content-Length") ?? "0") > LIMITE_DO_ENVIO_DE_FOTO) {
    return recusar("A foto enviada é maior que o permitido. Recarregue a página e envie novamente.", 413);
  }

  let dados: FormData;
  try {
    dados = await request.formData();
  } catch {
    return recusar("Não foi possível ler a foto enviada. Recarregue a página e tente novamente.", 400);
  }
  const papel = dados.get("papel");
  const grande = dados.get("grande");
  const pequena = dados.get("pequena");
  if ((papel !== "capa" && papel !== "galeria") || !(grande instanceof File)) {
    return recusar("O envio veio incompleto. Recarregue a página e tente novamente.", 400);
  }

  const conteudo = await grande.arrayBuffer();
  const miniatura = pequena instanceof File ? await pequena.arrayBuffer() : null;
  // A capa também é a imagem da prévia do link, que precisa ser JPEG para funcionar em todos os aplicativos.
  if (papel === "capa" && tipoDaImagem(conteudo) !== "image/jpeg") {
    return recusar("A capa precisa ser enviada em JPEG. Recarregue a página e tente novamente.");
  }
  if (papel === "galeria" && evento.fotos.length >= MAXIMO_DE_FOTOS) {
    return recusar(`O evento já tem ${MAXIMO_DE_FOTOS} fotos, que é o limite. Remova uma foto para enviar outra.`, 409);
  }

  const id = await guardarImagem(env, evento.slug, conteudo, miniatura);
  if (!id) return recusar("O arquivo não é uma imagem JPEG ou WebP válida, ou ficou grande demais depois de reduzido.");

  if (papel === "capa") {
    const anterior = evento.capa;
    await salvarEvento(env, { ...evento, capa: id });
    if (anterior) await removerImagem(env, evento.slug, anterior);
  } else {
    await salvarEvento(env, { ...evento, fotos: [...evento.fotos, { id, descricao: "" }] });
  }
  return json({ ok: true });
}

async function rotaDoPainel(request: Request, env: Env, url: URL): Promise<Response> {
  const chave = env.ADMIN_KEY ?? "";
  if (chave.length < TAMANHO_MINIMO_DA_CHAVE) {
    return respostaHtml(
      paginaDeAviso(
        "Painel indisponível",
        `A chave de acesso do painel não foi configurada. Defina o segredo ADMIN_KEY com pelo menos ${TAMANHO_MINIMO_DA_CHAVE} caracteres e publique o Worker novamente.`,
      ),
      503,
    );
  }

  const assinatura = await assinaturaDoPainel(chave);
  const cookieDeSessao = `painel=${assinatura}; Path=/admin; Max-Age=604800; HttpOnly; Secure; SameSite=Strict`;
  const sessao = lerCookie(request, "painel");
  const autenticado = sessao !== null && (await iguais(sessao, assinatura));
  const caminho = url.pathname;
  const aviso = AVISOS[url.searchParams.get("aviso") ?? ""];
  const erro = ERROS[url.searchParams.get("erro") ?? ""];

  // Tudo que pertence a um evento fica em /admin/e/<slug>/...
  const doEvento = caminho.match(/^\/admin\/e\/([a-z0-9-]{3,40})(\/.*)?$/);
  const slug = doEvento?.[1] ?? "";
  const resto = doEvento?.[2] ?? "";
  const base = `/admin/e/${slug}`;

  if (request.method === "GET" || request.method === "HEAD") {
    if (!autenticado) return caminho === "/admin" ? respostaHtml(paginaDeEntrada()) : redirecionar("/admin");

    if (caminho === "/admin") {
      const [eventos, pessoas] = await Promise.all([listarEventos(env), pessoasPorEvento(env)]);
      return respostaHtml(
        paginaDosEventos(
          eventos.map((evento) => ({ evento, pessoas: pessoas.get(evento.slug) ?? 0 })),
          Date.now(),
          aviso,
          erro,
        ),
      );
    }
    if (caminho === "/admin/novo") return respostaHtml(paginaDoNovoEvento());

    const evento = doEvento ? await eventoPorSlug(env, slug) : null;
    if (!evento) return redirecionar("/admin");
    if (resto === "/editar") return respostaHtml(paginaDeEdicao(evento, valoresDe(evento), aviso, erro));
    if (resto !== "") return redirecionar(base);
    return respostaHtml(
      paginaDoPainel({
        evento,
        inscricoes: await listarInscricoes(env, slug),
        pagamentoConfigurado: pagamentoConfigurado(env),
        aviso,
        erro,
      }),
    );
  }

  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "GET, HEAD, POST" } });
  if (!mesmaOrigem(request)) {
    return respostaHtml(
      paginaDeAviso("Ação recusada", "O envio foi recusado porque não partiu do painel. Abra o painel e tente novamente."),
      403,
    );
  }

  // O envio de foto chega como arquivo, não como formulário de texto, e por isso é tratado antes.
  if (doEvento && resto === "/fotos") {
    if (!autenticado) return json({ ok: false, mensagem: "A sessão do painel expirou. Entre novamente e repita o envio." }, 401);
    const evento = await eventoPorSlug(env, slug);
    if (!evento) return json({ ok: false, mensagem: "O evento não foi encontrado." }, 404);
    return rotaDoEnvioDeFoto(request, env, evento);
  }

  const corpo = await lerCorpo(request, LIMITE_DO_CORPO_NO_PAINEL);
  if (corpo === null) {
    return respostaHtml(paginaDeAviso("Ação recusada", "O conteúdo enviado é maior que o permitido."), 413);
  }
  const formulario = new URLSearchParams(corpo);

  if (caminho === "/admin/entrar") {
    // Trava contra adivinhação da chave: muitas falhas seguidas bloqueiam novas tentativas por um tempo.
    const ip = enderecoDe(request);
    const agora = Math.floor(Date.now() / 1000);
    const desde = agora - JANELA_DE_TENTATIVAS;
    const falhas = await env.DB.prepare(
      "SELECT COUNT(*) AS total, COALESCE(SUM(ip = ?1), 0) AS do_endereco FROM tentativas_de_login WHERE momento > ?2",
    )
      .bind(ip, desde)
      .first<{ total: number; do_endereco: number }>();
    if ((falhas?.do_endereco ?? 0) >= TENTATIVAS_POR_ENDERECO || (falhas?.total ?? 0) >= TENTATIVAS_NO_TOTAL) {
      return respostaHtml(
        paginaDeEntrada(
          "Foram feitas muitas tentativas com a chave incorreta. Por segurança, o acesso ficou bloqueado. Aguarde 15 minutos e tente novamente.",
        ),
        429,
        { "Retry-After": String(JANELA_DE_TENTATIVAS) },
      );
    }

    if (await iguais(formulario.get("chave") ?? "", chave)) return redirecionar("/admin", [cookieDeSessao]);

    await env.DB.batch([
      env.DB.prepare("DELETE FROM tentativas_de_login WHERE momento <= ?").bind(desde),
      env.DB.prepare("INSERT INTO tentativas_de_login (ip, momento) VALUES (?, ?)").bind(ip, agora),
    ]);
    return respostaHtml(
      paginaDeEntrada("A chave de acesso informada está incorreta. Confira a chave e tente novamente."),
      401,
    );
  }

  if (!autenticado) return redirecionar("/admin");

  if (caminho === "/admin/sair") {
    return redirecionar("/admin", ["painel=; Path=/admin; Max-Age=0; HttpOnly; Secure; SameSite=Strict"]);
  }

  if (caminho === "/admin/novo") {
    const valores = Object.fromEntries(formulario);
    const campos = lerEvento(formulario);
    if (typeof campos === "string") return respostaHtml(paginaDoNovoEvento(valores, campos), 422);
    if (!(await criarEvento(env, campos))) {
      return respostaHtml(
        paginaDoNovoEvento(valores, `Já existe um evento com o endereço ${campos.slug}. Escolha outro endereço.`),
        409,
      );
    }
    return redirecionar(`/admin/e/${campos.slug}/editar?aviso=criado`);
  }

  const evento = doEvento ? await eventoPorSlug(env, slug) : null;
  if (!evento) return redirecionar("/admin");

  if (resto === "/editar") {
    const campos = lerEvento(formulario, slug);
    if (typeof campos === "string") {
      return respostaHtml(paginaDeEdicao(evento, Object.fromEntries(formulario), undefined, campos), 422);
    }
    await salvarEvento(env, { ...evento, ...campos });
    return redirecionar(`${base}/editar?aviso=salvo`);
  }

  const foto = resto.match(/^\/fotos\/([0-9a-f]{24})\/(remover|descricao)$/);
  if (foto?.[1] && FORMATO_IMAGEM.test(foto[1])) {
    const id = foto[1];
    const naGaleria = evento.fotos.some((item) => item.id === id);
    if (evento.capa !== id && !naGaleria) return redirecionar(`${base}/editar?erro=foto`);

    if (foto[2] === "descricao") {
      const descricao = (formulario.get("descricao") ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
      await salvarEvento(env, {
        ...evento,
        fotos: evento.fotos.map((item) => (item.id === id ? { ...item, descricao } : item)),
      });
      return redirecionar(`${base}/editar?aviso=descricao#titulo-galeria`);
    }
    await salvarEvento(env, {
      ...evento,
      capa: evento.capa === id ? null : evento.capa,
      fotos: evento.fotos.filter((item) => item.id !== id),
    });
    await removerImagem(env, slug, id);
    return redirecionar(`${base}/editar?aviso=fotoRemovida#${naGaleria ? "titulo-galeria" : "titulo-capa"}`);
  }

  if (resto === "/inscricoes") {
    const nomes = validarNomes((formulario.get("nomes") ?? "").split(/\r?\n/), true);
    if (typeof nomes === "string") return redirecionar(`${base}?erro=nomes`);
    const combinado = lerCombinado(formulario.get("forma"), formulario.get("parcelas"), formulario.get("pagas"));
    if (!combinado) return redirecionar(`${base}?erro=combinado`);
    const repetido = await adicionarPorFora(env, evento, nomes, combinado);
    return redirecionar(repetido ? `${base}?erro=repetido` : `${base}?aviso=adicionados`);
  }

  if (resto === "/lista-publica") {
    const exibir = formulario.get("exibir") === "1";
    await definirListaPublica(env, slug, exibir);
    return redirecionar(`${base}?aviso=${exibir ? "listaVisivel" : "listaOculta"}#titulo-nomes`);
  }

  if (resto === "/pagamentos/atualizar") {
    const abertas = (await listarInscricoes(env, slug)).filter(emAberto).slice(0, ATUALIZACOES_POR_VEZ);
    try {
      for (const inscricao of abertas) await sincronizarInscricao(env, inscricao);
    } catch (falha) {
      console.error("Falha ao consultar as cobranças em aberto", falha);
      return redirecionar(`${base}?erro=pagamentos`);
    }
    return redirecionar(`${base}?aviso=pagamentos`);
  }

  const parcela = resto.match(/^\/inscricoes\/(\d{1,9})\/parcelas\/(\d{1,2})\/(pagar|desfazer)$/);
  if (parcela) {
    const feito = await marcarParcela(env, slug, Number(parcela[1]), Number(parcela[2]), parcela[3] === "pagar");
    return redirecionar(feito ? `${base}?aviso=parcela#titulo-inscricoes` : `${base}?erro=parcela`);
  }

  const remover = resto.match(/^\/inscricoes\/(\d{1,9})\/remover$/);
  if (remover) {
    const resultado = await removerInscricao(env, slug, Number(remover[1]));
    return redirecionar(resultado === "paga" ? `${base}?erro=pago` : `${base}?aviso=removida`);
  }

  return redirecionar(base);
}

// ---------------------------------------------------------------------------
// Roteamento
// ---------------------------------------------------------------------------

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    const caminho = url.pathname;
    const leitura = request.method === "GET" || request.method === "HEAD";

    try {
      if (caminho === "/") {
        return respostaHtml(
          paginaDeAviso("Convites", "Cada evento tem o próprio endereço. Abra o link do convite que você recebeu."),
        );
      }

      const retorno = caminho.match(/^\/retorno\/([0-9a-f-]{36})$/);
      if (retorno?.[1] && FORMATO_REFERENCIA.test(retorno[1])) return await rotaDoRetorno(request, env, retorno[1]);
      if (caminho === "/mp/notificacao") return await rotaDaNotificacao(request, env, url);

      if (caminho === "/admin" || caminho.startsWith("/admin/")) return await rotaDoPainel(request, env, url);

      const imagem = caminho.match(/^\/img\/([0-9a-f]{24})(\/p)?$/);
      if (imagem?.[1] && leitura) {
        const resposta = await servirImagem(env, imagem[1], imagem[2] !== undefined);
        if (resposta) return resposta;
      }

      // /<slug> é a página do convite e /<slug>/inscricao recebe os nomes.
      const convite = caminho.match(/^\/([a-z0-9-]{3,40})(\/inscricao)?\/?$/);
      if (convite?.[1] && FORMATO_SLUG.test(convite[1])) {
        const evento = await eventoPorSlug(env, convite[1]);
        if (evento) {
          return convite[2]
            ? await rotaDaInscricao(request, env, url.origin, evento)
            : await rotaDaPagina(request, env, url, evento);
        }
      }

      if (leitura) {
        // Arquivos públicos: estilos, scripts, fonte e robots.txt.
        const arquivo = await env.ASSETS.fetch(request);
        if (arquivo.status !== 404) return arquivo;
      }
      return naoEncontrado();
    } catch (erro) {
      console.error("Falha ao atender o pedido", caminho, erro);
      return respostaHtml(
        paginaDeAviso("Algo deu errado", "Não deu pra carregar a página agora. Espere um pouquinho e tente de novo."),
        500,
      );
    }
  },
} satisfies ExportedHandler<Env>;
