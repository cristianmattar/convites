import { type Evento, gratuito, tituloDe } from "./eventos";
import { documento, e } from "./html";
import { icone } from "./icones";
import {
  type Inscricao,
  type Opcao,
  emAberto,
  quantidade,
  reais,
  rotuloDoMeio,
  taxa,
  valorCobrado,
} from "./inscricoes";
import { MAXIMO_DE_PESSOAS, PAGAMENTO } from "./pagamento";

interface DadosDoConvite {
  evento: Evento;
  /** Nomes de quem já está confirmado, ou null quando a lista está oculta pelo painel. */
  nomes: string[] | null;
  /** A última inscrição aberta neste navegador para este evento, se houver. */
  inscricao: Inscricao | null;
  /** Verdadeiro quando a pessoa acabou de voltar do checkout ou de confirmar a presença. */
  acabouDeEntrar: boolean;
  pagamentoConfigurado: boolean;
  agora: number;
  /** Endereço do site, usado na prévia do link. */
  origem: string;
}

function contagem(evento: Evento, agora: number): string {
  const restante = Math.max(0, Date.parse(evento.inicio) - agora);
  const segundos = Math.floor(restante / 1000);
  const partes = [
    { chave: "dias", valor: Math.floor(segundos / 86400), rotulo: "dias" },
    { chave: "horas", valor: Math.floor((segundos % 86400) / 3600), rotulo: "horas" },
    { chave: "minutos", valor: Math.floor((segundos % 3600) / 60), rotulo: "min" },
    { chave: "segundos", valor: segundos % 60, rotulo: "seg" },
  ];
  return `<section class="contagem" aria-label="Contagem regressiva para o evento" data-inicio="${e(evento.inicio)}" data-fim="${e(evento.tituloNoFim)}">
  <p class="contagem__titulo" data-contagem-titulo>${e(evento.tituloDaContagem)}</p>
  <div class="contagem__grade" data-contagem-grade>
    ${partes
      .map(
        (p) => `<div class="contagem__item"><span class="contagem__valor" data-unidade="${p.chave}">${String(p.valor).padStart(2, "0")}</span><span class="contagem__rotulo">${p.rotulo}</span></div>`,
      )
      .join("\n    ")}
  </div>
</section>`;
}

/** "Ana Souza Lima" vira "Ana L.": a página é aberta, então o sobrenome não aparece inteiro. */
function nomeCurto(nome: string): string {
  const partes = nome.split(" ");
  const ultimo = partes.at(-1) ?? "";
  return partes.length < 2 ? nome : `${partes[0]} ${ultimo.charAt(0).toLocaleUpperCase("pt-BR")}.`;
}

function juntar(nomes: string[]): string {
  if (nomes.length < 2) return nomes.join("");
  return `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}`;
}

function listaDeNomes(nomes: string[]): string {
  if (nomes.length === 0) return `<p class="confirmados__resumo">Ninguém na lista ainda.</p>`;
  return `<p class="confirmados__resumo">${e(quantidade(nomes.length))} na lista</p>
<ul class="confirmados__lista">
  ${nomes.map((nome) => `<li>${icone("check")}${e(nomeCurto(nome))}</li>`).join("\n  ")}
</ul>`;
}

/** Aviso sobre a última inscrição aberta neste navegador. */
function situacaoDaInscricao(inscricao: Inscricao | null, comemorar: boolean): string {
  if (!inscricao) return "";
  const quem = juntar(inscricao.nomes);

  if (inscricao.situacao === "pago") {
    const texto = inscricao.meio === "gratis" ? "Presença confirmada" : "Pagamento confirmado, presença garantida";
    return `<p class="rsvp__situacao" data-estado="vou"${comemorar ? " data-comemorar" : ""}>${icone("check")}<span>${texto}: ${e(quem)}.</span></p>`;
  }
  if (emAberto(inscricao) && /^https?:\/\//.test(inscricao.checkout_url ?? "")) {
    return `<div class="pendente">
      <p>Falta pagar ${e(reais(inscricao.valor_centavos))} (${e(rotuloDoMeio(inscricao))}) pra confirmar a presença de ${e(quem)}. Se você já pagou, recarregue a página daqui a pouco.</p>
      <a class="botao botao--pequeno" href="${e(inscricao.checkout_url)}">Continuar pagamento</a>
    </div>`;
  }
  if (inscricao.situacao === "estornado") {
    return `<p class="rsvp__mensagem rsvp__mensagem--erro">O pagamento de ${e(quem)} foi devolvido, então a presença não está mais confirmada.</p>`;
  }
  if (inscricao.situacao === "falhou" || inscricao.situacao === "cancelado") {
    return `<p class="rsvp__mensagem rsvp__mensagem--erro">O pagamento de ${e(quem)} não foi concluído, então a presença ainda não está confirmada. Dá pra tentar de novo aqui embaixo.</p>`;
  }
  return "";
}

