/* O sorteio do encontro rápido: escolhe um tema e soma criaturas até perto do XP que o grupo aguenta (regras de 2024).
   Só conta, sem tela, para poder ser testado fora do navegador. */

import { ORCAMENTO, XP_POR_ND } from "./tabelas.js";

export const LUGARES = ["Estrada", "Floresta", "Caverna", "Cripta", "Cidade", "Montanha", "Pântano", "Deserto", "Gelo", "Mar", "Outros planos"];
export const DIFICULDADES = ["Fácil", "Média", "Difícil"];
const valorNd = (nd) => (String(nd).includes("/") ? 1 / +nd.split("/")[1] : +nd);

export const orcamento = (niveis, dificuldade) => niveis.reduce((s, n) => s + ORCAMENTO[Math.min(20, Math.max(1, n)) - 1][dificuldade], 0);
export const temasDe = (temas, { lugar, tema }) => temas.filter((t) => (!lugar || t.lugares.includes(lugar)) && (!tema || t.nome === tema));

/** { tema, lista: [[id, n]], xp, cabe }. `cabe` é falso quando nem o melhor sorteio chegou perto do XP pedido. */
export function sortear({ temas, porId }, { niveis, dificuldade, lugar = "", tema = "", evitar = "" }, acaso = Math.random) {
  const alvo = orcamento(niveis, dificuldade), teto = alvo * 1.05, piso = alvo * 0.75;
  const maiorNd = Math.max(...niveis) + (dificuldade === 2 ? 3 : 2), lotacao = Math.min(12, Math.max(3, niveis.length * 2));
  const tirar = (n) => Math.floor(acaso() * n);
  let podem = temasDe(temas, { lugar, tema });
  if (podem.length > 1) podem = podem.filter((t) => t.nome !== evitar);
  for (let i = podem.length - 1; i > 0; i--) { const j = tirar(i + 1); [podem[i], podem[j]] = [podem[j], podem[i]]; }
  let melhor = null;
  for (const t of podem) {
    const gente = t.quem.map((id) => ({ id, xp: XP_POR_ND[porId.get(id).nd], nd: valorNd(porId.get(id).nd) })).filter((c) => c.xp <= teto && c.xp >= alvo * 0.02 && c.nd <= maiorNd);
    for (let vez = 0; gente.length && vez < 80; vez++) {
      const conta = new Map(), tipos = 1 + tirar(3);
      let resta = teto, vagas = lotacao;
      for (let k = 0; k < tipos; k++) {
        const cabem = gente.filter((c) => c.xp <= resta && !conta.has(c.id));
        if (!cabem.length || !vagas) break;
        const c = cabem[tirar(cabem.length)], max = Math.min(vagas, Math.floor(resta / c.xp));
        // O último tipo enche o que falta; os outros deixam espaço para companhia.
        const n = k === tipos - 1 ? max : 1 + tirar(Math.max(1, Math.ceil(max / 2)));
        conta.set(c.id, n);
        resta -= n * c.xp;
        vagas -= n;
      }
      const xp = teto - resta;
      if (!melhor || xp > melhor.xp) melhor = { tema: t, lista: [...conta], xp: Math.round(xp) };
      if (xp >= piso) return { ...ordenar({ tema: t, lista: [...conta], xp: Math.round(xp) }, porId), cabe: true };
    }
  }
  return melhor && { ...ordenar(melhor, porId), cabe: false };
}
/** O mais forte na frente. */
const ordenar = (e, porId) => ({ ...e, lista: e.lista.sort(([a], [b]) => valorNd(porId.get(b).nd) - valorNd(porId.get(a).nd)) });
