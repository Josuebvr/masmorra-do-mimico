/* Enviar e abrir arquivos. Todos exigem a conta: o endereço sozinho não abre nada. */

import { api, mesa, token } from "./conexao.js";
import { h } from "./base.js";

const abertos = new Map(); // número -> Promise do endereço local

/** Endereço local (blob:) de um arquivo da mesa. */
export function url(id) {
  if (id == null) return Promise.resolve(null);
  if (!abertos.has(id)) {
    const p = (async () => {
      const r = await fetch(`/api/mesa/${mesa.id}/arquivos/${id}`, { headers: { Authorization: `Bearer ${token()}` } });
      if (!r.ok) throw new Error("Arquivo indisponível");
      return URL.createObjectURL(await r.blob());
    })();
    p.catch(() => abertos.delete(id));
    abertos.set(id, p);
  }
  return abertos.get(id);
}
/** Solta a memória de um arquivo que não vai ser usado de novo (músicas, mapas antigos). */
export function soltar(id) {
  abertos.get(id)?.then(URL.revokeObjectURL).catch(() => {});
  abertos.delete(id);
}
/** <img> que se preenche sozinha. */
export function imagem(id, alt = "", classe = "") {
  const el = h("img", { alt, classe, chave: `img${id}${classe}`, fixo: true, draggable: "false", loading: "lazy" });
  url(id).then((u) => u && (el.src = u)).catch(() => el.classList.add("quebrada"));
  return el;
}
/** O rosto de alguém, ou a inicial do nome. */
export function rosto(id, nome = "?", cor = "") {
  return h("span", { classe: "rosto", estilo: cor ? { "--cor": cor } : {} }, id != null ? imagem(id, "") : [...(nome || "?")][0]);
}

export async function subir(blob, nome = "arquivo", aoAndar) {
  const { id, pedaco } = await api("POST", `/api/mesa/${mesa.id}/arquivos`, { nome, mime: tipoDe(blob, nome), tamanho: blob.size });
  const total = Math.ceil(blob.size / pedaco);
  for (let n = 0; n < total; n++) {
    const parte = blob.slice(n * pedaco, (n + 1) * pedaco);
    for (let tentativa = 0; ; tentativa++) {
      try {
        await api("PUT", `/api/mesa/${mesa.id}/arquivos/${id}/${n}`, parte, true);
        break;
      } catch (e) {
        if (tentativa >= 3 || (e.status && e.status < 500)) throw e;
        await new Promise((r) => setTimeout(r, 600 * 2 ** tentativa));
      }
    }
    aoAndar?.((n + 1) / total);
  }
  return id;
}
const TIPOS = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", pdf: "application/pdf", mp3: "audio/mpeg", ogg: "audio/ogg", opus: "audio/ogg", wav: "audio/wav", flac: "audio/flac", m4a: "audio/mp4", aac: "audio/aac", weba: "audio/webm" };
export function tipoDe(blob, nome = "") {
  return TIPOS[nome.split(".").pop().toLowerCase()] || blob.type || "application/octet-stream";
}

/** Guarda um arquivo na pasta de downloads de quem está vendo. */
export function baixar(blob, nome) {
  const u = URL.createObjectURL(blob);
  h("a", { href: u, download: nome.replace(/[\\/:*?"<>|]/g, "") }).click();
  setTimeout(URL.revokeObjectURL, 60000, u);
}

export function escolherArquivos(aceita, varios = false) {
  return new Promise((resolver) => {
    const e = h("input", { type: "file", accept: aceita, multiple: varios });
    e.onchange = () => resolver([...e.files]);
    e.oncancel = () => resolver([]);
    e.click();
  });
}

const decodificar = (blob) => createImageBitmap(blob).catch(() => { throw new Error("Não consegui abrir essa imagem. Tente em PNG ou JPG."); });
/** Imagem no máximo com `lado` pixels, em WebP. As grandes demoram a abrir no celular dos jogadores. */
export async function reduzir(blob, lado = 2400, qualidade = 0.86) {
  const b = await decodificar(blob);
  const e = Math.min(1, lado / Math.max(b.width, b.height));
  const [largura, altura] = [Math.round(b.width * e), Math.round(b.height * e)];
  const c = new OffscreenCanvas(largura, altura);
  c.getContext("2d").drawImage(b, 0, 0, largura, altura);
  const menor = await c.convertToBlob({ type: "image/webp", quality: qualidade });
  b.close();
  return { blob: e === 1 && blob.size <= menor.size ? blob : menor, largura, altura };
}
/** Recorte quadrado do rosto. `r` é [centro x, centro y, lado], em frações da imagem. */
export async function recortarRosto(blob, r) {
  const b = await decodificar(blob);
  const menor = Math.min(b.width, b.height);
  const [cx, cy, l] = r?.length === 3 ? [r[0] * b.width, r[1] * b.height, r[2] * b.width] : [b.width / 2, Math.min(b.height / 2, menor / 2), menor];
  const c = new OffscreenCanvas(192, 192);
  c.getContext("2d").drawImage(b, cx - l / 2, cy - l / 2, l, l, 0, 0, 192, 192);
  b.close();
  return c.convertToBlob({ type: "image/webp", quality: 0.85 });
}

/** Envia uma imagem do computador e devolve os campos do documento `imagem`. */
export async function subirImagem(arquivo, { retrato = false, rosto: r } = {}) {
  const { blob, largura, altura } = await reduzir(arquivo);
  const nome = arquivo.name || "imagem";
  const id = await subir(new File([blob], nome, { type: blob.type }), blob.type === "image/webp" ? nome.replace(/\.\w+$/, "") + ".webp" : nome);
  const campos = { arquivo: id, largura, altura };
  if (retrato) campos.mini = await subir(await recortarRosto(blob, r), "rosto.webp");
  return campos;
}