/** Uma linha da escolha de parcelas, com o valor de cada parcela e o total. */
function linhaDeParcela(evento: Evento, parcelas: number): string {
  const opcao: Opcao = { meio: "cartao", parcelas };
  const total = valorCobrado(evento.centavosPorPessoa, 1, opcao);
  return `<label class="opcao">
            <input type="radio" name="parcelas" value="${parcelas}" data-taxa="${taxa(opcao)}"${parcelas === 1 ? " checked" : ""}>
            <span class="opcao__nome">${parcelas}x de <span data-parcela>${e(reais(Math.round(total / parcelas)))}</span></span>
            <span class="opcao__total"${parcelas === 1 ? ">à vista" : ` data-total>${e(reais(total))}`}</span>
          </label>`;
}

/** "23h 41min 08s". A mesma regra está em public/convite.js, que faz o tempo correr. */
function tempoRestante(restante: number): string {
  const segundos = Math.floor(restante / 1000);
  const dois = (n: number) => String(n).padStart(2, "0");
  const horas = Math.floor(segundos / 3600);
  return `${horas > 0 ? `${horas}h ` : ""}${dois(Math.floor((segundos % 3600) / 60))}min ${dois(segundos % 60)}s`;
}

const UM_DIA = 24 * 60 * 60 * 1000;

/** Contagem discreta do prazo, acima do formulário. Aparece nas últimas 24 horas e some quando o prazo passa. */
function avisoDePrazo(prazo: string, agora: number): string {
  const restante = Date.parse(prazo) - agora;
  if (restante <= 0) return "";
  return `<p class="prazo" data-prazo-contagem="${e(prazo)}"${restante > UM_DIA ? " hidden" : ""}>
      ${icone("relogio")}
      <span class="prazo__texto"><span>Lista encerrando em</span><strong data-prazo-tempo>${e(tempoRestante(restante))}</strong></span>
    </p>`;
}

/** "Últimas 6 horas pra garantir a vaga". A mesma regra está em public/convite.js, que mantém o selo atualizado. */
function ultimasHoras(restante: number): string {
  if (restante >= 3_600_000) {
    const horas = Math.min(24, Math.ceil(restante / 3_600_000));
    return horas === 1 ? "Última hora pra garantir a vaga" : `Últimas ${horas} horas pra garantir a vaga`;
  }
  const minutos = Math.max(1, Math.ceil(restante / 60_000));
  return minutos === 1 ? "Último minuto pra garantir a vaga" : `Últimos ${minutos} minutos pra garantir a vaga`;
}

/** Selo de prazo no topo da capa, para aparecer logo de cara. Só é exibido nas últimas 24 horas e leva para o formulário. */
function seloDePrazo(prazo: string, agora: number): string {
  const restante = Date.parse(prazo) - agora;
  if (restante <= 0) return "";
  return `<a class="capa__prazo" href="#lista" data-prazo-selo="${e(prazo)}"${restante > UM_DIA ? " hidden" : ""}>${icone("relogio")}<span data-prazo-titulo>${e(ultimasHoras(restante))}</span></a>`;
}

/** Valor por dia no Pix, por pessoa: arredonda para cima na dezena ("Menos de R$ 100") ou mostra o valor exato. */
function valorPorDia(evento: Evento): string {
  const porDia = valorCobrado(evento.centavosPorPessoa, 1, { meio: "pix", parcelas: 1 }) / evento.dias;
  const teto = Math.ceil(porDia / 1000) * 10;
  return teto * 100 > porDia ? `Menos de R$ ${teto}` : reais(Math.round(porDia));
}

