/* "O que posso fazer agora?": a faixa da vez de quem joga, com o movimento, a ação e a ação bônus.
   O servidor anota o que já foi usado (src/mesa/turno.rs). Nada aqui proíbe: quem decide é a mesa. */

import { enviar, mesa } from "./conexao.js";
import { botao, dialogo, h } from "./base.js";
import { emMetros } from "./mapa.js";
import { atacar, golpeDe, oQueRola } from "./alvo.js";
import { conjurar, espacosDe, sobra } from "./conjurar.js";
import { poderesDe } from "./classes.js";
import { nivelDe } from "./niveis.js";
import { grimorio } from "./prontos.js";

const OUTRAS = [["Esquivar", "Até a sua próxima vez, atacam você com desvantagem."], ["Desengajar", "Sai de perto dos inimigos sem levar ataque de oportunidade."], ["Ajudar", "Um aliado ganha vantagem no próximo teste ou ataque."], ["Esconder-se", "Teste de Furtividade, CD 15, atrás de alguma coisa."],
  ["Usar um item", "Uma poção para outra pessoa, um objeto mágico, uma alavanca. Beber a sua poção é ação bônus."], ["Procurar", "Teste de Percepção, Intuição, Medicina ou Sobrevivência."], ["Estudar", "Teste de Arcanismo, História, Natureza ou Religião para lembrar de algo."], ["Influenciar", "Conversar, enganar ou assustar alguém."], ["Preparar", "Diga o que espera acontecer e o que fará. Usa a sua reação depois."]];
const LEVES = /adaga|espada curta|machadinha|cimitarra|foice curta|martelo leve|clava leve|porrete/i;

let livro = null, aba = null, daVez = "";
const marcar = (qual, com, gasto) => enviar({ tipo: "turno", qual, com, ...(gasto && { recurso: gasto }) });

const quantosAtaques = (poderes) => (poderes.has("Três Ataques Extras") ? 4 : poderes.has("Dois Ataques Extras") ? 3 : poderes.has("Ataque Extra") ? 2 : 1);

/** Um poder de ação bônus: conta o que faz, gasta o uso e, se cura, já rola. */
async function usarPoder(p, nome, texto, recurso, livres) {
  const sim = await dialogo(nome, (fechar) => h("div", { classe: "secoes" }, h("p", null, texto), recurso && h("p", { classe: "dica" }, livres > 0 ? `${livres === 1 ? "Resta 1 uso" : `Restam ${livres} usos`}.` : "Sem usos agora. Volta com descanso."),
    h("div", { classe: "dialogo-botoes" }, botao("Agora não", () => fechar()), botao("Usar", () => fechar(true), { classe: "principal", disabled: !!recurso && livres < 1 }))));
  if (!sim || !marcar("bonus", nome, recurso && recurso[0])) return;
  if (nome === "Retomar o Fôlego") enviar({ tipo: "atacar", personagem: p.id, nome, efeito: `1d10+${nivelDe(p)}`, cura: true, recebe: p.id });
}

/** O que esta pessoa tem para a ação bônus: [nome, nota, o que fazer, dá para usar]. */
function bonusDe(p, k, poderes) {
  const f = p.ficha || {}, v = [], ataques = (f.ataques || []).map(golpeDe).filter(Boolean);
  const golpe = (g, nome, tira) => v.push([nome, oQueRola(tira), () => atacar({ personagem: p.id, ...tira, gasta: "bonus" }), true]);
  const leve = ataques.find((g) => g.bonus != null && LEVES.test(g.nome));
  if (leve && k.golpes > 0) golpe(leve, `Outra mão: ${leve.nome}`, poderes.has("Estilo: Duas Armas") || poderes.has("Estilo: Luta com Duas Armas") ? leve : { ...leve, efeito: leve.efeito.replace(/(\d+d\d+)\s*\+\s*\d+/, "$1") });
  const mao = poderes.has("Artes Marciais") && ataques.find((g) => /desarmado/i.test(g.nome));
  if (mao) golpe(mao, "Golpe desarmado a mais", mao);
  for (const [nome, texto] of poderes) {
    if (!/ação bônus/i.test(texto) || nome === "Artes Marciais") continue;
    const r = (f.recursos || []).find((x) => x[0] === nome || (nome === "Foco do Monge" && x[0] === "Pontos de Foco")), livres = r ? Math.max(0, r[1] - (p.gastos?.[r[0]] || 0)) : 1;
    v.push([nome, r ? (livres ? `${livres} de ${r[1]}` : "sem usos") : "", () => usarPoder(p, nome, texto, r, livres), livres > 0]);
  }
  for (const l of f.magia?.lista || []) if (/^Ação Bônus/.test(livro?.achar(l[1])?.tempo || "")) v.push([l[1], l[0] === "Truque" ? "truque" : `magia de ${l[0]} círculo`, () => conjurar(p, l), sobra(p, l)]);
  return v;
}

const carta = ([nome, nota, f, da = true]) => h("button", { type: "button", chave: nome, disabled: !da, onclick: f }, h("b", null, nome), nota && h("span", null, nota));

async function outraAcao() {
  const nome = await dialogo("Outra ação", (fechar) => h("div", { classe: "escolhas" }, OUTRAS.map(([n, t]) => h("button", { type: "button", onclick: () => fechar(n) }, h("b", null, n), h("small", null, t)))), { classe: "medio" });
  if (nome) marcar("acao", nome);
}

