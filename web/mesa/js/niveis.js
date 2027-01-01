/* Níveis e XP pelas regras de 2024: as tabelas, e o que o mestre e o jogador veem delas.
   Quem soma o XP e sobe o nível é o servidor (src/mesa/progresso.rs). */

import { doc, enviar, mesa, ouvir } from "./conexao.js";
import { botao, dialogo, h, sinal } from "./base.js";
import { abrirSubida, faltaEscolher } from "./subida.js";
import { LIMIARES } from "./tabelas.js";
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

export async function subirDeNivel(p, mestre = false) {
  const nivel = nivelDe(p), novo = nivel + 1, f = p.ficha || {}, con = Math.floor(((f.atributos?.CON ?? 10) - 10) / 2);
  const lados = +(/^\s*\d+\s*d\s*(\d+)\s*$/.exec(f.dv || "")?.[1] || 0), extra = f.pvNivel || 0, fixo = Math.max(1, lados / 2 + 1 + con) + extra;
  const como = await dialogo(`${p.nome}: nível ${novo}`, (fechar) => [
    mestre && !podeSubir(p) && h("p", { classe: "dica" }, `Ainda faltam ${mil(LIMIARES[nivel] - xpDe(p))} XP. Se subir agora, o XP vai para ${mil(LIMIARES[nivel])}.`),
    lados ? h("p", null, "Quantos PV a mais?") : h("p", null, "A ficha não tem um dado de vida só, como 3d8. O nível sobe, e os PV você acerta na ficha."),
    h("div", { classe: "dialogo-botoes meio" }, lados
      ? [botao(`Rolar 1d${lados}${con + extra ? sinal(con + extra) : ""}`, () => fechar("rolar")), botao(`Fixo: +${fixo} PV`, () => fechar("fixo"), { classe: "principal" })]
      : botao(`Subir para o nível ${novo}`, () => fechar("fixo"), { classe: "principal" })),
    h("p", { classe: "dica" }, "Poderes, contadores, magias e proficiência entram sozinhos na ficha. Em seguida você vê o que mudou e faz as escolhas do nível."),
  ]);
  if (!como || !enviar({ tipo: "personagem", id: p.id, acao: "subir_nivel", rolar: como === "rolar" }) || !mestre) return;
  // A tela de quem joga abre sozinha quando o nível muda (jogador.js). A do mestre, só para quem ele subiu.
  const parar = ouvir("docs", (t) => { if (t.has("personagem") && doc("personagem", p.id)?.nivel === novo) { parar(); abrirSubida(p.id, true); } });
  setTimeout(parar, 8000);
}

/** A faixa de XP da ficha. */
export function progresso(p, mestre) {
  const nivel = nivelDe(p), sobe = podeSubir(p), g = p.ganho;
  return h("section", { classe: "ficha-xp" }, barraXp(p),
    sobe && !mesa.ver && (mestre || mesa.visao.config?.subir_sozinho !== false
      ? botao(`Subir para o nível ${nivel + 1}`, () => subirDeNivel(p, mestre), { classe: "principal" })
      : h("p", null, `Você já tem XP para o nível ${nivel + 1}. Combine com o mestre quando subir.`)),
    faltaEscolher(p) > 0 && !mesa.ver && botao(faltaEscolher(p) > 1 ? `Fazer ${faltaEscolher(p)} escolhas do nível` : "Fazer a escolha do nível", () => abrirSubida(p.id, mestre), { classe: "ouro" }),
    !sobe && h("small", null, nivel < 20 && `Faltam ${mil(LIMIARES[nivel] - xpDe(p))} XP`, g && `${nivel < 20 ? " · " : ""}último: ${comSinal(g.n)}${g.motivo ? `, ${g.motivo}` : ""}`));
}
