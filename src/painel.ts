import { type Evento, MAXIMO_DE_FOTOS, gratuito, paraCampo, tituloDe } from "./eventos";
import { SITE, documento, e } from "./html";
import {
  FORMAS,
  type Inscricao,
  MAXIMO_DE_PARCELAS_POR_FORA,
  emAberto,
  quantidade,
  reais,
  rotuloDoMeio,
  taxa,
} from "./inscricoes";
import { PAGAMENTO } from "./pagamento";

export function paginaDeEntrada(erro?: string): string {
  return documento({
    titulo: "Painel do anfitrião",
    estilos: ["/base.css", "/painel.css"],
    classe: "painel painel--entrada",
    corpo: `<main class="entrada">
  <p class="sobretitulo">${e(SITE)}</p>
  <h1>Painel do anfitrião</h1>
  <p>Informe a chave de acesso para gerenciar os eventos, as listas de nomes e os pagamentos.</p>
  ${erro ? `<p class="alerta alerta--erro" role="alert">${e(erro)}</p>` : ""}
  <form method="post" action="/admin/entrar" class="entrada__form">
    <label class="campo">
      <span>Chave de acesso</span>
      <input type="password" name="chave" autocomplete="current-password" required autofocus>
    </label>
    <button class="botao botao--cheio" type="submit">Entrar</button>
  </form>
</main>`,
  });
}

function formatarMomento(segundos: number): string {
  return new Date(segundos * 1000).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatarDia(segundos: number): string {
  return new Date(segundos * 1000).toLocaleDateString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
  });
}

function topo(sobretitulo: string, titulo: string, voltar?: { href: string; texto: string }): string {
  return `<header class="painel__topo">
  <div>
    <p class="sobretitulo">${e(sobretitulo)}</p>
    <h1>${e(titulo)}</h1>
  </div>
  <div class="painel__navegacao">
    ${voltar ? `<a class="botao botao--pequeno botao--contorno" href="${e(voltar.href)}">${e(voltar.texto)}</a>` : ""}
    <form method="post" action="/admin/sair"><button class="botao botao--pequeno botao--contorno" type="submit">Sair</button></form>
  </div>
</header>`;
}

function alertas(aviso?: string, erro?: string): string {
  return `${aviso ? `<p class="alerta" role="status">${e(aviso)}</p>` : ""}
  ${erro ? `<p class="alerta alerta--erro" role="alert">${e(erro)}</p>` : ""}`;
}

// ---------------------------------------------------------------------------
// Lista de eventos
// ---------------------------------------------------------------------------

export interface ResumoDoEvento {
  evento: Evento;
  /** Pessoas confirmadas na lista. */
  pessoas: number;
}

export function paginaDosEventos(eventos: ResumoDoEvento[], agora: number, aviso?: string, erro?: string): string {
  const cartoes = eventos.map(({ evento, pessoas }) => {
    const encerrado = agora > Date.parse(evento.encerramento);
    return `<li class="convidado">
      <div class="convidado__topo">
        <h3>${e(tituloDe(evento))}</h3>
        <span class="selo${encerrado ? "" : " selo--vou"}">${encerrado ? "Lista fechada" : "Lista aberta"}</span>
      </div>
      <p class="convidado__linha">${e(evento.periodo)}, ${e(evento.local)}.</p>
      <p class="convidado__linha">${e(quantidade(pessoas))} na lista. ${gratuito(evento) ? "Evento gratuito." : `${e(reais(evento.centavosPorPessoa))} por pessoa.`}</p>
      <div class="convidado__acoes">
        <a class="botao botao--pequeno" href="/admin/e/${e(evento.slug)}">Abrir painel</a>
        <a class="botao botao--pequeno botao--contorno" href="/admin/e/${e(evento.slug)}/editar">Editar</a>
        <a class="botao botao--pequeno botao--contorno" href="/${e(evento.slug)}">Ver convite</a>
      </div>
    </li>`;
  });

  return documento({
    titulo: "Eventos",
    estilos: ["/base.css", "/painel.css"],
    classe: "painel",
    corpo: `${topo(SITE, "Eventos")}

<main class="painel__corpo">
  ${alertas(aviso, erro)}
  <section aria-labelledby="titulo-eventos">
    <h2 id="titulo-eventos">Seus eventos</h2>
    ${
      cartoes.length === 0
        ? `<p>Nenhum evento foi criado ainda. Crie o primeiro para gerar a página do convite.</p>`
        : `<ul class="convidados">\n    ${cartoes.join("\n    ")}\n    </ul>`
    }
    <div class="painel__acao">
      <a class="botao" href="/admin/novo">Criar evento</a>
    </div>
  </section>
</main>`,
  });
}