/** Selo de valor na capa: por dia quando o evento dura mais de um dia, ou o valor no Pix. */
function seloDeValor(evento: Evento): string {
  if (gratuito(evento)) return "";
  if (evento.dias >= 2) return `<span class="capa__preco"><strong>${e(valorPorDia(evento))}/dia</strong> no Pix</span>`;
  const noPix = valorCobrado(evento.centavosPorPessoa, 1, { meio: "pix", parcelas: 1 });
  return `<span class="capa__preco"><strong>${e(reais(noPix))}</strong> no Pix</span>`;
}

function camposDeNome(): string {
  const campos = Array.from({ length: MAXIMO_DE_PESSOAS }, (_, indice) => {
    const primeiro = indice === 0;
    return `<label class="campo" data-nome${primeiro ? "" : " hidden"}>
          <span>${icone("pessoa")}${primeiro ? "Nome completo" : `Nome completo da ${indice + 1}ª pessoa`}</span>
          <input type="text" name="nome" maxlength="60" autocomplete="${primeiro ? "name" : "off"}" autocapitalize="words" spellcheck="false" placeholder="Nome e sobrenome"${primeiro ? " required" : " disabled"}>
        </label>`;
  });
  return `<div class="campo">
          <label for="campo-pessoas">${icone("pessoas")}Quantas pessoas?</label>
          <div class="contador">
            <button type="button" class="contador__botao" data-menos aria-label="Diminuir quantidade de pessoas">${icone("menos")}</button>
            <input class="contador__valor" id="campo-pessoas" type="number" min="1" max="${MAXIMO_DE_PESSOAS}" step="1" inputmode="numeric" value="1" data-pessoas>
            <button type="button" class="contador__botao" data-mais aria-label="Aumentar quantidade de pessoas">${icone("mais")}</button>
          </div>
        </div>
        <div class="nomes">
        ${campos.join("\n        ")}
        </div>`;
}

/** Formulário de evento gratuito: só os nomes, sem pagamento. */
function formularioSemCobranca(evento: Evento): string {
  return `<form class="rsvp" method="post" action="/${e(evento.slug)}/inscricao" data-inscricao data-gratis>
      <section class="passo" aria-labelledby="passo-quem">
        <h3 class="passo__titulo" id="passo-quem">Nomes pra lista</h3>
        ${camposDeNome()}
      </section>

      <button class="botao botao--cheio" type="submit" data-enviar>Confirmar presença</button>
      <p class="pagar__garantia">${icone("check")}Sua presença é confirmada na hora.</p>
      <p class="rsvp__mensagem" role="status" aria-live="polite" data-mensagem hidden></p>
    </form>`;
}

