/* Ataques. Um botão por arma: na luta, escolhe-se o alvo e o servidor rola, compara com a CA e já tira a vida.
   Tocar num inimigo no mapa abre o mesmo caminho pelo outro lado: primeiro o alvo, depois a arma. */

import { doc, enviar, mesa, todos } from "./conexao.js";
import { avisar, botao, chave, dialogo, escolha, h, pintar, sinal } from "./base.js";
import { rosto } from "./arquivos.js";
import { rostoDe } from "./palco.js";
import { miraDaFicha, preparar, sobra } from "./conjurar.js";
import { pvMax } from "./mira.js";

/** Quem está na luta e aparece para quem olha. Vazio fora de combate. */
function naLuta() {
  if (!mesa.mestre) {
    const k = mesa.visao.combate;
    return k?.rodada > 0 ? k.lista.map((p) => ({ id: p.alvo, personagem: p.personagem, nome: p.nome, mini: p.mini, cor: p.cor, lado: p.personagem != null ? "Aliado" : p.lado, caido: p.caido, nota: p.ferido && "ferido" })) : [];
  }
  const k = doc("combate", 0);
  if (!(k?.rodada > 0)) return [];
  return k.participantes.map((p) => {
    const x = p.personagem != null ? doc("personagem", p.personagem) || {} : null, max = x ? pvMax(x) : p.ficha.pv || 0, pv = Math.max(0, max - ((x || p).ferimento || 0));
    return { id: p.id, personagem: p.personagem, nome: x ? x.nome : p.ficha.nome, mini: rostoDe(x || p.ficha), cor: x?.cor, lado: x ? "Aliado" : p.ficha.lado, caido: x ? (x.falhas || 0) >= 3 : max > 0 && pv === 0, nota: max > 0 && `${pv}/${max}` };
  });
}
export const temLuta = () => naLuta().length > 0;
export const naLutaPorId = (id) => naLuta().find((p) => p.id === id);

/* ---------- O que a ficha oferece ---------- */

const numero = (t) => parseInt(String(t).replace("−", "-"), 10);
export const bonusDe = (t) => (/^\s*[+−-]?\d+\s*$/.test(t ?? "") ? numero(t) : null);
const temDados = (t) => /\d/.test(t || "");
/** Uma linha de ataque da ficha, [nome, bônus, dano, nota], vira um golpe. Nada se não há o que rolar. */
export function golpeDe([nome, bonus, dano, nota]) {
  const b = bonusDe(bonus);
  return b == null && !temDados(dano) ? null : { nome, bonus: b, efeito: dano || "", ...(nota && { nota }) };
}
/** O texto da magia diz se é cura e se pede ataque; quem joga pode trocar na hora. */
export function dadosDaMagia([, nome, texto = ""], ataque) {
  const efeito = /três dardos, cada um/i.test(texto) ? "3d4+3" : texto.match(/\d+d\d+(?:\s*\+\s*\d+)?/)?.[0];
  // "Soma 1d4 a ataques" é um bônus em outra rolagem, e não algo que se lança em alguém.
  if (!efeito || (/\bsomam?\s+\d+d/i.test(texto) && !/causa|cura|recupera|dano/i.test(texto))) return null;
  const cura = /\b(cura|recupera)/i.test(texto) && !/dano/i.test(texto);
  return { nome, efeito, magia: true, cura, bonus: ataque, teste: ataque != null && /ataque m[áa]gico/i.test(texto) && !cura };
}
/** Os dados de uma poção de cura, ou nada se o item não devolve PV ao ser bebido. */
export const golpesDeCura = (item) => (/^potion-of-healing/.test(item?.id || "") ? item.texto.join(" ").match(/(\d+d\d+(?: \+ \d+)?) PV/)?.[1].replaceAll(" ", "") : null);
/** Os golpes de um personagem, com as magias que ferem ou curam. As que só somam a outros ataques aparecem enquanto duram. */
export function golpesDaFicha(f = {}, p = {}) {
  const magico = bonusDe(f.magia?.ataque);
  const daMagia = (m) => {
    if ((f.ataques || []).some((a) => a[0] === m[1]) || (p.id != null && !sobra(p, m))) return null;
    const mira = p.id != null ? miraDaFicha(p, m) : null, fere = /causa|cura|recupera|dano/i.test(m[2] || "") && (!/ataques causam mais/i.test(m[2]) || p.concentra?.nome === m[1]);
    const g = (fere && dadosDaMagia(m, magico)) || (["aliado", "inimigo"].includes(mira?.quem) ? { nome: m[1], efeito: "", magia: true, cura: false, bonus: null } : null);
    return g && { ...g, amigo: g.cura || mira?.quem === "aliado", mira, linha: m, dono: p };
  };
  return [...(f.ataques || []).map(golpeDe), ...(f.magia?.lista || []).map(daMagia)].filter(Boolean);
}
const testa = (g) => g.bonus != null && g.teste !== false;
export const oQueRola = (g) => [testa(g) && `${sinal(g.bonus)} para acertar`, g.efeito].filter(Boolean).join(" · ");
/** Nome, números e um botão só. */
export function linhaDeAtaque(a, golpear) {
  const g = golpeDe(a), nota = a[3];
  return h("li", { classe: "ataque" }, h("div", null, h("b", null, a[0]), h("span", null, g ? oQueRola(g) : a[2] || a[1]), nota && h("small", null, nota)),
    g && golpear && botao(testa(g) ? "Atacar" : "Rolar", () => golpear(g), { classe: "ouro", "aria-label": `${testa(g) ? "Atacar com" : "Rolar"} ${a[0]}` }));
}