// ---------------------------------------------------------------------------
// Formulário de evento
// ---------------------------------------------------------------------------

/** Valores do formulário: os do evento salvo ou os que acabaram de ser enviados com erro. */
export type ValoresDoEvento = Record<string, string>;

export function valoresDe(evento: Evento): ValoresDoEvento {
  return {
    slug: evento.slug,
    nome: evento.nome,
    sobretitulo: evento.sobretitulo,
    chamada: evento.chamada,
    resumo: evento.resumo,
    periodo: evento.periodo,
    local: evento.local,
    inicio: paraCampo(evento.inicio),
    tituloDaContagem: evento.tituloDaContagem,
    tituloNoFim: evento.tituloNoFim,
    encerramento: paraCampo(evento.encerramento),
    prazo: paraCampo(evento.prazo),
    valor: evento.centavosPorPessoa === 0 ? "" : (evento.centavosPorPessoa / 100).toFixed(2).replace(".", ","),
    dias: String(evento.dias),
    parcelas: String(evento.maximoDeParcelas),
    sobre: evento.sobre,
    destaques: evento.destaques.join("\n"),
    agenda: evento.agenda.map((item) => `${item.dia} | ${item.texto}`).join("\n"),
  };
}

function campo(
  valores: ValoresDoEvento,
  nome: string,
  rotulo: string,
  { tipo = "text", dica = "", atributos = "" }: { tipo?: string; dica?: string; atributos?: string } = {},
): string {
  return `<label class="campo">
        <span>${e(rotulo)}</span>
        <input type="${tipo}" name="${nome}" value="${e(valores[nome] ?? "")}" ${atributos}>
        ${dica ? `<small class="campo__dica">${e(dica)}</small>` : ""}
      </label>`;
}

function area(valores: ValoresDoEvento, nome: string, rotulo: string, linhas: number, dica: string, exemplo: string): string {
  return `<label class="campo">
        <span>${e(rotulo)}</span>
        <textarea name="${nome}" rows="${linhas}" placeholder="${e(exemplo)}">${e(valores[nome] ?? "")}</textarea>
        <small class="campo__dica">${e(dica)}</small>
      </label>`;
}

