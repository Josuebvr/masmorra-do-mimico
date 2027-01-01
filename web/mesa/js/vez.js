/* "O que posso fazer agora?": a faixa da vez de quem joga, com o movimento, a ação e a ação bônus.
   O que já foi usado fica apagado. Quem confere é o servidor (src/mesa/juiz.rs e turno.rs). */

import { enviar, mesa } from "./conexao.js";
import { botao, dialogo, h, marcasMorte, pintar } from "./base.js";
import { emMetros } from "./mapa.js";
import { aliados, atacar, golpeDe, oQueRola } from "./alvo.js";
import { rosto } from "./arquivos.js";
import { conjurar, espacosDe, sobra } from "./conjurar.js";
import { poderesDe } from "./classes.js";
import { nivelDe } from "./niveis.js";
import { pvDe } from "./mira.js";
import { grimorio } from "./prontos.js";

const OUTRAS = [["Esquivar", "Até a sua próxima vez, atacam você com desvantagem."], ["Desengajar", "Sai de perto dos inimigos sem levar ataque de oportunidade."], ["Ajudar", "Um aliado ganha vantagem no próximo teste ou ataque."], ["Esconder-se", "Teste de Furtividade, CD 15, atrás de alguma coisa."],
  ["Usar um item", "Um objeto mágico, uma alavanca. Beber ou dar uma poção é ação bônus."], ["Procurar", "Teste de Percepção, Intuição, Medicina ou Sobrevivência."], ["Estudar", "Teste de Arcanismo, História, Natureza ou Religião para lembrar de algo."], ["Influenciar", "Conversar, enganar ou assustar alguém."], ["Preparar", "Diga o que espera acontecer e o que fará. Usa a sua reação depois."]];
const LEVES = /adaga|espada curta|machadinha|cimitarra|foice curta|martelo leve|clava leve|porrete/i;

let livro = null, aba = null, daVez = "";
const marcar = (qual, com, gasto) => enviar({ tipo: "turno", qual, com, ...(gasto && { recurso: gasto }) });

/** Os poderes que o servidor faz por inteiro. `em`: pode ser em outra pessoa. `quanto`: gasta de uma reserva. */
export const PODERES = Object.fromEntries([["Retomar o Fôlego"], ["Surto de Adrenalina"], ["Fúria"], ["Integridade Corporal"], ["Incansável"], ["Centelha Divina", { em: true }], ["Imposição das Mãos", { em: true, quanto: true }]].map(([nome, x]) => [nome, { nome, ...x }]));
const reserva = (p, nome) => { const r = (p.ficha?.recursos || []).find((x) => x[0].startsWith(nome + ":")), total = +r?.[0].match(/(\d+)/)?.[1] || 0; return Math.max(0, total - (p.gastos?.[r?.[0]] || 0)); };

