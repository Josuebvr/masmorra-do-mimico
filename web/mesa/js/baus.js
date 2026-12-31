/* Os baús, caixotes e barris de um mapa, do lado do mestre: nascem com o mapa, já com o que há dentro,
   e acompanham o nível do grupo enquanto ninguém os abre. */

import { doc, gravar, gravarVarios, mesa, todos } from "./conexao.js";
import { novoId } from "./base.js";
import { itens, paraSortear } from "./prontos.js";
import { classeDe } from "./equipamento.js";
import { nivelDe } from "./niveis.js";
import { RECIPIENTES, sortearAchado } from "./achados.js";

export const bausDo = (mapa) => todos("bau", (a, b) => a.y - b.y || a.x - b.x).filter((b) => b.mapa === mapa);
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
const contar = (lista) => (tipo) => lista.filter((b) => b.tipo === tipo).length;

/** Os objetos do gerador que guardam coisas viram baús de verdade. Devolve quantos. */
export async function porBaus(mapa, { objetos, L, A }) {
  const cheios = objetos.filter((o) => RECIPIENTES[o.tipo]), quantos = contar(cheios), id = novoId();
  const docs = await Promise.all(cheios.map(async (o, j) => {
    const { w, h } = RECIPIENTES[o.tipo], [larg, alt] = o.r % 2 ? [h, w] : [w, h];
    return { doc: "bau", id: id + j, campos: { mapa, tipo: o.tipo, x: +((o.x + larg / 2) / L).toFixed(5), y: +((o.y + alt / 2) / A).toFixed(5), larg, alt, ...(await encher(o.tipo, quantos(o.tipo))) } };
  }));
  return gravarVarios([...docs, { doc: "imagem", id: mapa, campos: { baus: true } }]) ? docs.length : 0;
}
/** Põe um à mão, em qualquer mapa. O desenho dele aparece por cima da imagem. */
export async function porBau(mapa, tipo, x, y) {
  const { w: larg, h: alt } = RECIPIENTES[tipo], id = novoId();
  return gravar("bau", id, { mapa, tipo, x, y, larg, alt, solto: true, ...(await encher(tipo, bausDo(mapa).filter((b) => b.tipo === tipo).length + 1)) }) ? id : null;
}
/** Enche de novo os fechados. Os que o mestre arrumou à mão ficam como estão. */
export async function encherTodos(mapa) {
  const todosDele = bausDo(mapa), quantos = contar(todosDele), docs = await Promise.all(todosDele.filter((b) => !b.aberto && !b.mao).map(async (b) => ({ doc: "bau", id: b.id, campos: await encher(b.tipo, quantos(b.tipo)) })));
  if (docs.length) gravarVarios(docs);
  return docs.length;
}

const emDia = new Map(); // mapa -> nível com que foi conferido
/** Chamado sempre que um mapa aparece. Mapas do gerador feitos antes dos baús ganham os deles pelo código,
    e os que ninguém abriu acompanham o nível do grupo. */
export async function prepararBaus(id) {
  const i = doc("imagem", id), { nivel } = grupo();
  if (!mesa.mestre || i?.tipo !== "Mapa" || emDia.get(id) === nivel) return;
  emDia.set(id, nivel);
  try {
    const codigo = !i.baus && !bausDo(id).length && i.notas?.match(/gerador de mapas\. Código: ([\w-]+)/)?.[1];
    if (codigo) {
      const { gerar, lerCodigo } = await import("../../mapas/js/gerar.js");
      if (lerCodigo(codigo)) await porBaus(id, gerar(codigo));
    } else if (bausDo(id).some((b) => !b.aberto && !b.mao && b.nivel !== nivel)) await encherTodos(id);
  } catch { emDia.delete(id); }
}