function camposDoEvento(valores: ValoresDoEvento, novo: boolean): string {
  return `<fieldset class="grupo">
      <legend>Identificação</legend>
      ${
        novo
          ? campo(valores, "slug", "Endereço do evento", {
              dica: "É o trecho final do link do convite. Use letras minúsculas sem acento, números e hífen. Não pode ser alterado depois.",
              atributos: 'required minlength="3" maxlength="40" pattern="[a-z0-9]+(-[a-z0-9]+)*" autocapitalize="none" spellcheck="false" placeholder="festa-da-ana"',
            })
          : ""
      }
      ${campo(valores, "nome", "Nome do evento", { atributos: 'required maxlength="40" placeholder="Festa da Ana"' })}
      ${campo(valores, "sobretitulo", "Linha acima do nome", { dica: "Opcional. Aparece em letras pequenas acima do nome.", atributos: 'maxlength="40" placeholder="Aniversário de 30 anos"' })}
      ${campo(valores, "chamada", "Chamada", { dica: "Opcional. Frase curta abaixo do nome.", atributos: 'maxlength="24" placeholder="Bora?"' })}
      ${campo(valores, "resumo", "Texto da prévia do link", { dica: "Opcional. Aparece quando o link é colado em aplicativos de mensagem.", atributos: 'maxlength="160"' })}
    </fieldset>

    <fieldset class="grupo">
      <legend>Quando e onde</legend>
      ${campo(valores, "periodo", "Quando, por extenso", { atributos: 'required maxlength="60" placeholder="Sábado, 16 de janeiro, 20h"' })}
      ${campo(valores, "local", "Onde", { atributos: 'required maxlength="60" placeholder="Belo Horizonte, MG"' })}
      ${campo(valores, "inicio", "Início do evento", { tipo: "datetime-local", dica: "Horário de Brasília. É o alvo da contagem regressiva.", atributos: "required" })}
      ${campo(valores, "tituloDaContagem", "Título da contagem regressiva", { atributos: 'maxlength="40" placeholder="Falta pouco"' })}
      ${campo(valores, "tituloNoFim", "Texto quando a contagem termina", { atributos: 'maxlength="40" placeholder="Chegou a hora!"' })}
    </fieldset>

    <fieldset class="grupo">
      <legend>Lista e valor</legend>
      ${campo(valores, "encerramento", "Fechamento da lista", { tipo: "datetime-local", dica: "Depois deste momento não é mais possível entrar na lista.", atributos: "required" })}
      ${campo(valores, "prazo", "Prazo de aviso", { tipo: "datetime-local", dica: "Opcional. Nas últimas 24 horas antes deste momento, o convite mostra um aviso de prazo. A lista continua aberta depois dele." })}
      ${campo(valores, "valor", "Valor por pessoa, em reais", { dica: "Deixe em branco para evento gratuito. É o valor que você recebe: a taxa do Mercado Pago é somada ao que o convidado paga.", atributos: 'inputmode="decimal" maxlength="10" placeholder="390,00"' })}
      ${campo(valores, "parcelas", "Máximo de parcelas no cartão", { tipo: "number", atributos: `required min="1" max="${PAGAMENTO.taxasDoCartao.length}" step="1"` })}
      ${campo(valores, "dias", "Duração em dias", { tipo: "number", dica: "Com 2 dias ou mais, o convite mostra também o valor por dia.", atributos: 'required min="1" max="60" step="1"' })}
    </fieldset>

    <fieldset class="grupo">
      <legend>Conteúdo</legend>
      ${area(valores, "sobre", "Sobre o evento", 5, "Opcional. Cada linha vira um parágrafo.", "Conte o que os convidados precisam saber.")}
      ${area(valores, "destaques", "Destaques", 5, "Opcional. Um destaque por linha, com até 12 linhas.", "Piscina\nChurrasqueira")}
      ${area(valores, "agenda", "Programação", 4, "Opcional. Uma linha por item, com o dia, uma barra vertical e o texto.", "Sáb, 16/01 | Chegada a partir das 20h")}
    </fieldset>`;
}

const VALORES_INICIAIS: ValoresDoEvento = { parcelas: String(PAGAMENTO.taxasDoCartao.length), dias: "1" };

export function paginaDoNovoEvento(valores: ValoresDoEvento = VALORES_INICIAIS, erro?: string): string {
  return documento({
    titulo: "Criar evento",
    estilos: ["/base.css", "/painel.css"],
    classe: "painel",
    corpo: `${topo(SITE, "Criar evento", { href: "/admin", texto: "Voltar" })}

<main class="painel__corpo">
  ${alertas(undefined, erro)}
  <section aria-labelledby="titulo-dados">
    <h2 id="titulo-dados">Dados do evento</h2>
    <p>Preencha os dados do convite. As fotos são enviadas depois de criar o evento.</p>
    <form method="post" action="/admin/novo" class="adicionar">
      ${camposDoEvento(valores, true)}
      <button class="botao" type="submit">Criar evento</button>
    </form>
  </section>
</main>`,
  });
}

