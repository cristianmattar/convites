(() => {
  "use strict";

  const nota = document.querySelector("[data-aviso-copia]");
  let temporizador = 0;

  const avisar = (texto) => {
    if (!nota) return;
    nota.textContent = texto;
    nota.hidden = false;
    clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      nota.hidden = true;
    }, 3500);
  };

  document.querySelectorAll("[data-copiar]").forEach((botao) => {
    botao.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(botao.dataset.copiar);
        avisar("A lista de nomes foi copiada para a área de transferência.");
      } catch {
        avisar("Não foi possível copiar automaticamente. Selecione os nomes na lista e copie manualmente.");
      }
    });
  });

  document.querySelectorAll("form[data-confirmar]").forEach((formulario) => {
    formulario.addEventListener("submit", (evento) => {
      if (!window.confirm(formulario.dataset.confirmar)) evento.preventDefault();
    });
  });

  // ------------------------------------------------------------ Envio de fotos
  // Cada foto é reduzida aqui no navegador antes de subir, para caber no banco e carregar rápido no convite.
  // A capa vai em JPEG, porque também é a imagem da prévia do link. A galeria vai em WebP, com miniatura.
  const FORMATOS = {
    capa: { tipo: "image/jpeg", lado: 1600, miniatura: 0 },
    galeria: { tipo: "image/webp", lado: 1600, miniatura: 640 },
  };
  // Mesmos limites do servidor, com folga.
  const LIMITE_DA_FOTO = 1300000;
  const LIMITE_DA_MINIATURA = 350000;

  const paraBlob = (tela, tipo, qualidade) => new Promise((resolver) => tela.toBlob(resolver, tipo, qualidade));

  /** Desenha a foto com o lado maior limitado e devolve o arquivo já comprimido, abaixo do limite. */
  const reduzir = async (imagem, ladoMaximo, tipo, limite) => {
    const escala = Math.min(1, ladoMaximo / Math.max(imagem.width, imagem.height));
    const tela = document.createElement("canvas");
    tela.width = Math.max(1, Math.round(imagem.width * escala));
    tela.height = Math.max(1, Math.round(imagem.height * escala));
    tela.getContext("2d").drawImage(imagem, 0, 0, tela.width, tela.height);
    for (const qualidade of [0.82, 0.7, 0.55, 0.4]) {
      const blob = await paraBlob(tela, tipo, qualidade);
      // Navegador sem suporte ao formato devolve PNG: nesse caso o envio é recusado.
      if (!blob || blob.type !== tipo) return null;
      if (blob.size <= limite) return blob;
    }
    return null;
  };

  document.querySelectorAll("form[data-envio-de-fotos]").forEach((formulario) => {
    const campo = formulario.querySelector('input[type="file"]');
    const botao = formulario.querySelector('button[type="submit"]');
    const situacao = formulario.querySelector("[data-envio-situacao]");
    const papel = formulario.dataset.papel;
    const formato = FORMATOS[papel];

    const informar = (texto) => {
      situacao.textContent = texto;
      situacao.hidden = false;
    };

    formulario.addEventListener("submit", async (evento) => {
      evento.preventDefault();
      const arquivos = [...campo.files];
      if (arquivos.length === 0 || !formato) return;
      botao.disabled = true;

      let enviadas = 0;
      let falha = "";
      for (const [indice, arquivo] of arquivos.entries()) {
        informar(`Enviando a foto ${indice + 1} de ${arquivos.length}. Mantenha esta página aberta.`);
        try {
          const imagem = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
          const grande = await reduzir(imagem, formato.lado, formato.tipo, LIMITE_DA_FOTO);
          const pequena = formato.miniatura
            ? await reduzir(imagem, formato.miniatura, formato.tipo, LIMITE_DA_MINIATURA)
            : null;
          imagem.close();
          if (!grande || (formato.miniatura && !pequena)) {
            falha = `Não foi possível preparar o arquivo ${arquivo.name} neste navegador. Tente com outro navegador ou outra foto.`;
            break;
          }
          const dados = new FormData();
          dados.set("papel", papel);
          dados.set("grande", grande, "foto");
          if (pequena) dados.set("pequena", pequena, "miniatura");
          const retorno = await fetch(formulario.action, { method: "POST", body: dados });
          const corpo = await retorno.json();
          if (!retorno.ok || !corpo.ok) {
            falha = corpo.mensagem ?? "O servidor recusou a foto. Tente novamente.";
            break;
          }
          enviadas += 1;
        } catch {
          falha = `Não foi possível ler ou enviar o arquivo ${arquivo.name}. Confira se é uma imagem e se a conexão está funcionando.`;
          break;
        }
      }

      if (falha) {
        informar(enviadas > 0 ? `${falha} As ${enviadas} fotos anteriores foram enviadas. Recarregue a página para vê-las.` : falha);
        botao.disabled = false;
        return;
      }
      const destino = new URL(window.location.href);
      destino.search = "?aviso=fotoEnviada";
      destino.hash = papel === "capa" ? "titulo-capa" : "titulo-galeria";
      window.location.assign(destino);
    });
  });
})();