/* ---------- Atacar ---------- */

const mandar = (g, alvos, st = {}) => {
  const teste = st.teste ?? testa(g), cura = !!(st.cura ?? g.cura);
  return enviar({ tipo: "atacar", personagem: g.personagem ?? null, participante: g.participante ?? null, nome: g.nome, bonus: teste ? g.bonus : null, efeito: g.efeito || "", cura, gente: st.gente || [], critico: !teste && !!st.critico, modo: st.modo || g.modo || "normal", alvos,
    gasta: g.gasta || "acao", conjuro: g.conjuro ?? null, salva: (!teste && !cura && g.mira?.salva) || null, marca: g.mira?.marca ?? null,
    ...(g.nota && { nota: g.nota }), ...(g.alcance != null && alvos.length < 2 && { alcance: g.alcance }), ...(g.item && { item: g.item }) });
};
const modos = (atual, mudar) => h("div", { classe: "segmentos", role: "group", "aria-label": "Teste de ataque" }, [["desvantagem", "Desvantagem"], ["normal", "Normal"], ["vantagem", "Vantagem"]].map(([m, t]) => h("button", { type: "button", "aria-pressed": String(atual === m), onclick: () => mudar(m) }, t)));

const ultimos = new Map(); // quem ataca -> [id, nome] dos alvos da última vez, só para o mestre
/** Com calma, fora da luta, a lista é o grupo. */
const oGrupo = () => (mesa.mestre ? todos("personagem").map((p) => ({ ...p, mini: rostoDe(p) })) : mesa.visao.grupo || []).map((p) => ({ id: p.id, personagem: p.id, nome: p.nome, mini: p.mini, cor: p.cor, lado: "Aliado" }));

/** Quem pode receber ajuda: os personagens da luta, ou o grupo com calma. */
export const aliados = () => { const v = naLuta().filter((p) => p.personagem != null && !p.caido); return v.length ? v : oGrupo(); };

/** golpe: { nome, bonus?, efeito, cura?, modo?, magia?, mira?, personagem | participante }.
    `mira` vem da magia: { quem, max, salva, marca } (mira.js).
    O jogador só fere quem está na luta: sem alvo, nada é rolado. O mestre pode rolar solto.
    Fora de combate, curas e proteções caem em alguém do grupo.
    Devolve se o golpe saiu: quem desiste não gasta a poção. */