export function paginaDeEdicao(evento: Evento, valores: ValoresDoEvento, aviso?: string, erro?: string): string {
  const base = `/admin/e/${evento.slug}`;
  const cheio = evento.fotos.length >= MAXIMO_DE_FOTOS;
  return documento({
    titulo: `Editar ${tituloDe(evento)}`,
    estilos: ["/base.css", "/painel.css"],
    script: "/painel.js",
    classe: "painel",
    corpo: `${topo(tituloDe(evento), "Editar evento", { href: base, texto: "Voltar ao painel" })}

<main class="painel__corpo">
  ${alertas(aviso, erro)}
  <section aria-labelledby="titulo-dados">
    <h2 id="titulo-dados">Dados do evento</h2>
    <p>O endereço do convite é <a href="/${e(evento.slug)}">/${e(evento.slug)}</a> e não pode ser alterado.</p>
    <form method="post" action="${e(base)}/editar" class="adicionar">
      ${camposDoEvento(valores, false)}
      <button class="botao" type="submit">Salvar alterações</button>
    </form>
  </section>

  <section aria-labelledby="titulo-capa">
    <h2 id="titulo-capa">Foto de capa</h2>
    <p>${evento.capa ? "A capa atual aparece abaixo. Enviar outra foto substitui a atual." : "O evento ainda não tem foto de capa. Sem ela, a capa do convite fica com fundo escuro."}</p>
    ${evento.capa ? `<img class="foto-atual" src="/img/${e(evento.capa)}/p" alt="Foto de capa atual do evento.">` : ""}
    <form method="post" action="${e(base)}/fotos" class="adicionar" data-envio-de-fotos data-papel="capa">
      <label class="campo">
        <span>Arquivo da capa</span>
        <input type="file" name="arquivo" accept="image/*" required>
        <small class="campo__dica">A foto é reduzida neste navegador antes do envio. Prefira foto na horizontal.</small>
      </label>
      <button class="botao botao--pequeno" type="submit">Enviar capa</button>
      <p class="painel__nota" role="status" aria-live="polite" data-envio-situacao hidden></p>
    </form>
    ${
      evento.capa
        ? `<form method="post" action="${e(base)}/fotos/${e(evento.capa)}/remover" class="painel__acao" data-confirmar="A foto de capa será removida. Esta ação não pode ser desfeita. Deseja continuar?">
      <button class="botao botao--pequeno botao--perigo" type="submit">Remover capa</button>
    </form>`
        : ""
    }
  </section>

  <section aria-labelledby="titulo-galeria">
    <h2 id="titulo-galeria">Fotos da galeria</h2>
    <p>O evento tem ${evento.fotos.length} de ${MAXIMO_DE_FOTOS} fotos. Com 5 fotos ou mais, as duas primeiras ganham destaque na página.</p>
    ${
      evento.fotos.length === 0
        ? ""
        : `<ul class="fotos">
      ${evento.fotos
        .map(
          (foto, indice) => `<li class="fotos__item">
        <img src="/img/${e(foto.id)}/p" alt="${e(foto.descricao || `Foto ${indice + 1} do evento.`)}" loading="lazy">
        <form method="post" action="${e(base)}/fotos/${e(foto.id)}/descricao" class="fotos__descricao">
          <label class="campo">
            <span>Descrição da foto ${indice + 1}</span>
            <input type="text" name="descricao" value="${e(foto.descricao)}" maxlength="120" placeholder="Piscina em dia de sol.">
          </label>
          <button class="botao botao--pequeno botao--contorno" type="submit">Salvar descrição</button>
        </form>
        <form method="post" action="${e(base)}/fotos/${e(foto.id)}/remover" data-confirmar="A foto ${indice + 1} será removida. Esta ação não pode ser desfeita. Deseja continuar?">
          <button class="botao botao--pequeno botao--perigo" type="submit">Remover foto</button>
        </form>
      </li>`,
        )
        .join("\n      ")}
    </ul>`
    }
    ${
      cheio
        ? `<p class="painel__dica">O limite de ${MAXIMO_DE_FOTOS} fotos foi atingido. Remova uma foto para enviar outra.</p>`
        : `<form method="post" action="${e(base)}/fotos" class="adicionar" data-envio-de-fotos data-papel="galeria">
      <label class="campo">
        <span>Arquivos das fotos</span>
        <input type="file" name="arquivo" accept="image/*" multiple required>
        <small class="campo__dica">É possível escolher várias fotos de uma vez. Cada uma é reduzida neste navegador antes do envio.</small>
      </label>
      <button class="botao botao--pequeno" type="submit">Enviar fotos</button>
      <p class="painel__nota" role="status" aria-live="polite" data-envio-situacao hidden></p>
    </form>`
    }
  </section>
</main>`,
  });
}

