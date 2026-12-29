import { CABECALHOS_DE_SEGURANCA } from "./seguranca";

const ENTIDADES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Escapa qualquer valor antes de colocá-lo no HTML. */
export function e(valor: unknown): string {
  return String(valor).replace(/[&<>"']/g, (c) => ENTIDADES[c] ?? c);
}

/** Dados da prévia do link em aplicativos de mensagem. Só a página do convite informa. */
export interface Previa {
  titulo: string;
  descricao: string;
  /** Endereço completo da página. */
  url: string;
  /** Endereço completo da imagem, quando o evento tem capa. */
  imagem: string | null;
}

interface Documento {
  titulo: string;
  estilos: string[];
  script?: string;
  classe: string;
  corpo: string;
  previa?: Previa;
}

export function documento({ titulo, estilos, script, classe, corpo, previa }: Documento): string {
  const marcas = previa
    ? `
<meta property="og:type" content="website">
<meta property="og:title" content="${e(previa.titulo)}">
<meta property="og:description" content="${e(previa.descricao)}">
<meta property="og:url" content="${e(previa.url)}">${
        previa.imagem
          ? `
<meta property="og:image" content="${e(previa.imagem)}">
<meta property="og:image:type" content="image/jpeg">
<meta name="twitter:card" content="summary_large_image">`
          : ""
      }`
    : "";
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#1c160d">${marcas}
<title>${e(titulo)}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fontes/titulos.woff2" as="font" type="font/woff2" crossorigin>
${estilos.map((href) => `<link rel="stylesheet" href="${e(href)}">`).join("\n")}
${script ? `<script src="${e(script)}" defer></script>` : ""}
</head>
<body class="${e(classe)}">
${corpo}
</body>
</html>`;
}

export function respostaHtml(html: string, status = 200, extras: Record<string, string> = {}): Response {
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      ...CABECALHOS_DE_SEGURANCA,
      ...extras,
    },
  });
}

/** Nome do site, exibido nas páginas que não pertencem a um evento. */
export const SITE = "Convites";

/** Página simples de aviso, usada para endereço inexistente, erros e a raiz do site. */
export function paginaDeAviso(titulo: string, texto: string): string {
  return documento({
    titulo,
    estilos: ["/base.css", "/convite.css"],
    classe: "aviso",
    corpo: `<main class="aviso__caixa">
  <p class="sobretitulo">${e(SITE)}</p>
  <h1>${e(titulo)}</h1>
  <p>${e(texto)}</p>
</main>`,
  });
}