export async function atacar(golpe) {
  if (mesa.ver) return;
  const quem = golpe.personagem != null ? `p${golpe.personagem}` : `c${golpe.participante}`, luta = naLuta(), amiga = !!golpe.cura || golpe.mira?.quem === "aliado";
  const noGrupo = !luta.length, lista = noGrupo && golpe.personagem != null && (amiga || golpe.mira) ? oGrupo() : luta;
  if (!lista.length) {
    if (mesa.mestre) return mandar(golpe, []);
    avisar("Não há quem atacar: o alvo se escolhe quando o combate começa.", 5000);
    return false;
  }
  const sair = (alvos, st = {}) => (noGrupo ? mandar(golpe, [], { ...st, gente: alvos.map(([id]) => id) }) : mandar(golpe, alvos, st));
  const eu = lista.find((p) => (golpe.personagem != null ? p.personagem === golpe.personagem : p.id === golpe.participante));
  // Magia pessoal: é em quem conjura, e não há o que perguntar.
  if (golpe.mira?.quem === "eu" && !golpe.efeito && eu) return sair([[eu.id, 1]]);
  if (noGrupo && golpe.cura && lista.length < 2) return sair([[lista[0].id, 1]]);
  const meuLado = eu ? eu.lado : golpe.personagem != null ? "Aliado" : "Inimigo", efeito = !golpe.efeito, max = golpe.mira?.max ?? (!golpe.magia && (golpe.cura || testa(golpe)) ? 1 : 30);
  const st = { alvos: new Map(), modo: golpe.modo || "normal", critico: false, cura: !!golpe.cura, teste: testa(golpe) };
  const ajuda = () => st.cura || amiga, vale = (p) => ajuda() || !p.caido;
  // O jogador sempre escolhe o alvo. Para o mestre, o da última vez, ou o único que há, já vem escolhido.
  if (mesa.mestre && !amiga) for (const [id, nome] of ultimos.get(quem) || []) { const p = lista.find((x) => x.id === id && x.nome === nome); if (p && vale(p) && st.alvos.size < max) st.alvos.set(id, 1); }
  const rivais = lista.filter((p) => p.lado !== meuLado && !p.caido);
  if (mesa.mestre && !amiga && !st.alvos.size && rivais.length === 1) st.alvos.set(rivais[0].id, 1);
  const salva = golpe.mira?.salva, duas = !golpe.magia && golpe.nota?.match(/com duas mãos, (\d+d\d+)/i)?.[1];
  // Resistência, fraqueza e imunidade já entram na conta do servidor. Isto é só para o que a regra não prevê.
  const partes = [[1, "Normal"], [0.5, "Metade"], [2, "Dobro"]], ajusta = mesa.mestre && !testa(golpe), incerta = golpe.magia && !golpe.conhecida;
  // Dardos: repartem-se por igual entre os marcados, e o "+" traz um de quem tem mais.
  const repartir = () => { const ids = [...st.alvos.keys()]; ids.forEach((id, i) => st.alvos.set(id, Math.floor(golpe.dardos / ids.length) + (i < golpe.dardos % ids.length ? 1 : 0))); };
  const maisUm = (id) => { const de = [...st.alvos].filter(([x, n]) => x !== id && n > 1).sort((a, b) => b[1] - a[1])[0]; if (de) { st.alvos.set(de[0], de[1] - 1); st.alvos.set(id, st.alvos.get(id) + 1); } };
  const tocar = (id) => {
    if (st.alvos.has(id)) return st.alvos.delete(id);
    if (max === 1) st.alvos.clear();
    if (st.alvos.size >= max) return avisar(`${golpe.nome} pega até ${max} alvos. Tire um para pôr outro.`);
    st.alvos.set(id, 1);
  };

  if (golpe.dardos) repartir();
  const foi = await dialogo(golpe.nome, (fechar) => {
    const caixa = h("div", { classe: "secoes" });
    const repintar = () => {
      // Primeiro quem costuma ser o alvo: o outro lado no ataque; na ajuda, quem conjura e depois o próprio lado.
      const peso = (p) => ((p.lado !== meuLado) !== ajuda() ? 2 : 0) + (ajuda() && p === eu ? 1 : 0), ordem = [...lista].sort((a, b) => peso(b) - peso(a)).filter(vale);
      const escolhidos = ordem.filter((p) => st.alvos.has(p.id));
      pintar(caixa,
        h("p", { classe: "dica" }, ajuda() ? "Quem recebe?" : "Quem é o alvo?", max > 1 && max < 30 && ` Até ${max}.`, golpe.magia && max >= 30 && !ajuda() && " Marque todos os que estão na área."),
        h("div", { classe: "gente-xp alvos", role: "group", "aria-label": "Alvos" }, ordem.map((p) => h("button", { type: "button", chave: "a" + p.id, classe: p.lado === "Inimigo" ? "inimigo" : "", "aria-pressed": String(st.alvos.has(p.id)), onclick: () => { tocar(p.id); if (golpe.dardos) repartir(); repintar(); } },
          rosto(p.mini, p.nome, p.cor || (p.lado === "Inimigo" ? "#f87171" : "")), h("span", null, p.nome, p === eu && (mesa.mestre ? (ajuda() ? " (quem conjura)" : " (quem ataca)") : " (você)"), p.nota && h("small", null, p.nota))))),
        golpe.dardos && !noGrupo && escolhidos.length > 1 && h("ul", { classe: "simples partes-alvo" }, escolhidos.map((p) => h("li", { chave: "d" + p.id, classe: "linha" }, h("span", { classe: "cresce" }, p.nome), h("b", null, `${st.alvos.get(p.id)} ${st.alvos.get(p.id) === 1 ? "dardo" : "dardos"}`),
          botao("+", () => { maisUm(p.id); repintar(); }, { "aria-label": `Mais um dardo em ${p.nome}`, disabled: !escolhidos.some((x) => x !== p && st.alvos.get(x.id) > 1) })))),
        st.teste && modos(st.modo, (m) => { st.modo = m; repintar(); }),
        !st.teste && !st.cura && salva && h("p", { classe: "dica" }, `Cada alvo rola a salvaguarda de ${salva.atributo} contra CD ${salva.cd}. Quem passa ${efeito ? "escapa" : salva.metade ? "sofre metade" : "não sofre nada"}.`),
        duas && h("div", { classe: "segmentos", role: "group", "aria-label": "Como segura a arma" }, [[false, "Uma mão"], [true, `Duas mãos, ${duas}`]].map(([v, t]) => h("button", { type: "button", "aria-pressed": String(!!st.duas === v), onclick: () => { st.duas = v; repintar(); } }, t))),
        golpe.efeito && !st.cura && (ajusta || incerta) && h("details", { classe: "mais-opcoes", chave: "mais", open: incerta && !st.teste && !salva }, h("summary", null, ajusta ? "Ajuste do mestre" : "Mais opções"), h("div", { classe: "secoes" },
          golpe.bonus != null && golpe.magia && chave(`Com teste de ataque (${sinal(golpe.bonus)})`, st.teste, (v) => { st.teste = v; repintar(); }),
          incerta && chave("É cura", st.cura, (v) => { st.cura = v; if (v) st.teste = false; repintar(); }),
          ajusta && !st.teste && chave("Acerto crítico, dobra os dados", st.critico, (v) => { st.critico = v; }),
          ajusta && !noGrupo && !golpe.dardos && escolhidos.length > 0 && h("ul", { classe: "simples partes-alvo" }, escolhidos.map((p) => h("li", { chave: "f" + p.id, classe: "linha" }, h("span", { classe: "cresce" }, p.nome), escolha(st.alvos.get(p.id), partes, (v) => { st.alvos.set(p.id, +v); }, { "aria-label": `Quanto do dano ${p.nome} leva` })))),
          ajusta && !noGrupo && !golpe.dardos && escolhidos.length > 0 && h("p", { classe: "dica" }, "Só para o que a regra não prevê: resistência, fraqueza e imunidade já entram sozinhas na conta."))),
        h("div", { classe: "dialogo-botoes" }, golpe.emOutraCoisa ? botao("Em outra coisa", () => fechar("outra"), { classe: "esquerda" }) : mesa.mestre && golpe.efeito && botao("Rolar sem alvo", () => fechar("solto"), { classe: "esquerda" }),
          botao(golpe.magia ? "Conjurar" : golpe.item ? "Dar a poção" : st.teste ? "Atacar" : st.cura ? "Curar" : "Rolar o dano", () => {
            if (!escolhidos.length) return avisar(ajuda() ? "Escolha quem recebe." : "Escolha o alvo.");
            fechar(escolhidos.map((p) => p.id));
          }, { classe: "principal", disabled: !escolhidos.length })));
    };
    repintar();
    return caixa;
  }, { classe: "medio" });
  if (!foi) return false;
  if (st.duas) golpe = { ...golpe, efeito: golpe.efeito.replace(/^\d+d\d+/, duas) };
  if (foi === "outra") return golpe.emOutraCoisa();
  if (foi === "solto") return mandar(golpe, [], st);
  if (!st.cura && !amiga && !noGrupo) ultimos.set(quem, foi.map((id) => [id, lista.find((p) => p.id === id)?.nome]));
  return sair(foi.map((id) => [id, golpe.dardos ? st.alvos.get(id) / golpe.dardos : st.alvos.get(id)]), st);
}

