(() => {
  "use strict";

  const movimentoReduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------------------------------------------------------------- Contagem
  const contagem = document.querySelector("[data-inicio]");
  if (contagem) {
    const alvo = Date.parse(contagem.dataset.inicio);
    const campos = {
      dias: contagem.querySelector('[data-unidade="dias"]'),
      horas: contagem.querySelector('[data-unidade="horas"]'),
      minutos: contagem.querySelector('[data-unidade="minutos"]'),
      segundos: contagem.querySelector('[data-unidade="segundos"]'),
    };
    let relogio = 0;

    const atualizar = () => {
      const restante = alvo - Date.now();
      if (restante <= 0) {
        contagem.classList.add("contagem--fim");
        contagem.querySelector("[data-contagem-titulo]").textContent = contagem.dataset.fim;
        contagem.querySelector("[data-contagem-grade]").hidden = true;
        clearInterval(relogio);
        return;
      }
      const segundos = Math.floor(restante / 1000);
      const dois = (n) => String(n).padStart(2, "0");
      campos.dias.textContent = dois(Math.floor(segundos / 86400));
      campos.horas.textContent = dois(Math.floor((segundos % 86400) / 3600));
      campos.minutos.textContent = dois(Math.floor((segundos % 3600) / 60));
      campos.segundos.textContent = dois(segundos % 60);
    };

    atualizar();
    relogio = setInterval(atualizar, 1000);
  }

  // ------------------------------------------------------------------ Prazo
  // Selo da capa: mesma regra do servidor (ultimasHoras). Aparece nas últimas 24 horas e some quando o prazo passa.
  const seloDoPrazo = document.querySelector("[data-prazo-selo]");
  if (seloDoPrazo) {
    const limiteDoSelo = Date.parse(seloDoPrazo.dataset.prazoSelo);
    const tituloDoSelo = seloDoPrazo.querySelector("[data-prazo-titulo]");

    const atualizarSelo = () => {
      const restante = limiteDoSelo - Date.now();
      seloDoPrazo.hidden = restante <= 0 || restante > 24 * 60 * 60 * 1000;
      if (seloDoPrazo.hidden) return;
      if (restante >= 3600000) {
        const horas = Math.min(24, Math.ceil(restante / 3600000));
        tituloDoSelo.textContent = horas === 1 ? "Última hora pra garantir a vaga" : `Últimas ${horas} horas pra garantir a vaga`;
      } else {
        const minutos = Math.max(1, Math.ceil(restante / 60000));
        tituloDoSelo.textContent = minutos === 1 ? "Último minuto pra garantir a vaga" : `Últimos ${minutos} minutos pra garantir a vaga`;
      }
    };

    atualizarSelo();
    setInterval(atualizarSelo, 30000);
    // Ao voltar para a aba, o texto é corrigido na hora.
    document.addEventListener("visibilitychange", atualizarSelo);
  }

  // Contagem discreta do prazo acima do formulário: corre a cada segundo e some quando o prazo passa.
  const contagemDoPrazo = document.querySelector("[data-prazo-contagem]");
  if (contagemDoPrazo) {
    const limite = Date.parse(contagemDoPrazo.dataset.prazoContagem);
    const tempo = contagemDoPrazo.querySelector("[data-prazo-tempo]");
    const dois = (n) => String(n).padStart(2, "0");
    let relogioDoPrazo = 0;

    const atualizarTempo = () => {
      const restante = limite - Date.now();
      if (restante <= 0) {
        contagemDoPrazo.hidden = true;
        clearInterval(relogioDoPrazo);
        return;
      }
      const segundos = Math.floor(restante / 1000);
      const horas = Math.floor(segundos / 3600);
      tempo.textContent = `${horas > 0 ? `${horas}h ` : ""}${dois(Math.floor((segundos % 3600) / 60))}min ${dois(segundos % 60)}s`;
    };

    atualizarTempo();
    relogioDoPrazo = setInterval(atualizarTempo, 1000);
  }

  // ------------------------------------------------------------------ Visor
  const visor = document.querySelector("[data-visor]");
  const fotos = [...document.querySelectorAll("[data-foto]")];
  if (visor && fotos.length > 0 && typeof visor.showModal === "function") {
    const imagem = visor.querySelector("[data-visor-foto]");
    const legenda = visor.querySelector("[data-visor-legenda]");
    let atual = 0;

    const mostrar = (indice) => {
      atual = (indice + fotos.length) % fotos.length;
      const botao = fotos[atual];
      const descricao = botao.querySelector("img").alt;
      imagem.src = botao.dataset.grande;
      imagem.alt = descricao;
      legenda.textContent = `${descricao} Foto ${atual + 1} de ${fotos.length}.`;
    };

    fotos.forEach((botao, indice) => {
      botao.addEventListener("click", () => {
        mostrar(indice);
        visor.showModal();
      });
    });

    visor.querySelector("[data-visor-fechar]").addEventListener("click", () => visor.close());
    visor.querySelector("[data-visor-anterior]").addEventListener("click", () => mostrar(atual - 1));
    visor.querySelector("[data-visor-proxima]").addEventListener("click", () => mostrar(atual + 1));
    visor.addEventListener("click", (evento) => {
      if (evento.target === visor) visor.close();
    });
    visor.addEventListener("keydown", (evento) => {
      if (evento.key === "ArrowLeft") mostrar(atual - 1);
      if (evento.key === "ArrowRight") mostrar(atual + 1);
    });
    visor.addEventListener("close", () => fotos[atual].focus());
  }

  // ---------------------------------------------------------------- Confete
  const soltarConfete = () => {
    const tela = document.querySelector("[data-confete]");
    if (!tela || movimentoReduzido) return;
    const contexto = tela.getContext("2d");
    const escala = Math.min(window.devicePixelRatio || 1, 2);
    tela.width = window.innerWidth * escala;
    tela.height = window.innerHeight * escala;
    contexto.scale(escala, escala);

    const cores = ["#e8bb5e", "#c9962f", "#1d7551", "#e2725b"];
    const pecas = Array.from({ length: 110 }, () => ({
      x: window.innerWidth / 2 + (Math.random() - 0.5) * 80,
      y: window.innerHeight * 0.62,
      vx: (Math.random() - 0.5) * 13,
      vy: -(7 + Math.random() * 11),
      tamanho: 4 + Math.random() * 5,
      giro: Math.random() * Math.PI,
      rotacao: (Math.random() - 0.5) * 0.35,
      cor: cores[Math.floor(Math.random() * cores.length)],
    }));

    const inicio = performance.now();
    const duracao = 2400;
    const quadro = (agora) => {
      const progresso = (agora - inicio) / duracao;
      contexto.clearRect(0, 0, window.innerWidth, window.innerHeight);
      if (progresso >= 1) return;
      for (const p of pecas) {
        p.vy += 0.32;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.giro += p.rotacao;
        contexto.save();
        contexto.globalAlpha = Math.max(0, 1 - progresso * progresso);
        contexto.translate(p.x, p.y);
        contexto.rotate(p.giro);
        contexto.fillStyle = p.cor;
        contexto.fillRect(-p.tamanho / 2, -p.tamanho / 4, p.tamanho, p.tamanho / 2);
        contexto.restore();
      }
      requestAnimationFrame(quadro);
    };
    requestAnimationFrame(quadro);
  };

  // -------------------------------------------------------------- Inscrição
  // Quem acabou de confirmar a presença, pagando ou não, ganha confete.
  if (document.querySelector("[data-comemorar]")) soltarConfete();

  const formulario = document.querySelector("[data-inscricao]");
  if (formulario) {
    const mensagem = formulario.querySelector("[data-mensagem]");
    const enviar = formulario.querySelector("[data-enviar]");
    const campoPessoas = formulario.querySelector("[data-pessoas]");
    const menos = formulario.querySelector("[data-menos]");
    const mais = formulario.querySelector("[data-mais]");
    const camposDeNome = [...formulario.querySelectorAll("[data-nome]")];
    const meios = [...formulario.querySelectorAll('input[name="meio"]')];
    const parcelas = [...formulario.querySelectorAll('input[name="parcelas"]')];
    const parcelamento = formulario.querySelector("[data-parcelamento]");
    const valorNoPix = formulario.querySelector("[data-valor-pix]");
    const valorNoCartao = formulario.querySelector("[data-valor-cartao]");
    const totalGeral = formulario.querySelector("[data-total-geral]");
    const detalheDoTotal = formulario.querySelector("[data-total-detalhe]");
    const porDiaDoTotal = formulario.querySelector("[data-total-dia]");
    // Evento gratuito: o formulário só tem os nomes, sem forma de pagamento nem total.
    const semCobranca = "gratis" in formulario.dataset;
    const centavosPorPessoa = Number(formulario.dataset.centavos);
    const dias = Number(formulario.dataset.dias);
    const minimo = Number(campoPessoas.min);
    const maximo = Number(campoPessoas.max);

    const reais = (centavos) => (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    // Mesma conta do servidor, que é quem decide o valor cobrado de verdade.
    const cobrado = (pessoas, taxa) => Math.round((pessoas * centavosPorPessoa) / (1 - Number(taxa)));
    const marcado = (campos) => campos.find((campo) => campo.checked) ?? campos[0];

    const atualizar = () => {
      const pessoas = Number(campoPessoas.value);
      const quem = pessoas === 1 ? "1 pessoa" : `${pessoas} pessoas`;
      if (semCobranca) {
        enviar.textContent = pessoas === 1 ? "Confirmar presença" : `Confirmar ${quem}`;
        return;
      }

      meios.forEach((meio) => {
        const total = cobrado(pessoas, meio.dataset.taxa);
        if (meio.value === "pix") valorNoPix.textContent = reais(total);
        else valorNoCartao.textContent = reais(Math.round(total / Number(meio.dataset.parcelas)));
      });
      parcelas.forEach((parcela) => {
        const linha = parcela.closest("label");
        const total = cobrado(pessoas, parcela.dataset.taxa);
        linha.querySelector("[data-parcela]").textContent = reais(Math.round(total / Number(parcela.value)));
        const campoDoTotal = linha.querySelector("[data-total]");
        if (campoDoTotal) campoDoTotal.textContent = reais(total);
      });

      // O total e o botão dizem exatamente o que vai ser cobrado na opção marcada.
      const noPix = marcado(meios).value === "pix";
      const escolhida = noPix ? marcado(meios) : marcado(parcelas);
      const vezes = noPix ? 1 : Number(escolhida.value);
      const total = cobrado(pessoas, escolhida.dataset.taxa);
      parcelamento.hidden = noPix;
      totalGeral.textContent = reais(total);
      // Valor por dia de cada pessoa, na opção marcada. Só aparece em evento de mais de um dia.
      if (porDiaDoTotal) porDiaDoTotal.textContent = `${reais(Math.round(total / pessoas / dias))}/dia${pessoas > 1 ? " cada" : ""}`;
      if (noPix) {
        detalheDoTotal.textContent = `${quem} no Pix`;
        enviar.textContent = `Pagar ${reais(total)} no Pix`;
      } else if (vezes === 1) {
        detalheDoTotal.textContent = `${quem}, cartão à vista`;
        enviar.textContent = `Pagar ${reais(total)} no cartão`;
      } else {
        const parcela = reais(Math.round(total / vezes));
        detalheDoTotal.textContent = `${quem}, ${vezes}x de ${parcela}`;
        enviar.textContent = `Pagar ${vezes}x de ${parcela}`;
      }
    };

    // Contador de pessoas: mostra um campo de nome por pessoa, sem animar o número.
    const definirPessoas = (valor) => {
      const pessoas = Math.min(maximo, Math.max(minimo, Math.round(Number(valor)) || minimo));
      campoPessoas.value = String(pessoas);
      menos.disabled = pessoas <= minimo;
      mais.disabled = pessoas >= maximo;

      camposDeNome.forEach((campo, indice) => {
        const entrada = campo.querySelector("input");
        const visivel = indice < pessoas;
        campo.hidden = !visivel;
        entrada.disabled = !visivel;
        entrada.required = visivel;
      });
      atualizar();
    };
    menos.addEventListener("click", () => definirPessoas(Number(campoPessoas.value) - 1));
    mais.addEventListener("click", () => definirPessoas(Number(campoPessoas.value) + 1));
    campoPessoas.addEventListener("change", () => definirPessoas(campoPessoas.value));
    [...meios, ...parcelas].forEach((campo) => campo.addEventListener("change", atualizar));
    definirPessoas(campoPessoas.value);

    const avisar = (texto, erro) => {
      mensagem.textContent = texto;
      mensagem.classList.toggle("rsvp__mensagem--erro", erro);
      mensagem.hidden = false;
    };

    formulario.addEventListener("submit", async (evento) => {
      evento.preventDefault();

      const nomes = camposDeNome
        .map((campo) => campo.querySelector("input"))
        .filter((entrada) => !entrada.disabled)
        .map((entrada) => entrada.value.trim());
      const pedido = semCobranca
        ? { nomes }
        : {
            nomes,
            email: formulario.elements.email.value,
            opcao: marcado(meios).value === "pix" ? "pix" : `cartao-${marcado(parcelas).value}`,
          };
      const oQue = semCobranca ? "confirmar a presença" : "abrir o pagamento";

      enviar.disabled = true;
      enviar.textContent = semCobranca ? "Confirmando..." : "Abrindo o Mercado Pago...";
      mensagem.hidden = true;
      try {
        const retorno = await fetch(formulario.action, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(pedido),
        });
        const corpo = await retorno.json();
        if (retorno.ok && corpo.ok && typeof corpo.url === "string") {
          // No evento gratuito o destino é a própria página, que só muda na âncora: é preciso recarregar.
          if (semCobranca) window.location.replace(corpo.url.split("#")[0]);
          else window.location.assign(corpo.url);
          return;
        }
        avisar(corpo.mensagem ?? `Não deu pra ${oQue}. Tente de novo daqui a pouco.`, true);
      } catch {
        avisar(`Não deu pra ${oQue}, parece que a conexão caiu. Confira a internet e tente de novo.`, true);
      }
      enviar.disabled = false;
      atualizar();
    });

    // Ao voltar do checkout pelo botão do navegador, a página reaparece com o botão travado.
    window.addEventListener("pageshow", (evento) => {
      if (!evento.persisted) return;
      enviar.disabled = false;
      mensagem.hidden = true;
      atualizar();
    });
  }
})();