/** A próxima vez abre de novo em “Ação”, mesmo que seja noutra luta. */
export const fimDaVez = () => { daVez = ""; };
/** `repintar` redesenha a faixa; `verMagias` abre a aba Magias da ficha. */
export function faixaDaVez(p, { varios, repintar, verMagias }) {
  const k = mesa.visao.combate, f = p.ficha || {}, poderes = new Map(poderesDe(f, nivelDe(p)).map(([n, t]) => [n, String(t || "")]));
  if (!livro && f.magia?.lista?.length) grimorio().then((g) => { livro = g; repintar(); });
  const turno = `${k.rodada}:${p.id}`;
  if (turno !== daVez) { daVez = turno; aba = null; }
  const total = quantosAtaques(poderes), falta = k.golpes > 0 && k.golpes < total, acaoLivre = !k.acao || falta, bonus = bonusDe(p, k, poderes), sobram = k.limite == null ? null : Math.max(0, k.limite - (k.andou || 0));
  const qual = aba || (acaoLivre || !bonus.length || k.bonus ? "acao" : "bonus"), surto = (f.recursos || []).find((r) => r[0] === "Surto de Ação"), surtos = surto ? surto[1] - (p.gastos?.[surto[0]] || 0) : 0;
  const ficha = (id, nome, nota, livre) => h("button", { type: "button", role: "tab", "aria-selected": String(qual === id), classe: livre ? "livre" : "gasta", onclick: () => { aba = id; repintar(); } }, h("b", null, nome), h("span", null, nota));
  const usada = (id, com) => com && h("p", { classe: "dica linha vez-usada" }, h("span", { classe: "cresce" }, `Já usada: ${com}.`), botao("Ainda tenho", () => marcar(id, ""), { classe: "pequeno", title: "Libera de novo, se a mesa combinou assim" }));
  const magias = (f.magia?.lista || []).filter((l) => !/^(Ação Bônus|Reação)/.test(livro?.achar(l[1])?.tempo || "") && sobra(p, l)).length, espacos = espacosDe(p).reduce((s, e) => s + e.livres, 0);
  return h("section", { classe: "vez", "aria-label": "Sua vez" },
    h("div", { classe: "linha" }, h("div", { classe: "cresce" }, h("b", null, "Sua vez", varios && `: ${p.nome}`)), botao("Passar a vez", () => enviar({ tipo: "passar_vez" }), { classe: "principal" })),
    h("div", { classe: "vez-abas", role: "tablist", "aria-label": "O que dá para fazer" },
      ficha("andar", "Movimento", sobram == null ? "livre" : sobram > 0 ? `restam ${emMetros(sobram)}` : "acabou", sobram == null || sobram > 0),
      ficha("acao", "Ação", falta ? `ataque ${k.golpes + 1} de ${total}` : k.acao ? "usada" : "livre", acaoLivre),
      ficha("bonus", "Ação bônus", k.bonus ? "usada" : bonus.length ? "livre" : "nada seu usa", !k.bonus && bonus.length > 0)),
    qual === "andar" ? h("div", { classe: "secoes", chave: "andar" }, h("p", { classe: "dica" }, `Andou ${emMetros(k.andou || 0)}${k.limite != null ? ` de ${emMetros(k.limite)}` : ""}. Arraste a sua peça no mapa, ou use as setas.`),
      k.limite != null && h("div", { classe: "linha" }, botao(k.corridas ? "Correr mais" : "Correr", () => enviar({ tipo: "correr", vezes: k.corridas + 1 }), { title: "Usa a ação do turno e soma o deslocamento de novo", disabled: k.corridas >= 3 }), k.corridas > 0 && botao("Não correr", () => enviar({ tipo: "correr", vezes: k.corridas - 1 }))))
      : qual === "acao" ? [falta ? h("p", { classe: "dica" }, `Você ainda tem ${total - k.golpes === 1 ? "1 ataque" : `${total - k.golpes} ataques`} nesta ação.`) : usada("acao", k.acao),
        k.acao && !falta && surtos > 0 && botao("Surto de Ação: agir de novo", () => marcar("acao", "", "Surto de Ação"), { classe: "ouro" }),
        h("div", { classe: "vez-armas" + (acaoLivre ? "" : " apagada"), role: "group", "aria-label": "Ações" }, (f.ataques || []).map(golpeDe).filter(Boolean).map((g) => carta([g.nome, oQueRola(g).replace(" para acertar", ""), () => atacar({ personagem: p.id, ...g })])),
          f.magia?.lista?.length > 0 && carta(["Magias", [`${magias} ${magias === 1 ? "possível" : "possíveis"}`, espacosDe(p).length > 0 && `${espacos} ${espacos === 1 ? "espaço livre" : "espaços livres"}`].filter(Boolean).join(" · "), verMagias]),
          carta(["Outra ação", "esquivar, ajudar, esconder…", outraAcao]))]
      : [usada("bonus", k.bonus), bonus.length ? h("div", { classe: "vez-armas" + (k.bonus ? " apagada" : ""), role: "group", "aria-label": "Ações bônus" }, bonus.map(carta)) : h("p", { classe: "dica" }, "Nenhum poder ou magia sua usa ação bônus. Beber uma poção usa: é na aba Bolsa da ficha.")]);
}