/** Tocou em alguém no mapa. `quem`: [{ nome, personagem | participante, golpes }]. Um toque na arma já ataca.
    `resto(fechar)` acrescenta outras coisas embaixo, e `aviso` explica quando não é a vez. */
export function atacarAlvo(alvo, quem, { aviso, resto } = {}) {
  let modo = "normal";
  const amigo = alvo.lado !== "Inimigo", algum = quem.some((q) => q.golpes.length);
  return dialogo(alvo.nome, (fechar) => {
    const caixa = h("div", { classe: "secoes" });
    const repintar = () => pintar(caixa, aviso && h("p", { classe: "dica" }, aviso),
      algum && quem.some((q) => q.golpes.some((g) => testa(g) && !(amigo && !g.amigo))) && modos(modo, (m) => { modo = m; repintar(); }),
      quem.map((q) => {
        const dono = { personagem: q.personagem, participante: q.participante };
        const lista = (gs) => h("ul", { classe: "linhas armas" }, gs.map((g) => h("li", null, h("button", { type: "button", onclick: async () => {
          fechar();
          // Magia da ficha: antes, com que espaço. Quem desiste não gasta.
          const x = g.linha && g.dono?.id != null ? await preparar(g.dono, g.linha) : { golpe: g };
          if (!x?.golpe) return;
          ultimos.set(q.personagem != null ? `p${q.personagem}` : `c${q.participante}`, [[alvo.id, alvo.nome]]); mandar({ ...x.golpe, conjuro: x.conjuro, ...dono }, [[alvo.id, 1]], { modo });
        } }, h("b", null, g.nome), h("span", null, g.cura ? `cura ${g.efeito}` : oQueRola(g) || (g.mira?.salva ? `resiste com ${g.mira.salva.atributo}` : "magia")))))) ;
        const curas = q.golpes.filter((g) => g.cura || g.amigo), ataques = q.golpes.filter((g) => !g.cura && !g.amigo);
        return h("section", { classe: "secoes", chave: "q" + (q.personagem ?? "c" + q.participante) }, (quem.length > 1 || mesa.mestre) && h("h3", null, `Com ${q.nome}`),
          amigo ? [curas.length > 0 && lista(curas), ataques.length > 0 && h("details", { classe: "mais-opcoes" }, h("summary", null, "Atacar mesmo assim"), lista(ataques))] : ataques.length ? lista(ataques) : h("p", { classe: "dica" }, "A ficha ainda não tem ataques."));
      }), resto?.(fechar));
    repintar();
    return caixa;
  });
}
