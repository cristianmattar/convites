// Fotos dos eventos, guardadas no próprio banco. O painel reduz cada foto no navegador antes de enviar.

import { FORMATO_IMAGEM } from "./eventos";
import type { Env } from "./index";
import { CABECALHOS_DE_SEGURANCA } from "./seguranca";

export const LIMITE_DA_FOTO = 1_400_000;
export const LIMITE_DA_MINIATURA = 400_000;

type Tipo = "image/jpeg" | "image/webp";

/** Identifica o formato pelos primeiros bytes, sem confiar no que o navegador declarou. */
export function tipoDaImagem(dados: ArrayBuffer): Tipo | null {
  const b = new Uint8Array(dados.slice(0, 12));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  const marca = String.fromCharCode(...b);
  if (marca.startsWith("RIFF") && marca.slice(8, 12) === "WEBP") return "image/webp";
  return null;
}

/** Guarda a foto e devolve o identificador, usado no endereço /img/<id>. */
export async function guardarImagem(env: Env, slug: string, dados: ArrayBuffer, miniatura: ArrayBuffer | null): Promise<string | null> {
  const tipo = tipoDaImagem(dados);
  if (!tipo || dados.byteLength > LIMITE_DA_FOTO) return null;
  if (miniatura && (tipoDaImagem(miniatura) !== tipo || miniatura.byteLength > LIMITE_DA_MINIATURA)) return null;

  const id = [...crypto.getRandomValues(new Uint8Array(12))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  await env.DB.prepare("INSERT INTO imagens (id, evento, tipo, dados, miniatura, criado_em) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, slug, tipo, dados, miniatura, Math.floor(Date.now() / 1000))
    .run();
  return id;
}

export async function removerImagem(env: Env, slug: string, id: string): Promise<void> {
  await env.DB.prepare("DELETE FROM imagens WHERE id = ? AND evento = ?").bind(id, slug).run();
}

function bytes(valor: unknown): Uint8Array | null {
  if (valor instanceof ArrayBuffer) return new Uint8Array(valor);
  if (ArrayBuffer.isView(valor)) return new Uint8Array(valor.buffer, valor.byteOffset, valor.byteLength);
  if (Array.isArray(valor)) return Uint8Array.from(valor as number[]);
  return null;
}

/** Entrega a foto. O endereço nunca muda de conteúdo, então o navegador pode guardar por um ano. */
export async function servirImagem(env: Env, id: string, pequena: boolean): Promise<Response | null> {
  if (!FORMATO_IMAGEM.test(id)) return null;
  const linha = await env.DB.prepare(
    `SELECT tipo, ${pequena ? "COALESCE(miniatura, dados)" : "dados"} AS conteudo FROM imagens WHERE id = ?`,
  )
    .bind(id)
    .first<{ tipo: string; conteudo: unknown }>();
  const conteudo = linha ? bytes(linha.conteudo) : null;
  if (!linha || !conteudo) return null;
  return new Response(conteudo, {
    headers: {
      "Content-Type": linha.tipo,
      "Cache-Control": "public, max-age=31536000, immutable",
      ...CABECALHOS_DE_SEGURANCA,
    },
  });
}
