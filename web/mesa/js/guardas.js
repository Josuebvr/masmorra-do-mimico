/* Inimigos à espera nas salas de um mapa do gerador. Ficam escondidos dos jogadores até alguém do grupo ter linha de vista para eles:
   aí o servidor os revela (src/mesa/luz.rs) e o mestre ganha o botão de começar a luta. */

import { doc, gravarVarios, remover, todos } from "./conexao.js";
import { novoId } from "./base.js";
import { vivos } from "./baus.js";
import { bestiario } from "./prontos.js";
import { trazer } from "./bestiario.js";
import { sortear } from "./encontros.js";
import { nivelDe } from "./niveis.js";
import { objetoEm, regiaoEm } from "../../mapas/js/gerar.js";

export const QUANTOS = [["0", "Sem inimigos"], ["1", "Poucos inimigos"], ["2", "Inimigos em metade das salas"], ["3", "Inimigos por todo lado"]];
const PARTE = [0, 0.25, 0.5, 0.8];
const lugarDe = (m) => ("THU".includes(m.tipo) ? "Cidade" : m.tema === "G" || m.tema === "N" ? "Gelo" : { M: "Cripta", C: "Caverna", F: "Floresta", E: "Estrada", A: "Floresta" }[m.tipo] || "Cidade");

/** Casas livres juntas, para `n` criaturas de tamanhos variados. Quem não cabe fica de fora. */
function lugares(m, sala, tamanhos, acaso) {
  const livres = [], usada = new Set();
  for (let y = 0; y < m.A; y++) for (let x = 0; x < m.L; x++) if (regiaoEm(m, x, y) === sala && !objetoEm(m, x, y)) livres.push([x, y]);
  if (!livres.length) return [];
  const livre = new Set(livres.map(([x, y]) => `${x},${y}`)), [cx, cy] = livres[Math.floor(acaso() * livres.length)];
  livres.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy));
  return tamanhos.map((n) => {
    const casas = ([x, y]) => Array.from({ length: n * n }, (_, i) => `${x + (i % n)},${y + Math.floor(i / n)}`), onde = livres.find((c) => casas(c).every((k) => livre.has(k) && !usada.has(k)));
    if (!onde) return null;
    casas(onde).forEach((k) => usada.add(k));
    return { x: +((onde[0] + n / 2) / m.L).toFixed(5), y: +((onde[1] + n / 2) / m.A).toFixed(5) };
  });
}

/** Sorteia quem mora em cada sala: uma turma só, mais forte na sala mais distante da entrada. Só conta, sem gravar. */
export function sortearGuardas(b, m, quanto, niveis, acaso = Math.random) {
  const salas = m.salas.map((s, n) => ({ s, n })).filter(({ s, n }) => !s.corredor && n > 0), v = [];
  if (!salas.length || !quanto) return v;
  const fundo = salas.at(-1), resto = salas.slice(0, -1).map((x) => [acaso(), x]).sort((a, c) => a[0] - c[0]).map((x) => x[1]), n = Math.max(1, Math.round(salas.length * PARTE[quanto]));
  const lugar = lugarDe(m);
  let tema = "";
  for (const { s, n: sala } of [fundo, ...resto.slice(0, n - 1)]) {
    const ideia = sortear(b, { niveis, dificuldade: s === fundo.s ? 1 : 0, lotacao: Math.min(6, Math.max(2, niveis.length)), ...(tema ? { tema } : { lugar }) }, acaso);
    if (!ideia) continue;
    tema ||= ideia.tema.nome;
    const gente = ideia.lista.flatMap(([id, k]) => Array(k).fill(id)), onde = lugares(m, sala, gente.map((id) => Math.max(1, b.porId.get(id).casas || 1)), acaso);
    const dentro = gente.map((id, i) => onde[i] && { id, ...onde[i] }).filter(Boolean);
    if (dentro.length) v.push({ sala: s.nome || `Sala ${s.id}`, dentro });
  }
  return v;
}

/** Põe no mapa. Devolve em quantas salas há alguém. */
export async function porGuardas(mapa, m, quanto) {
  const b = quanto > 0 && await bestiario();
  if (!b) return 0;
  const grupo = vivos(), niveis = grupo.length ? grupo.map(nivelDe) : Array(4).fill(doc("config", 0)?.nivel || 1), salas = sortearGuardas(b, m, quanto, niveis), id = novoId(), docs = [];
  for (const { sala, dentro } of salas) for (const { id: qual, x, y } of dentro) {
    const criatura = trazer(b.porId.get(qual)), c = b.porId.get(qual);
    docs.push({ doc: "peca", id: id + docs.length, campos: { mapa, criatura, nome: c.nome_publico || c.nome, retrato: c.retrato ?? null, lado: "Inimigo", casas: c.casas || 1, x, y, revelada: false, espera: true, bando: sala } });
  }
  return docs.length && gravarVarios(docs) ? salas.length : 0;
}
/** O mapa do gerador, refeito pelo código que fica nas notas. Nada se o mapa veio de uma imagem. */
export async function mapaGerado(id) {
  const codigo = doc("imagem", id)?.notas?.match(/gerador de mapas\. Código: ([\w-]+)/)?.[1];
  if (!codigo) return null;
  const { gerar, lerCodigo } = await import("../../mapas/js/gerar.js");
  return lerCodigo(codigo) ? gerar(codigo) : null;
}

const doMapa = (mapa) => todos("peca").filter((p) => p.mapa === mapa && p.bando && p.participante == null);
export const esperando = (mapa) => doMapa(mapa).filter((p) => p.espera);
export const tirarGuardas = (mapa) => remover(...esperando(mapa).map((p) => ["peca", p.id]));
/** Quem já foi visto e ainda não luta, por sala: { bando, pecas, criaturas: [[id, n]] }. */
export function avistados(mapa) {
  const v = new Map();
  for (const p of doMapa(mapa)) if (!p.espera && p.revelada !== false && doc("criatura", p.criatura)) { if (!v.has(p.bando)) v.set(p.bando, []); v.get(p.bando).push(p); }
  return [...v].map(([bando, pecas]) => { const conta = new Map(); pecas.forEach((p) => conta.set(p.criatura, (conta.get(p.criatura) || 0) + 1)); return { bando, pecas, criaturas: [...conta] }; });
}