/** Conta o que o poder faz, pergunta em quem, se for o caso, e usa. */
export async function usarPoder(p, nome, recurso = null, livres = 1) {
  const poder = PODERES[nome], texto = poderesDe(p.ficha || {}, nivelDe(p)).find(([n]) => n === (nome === "Centelha Divina" ? "Canalizar Divindade" : nome))?.[1] || "", lista = poder?.em ? aliados() : [], tem = poder?.quanto ? reserva(p, nome) : 0;
  const st = { em: p.id, quanto: Math.min(tem, Math.max(1, p.ferimento || 0)) };
  const sim = await dialogo(nome, (fechar) => {
    const caixa = h("div", { classe: "secoes" });
    const repintar = () => pintar(caixa, texto && h("p", null, texto), recurso && h("p", { classe: "dica" }, livres > 0 ? `${livres === 1 ? "Resta 1 uso" : `Restam ${livres} usos`}.` : "Sem usos agora. Volta com descanso."),
      lista.length > 1 && h("div", { classe: "gente-xp alvos", role: "group", "aria-label": "Quem recebe" }, lista.map((a) => h("button", { type: "button", chave: "p" + a.personagem, "aria-pressed": String(st.em === a.personagem), onclick: () => { st.em = a.personagem; repintar(); } }, rosto(a.mini, a.nome, a.cor), h("span", null, a.nome, a.personagem === p.id && " (você)")))),
      poder?.quanto && h("label", { classe: "campo" }, h("span", null, `Quantos PV? A reserva tem ${tem}.`), h("input", { type: "number", min: 1, max: tem, valor: st.quanto, oninput: (e) => { st.quanto = +e.target.value; } })),
      h("div", { classe: "dialogo-botoes" }, botao("Agora não", () => fechar()), botao("Usar", () => fechar(true), { classe: "principal", disabled: (!!recurso && livres < 1) || (!!poder?.quanto && !tem) })));
    repintar();
    return caixa;
  });
  if (!sim) return;
  if (poder) enviar({ tipo: "personagem", id: p.id, acao: "poder", nome, ...(st.em !== p.id && { em: st.em }), ...(poder.quanto && { quanto: Math.trunc(st.quanto) || 1 }) });
  else marcar("bonus", nome, recurso && recurso[0]);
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
    if (nome === "Imposição das Mãos") { const n = reserva(p, nome); v.push([nome, `${n} na reserva`, () => usarPoder(p, nome), n > 0]); continue; }
    const r = (f.recursos || []).find((x) => x[0] === nome || (nome === "Foco do Monge" && x[0] === "Pontos de Foco")), livres = r ? Math.max(0, r[1] - (p.gastos?.[r[0]] || 0)) : 1;
    v.push([nome, r ? (livres ? `${livres} de ${r[1]}` : "sem usos") : "", () => usarPoder(p, nome, r, livres), livres > 0]);
  }
  for (const l of f.magia?.lista || []) if (/^Ação Bônus/.test(livro?.achar(l[1])?.tempo || "")) v.push([l[1], l[0] === "Truque" ? "truque" : `magia de ${l[0]} círculo`, () => conjurar(p, l), sobra(p, l)]);
  const pocao = (f.equipamento || []).find((t) => /poç(ão|ões).*cura/i.test(t)), dados = /suprema/i.test(pocao) ? "10d4+20" : /superior/i.test(pocao) ? "8d4+8" : /maior/i.test(pocao) ? "4d4+4" : "2d4+2";
  if (pocao) v.push([pocao, `beber ou dar, cura ${dados}`, () => atacar({ personagem: p.id, nome: pocao.replace(/^\d+ /, ""), efeito: dados, cura: true, bonus: null, item: pocao, gasta: "bonus" }), true]);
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
  const passar = botao("Passar a vez", () => enviar({ tipo: "passar_vez", vez: k.vez }), { classe: "principal" }), titulo = h("div", { classe: "cresce" }, h("b", null, "Sua vez", varios && `: ${p.nome}`));
  // Caído, a única coisa da vez é o teste, e ele já saiu.
  if (pvDe(p) === 0) return h("section", { classe: "vez", "aria-label": "Sua vez" }, h("div", { classe: "linha" }, titulo, passar),
    h("div", { classe: "linha" }, h("p", { classe: "dica cresce" }, (p.falhas || 0) >= 3 ? `${p.nome} morreu.` : (p.sucessos || 0) >= 3 ? `${p.nome} está estável, a 0 PV.` : `${p.nome} está a 0 PV. O teste contra a morte desta vez já foi rolado.`), marcasMorte([p.sucessos || 0, p.falhas || 0])));
  const total = k.ataques || 1, falta = k.golpes > 0 && k.golpes < total, acaoLivre = !k.acao || falta, bonus = bonusDe(p, k, poderes), sobram = k.limite == null ? null : Math.max(0, k.limite - (k.andou || 0));
  const qual = aba || (acaoLivre || !bonus.length || k.bonus ? "acao" : "bonus"), surto = (f.recursos || []).find((r) => r[0] === "Surto de Ação"), surtos = surto ? surto[1] - (p.gastos?.[surto[0]] || 0) : 0;
  const ficha = (id, nome, nota, livre) => h("button", { type: "button", role: "tab", "aria-selected": String(qual === id), classe: livre ? "livre" : "gasta", onclick: () => { aba = id; repintar(); } }, h("b", null, nome), h("span", null, nota));
  const usada = (com) => com && h("p", { classe: "dica" }, `Já usada: ${com}.`), gasta = ([nome, nota, f, da = true], livre) => carta([nome, nota, f, da && livre]);
  const armas = (f.ataques || []).map(golpeDe).filter(Boolean).filter((g) => g.nome !== "Ataque Furtivo" || k.furtivo != null);
  const magias = (f.magia?.lista || []).filter((l) => !/^(Ação Bônus|Reação)/.test(livro?.achar(l[1])?.tempo || "") && sobra(p, l)).length, espacos = espacosDe(p).reduce((s, e) => s + e.livres, 0);
  return h("section", { classe: "vez", "aria-label": "Sua vez" },
    h("div", { classe: "linha" }, titulo, passar),
    h("div", { classe: "vez-abas", role: "tablist", "aria-label": "O que dá para fazer" },
      ficha("andar", "Movimento", sobram == null ? "livre" : sobram > 0 ? `restam ${emMetros(sobram)}` : "acabou", sobram == null || sobram > 0),
      ficha("acao", "Ação", falta ? `ataque ${k.golpes + 1} de ${total}` : k.acao ? "usada" : "livre", acaoLivre),
      ficha("bonus", "Ação bônus", k.bonus ? "usada" : bonus.length ? "livre" : "nada seu usa", !k.bonus && bonus.length > 0)),
    k.acao && !falta && surtos > 0 && botao("Surto de Ação: agir de novo", () => { aba = "acao"; marcar("acao", "", "Surto de Ação"); }, { classe: "ouro" }),
    qual === "andar" ? h("div", { classe: "secoes", chave: "andar" }, h("p", { classe: "dica" }, `Andou ${emMetros(k.andou || 0)}${k.limite != null ? ` de ${emMetros(k.limite)}` : ""}. Arraste a sua peça no mapa, ou use as setas.`),
      k.limite != null && h("div", { classe: "linha" }, botao("Correr", () => enviar({ tipo: "correr", vezes: k.corridas + 1 }), { title: "Usa a ação do turno e soma o deslocamento de novo", disabled: !!k.acao }), k.corridas > 0 && /^Correr/.test(k.acao) && botao("Não correr", () => enviar({ tipo: "correr", vezes: k.corridas - 1 }))))
      : qual === "acao" ? [falta ? h("p", { classe: "dica" }, `Você ainda tem ${total - k.golpes === 1 ? "1 ataque" : `${total - k.golpes} ataques`} nesta ação.`) : usada(k.acao),
        h("div", { classe: "vez-armas", role: "group", "aria-label": "Ações" }, armas.map((g) => gasta([g.nome, oQueRola(g).replace(" para acertar", ""), () => atacar({ personagem: p.id, ...g })], acaoLivre || g.nome === "Ataque Furtivo")),
          f.magia?.lista?.length > 0 && carta(["Magias", [`${magias} ${magias === 1 ? "possível" : "possíveis"}`, espacosDe(p).length > 0 && `${espacos} ${espacos === 1 ? "espaço livre" : "espaços livres"}`].filter(Boolean).join(" · "), verMagias]),
          gasta(["Outra ação", "esquivar, ajudar, esconder…", outraAcao], !k.acao))]
      : [usada(k.bonus), bonus.length ? h("div", { classe: "vez-armas", role: "group", "aria-label": "Ações bônus" }, bonus.map((b) => gasta(b, !k.bonus))) : h("p", { classe: "dica" }, "Nenhum poder, magia ou poção sua usa ação bônus.")]);
}