function formularioComPagamento(evento: Evento): string {
  const pix: Opcao = { meio: "pix", parcelas: 1 };
  const maximo = Math.min(evento.maximoDeParcelas, PAGAMENTO.taxasDoCartao.length);
  const parcelado: Opcao = { meio: "cartao", parcelas: maximo };
  const porPessoa = evento.centavosPorPessoa;
  const noPix = valorCobrado(porPessoa, 1, pix);
  const porDia = evento.dias >= 2;

  return `<form class="rsvp" method="post" action="/${e(evento.slug)}/inscricao" data-inscricao data-centavos="${porPessoa}" data-dias="${evento.dias}">
      <section class="passo" aria-labelledby="passo-quem">
        <h3 class="passo__titulo" id="passo-quem"><span class="passo__numero">1</span>Nomes pra lista</h3>
        ${camposDeNome()}
        <label class="campo">
          <span>${icone("email")}Seu e-mail</span>
          <input type="email" name="email" required maxlength="128" autocomplete="email" inputmode="email" placeholder="voce@exemplo.com">
        </label>
      </section>

      <section class="passo" aria-labelledby="passo-pagamento">
        <h3 class="passo__titulo" id="passo-pagamento"><span class="passo__numero">2</span>Como pagar</h3>
        <fieldset class="opcoes">
          <legend class="oculto">Forma de pagamento</legend>
          <label class="opcao opcao--meio">
            <input type="radio" name="meio" value="pix" data-taxa="${taxa(pix)}" checked>
            <span class="opcao__nome">${icone("pix")}Pix<small>Menor valor</small></span>
            <span class="opcao__valor"><small>à vista</small><span data-valor-pix>${e(reais(noPix))}</span></span>
          </label>
          <label class="opcao opcao--meio">
            <input type="radio" name="meio" value="cartao" data-taxa="${taxa(parcelado)}" data-parcelas="${maximo}">
            <span class="opcao__nome">${icone("cartao")}Cartão<small>Crédito</small></span>
            <span class="opcao__valor"><small>${maximo === 1 ? "à vista" : `até ${maximo}x de`}</small><span data-valor-cartao>${e(reais(Math.round(valorCobrado(porPessoa, 1, parcelado) / maximo)))}</span></span>
          </label>
        </fieldset>

        <fieldset class="opcoes opcoes--parcelas" data-parcelamento>
          <legend>Em quantas vezes?</legend>
          ${Array.from({ length: maximo }, (_, indice) => linhaDeParcela(evento, indice + 1)).join("\n          ")}
        </fieldset>
      </section>

      <div class="total">
        <span class="total__rotulo">Total</span>
        <strong class="total__valor" data-total-geral>${e(reais(noPix))}</strong>
        <span class="total__detalhe" data-total-detalhe>1 pessoa no Pix</span>
        ${porDia ? `<span class="total__dia" data-total-dia>${e(reais(Math.round(noPix / evento.dias)))}/dia</span>` : ""}
      </div>

      <button class="botao botao--cheio" type="submit" data-enviar>Ir pro pagamento</button>
      <p class="pagar__garantia">${icone("check")}Sua presença é confirmada assim que o pagamento cair.</p>
      <p class="pagar__nota">Pagamento pelo Mercado Pago. O valor já inclui a taxa de cada forma de pagar, por isso aumenta com o número de parcelas.</p>
      <p class="rsvp__mensagem" role="status" aria-live="polite" data-mensagem hidden></p>
    </form>`;
}

function paragrafos(texto: string): string {
  return texto
    .split(/\n+/)
    .filter((linha) => linha.trim() !== "")
    .map((linha) => `<p>${e(linha)}</p>`)
    .join("\n    ");
}

function secaoSobre(evento: Evento): string {
  if (evento.sobre === "" && evento.destaques.length === 0) return "";
  return `<section class="secao" aria-labelledby="titulo-sobre">
    <h2 id="titulo-sobre">Sobre</h2>
    ${evento.sobre ? `<div class="sobre">\n    ${paragrafos(evento.sobre)}\n    </div>` : ""}
    ${
      evento.destaques.length > 0
        ? `<ul class="destaques">
      ${evento.destaques.map((destaque) => `<li>${icone("check")}<span>${e(destaque)}</span></li>`).join("\n      ")}
    </ul>`
        : ""
    }
  </section>`;
}

function secaoDeFotos(evento: Evento): string {
  if (evento.fotos.length === 0) return "";
  // Com várias fotos, as duas primeiras ganham destaque no mosaico.
  const mosaico = evento.fotos.length >= 5;
  return `<section class="secao secao--larga" aria-labelledby="titulo-fotos">
    <h2 id="titulo-fotos">Fotos</h2>
    <ul class="galeria">
      ${evento.fotos
        .map((foto, indice) => {
          const destaque = mosaico ? (indice === 0 ? "grande" : indice === 1 ? "larga" : "") : "";
          const descricao = foto.descricao || `Foto ${indice + 1} do evento.`;
          return `<li class="galeria__item${destaque ? ` galeria__item--${destaque}` : ""}">
        <button type="button" class="galeria__botao" data-foto="${indice}" data-grande="/img/${e(foto.id)}" aria-label="Ampliar foto: ${e(descricao)}">
          <img src="/img/${e(foto.id)}${destaque ? "" : "/p"}" alt="${e(descricao)}" loading="lazy" decoding="async">
        </button>
      </li>`;
        })
        .join("\n      ")}
    </ul>
  </section>`;
}

function secaoDaAgenda(evento: Evento): string {
  if (evento.agenda.length === 0) return "";
  return `<section class="secao" aria-labelledby="titulo-agenda">
    <h2 id="titulo-agenda">Datas</h2>
    <ol class="agenda">
      ${evento.agenda
        .map(
          (item) => `<li><span class="agenda__icone">${icone("calendario")}</span><div><h3>${e(item.dia)}</h3><p>${e(item.texto)}</p></div></li>`,
        )
        .join("\n      ")}
    </ol>
  </section>`;
}

