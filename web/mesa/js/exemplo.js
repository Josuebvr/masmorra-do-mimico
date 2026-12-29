/* A aventura de exemplo: uma vila, uma torre e três personagens, para ver tudo funcionando. */

import { doc, gravar, gravarVarios, mesa, remover, todos } from "./conexao.js";
import { avisar, confirmar } from "./base.js";
import { subir, subirImagem } from "./arquivos.js";
import { comPalco, palco } from "./palco.js";

const PASTA = "/mesa/exemplo/", SONS = ["remanso", "comporta", "mar", "vento", "sino", "batidas"], IMAGENS = ["cais", "torre", "retratos", "vista", "carta"];
/** Os números do exemplo são fixos: assim ele nunca entra duas vezes e dá para tirar inteiro. */
const MARCA = 8000001;
export const temExemplo = () => ["cena", "criatura", "personagem"].some((t) => doc(t, MARCA));

const buscar = async (nome, tipo) => {
  const r = await fetch(PASTA + nome);
  if (!r.ok) throw new Error("Não consegui baixar a aventura de exemplo.");
  return new File([await r.blob()], nome, { type: tipo });
};
async function recortar(f, [x, y, l, a]) {
  const b = await createImageBitmap(f, x, y, l, a), c = new OffscreenCanvas(l, a);
  c.getContext("2d").drawImage(b, 0, 0);
  b.close();
  return new File([await c.convertToBlob({ type: "image/webp", quality: 0.9 })], "retrato.webp", { type: "image/webp" });
}

let carregando = false;
export async function carregarExemplo() {
  if (carregando || temExemplo()) return;
  carregando = true;
  try {
    avisar("Montando a aventura de exemplo…", 6000);
    const [docs, ...arquivos] = await Promise.all([fetch(PASTA + "aventura.json").then((r) => r.json()), ...IMAGENS.map((n) => buscar(`${n}.webp`, "image/webp")), ...SONS.map((n) => buscar(`${n}.mp3`, "audio/mpeg"))]);
    const imagens = new Map(IMAGENS.map((n, i) => [n, arquivos[i]])), sons = new Map();
    // Quem já joga tem as próprias sessões: as do exemplo confundiriam a contagem.
    const entram = docs.filter((d) => !(todos("sessao").length && ["sessao", "nota"].includes(d.doc)));
    await Promise.all([
      ...SONS.map(async (n, i) => sons.set(n, await subir(arquivos[IMAGENS.length + i], `${n}.mp3`))),
      ...entram.filter((d) => d.campos["@imagem"]).map(async ({ campos }) => {
        const { "@imagem": nome, recorte, retrato, rosto } = campos;
        for (const c of ["@imagem", "recorte", "retrato", "rosto"]) delete campos[c];
        const f = imagens.get(nome);
        Object.assign(campos, await subirImagem(recorte ? await recortar(f, recorte) : f, { retrato: !!retrato, rosto }));
      }),
    ]);
    const agora = Date.now();
    const trocar = (v) => typeof v === "string" ? (v.startsWith("@arquivo:") ? sons.get(v.slice(9)) : v === "@hoje" ? new Date().toLocaleDateString("pt-BR") : v === "@agora" ? agora : v)
      : Array.isArray(v) ? v.map(trocar) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trocar(x)])) : v;
    const prontos = entram.map((d) => ({ ...d, campos: trocar(d.campos) }));
    if (!doc("config", 0)?.nivel) prontos.push({ doc: "config", id: 0, campos: { nivel: 3 } });
    if (gravarVarios(prontos)) avisar(`Pronto. Abra a cena “O cais ao anoitecer” e clique em Começar esta cena.${mesa.jogadores.length ? " Em Gente, escolha quem joga cada personagem." : ""}`, 9000);
  } catch (e) { avisar(e.message || "Não consegui montar o exemplo. Tente de novo."); }
  carregando = false;
}
export async function tirarExemplo() {
  if (doc("combate", 0)) return avisar("Encerre a luta antes de tirar o exemplo.");
  if (!(await confirmar("Tirar o exemplo", "Saem a vila de Remanso, os três personagens, os mapas e os sons do exemplo. O que você criou continua.", "Tirar"))) return;
  const docs = await fetch(PASTA + "aventura.json").then((r) => r.json()).catch(() => null);
  if (!docs) return avisar("Não consegui abrir a lista do exemplo. Tente de novo.");
  const mapasDele = new Set(docs.filter((d) => d.doc === "imagem").map((d) => d.id));
  const sai = new Set(docs.map((d) => `${d.doc},${d.id}`)), foi = (t, id) => id != null && sai.has(`${t},${id}`);
  // O que está na tela e tocando também para, se for do exemplo.
  const p = palco(), som = doc("som", 0) || {};
  if (foi("cena", p.cena) || (p.modo === "mapa" && foi("imagem", p.mapa)) || (p.modo === "imagem" && foi("imagem", p.imagem))) comPalco({ modo: "nada", mapa: null, imagem: null, cena: null, particulas: null, titulo: "", texto: "" });
  gravar("som", 0, { ...(foi("clima", som.musica?.clima) && { musica: null }), ambientes: (som.ambientes || []).filter((a) => !foi("ambiente", a.id)) });
  const presas = [...todos("peca").filter((x) => mapasDele.has(x.mapa)).map((x) => ["peca", x.id]), ...todos("nota").filter((n) => foi("sessao", n.sessao)).map((n) => ["nota", n.id])];
  const alvos = new Map([...docs.map((d) => [d.doc, d.id]), ...presas].filter(([t, id]) => doc(t, id)).map((a) => [a.join(), a]));
  remover(...alvos.values());
  avisar("O exemplo saiu da mesa.");
}
