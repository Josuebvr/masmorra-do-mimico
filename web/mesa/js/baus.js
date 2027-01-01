/* Os baús, caixotes e barris de um mapa, do lado do mestre: nascem com o mapa, já com o que há dentro,
   e acompanham o nível do grupo enquanto ninguém os abre. */

import { doc, gravar, gravarVarios, mesa, remover, todos } from "./conexao.js";
import { novoId } from "./base.js";
import { itens, paraSortear } from "./prontos.js";
import { classeDe } from "./equipamento.js";
import { nivelDe } from "./niveis.js";
import { RECIPIENTES, sortearAchado } from "./achados.js";
import { ePorta } from "./fechadura.js";

export const bausDo = (mapa) => todos("bau", (a, b) => a.y - b.y || a.x - b.x).filter((b) => b.mapa === mapa);
/** Só o que guarda alguma coisa, sem as portas. */
export const cheiosDo = (mapa) => bausDo(mapa).filter((b) => !ePorta(b));
export const vivos = () => todos("personagem").filter((p) => (p.falhas || 0) < 3);
/** O grupo de agora: nível médio, quantos são e o que sabem usar. */
function grupo() {
  const g = vivos(), classes = g.map((p) => classeDe(p.ficha));
  return { nivel: g.length ? Math.round(g.reduce((s, p) => s + nivelDe(p), 0) / g.length) : doc("config", 0)?.nivel || 1, quantos: g.length || 4, classes: classes.every(Boolean) ? classes : [] };
}
/** O que vai dentro de um recipiente deste tipo, na medida do grupo. */
export async function encher(tipo, irmaos = 1) {
  const c = await itens(), g = grupo();
  return { ...sortearAchado(tipo, { nivel: g.nivel, grupo: g.quantos, irmaos, catalogo: c && { ...paraSortear(c), classes: g.classes } }), nivel: g.nivel, aberto: false, por: null, mao: false };
}
/** Ao nascer, alguns vêm trancados. A dificuldade é a do livro, quase sempre 15. */
const tranca = (chance) => (Math.random() < chance ? { trancado: true, cd: [10, 15, 15, 15, 20][Math.floor(Math.random() * 5)] } : {});
const TRANCADOS = { bau: 1 / 3, porta: 1 / 5, grade: 2 / 5 };

const contar = (lista) => (tipo) => lista.filter((b) => b.tipo === tipo).length;

/** As portas do gerador. A secreta nasce escondida, e só aparece para os jogadores quando o mestre deixa. */
const portasDe = (mapa, { portas, L, A }, id, sortear) => portas.filter((p) => p.tipo).map((p, j) => {
  const emPe = p.em === "v", tipo = p.tipo === "grade" ? "grade" : "porta";
  return { doc: "bau", id: id + j, campos: { mapa, tipo, x: +((p.x + (emPe ? 0 : 0.5)) / L).toFixed(5), y: +((p.y + (emPe ? 0.5 : 0)) / A).toFixed(5), larg: emPe ? 0.5 : 1, alt: emPe ? 1 : 0.5, aberto: false,
    ...(p.tipo === "secreta" ? { oculto: true, solto: true } : sortear && tranca(TRANCADOS[tipo])) } };
});
/** Os objetos do gerador que guardam coisas viram baús de verdade, e as portas também. Devolve quantos.
    `sortear`: se alguns podem nascer trancados. Num mapa que já estava em jogo, não. */
