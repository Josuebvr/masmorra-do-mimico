/* O que o mestre põe na tela dos jogadores, e a cópia do mapa coberta de névoa que vai para eles. */

import { doc, enviar, gravar, gravarVarios, mesa, ouvir, todos } from "./conexao.js";
import { avisar, depois, novoId } from "./base.js";
import { subir } from "./arquivos.js";
import { comporPublica } from "./mapa.js";
import { prepararBaus } from "./baus.js";

export const palco = () => doc("palco", 0) || {};
export const comPalco = (campos) => gravar("palco", 0, { vez: Date.now(), escondido: false, ...campos });

export async function mostrarMapa(id) {
  if (doc("imagem", id)?.desenho?.nevoa) {
    // A cópia coberta vai primeiro: nunca se mostra o mapa antes de ela estar em dia.
    try { await garantirPublica(id); } catch { return avisar("Não consegui preparar o mapa. Tente de novo."); }
  }
  prepararBaus(id);
  comPalco({ modo: "mapa", mapa: id, titulo: "" });
}
export function mostrarImagem(id, titulo = "") {
  if (doc("imagem", id)?.tipo === "Mapa") return mostrarMapa(id);
  comPalco({ modo: "imagem", imagem: id, titulo });
}
export const mostrarTexto = (titulo, texto) => comPalco({ modo: "texto", titulo, texto });
export const esconder = (sim) => gravar("palco", 0, { escondido: sim, vez: Date.now() });

/** Página de PDF vira imagem do acervo, para poder ser mostrada de novo sem reenviar. */
export async function mostrarPagina(arquivo, nome, blob, n, largura, altura) {
  const ja = todos("imagem").find((i) => i.origem === `${arquivo}/${n}`);
  if (ja) return mostrarImagem(ja.id);
  try {
    const id = novoId();
    gravar("imagem", id, { nome: `${nome}, p. ${n}`, tipo: "Documento", arquivo: await subir(blob, "pagina.webp"), largura, altura, origem: `${arquivo}/${n}` });
    mostrarImagem(id);
    avisar("A página está na tela dos jogadores.");
  } catch (e) { avisar(e.message); }
}

/* ---------- Cópia coberta ---------- */

const marca = (i) => {
  const t = JSON.stringify([i.arquivo, i.desenho?.salas, i.desenho?.passos]);
  let n = 5381;
  for (let k = 0; k < t.length; k++) n = ((n * 33) ^ t.charCodeAt(k)) >>> 0;
  return `${t.length}-${n}`;
};
const fila = new Map();
export function garantirPublica(id) {
  const anterior = fila.get(id) || Promise.resolve();
  const p = anterior.catch(() => {}).then(async () => {
    const i = doc("imagem", id);
    if (!i?.desenho?.nevoa || (i.publica != null && i.publicaDe === marca(i))) return;
    const m = marca(i), arquivo = await subir(await comporPublica(i.arquivo, i.desenho), "coberto.webp");
    gravar("imagem", id, { publica: arquivo, publicaDe: m });
  });
  fila.set(id, p);
  return p;
}
const atualizar = depois(180, () => { const p = palco(); if (mesa.mestre && p.mapa != null) garantirPublica(p.mapa).catch(() => avisar("Não consegui atualizar a névoa dos jogadores.")); });
ouvir("docs", (t) => t.has("imagem") && atualizar());

/* ---------- Peças ---------- */

const mini = (id) => (id != null ? doc("imagem", id)?.mini ?? null : null);
export const rostoDe = (d) => d?.foto ?? mini(d?.retrato);
/** As peças de um mapa com tudo o que o mestre vê. */
export function pecasDoMapa(mapa) {
  const k = doc("combate", 0), vez = k?.rodada > 0 ? k.participantes.find((p) => p.id === k.vez) : null;
  return todos("peca").filter((p) => p.mapa === mapa).map((p) => {
    if (p.personagem != null) {
      const x = doc("personagem", p.personagem) || {};
      return { ...p, nome: x.nome, cor: x.cor, lado: "personagem", mini: rostoDe(x), caido: (x.ferimento || 0) >= (x.ficha?.pv || 1), ativo: vez?.personagem === p.personagem };
    }
    const x = p.participante != null && k?.participantes.find((y) => y.id === p.participante);
    if (x) return { ...p, nome: x.ficha.nome, lado: x.ficha.lado, mini: mini(p.retrato ?? x.ficha.retrato), caido: x.ficha.pv > 0 && x.ferimento >= x.ficha.pv, oculto: x.oculto, ativo: vez?.id === x.id };
    return { ...p, mini: mini(p.retrato) };
  });
}
/** Põe alguém no mapa, sem repetir, perto do centro do que o mestre está vendo. */
export function porPecas(mapa, novas, centro = [0.5, 0.5]) {
  const ja = todos("peca").filter((p) => p.mapa === mapa), i = doc("imagem", mapa) || {}, casas = i.desenho?.grade?.casas || 30, prop = i.largura ? i.altura / i.largura : 1;
  const faltam = novas.filter((n) => !ja.some((p) => (n.personagem != null && p.personagem === n.personagem) || (n.participante != null && p.participante === n.participante)));
  if (!faltam.length) return avisar("Todos já estão neste mapa.");
  const colunas = Math.ceil(Math.sqrt(faltam.length));
  gravarVarios(faltam.map((n, j) => ({ doc: "peca", id: novoId() + j, campos: {
    mapa, casas: 1, revelada: true, ...n,
    x: Math.min(0.98, Math.max(0.02, centro[0] + ((j % colunas) - (colunas - 1) / 2) * 1.1 / casas)), y: Math.min(0.98, Math.max(0.02, centro[1] + Math.floor(j / colunas) * 1.1 / casas / prop)),
  } })));
}
export const trazerTodos = (vista, largura) => enviar({ tipo: "trazer", x: vista.x, y: vista.y, largura });