// ---------------------------------------------------------------------------
// Painel de um evento
// ---------------------------------------------------------------------------

/** Quanto o anfitrião já recebeu de uma inscrição por fora. */
function recebido(inscricao: Inscricao): number {
  return Math.round((inscricao.valor_centavos * inscricao.pagas.length) / inscricao.parcelas);
}

/** As parcelas de uma inscrição por fora, cada uma com o botão para registrar o recebimento. */
function parcelasPorFora(inscricao: Inscricao): string {
  if (inscricao.forma === null || inscricao.forma === "isento") return "";
  const pagas = new Map(inscricao.pagas.map((p) => [p.numero, p.pago_em]));
  const linhas = Array.from({ length: inscricao.parcelas }, (_, indice) => {
    const numero = indice + 1;
    const pagoEm = pagas.get(numero);
    const rotulo = inscricao.parcelas === 1 ? "Pagamento único" : `${numero}ª parcela`;
    const base = `/admin/e/${e(inscricao.evento)}/inscricoes/${inscricao.id}/parcelas/${numero}`;
    return pagoEm === undefined
      ? `<li><span>${rotulo}, em aberto</span>
          <form method="post" action="${base}/pagar"><button type="submit" class="botao botao--pequeno">Marcar como paga</button></form></li>`
      : `<li class="parcelas__paga"><span>${rotulo}, recebida em ${e(formatarDia(pagoEm))}</span>
          <form method="post" action="${base}/desfazer"><button type="submit" class="botao botao--pequeno botao--contorno">Desfazer</button></form></li>`;
  });
  return `<ul class="parcelas">
        ${linhas.join("\n        ")}
      </ul>`;
}

type Estado = "pago" | "aberto" | "perdido";

function estadoDe(inscricao: Inscricao): Estado {
  if (inscricao.situacao === "pago") return "pago";
  return emAberto(inscricao) ? "aberto" : "perdido";
}

const SELOS: Record<Inscricao["situacao"], string> = {
  pago: "Pago",
  criado: "Sem pagamento",
  falhou: "Pagamento recusado",
  cancelado: "Cancelado",
  estornado: "Estornado",
};

/** Inscrição paga pelo Mercado Pago, que só sai da lista depois do estorno. */
function pelaCobranca(inscricao: Inscricao): boolean {
  return inscricao.meio === "pix" || inscricao.meio === "cartao";
}

