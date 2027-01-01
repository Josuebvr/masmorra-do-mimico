/* O que o mestre põe na tela dos jogadores, e a cópia do mapa coberta de névoa que vai para eles. */

import { doc, enviar, gravar, gravarVarios, mesa, ouvir, todos } from "./conexao.js";
import { avisar, novoId } from "./base.js";
import { subir } from "./arquivos.js";
import { vagas } from "./pecas.js";
import { comporPublica, ondeMudou } from "./mapa.js";
import { prepararBaus } from "./baus.js";
import { pvDe } from "./mira.js";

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
/** Conta os pedaços e as cópias na ordem em que saem: quem recebe sabe o que cada cópia já traz. */
let ultimo = 0;
const vezDe = () => (ultimo = Math.max(Date.now(), ultimo + 1));
const fila = new Map();
export function garantirPublica(id) {
  const anterior = fila.get(id) || Promise.resolve();
  const p = anterior.catch(() => {}).then(async () => {
    const i = doc("imagem", id);
    if (!i?.desenho?.nevoa || (i.publica != null && i.publicaDe === marca(i))) return;
    const m = marca(i), ate = vezDe(), arquivo = await subir((await comporPublica(i.arquivo, i.desenho)).blob, "coberto.webp");
    gravar("imagem", id, { publica: arquivo, publicaDe: m, publicaAte: ate });
  });
  fila.set(id, p);
  return p;
}
const copiar = () => { const p = palco(); if (mesa.mestre && p.mapa != null) garantirPublica(p.mapa).catch(() => avisar("Não consegui atualizar a névoa dos jogadores.")); };
let relogio = null, prazo = 0;
/** A cópia inteira demora a subir. Se os jogadores já têm o pedaço que mudou, ela espera uma pausa nos passos, mas não para sempre. */
function atualizar(espera) {
  const agora = Date.now();
  if (relogio == null) prazo = agora + 6000;
  clearTimeout(relogio);
  relogio = setTimeout(() => { relogio = null; copiar(); }, Math.max(0, Math.min(espera, prazo - agora)));
}

/** O desenho que os jogadores já têm na tela: o que mudar daqui em diante vai aos pedaços. */
let visto = null, mandando = false;
const retrato = (id, { arquivo, desenho }) => ({ id, arquivo, salas: structuredClone(desenho.salas || []), passos: structuredClone(desenho.passos || []) });
const PEDACO_MAXIMO = 700_000; // o servidor aceita até 900 KB por mensagem
const emTexto = (blob) => new Promise((certo, falha) => { const l = new FileReader(); l.onload = () => certo(l.result); l.onerror = falha; l.readAsDataURL(blob); });
/** Manda só o pedaço em que a névoa mudou. Sem relógio no meio: numa aba em segundo plano, o navegador atrasa os relógios. */
async function remendar() {
  const id = mesa.mestre ? palco().mapa : null, i = id != null && doc("imagem", id);
  if (!i?.desenho?.nevoa) { visto = null; return; }
  if (visto?.id !== id || visto.arquivo !== i.arquivo) { visto = retrato(id, i); return atualizar(180); }
  if (mandando) return; // quem está mandando olha de novo antes de parar
  mandando = true;
  let mudou = false, foi = true;
  try {
    for (;;) {
      const d = doc("imagem", id), onde = visto?.id === id && d?.desenho && ondeMudou(visto, d.desenho, d.largura ? d.altura / d.largura : 1);
      if (!onde) break;
      visto = retrato(id, d);
      mudou = true;
      if (onde === "tudo" || (onde[2] - onde[0]) * (onde[3] - onde[1]) > 0.5) { foi = false; continue; }
      const n = vezDe(), { blob, ...lugar } = await comporPublica(d.arquivo, d.desenho, onde), dados = await emTexto(blob);
      if (dados.length > PEDACO_MAXIMO || !enviar({ tipo: "remendo", mapa: id, n, ...lugar, dados })) foi = false;
    }
  } catch { foi = false; } finally { mandando = false; }
  if (mudou || !foi) atualizar(foi ? 1500 : 180);
}
ouvir("docs", (t) => (t.has("imagem") || t.has("palco")) && remendar());
ouvir("pronto", () => { visto = null; remendar(); });
if (mesa.mestre) remendar();

/* ---------- Peças ---------- */

const mini = (id) => (id != null ? doc("imagem", id)?.mini ?? null : null);
export const rostoDe = (d) => d?.foto ?? mini(d?.retrato);
/** As peças de um mapa com tudo o que o mestre vê. */
export function pecasDoMapa(mapa) {
  const k = doc("combate", 0), vez = k?.rodada > 0 ? k.participantes.find((p) => p.id === k.vez) : null;
  return todos("peca").filter((p) => p.mapa === mapa).map((p) => {
    if (p.personagem != null) {
      const x = doc("personagem", p.personagem) || {};
      return { ...p, nome: x.nome, cor: x.cor, lado: "personagem", mini: rostoDe(x), caido: pvDe(x) === 0, ativo: vez?.personagem === p.personagem };
    }
    const x = p.participante != null && k?.participantes.find((y) => y.id === p.participante);
    if (x) return { ...p, nome: x.ficha.nome, lado: x.ficha.lado, mini: mini(p.retrato ?? x.ficha.retrato), caido: x.ficha.pv > 0 && x.ferimento >= x.ficha.pv, oculto: x.oculto, ativo: vez?.id === x.id };
    return { ...p, mini: mini(p.retrato) };
  });
}
/** Põe alguém no mapa, sem repetir, perto do centro do que o mestre está vendo. */
export function porPecas(mapa, novas, centro = [0.5, 0.5]) {
  const ja = todos("peca").filter((p) => p.mapa === mapa), i = doc("imagem", mapa) || {}, grade = { casas: 30, x: 0, y: 0, ...i.desenho?.grade }, prop = i.largura ? i.altura / i.largura : 1;
  const faltam = novas.filter((n) => !ja.some((p) => (n.personagem != null && p.personagem === n.personagem) || (n.participante != null && p.participante === n.participante)));
  if (!faltam.length) return avisar("Todos já estão neste mapa.");
  // Quem já vem com lugar fica nele; os outros enchem as casas livres em volta.
  const fixas = faltam.filter((n) => n.x != null), soltas = faltam.filter((n) => n.x == null), lugares = vagas(soltas.map((n) => n.casas || 1), centro, [...ja, ...fixas], grade, prop);
  gravarVarios(faltam.map((n, j) => ({ doc: "peca", id: novoId() + j, campos: {
    mapa, casas: 1, revelada: true, ...n,
    ...(n.x == null && { x: lugares[soltas.indexOf(n)][0], y: lugares[soltas.indexOf(n)][1] }),
  } })));
}
export const trazerTodos = (vista, largura) => enviar({ tipo: "trazer", x: vista.x, y: vista.y, largura });