export async function porBaus(mapa, { objetos, portas, L, A }, sortear = true) {
  const cheios = objetos.filter((o) => RECIPIENTES[o.tipo]), quantos = contar(cheios), id = novoId();
  const docs = await Promise.all(cheios.map(async (o, j) => {
    const { w, h } = RECIPIENTES[o.tipo], [larg, alt] = o.r % 2 ? [h, w] : [w, h];
    return { doc: "bau", id: id + j, campos: { mapa, tipo: o.tipo, x: +((o.x + larg / 2) / L).toFixed(5), y: +((o.y + alt / 2) / A).toFixed(5), larg, alt, ...(await encher(o.tipo, quantos(o.tipo))), ...(sortear && tranca(TRANCADOS[o.tipo] || 0)) } };
  }));
  docs.push(...portasDe(mapa, { portas, L, A }, id + docs.length, sortear));
  return gravarVarios([...docs, { doc: "imagem", id: mapa, campos: { baus: true, portas: true } }]) ? docs.length : 0;
}
/** Põe um à mão, em qualquer mapa. O desenho dele aparece por cima da imagem. */
export async function porBau(mapa, tipo, x, y) {
  const { w: larg, h: alt } = RECIPIENTES[tipo], id = novoId();
  return gravar("bau", id, { mapa, tipo, x, y, larg, alt, solto: true, ...(await encher(tipo, bausDo(mapa).filter((b) => b.tipo === tipo).length + 1)) }) ? id : null;
}
/** Uma porta posta à mão, já na borda da casa. */
export function porPorta(mapa, tipo, borda) {
  const id = novoId();
  return gravar("bau", id, { mapa, tipo, ...borda, solto: true, aberto: false }) ? id : null;
}
/** Enche de novo os fechados. Os que o mestre arrumou à mão ficam como estão. */
export async function encherTodos(mapa) {
  const todosDele = cheiosDo(mapa), quantos = contar(todosDele), docs = await Promise.all(todosDele.filter((b) => !b.aberto && !b.mao).map(async (b) => ({ doc: "bau", id: b.id, campos: await encher(b.tipo, quantos(b.tipo)) })));
  if (docs.length) gravarVarios(docs);
  return docs.length;
}

/** Por um tempo, um mapa novo podia ganhar os mesmos baús e portas duas vezes, um em cima do outro. Fica um de cada, de preferência o que já foi mexido. */
function tirarRepetidos(id) {
  const ficou = new Map(), sobra = [], mexido = (b) => !!(b.aberto || b.mao || b.por);
  for (const b of bausDo(id)) {
    const k = `${b.tipo} ${b.x} ${b.y}`, a = ficou.get(k);
    if (!a) ficou.set(k, b);
    else if (!mexido(b)) sobra.push(b);
    else if (!mexido(a)) { sobra.push(a); ficou.set(k, b); }
  }
  if (sobra.length) remover(...sobra.map((b) => ["bau", b.id]));
}
const emDia = new Map(); // mapa -> nível com que foi conferido
/** Chamado sempre que um mapa aparece. Mapas do gerador feitos antes dos baús, das portas ou das paredes ganham os deles pelo código,
    e os que ninguém abriu acompanham o nível do grupo. */
export async function prepararBaus(id) {
  const i = doc("imagem", id), { nivel } = grupo();
  if (!mesa.mestre || i?.tipo !== "Mapa" || emDia.get(id) === nivel) return;
  emDia.set(id, nivel);
  try {
    const semBaus = !i.baus && !cheiosDo(id).length, semParedes = !i.desenho?.paredes, codigo = (semBaus || !i.portas || semParedes) && i.notas?.match(/gerador de mapas\. Código: ([\w-]+)/)?.[1];
    if (codigo) {
      const { gerar, lerCodigo, paredesDe } = await import("../../mapas/js/gerar.js");
      const m = lerCodigo(codigo) && gerar(codigo);
      if (m && semBaus) await porBaus(id, m, false);
      else if (m && !i.portas) gravarVarios([...portasDe(id, m, novoId(), false), { doc: "imagem", id, campos: { portas: true } }]);
      if (m && semParedes) gravar("imagem", id, { desenho: { ...doc("imagem", id).desenho, paredes: paredesDe(m) } });
    }
    tirarRepetidos(id);
    if (cheiosDo(id).some((b) => !b.aberto && !b.mao && b.nivel !== nivel)) await encherTodos(id);
  } catch { emDia.delete(id); }
}