function cartao(inscricao: Inscricao): string {
  const estado = estadoDe(inscricao);
  const porFora = inscricao.meio === "manual";
  const semCobranca = inscricao.meio === "gratis";
  const isento = inscricao.forma === "isento";
  const quitado = inscricao.pagas.length >= inscricao.parcelas;
  let selo = estado === "aberto" ? "Aguardando pagamento" : SELOS[inscricao.situacao];
  if (semCobranca) selo = "Presença confirmada";
  if (porFora) {
    if (isento) selo = "Sem cobrança";
    else if (quitado) selo = "Por fora, quitado";
    else if (inscricao.parcelas === 1) selo = "Por fora, em aberto";
    else selo = `Por fora, ${inscricao.pagas.length} de ${inscricao.parcelas} pagas`;
  }
  const emDia = porFora ? isento || quitado : estado === "pago";
  const classeDoSelo = emDia ? " selo--vou" : estado === "perdido" ? " selo--nao_vou" : "";

  let detalhe = `${reais(inscricao.valor_centavos)} por ${rotuloDoMeio(inscricao)}, aberta em ${formatarMomento(inscricao.criado_em)}.`;
  if (semCobranca) detalhe = `Presença confirmada pela página do convite em ${formatarMomento(inscricao.criado_em)}.`;
  if (porFora) {
    const forma = FORMAS[inscricao.forma ?? "isento"];
    const combinado = isento
      ? "Sem cobrança."
      : inscricao.parcelas === 1
        ? `${forma}, ${reais(inscricao.valor_centavos)} de uma vez.`
        : `${forma} em ${inscricao.parcelas}x de ${reais(Math.round(inscricao.valor_centavos / inscricao.parcelas))}, total de ${reais(inscricao.valor_centavos)}.`;
    detalhe = `${combinado} Lançada pelo anfitrião em ${formatarMomento(inscricao.criado_em)}.`;
  }
  // A inscrição paga pelo Mercado Pago só sai da lista depois do estorno, feito lá.
  const podeRemover = !pelaCobranca(inscricao) || estado !== "pago";
  const nomes = inscricao.nomes.join(", ");

  return `<li class="convidado" data-estado="${estado === "pago" ? "vou" : estado}">
      <div class="convidado__topo">
        <h3>${e(quantidade(inscricao.nomes.length))}</h3>
        <span class="selo${classeDoSelo}">${e(selo)}</span>
      </div>
      <ul class="convidado__nomes">
        ${inscricao.nomes.map((nome) => `<li>${e(nome)}</li>`).join("\n        ")}
      </ul>
      <p class="convidado__linha">${e(detalhe)}</p>
      ${inscricao.email ? `<p class="convidado__linha">E-mail informado: ${e(inscricao.email)}</p>` : ""}
      ${porFora ? parcelasPorFora(inscricao) : ""}
      ${
        podeRemover
          ? `<div class="convidado__acoes">
        <form method="post" action="/admin/e/${e(inscricao.evento)}/inscricoes/${inscricao.id}/remover" data-confirmar="A inscrição de ${e(nomes)} será removida. Esta ação não pode ser desfeita. Deseja continuar?">
          <button type="submit" class="botao botao--pequeno botao--perigo">Remover</button>
        </form>
      </div>`
          : `<p class="convidado__linha">Para tirar estes nomes da lista, faça o estorno do pagamento no Mercado Pago.</p>`
      }
    </li>`;
}

interface DadosDoPainel {
  evento: Evento;
  inscricoes: Inscricao[];
  pagamentoConfigurado: boolean;
  aviso?: string;
  erro?: string;
}