export function paginaDoConvite({
  evento,
  nomes,
  inscricao,
  acabouDeEntrar,
  pagamentoConfigurado,
  agora,
  origem,
}: DadosDoConvite): string {
  const semCobranca = gratuito(evento);
  const encerrado = agora > Date.parse(evento.encerramento);
  const aberta = !encerrado && (semCobranca || pagamentoConfigurado);
  const comPrazo = aberta && evento.prazo !== null && inscricao?.situacao !== "pago";
  const titulo = tituloDe(evento);

  let entrada: string;
  if (encerrado) entrada = `<p class="rsvp__mensagem rsvp__mensagem--erro">A lista já fechou.</p>`;
  else if (!aberta) entrada = `<p class="rsvp__situacao">A lista ainda não abriu. Volta daqui a pouco.</p>`;
  else entrada = semCobranca ? formularioSemCobranca(evento) : formularioComPagamento(evento);

  const selo = aberta ? seloDeValor(evento) : "";
  const convite =
    evento.chamada || selo
      ? `<p class="capa__convite">${evento.chamada ? `<span>${e(evento.chamada)}</span>` : ""}${selo}</p>`
      : "";

  const corpo = `<header class="capa${evento.capa ? "" : " capa--sem-foto"}">
  ${evento.capa ? `<img class="capa__foto" src="/img/${e(evento.capa)}" alt="" fetchpriority="high">` : ""}
  <div class="capa__conteudo">
    ${comPrazo && evento.prazo ? seloDePrazo(evento.prazo, agora) : ""}
    ${evento.sobretitulo ? `<p class="sobretitulo">${e(evento.sobretitulo)}</p>` : ""}
    <h1>${e(evento.nome)}</h1>
    ${convite}
    <dl class="capa__dados">
      <div>${icone("calendario")}<dt>Quando</dt><dd>${e(evento.periodo)}</dd></div>
      <div>${icone("pin")}<dt>Onde</dt><dd>${e(evento.local)}</dd></div>
    </dl>
    <a class="botao" href="#lista">Entrar na lista</a>
  </div>
</header>

${contagem(evento, agora)}

<main>
  ${secaoSobre(evento)}

  ${secaoDeFotos(evento)}

  ${secaoDaAgenda(evento)}

  <section class="secao" id="lista" aria-labelledby="titulo-lista">
    <h2 id="titulo-lista">Entrar na lista</h2>
    <div class="entrar">
    ${situacaoDaInscricao(inscricao, acabouDeEntrar)}
    ${comPrazo && evento.prazo ? avisoDePrazo(evento.prazo, agora) : ""}
    ${entrada}
    </div>
  </section>

  ${
    nomes === null
      ? ""
      : `<section class="secao" aria-labelledby="titulo-confirmados">
    <h2 id="titulo-confirmados">Quem vai</h2>
    <div class="confirmados">
      ${listaDeNomes(nomes)}
    </div>
  </section>`
  }
</main>

<footer class="rodape">
  <p>${e(titulo)}</p>
</footer>

<dialog class="visor" data-visor aria-label="Foto ampliada">
  <img data-visor-foto alt="">
  <p class="visor__legenda" data-visor-legenda></p>
  <button type="button" class="visor__botao visor__botao--fechar" data-visor-fechar aria-label="Fechar foto">Fechar</button>
  <button type="button" class="visor__botao visor__botao--anterior" data-visor-anterior aria-label="Foto anterior">Anterior</button>
  <button type="button" class="visor__botao visor__botao--proxima" data-visor-proxima aria-label="Próxima foto">Próxima</button>
</dialog>
<canvas class="confete" data-confete aria-hidden="true"></canvas>`;

  return documento({
    titulo,
    estilos: ["/base.css", "/convite.css"],
    script: "/convite.js",
    classe: "convite",
    corpo,
    previa: {
      titulo,
      descricao: evento.resumo || `${evento.periodo}, ${evento.local}.`,
      url: `${origem}/${evento.slug}`,
      imagem: evento.capa ? `${origem}/img/${evento.capa}` : null,
    },
  });
}
