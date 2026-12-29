/* Níveis e XP pelas regras de 2024: as tabelas, e o que o mestre e o jogador veem delas.
   Quem soma o XP e sobe o nível é o servidor (src/mesa/progresso.rs). */

import { doc, enviar, mesa } from "./conexao.js";
import { botao, dialogo, h, sinal } from "./base.js";

/** XP total para estar em cada nível, do 1 ao 20. */
export const LIMIARES = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];
/** XP por personagem de um desafio de dificuldade baixa, moderada e alta, do nível 1 ao 20. */
export const ORCAMENTO = [[50, 75, 100], [100, 150, 200], [150, 225, 400], [250, 375, 500], [500, 750, 1100], [600, 1000, 1400], [750, 1300, 1700], [1000, 1700, 2100], [1300, 2000, 2600], [1600, 2300, 3100], [1900, 2900, 4100], [2200, 3700, 4700], [2600, 4200, 5400], [2900, 4900, 6200], [3300, 5400, 7800], [3800, 6100, 9800], [4500, 7200, 11700], [5000, 8700, 14200], [5500, 10700, 17200], [6400, 13200, 22000]];
/** XP de uma criatura pelo nível de desafio. */
export const XP_POR_ND = { 0: 10, "1/8": 25, "1/4": 50, "1/2": 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000, 22: 41000, 23: 50000, 24: 62000, 25: 75000, 26: 90000, 27: 105000, 28: 120000, 29: 135000, 30: 155000 };
export const NDS = Object.keys(XP_POR_ND).sort((a, b) => XP_POR_ND[a] - XP_POR_ND[b]);

export const mil = (n) => n.toLocaleString("pt-BR");
export const comSinal = (n) => (n > 0 ? "+" : "−") + mil(Math.abs(n));
export const nivelDe = (p) => Math.min(20, p.nivel || doc("config", 0)?.nivel || 1);
export const xpDe = (p) => p.xp ?? LIMIARES[nivelDe(p) - 1];
export const podeSubir = (p) => nivelDe(p) < 20 && xpDe(p) >= LIMIARES[nivelDe(p)];

export function barraXp(p) {
  const nivel = nivelDe(p), xp = xpDe(p), de = LIMIARES[nivel - 1], ate = LIMIARES[nivel];
  const parte = ate == null ? 1 : Math.min(1, Math.max(0, (xp - de) / (ate - de)));
  const texto = ate == null ? `Nível 20 · ${mil(xp)} XP` : `Nível ${nivel} · ${mil(xp)} / ${mil(ate)} XP`;
  return h("div", { classe: "barra xp", role: "img", "aria-label": texto }, h("i", { estilo: { width: `${Math.round(parte * 100)}%` } }), h("span", null, texto));
}

/** O que muda no nível novo, além do que o servidor já faz sozinho. */
function lembretes(novo) {
  return [
    "Escolha as novidades da sua classe neste nível: características, magias preparadas e espaços de magia.",
    novo === 3 && "No nível 3 toda classe escolhe a subclasse.",
    [4, 8, 12, 16].includes(novo) && "Escolha um talento ou aumente atributos. Se o modificador de Constituição subir, some 1 PV por nível.",
    novo === 19 && "Escolha uma dádiva épica.",
    [5, 11, 17].includes(novo) && "Os truques de dano ficam mais fortes.",
    [5, 9, 13, 17].includes(novo) && "A proficiência aumentou: some 1 ao bônus dos ataques, à CD e ao ataque de magia escritos na ficha.",
  ].filter(Boolean);
}
export async function subirDeNivel(p, mestre = false) {
  const nivel = nivelDe(p), novo = nivel + 1, f = p.ficha || {}, con = Math.floor(((f.atributos?.CON ?? 10) - 10) / 2);
  const lados = +(/^\s*\d+\s*d\s*(\d+)\s*$/.exec(f.dv || "")?.[1] || 0), fixo = Math.max(1, lados / 2 + 1 + con);
  const como = await dialogo(`${p.nome}: nível ${novo}`, (fechar) => [
    mestre && !podeSubir(p) && h("p", { classe: "dica" }, `Ainda faltam ${mil(LIMIARES[nivel] - xpDe(p))} XP. Se subir agora, o XP vai para ${mil(LIMIARES[nivel])}.`),
    lados ? h("p", null, "Quantos PV a mais?") : h("p", null, "A ficha não tem um dado de vida só, como 3d8. O nível sobe, e os PV você acerta na ficha."),
    h("div", { classe: "dialogo-botoes meio" }, lados
      ? [botao(`Rolar 1d${lados}${con ? sinal(con) : ""}`, () => fechar("rolar")), botao(`Fixo: +${fixo} PV`, () => fechar("fixo"), { classe: "principal" })]
      : botao(`Subir para o nível ${novo}`, () => fechar("fixo"), { classe: "principal" })),
    h("h3", null, "Depois, na ficha"),
    h("ul", { classe: "lembretes" }, lembretes(novo).map((t) => h("li", null, t))),
  ]);
  if (como) enviar({ tipo: "personagem", id: p.id, acao: "subir_nivel", rolar: como === "rolar" });
}

/** A faixa de XP da ficha. */
export function progresso(p, mestre) {
  const nivel = nivelDe(p), sobe = podeSubir(p), g = p.ganho;
  return h("section", { classe: "ficha-xp" }, barraXp(p),
    sobe && !mesa.ver && (mestre || mesa.visao.config?.subir_sozinho !== false
      ? botao(`Subir para o nível ${nivel + 1}`, () => subirDeNivel(p, mestre), { classe: "principal" })
      : h("p", null, `Você já tem XP para o nível ${nivel + 1}. Combine com o mestre quando subir.`)),
    !sobe && h("small", null, nivel < 20 && `Faltam ${mil(LIMIARES[nivel] - xpDe(p))} XP`, g && `${nivel < 20 ? " · " : ""}último: ${comSinal(g.n)}${g.motivo ? `, ${g.motivo}` : ""}`));
}
