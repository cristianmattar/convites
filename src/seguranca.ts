const codificador = new TextEncoder();

function hex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** HMAC-SHA256 da mensagem, em hexadecimal. */
export async function hmacHex(chave: string, mensagem: string): Promise<string> {
  const chaveHmac = await crypto.subtle.importKey(
    "raw",
    codificador.encode(chave),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hex(await crypto.subtle.sign("HMAC", chaveHmac, codificador.encode(mensagem)));
}

/** Valor do cookie de sessão do painel. É derivado da chave, que nunca vai para o navegador. */
export function assinaturaDoPainel(chave: string): Promise<string> {
  return hmacHex(chave, "painel-v1");
}

/** Comparação em tempo constante, para não revelar a chave pelo tempo de resposta. */
export async function iguais(a: string, b: string): Promise<boolean> {
  const [resumoA, resumoB] = await Promise.all([
    crypto.subtle.digest("SHA-256", codificador.encode(a)),
    crypto.subtle.digest("SHA-256", codificador.encode(b)),
  ]);
  return crypto.subtle.timingSafeEqual(resumoA, resumoB);
}

export function lerCookie(request: Request, nome: string): string | null {
  const cabecalho = request.headers.get("Cookie");
  if (!cabecalho) return null;
  for (const parte of cabecalho.split(";")) {
    const [chave, ...resto] = parte.trim().split("=");
    if (chave === nome) return resto.join("=");
  }
  return null;
}

/** Todo envio de formulário precisa partir do próprio site (proteção contra CSRF). */
export function mesmaOrigem(request: Request): boolean {
  const origem = request.headers.get("Origin");
  if (origem && origem !== "null") return origem === new URL(request.url).origin;
  // Alguns envios de formulário chegam sem origem. O navegador ainda informa,
  // em um cabeçalho que páginas não conseguem falsificar, de onde o envio partiu.
  return request.headers.get("Sec-Fetch-Site") === "same-origin";
}

export const CABECALHOS_DE_SEGURANCA: Record<string, string> = {
  "Content-Security-Policy":
    "default-src 'none'; img-src 'self'; style-src 'self'; script-src 'self'; font-src 'self'; " +
    "connect-src 'self'; form-action 'self' https://www.mercadopago.com.br; base-uri 'none'; frame-ancestors 'none'",
  // O endereço da página nunca é enviado a outros sites.
  // ("no-referrer" não serve aqui, pois faz o navegador omitir a origem nos formulários.)
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
};
