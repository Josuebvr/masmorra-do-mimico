/* Níveis e XP pelas regras de 2024: as tabelas, e o que o mestre e o jogador veem delas.
   Quem soma o XP e sobe o nível é o servidor (src/mesa/progresso.rs). */

import { doc, enviar, mesa } from "./conexao.js";
import { botao, dialogo, h, sinal } from "./base.js";
import { chegam } from "./escolhas.js";
import { LIMIARES } from "./tabelas.js";
import { maiorCirculo, quantasMagias } from "./magias.js";
import { classeDe } from "./equipamento.js";
export * from "./tabelas.js";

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
function lembretes(novo, f) {
  const novas = chegam(f, novo), classe = classeDe(f), q = quantasMagias(classe, novo), antes = quantasMagias(classe, novo - 1), circulo = maiorCirculo(classe, novo);
  return [
    novas.length && `Entra sozinho na ficha: ${novas.join(", ")}.`,
    q && `Magias: ${q.truques ? `${q.truques} truques e ` : ""}${q.magias} preparadas${q.magias + q.truques > antes.magias + antes.truques ? `, ${q.magias + q.truques - antes.magias - antes.truques} a mais` : ""}. ${circulo > maiorCirculo(classe, novo - 1) ? `Chegou o ${circulo}º círculo!` : `Até o ${circulo}º círculo.`} Use Escolher magias, na ficha.`,
    `Escolha as novidades da sua classe neste nível: características${q ? " e espaços de magia" : ""}.`,
    novo === 3 && !novas.length && "No nível 3 toda classe escolhe a subclasse.",
    [4, 8, 12, 16].includes(novo) && "Escolha um talento ou aumente atributos. Se o modificador de Constituição subir, some 1 PV por nível.",
    novo === 19 && "Escolha uma dádiva épica.",
    [5, 11, 17].includes(novo) && "Os truques de dano ficam mais fortes.",
    [5, 9, 13, 17].includes(novo) && "A proficiência aumentou: some 1 ao bônus dos ataques, à CD e ao ataque de magia escritos na ficha. Os poderes usados tantas vezes quanto a proficiência ganham mais um uso.",
  ].filter(Boolean);
}
export async function subirDeNivel(p, mestre = false) {
  const nivel = nivelDe(p), novo = nivel + 1, f = p.ficha || {}, con = Math.floor(((f.atributos?.CON ?? 10) - 10) / 2);
  const lados = +(/^\s*\d+\s*d\s*(\d+)\s*$/.exec(f.dv || "")?.[1] || 0), extra = f.pvNivel || 0, fixo = Math.max(1, lados / 2 + 1 + con) + extra;
  const como = await dialogo(`${p.nome}: nível ${novo}`, (fechar) => [
    mestre && !podeSubir(p) && h("p", { classe: "dica" }, `Ainda faltam ${mil(LIMIARES[nivel] - xpDe(p))} XP. Se subir agora, o XP vai para ${mil(LIMIARES[nivel])}.`),
    lados ? h("p", null, "Quantos PV a mais?") : h("p", null, "A ficha não tem um dado de vida só, como 3d8. O nível sobe, e os PV você acerta na ficha."),
    h("div", { classe: "dialogo-botoes meio" }, lados
      ? [botao(`Rolar 1d${lados}${con + extra ? sinal(con + extra) : ""}`, () => fechar("rolar")), botao(`Fixo: +${fixo} PV`, () => fechar("fixo"), { classe: "principal" })]
      : botao(`Subir para o nível ${novo}`, () => fechar("fixo"), { classe: "principal" })),
    h("h3", null, "Depois, na ficha"),
    h("ul", { classe: "lembretes" }, lembretes(novo, f).map((t) => h("li", null, t))),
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