export function paginaDoPainel({ evento, inscricoes, pagamentoConfigurado, aviso, erro }: DadosDoPainel): string {
  const base = `/admin/e/${evento.slug}`;
  const semCobranca = gratuito(evento);
  const pagas = inscricoes.filter((i) => estadoDe(i) === "pago");
  const abertas = inscricoes.filter((i) => estadoDe(i) === "aberto");
  const perdidas = inscricoes.filter((i) => estadoDe(i) === "perdido");

  // A lista segue a ordem de entrada: quem confirmou primeiro aparece primeiro.
  const naLista = [...pagas].sort((a, b) => a.atualizado_em - b.atualizado_em || a.id - b.id);
  const nomes = naLista.flatMap((i) => i.nomes);
  const pessoasDe = (lista: Inscricao[]) => lista.reduce((soma, i) => soma + i.nomes.length, 0);
  const peloMercadoPago = pessoasDe(pagas.filter(pelaCobranca));
  const pelaPagina = pessoasDe(pagas.filter((i) => i.meio === "gratis"));
  // O valor líquido é o que foi cobrado em cada inscrição menos a taxa embutida nela,
  // então continua certo mesmo que o valor do evento mude depois.
  const liquido = pagas
    .filter(pelaCobranca)
    .reduce((soma, i) => soma + Math.round(i.valor_centavos * (1 - taxa({ meio: i.meio === "pix" ? "pix" : "cartao", parcelas: i.parcelas }))), 0);

  const porFora = pagas.filter((i) => i.meio === "manual" && i.forma !== "isento");
  const combinadoPorFora = porFora.reduce((soma, i) => soma + i.valor_centavos, 0);
  const recebidoPorFora = porFora.reduce((soma, i) => soma + recebido(i), 0);
  const parcelasEmAberto = porFora.reduce((soma, i) => soma + Math.max(0, i.parcelas - i.pagas.length), 0);

  const resumo = semCobranca
    ? `<ul class="resumo">
      <li><span class="resumo__valor">${nomes.length}</span><span class="resumo__rotulo">${nomes.length === 1 ? "pessoa na lista" : "pessoas na lista"}</span></li>
      <li><span class="resumo__valor">${pelaPagina}</span><span class="resumo__rotulo">confirmadas pela página</span></li>
      <li><span class="resumo__valor">${nomes.length - pelaPagina}</span><span class="resumo__rotulo">lançadas pelo painel</span></li>
    </ul>`
    : `<ul class="resumo">
      <li><span class="resumo__valor">${nomes.length}</span><span class="resumo__rotulo">${nomes.length === 1 ? "pessoa na lista" : "pessoas na lista"}</span></li>
      <li><span class="resumo__valor">${peloMercadoPago}</span><span class="resumo__rotulo">pagas pelo Mercado Pago</span></li>
      <li><span class="resumo__valor">${nomes.length - peloMercadoPago}</span><span class="resumo__rotulo">lançadas por fora</span></li>
      <li><span class="resumo__valor">${abertas.length}</span><span class="resumo__rotulo">${abertas.length === 1 ? "cobrança aguardando pagamento" : "cobranças aguardando pagamento"}</span></li>
    </ul>
    <ul class="noites">
      <li><span>Valor líquido esperado do Mercado Pago, depois das taxas</span><strong>${e(reais(liquido))}</strong></li>
      <li><span>Recebido por fora</span><strong>${e(reais(recebidoPorFora))} de ${e(reais(combinadoPorFora))}</strong></li>
      <li><span>Parcelas por fora em aberto</span><strong>${parcelasEmAberto}</strong></li>
    </ul>
    <form method="post" action="${e(base)}/pagamentos/atualizar" class="painel__acao">
      <button class="botao botao--pequeno botao--contorno" type="submit">Atualizar pagamentos</button>
      <p class="painel__dica">Os pagamentos são confirmados automaticamente. Use este botão se algum pagamento feito não aparecer na lista.</p>
    </form>`;

  const adicionar = semCobranca
    ? `<section aria-labelledby="titulo-adicionar">
    <h2 id="titulo-adicionar">Adicionar nomes</h2>
    <p>Use este formulário para incluir nomes diretamente na lista. Escreva um nome completo por linha, com no máximo 10 nomes por vez.</p>
    <form method="post" action="${e(base)}/inscricoes" class="adicionar">
      <label class="campo">
        <span>Nomes completos</span>
        <textarea name="nomes" rows="4" required placeholder="Ana Souza Lima&#10;Bruno Costa"></textarea>
      </label>
      <input type="hidden" name="forma" value="isento">
      <button class="botao" type="submit">Adicionar à lista</button>
    </form>
  </section>`
    : `<section aria-labelledby="titulo-adicionar">
    <h2 id="titulo-adicionar">Adicionar por fora</h2>
    <p>Use este formulário para quem paga por fora do site e para o próprio anfitrião. Escreva um nome completo por linha, com no máximo 10 nomes por vez. Os nomes entram na lista na hora, e cada parcela recebida depois é registrada na inscrição, logo abaixo.</p>
    <form method="post" action="${e(base)}/inscricoes" class="adicionar">
      <label class="campo">
        <span>Nomes completos</span>
        <textarea name="nomes" rows="4" required placeholder="Ana Souza Lima&#10;Bruno Costa"></textarea>
      </label>
      <div class="adicionar__linha">
        <label class="campo">
          <span>Forma de pagamento</span>
          <select name="forma" required>
            ${Object.entries(FORMAS)
              .map(([valor, rotulo]) => `<option value="${e(valor)}">${e(rotulo)}</option>`)
              .join("")}
          </select>
        </label>
        <label class="campo">
          <span>Parcelas</span>
          <input type="number" name="parcelas" min="1" max="${MAXIMO_DE_PARCELAS_POR_FORA}" step="1" value="1" inputmode="numeric" required>
        </label>
        <label class="campo">
          <span>Parcelas já pagas</span>
          <input type="number" name="pagas" min="0" max="${MAXIMO_DE_PARCELAS_POR_FORA}" step="1" value="0" inputmode="numeric" required>
        </label>
      </div>
      <p class="painel__dica">O valor combinado é de ${e(reais(evento.centavosPorPessoa))} por pessoa, sem taxa, dividido igualmente entre as parcelas. Em "Sem cobrança", as parcelas são ignoradas.</p>
      <button class="botao" type="submit">Adicionar à lista</button>
    </form>
  </section>`;

  return documento({
    titulo: `Painel de ${tituloDe(evento)}`,
    estilos: ["/base.css", "/painel.css"],
    script: "/painel.js",
    classe: "painel",
    corpo: `${topo(tituloDe(evento), "Painel do evento", { href: "/admin", texto: "Todos os eventos" })}

<main class="painel__corpo">
  ${alertas(aviso, erro)}
  ${
    semCobranca || pagamentoConfigurado
      ? ""
      : `<p class="alerta alerta--erro">A lista está fechada para novas inscrições porque o segredo MP_ACCESS_TOKEN não foi configurado. Sem ele, não é possível cobrar pelo Mercado Pago.</p>`
  }

  <section aria-labelledby="titulo-resumo">
    <h2 id="titulo-resumo">Resumo</h2>
    ${resumo}
    <div class="painel__acao">
      <a class="botao botao--pequeno botao--contorno" href="${e(base)}/editar">Editar evento e fotos</a>
      <a class="botao botao--pequeno botao--contorno" href="/${e(evento.slug)}">Ver convite</a>
    </div>
  </section>

  <section aria-labelledby="titulo-nomes">
    <h2 id="titulo-nomes">Lista de nomes</h2>
    ${
      nomes.length === 0
        ? `<p>Ninguém entrou na lista ainda. Os nomes aparecem aqui assim que ${semCobranca ? "a presença é confirmada" : "o pagamento é confirmado"}.</p>`
        : `<ol class="lista-de-nomes">
      ${nomes.map((nome) => `<li>${e(nome)}</li>`).join("\n      ")}
    </ol>
    <div class="painel__acao">
      <button type="button" class="botao botao--pequeno" data-copiar="${e(nomes.join("\n"))}">Copiar lista</button>
    </div>`
    }
    <p class="painel__nota" role="status" aria-live="polite" data-aviso-copia hidden></p>
    <form method="post" action="${e(base)}/lista-publica" class="painel__acao">
      <input type="hidden" name="exibir" value="${evento.listaPublica ? "0" : "1"}">
      <button class="botao botao--pequeno botao--contorno" type="submit">${evento.listaPublica ? "Ocultar lista do convite" : "Exibir lista no convite"}</button>
      <p class="painel__dica">${
        evento.listaPublica
          ? "A lista de quem vai está visível na página do convite, com o primeiro nome e a inicial do sobrenome de cada pessoa."
          : "A lista de quem vai está oculta na página do convite. Os convidados não veem quem já confirmou, e os nomes continuam aparecendo neste painel."
      }</p>
    </form>
  </section>

  ${adicionar}

  <section aria-labelledby="titulo-inscricoes">
    <h2 id="titulo-inscricoes">Inscrições</h2>
    ${
      pagas.length + abertas.length === 0
        ? `<p>Nenhuma inscrição confirmada ou aguardando pagamento no momento.</p>`
        : `<ul class="convidados">\n    ${[...abertas, ...pagas].map(cartao).join("\n    ")}\n    </ul>`
    }
    ${
      perdidas.length === 0
        ? ""
        : `<details class="perdidas">
      <summary>Inscrições sem pagamento, canceladas ou estornadas (${perdidas.length})</summary>
      <p class="painel__dica">Estes nomes não estão na lista. As inscrições podem ser removidas sem prejuízo.</p>
      <ul class="convidados">\n      ${perdidas.map(cartao).join("\n      ")}\n      </ul>
    </details>`
    }
  </section>
</main>`,
  });
}
