/* Ataque com alvo: durante a luta, clicar num ataque abre a escolha de quem recebe.
   O servidor rola, compara com a CA e já tira a vida. */

import { doc, enviar, mesa } from "./conexao.js";
import { avisar, botao, chave, dialogo, escolha, h, pintar, sinal } from "./base.js";
import { rosto } from "./arquivos.js";
import { rostoDe } from "./palco.js";

/** Quem está na luta e aparece para quem olha. Vazio fora de combate. */
function naLuta() {
  if (!mesa.mestre) {
    const k = mesa.visao.combate;
    return k?.rodada > 0 ? k.lista.map((p) => ({ id: p.alvo, personagem: p.personagem, nome: p.nome, mini: p.mini, cor: p.cor, lado: p.personagem != null ? "Aliado" : p.lado, caido: p.caido, nota: p.ferido && "ferido" })) : [];
  }
  const k = doc("combate", 0);
  if (!(k?.rodada > 0)) return [];
  return k.participantes.map((p) => {
    const x = p.personagem != null ? doc("personagem", p.personagem) || {} : null, max = x ? Math.max(1, x.ficha?.pv || 1) : p.ficha.pv || 0, pv = Math.max(0, max - ((x || p).ferimento || 0));
    return { id: p.id, personagem: p.personagem, nome: x ? x.nome : p.ficha.nome, mini: rostoDe(x || p.ficha), cor: x?.cor, lado: x ? "Aliado" : p.ficha.lado, caido: x ? (x.falhas || 0) >= 3 : max > 0 && pv === 0, nota: max > 0 && `${pv}/${max}` };
  });
}
export const temLuta = () => naLuta().length > 0;

const ultimos = new Map(); // quem ataca -> alvos da última vez

/** golpe: { nome, bonus?, efeito, cura?, modo?, critico?, personagem | participante, semAlvo() }.
    Fora de combate, rola como antes. */
export async function atacar(golpe) {
  const quem = golpe.personagem != null ? `p${golpe.personagem}` : `c${golpe.participante}`, lista = naLuta();
  if (!lista.length || mesa.ver) return golpe.semAlvo();
  const eu = lista.find((p) => (golpe.personagem != null ? p.personagem === golpe.personagem : p.id === golpe.participante));
  const meuLado = eu ? eu.lado : golpe.personagem != null ? "Aliado" : "Inimigo";
  const st = { alvos: new Map(), modo: golpe.modo || "normal", critico: !!golpe.critico, cura: !!golpe.cura, teste: golpe.bonus != null && golpe.teste !== false };
  const vale = (p) => st.cura || !p.caido;
  for (const id of ultimos.get(quem) || []) { const p = lista.find((x) => x.id === id); if (p && vale(p) && !st.cura) st.alvos.set(id, 1); }
  const partes = [[1, "Inteiro"], [0.5, "Metade"], [2, "Dobro"]];

  const foi = await dialogo(golpe.nome, (fechar) => {
    const caixa = h("div", { classe: "secoes" });
    const repintar = () => {
      // Primeiro quem costuma ser o alvo: o outro lado no ataque, o próprio na cura.
      const outro = (p) => (p.lado !== meuLado) !== st.cura, ordem = [...lista].sort((a, b) => outro(b) - outro(a)).filter(vale);
      const escolhidos = ordem.filter((p) => st.alvos.has(p.id));
      pintar(caixa,
        h("div", { classe: "gente-xp alvos", role: "group", "aria-label": "Alvos" }, ordem.map((p) => h("button", { type: "button", chave: "a" + p.id, classe: p.lado === "Inimigo" ? "inimigo" : "", "aria-pressed": String(st.alvos.has(p.id)), onclick: () => { st.alvos.has(p.id) ? st.alvos.delete(p.id) : st.alvos.set(p.id, 1); repintar(); } },
          rosto(p.mini, p.nome, p.cor || (p.lado === "Inimigo" ? "#f87171" : "")), h("span", null, p.nome, p === eu && (mesa.mestre ? " (quem ataca)" : " (você)"), p.nota && h("small", null, p.nota))))),
        golpe.bonus != null && golpe.efeito && golpe.magia && chave(`Com teste de ataque (${sinal(golpe.bonus)})`, st.teste, (v) => { st.teste = v; repintar(); }),
        golpe.magia && chave("É cura", st.cura, (v) => { st.cura = v; if (v) st.teste = false; repintar(); }),
        st.teste ? h("div", { classe: "segmentos", role: "group", "aria-label": "Teste de ataque" }, [["desvantagem", "Desvantagem"], ["normal", "Normal"], ["vantagem", "Vantagem"]].map(([m, t]) => h("button", { type: "button", "aria-pressed": String(st.modo === m), onclick: () => { st.modo = m; repintar(); } }, t)))
          : !st.cura && chave("Acerto crítico, dobra os dados", st.critico, (v) => { st.critico = v; }),
        golpe.efeito && !st.cura && escolhidos.length > 0 && h("ul", { classe: "simples partes-alvo" }, escolhidos.map((p) => h("li", { chave: "f" + p.id, classe: "linha" }, h("span", { classe: "cresce" }, p.nome), escolha(st.alvos.get(p.id), partes, (v) => { st.alvos.set(p.id, +v); }, { "aria-label": `Quanto do dano ${p.nome} leva` })))),
        golpe.efeito && !st.cura && escolhidos.length > 0 && h("p", { classe: "dica" }, "Metade: passou no teste ou é resistente. Dobro: vulnerável."),
        h("div", { classe: "dialogo-botoes" }, botao("Rolar sem alvo", () => fechar("solto"), { classe: "esquerda" }),
          botao(st.teste ? `Atacar ${sinal(golpe.bonus)}` : st.cura ? `Curar ${golpe.efeito}` : `Rolar ${golpe.efeito}`, () => {
            if (!escolhidos.length) return avisar(st.cura ? "Escolha quem recebe." : "Escolha o alvo.");
            fechar(escolhidos.map((p) => p.id));
          }, { classe: "principal", disabled: !escolhidos.length })));
    };
    repintar();
    return caixa;
  }, { classe: "medio" });
  if (foi === "solto") return golpe.semAlvo();
  if (!foi) return;
  if (!st.cura) ultimos.set(quem, foi);
  enviar({ tipo: "atacar", personagem: golpe.personagem ?? null, participante: golpe.participante ?? null, nome: golpe.nome, bonus: st.teste ? golpe.bonus : null, efeito: golpe.efeito || "", cura: st.cura, critico: !st.teste && st.critico, modo: st.modo, alvos: foi.map((id) => [id, st.alvos.get(id)]) });
}
