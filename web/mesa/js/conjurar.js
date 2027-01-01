/* Usar magia, como no SRD 5.2: a aba Magias da ficha, os espaços que sobram e o caminho de conjurar.
   A tela só oferece o que cabe; quem confere e gasta é o servidor (src/mesa/magia.rs). */

import { enviar, mesa } from "./conexao.js";
import { avisar, botao, dialogo, h, pintar } from "./base.js";
import { atacar, bonusDe, dadosDaMagia, temLuta } from "./alvo.js";
import { grimorio } from "./prontos.js";
import { nivelDe } from "./niveis.js";
import { verMagia } from "./magias.js";
import { classeDe } from "./equipamento.js";
import { miraDe } from "./mira.js";

const ESPACO = /^Magias de (\d)º círculo$/;
export const eEspaco = (nome) => ESPACO.test(nome || "");
const circuloDe = (l) => parseInt(l[0], 10) || 0;
const agir = (p, acao, extra = {}) => enviar({ tipo: "personagem", id: p.id, acao, ...extra });

/** Os espaços da ficha, do menor círculo ao maior: { nome, circulo, total, livres, volta }. */
export const espacosDe = (p) => (p.ficha?.recursos || []).filter((r) => eEspaco(r[0]) && r[1] > 0)
  .map(([nome, total, volta]) => ({ nome, circulo: +nome.match(ESPACO)[1], total, volta, livres: Math.max(0, total - (p.gastos?.[nome] || 0)) })).sort((a, b) => a.circulo - b.circulo);
/** Quantas vezes por descanso longo a magia sai de graça. A mesma conta de `usos_do_dom`, no servidor. */
function usosDoDom(f, l) {
  const t = (l[2] || "").toLowerCase(), prof = Math.max(1, f.prof || 1);
  if (/sem gastar espaço|não gasta espaço/.test(t)) return t.includes("proficiência") ? prof : 1;
  if (l[3] === "extra" && l[1] === "Golpe Divino") return 1;
  if (l[3] === "extra" && l[1] === "Marca do Caçador") return prof;
  return circuloDe(l) >= 6 && (f.recursos || []).some((r) => eEspaco(r[0]) && /curto/.test(r[2])) ? 1 : 0;
}
const domLivre = (p, l) => Math.max(0, usosDoDom(p.ficha || {}, l) - (p.gastos?.[`Magia: ${l[1]}`] || 0));

/** Ainda dá para usar agora? Truque sempre dá; as outras pedem espaço, uso de graça ou já estar ativa. */
export function sobra(p, l) {
  const c = circuloDe(l);
  return !c || p.concentra?.nome === l[1] || domLivre(p, l) > 0 || espacosDe(p).some((e) => e.circulo >= c && e.livres > 0);
}

/* ---------- O que dá para fazer com cada magia ---------- */

/** Soma dados sem repetir: 8d6 com mais 2d6 é 10d6. */
function somar(efeito, n, lados, fixo = 0) {
  const [, q, l, resto] = efeito.match(/^(\d+)d(\d+)(.*)$/) || [];
  const dados = q && +l === lados ? `${+q + n}d${l}${resto}` : `${efeito}+${n}d${lados}`;
  return fixo ? dados.replace(/\+(\d+)$/, (_, k) => `+${+k + fixo}`) : dados;
}
/** O efeito num espaço maior que o da magia. */
function maisForte(efeito, m, acima) {
  if (!m || acima < 1) return efeito;
  if (m.id === "magic-missile") return somar(efeito, acima, 4, acima);
  const [, n, lados] = m.id !== "ice-knife" && m.mais?.match(/aumentam? em (\d+)d(\d+)/) || [];
  return n ? somar(efeito, n * acima, +lados) : efeito;
}
/** "Seus ataques causam mais 1d6": a magia não fere ao ser lançada, e sim depois, a cada acerto. */
const soDepois = (l) => /ataques causam mais/i.test(l[2] || "");
const fere = (l) => /causa|cura|recupera|dano/i.test(l[2] || "");
/** Magia de vários raios: cada um rola o seu ataque e pode ter outro alvo. */
const RAIOS = ["scorching-ray"];

const mirar = (p, l, m, acima = 0) => miraDe(m, l, { cd: +p.ficha?.magia?.cd || 0, acima, nivel: nivelDe(p) });
let livro = null; // fica à mão depois da primeira vez; sem ele, as listas funcionam do mesmo jeito
/** Em quem a magia cai, para quem já tem o livro aberto. Nada enquanto ele não chega. */
export const miraDaFicha = (p, l) => { const m = livro?.achar(l[1]); if (!livro) grimorio().then((g) => (livro = g)); return m ? mirar(p, l, m) : null; };

/** Até onde a magia chega, em metros, quando ela mira em alguém. */
const alcanceDe = (m) => { const t = m?.alcance || "", n = parseFloat(t.replace(".", "").replace(",", ".").match(/\d[\d.]*/)?.[0]); return m?.area ? null : t === "Toque" ? 1.5 : n ? n * (/km|quil/i.test(t) ? 1000 : 1) : null; };
/** O que a magia faz ao sair desta forma, ou nada se ela não cai em ninguém. */
function golpeDa(p, l, m, forma) {
  const gasto = forma.como === "espaco" ? forma.espaco : 0, seguindo = forma.como === "de_novo", mira = mirar(p, l, m, Math.max(0, gasto - circuloDe(l)));
  // Seguir com a magia só repete o dano; a marca já está lá.
  if (seguindo) mira.marca = null;
  let g = fere(l) && (!soDepois(l) || seguindo) ? dadosDaMagia(l, bonusDe(p.ficha?.magia?.ataque)) : null;
  // Só o efeito: proteção, encanto, prisão.
  if (!g) return !seguindo && mira.quem !== "nada" && (mira.quem !== "eu" || mira.marca) ? { nome: l[1], efeito: "", magia: true, cura: false, bonus: null, mira, alcance: alcanceDe(m) } : null;
  g.mira = mira;
  g.alcance = alcanceDe(m);
  g.conhecida = !!m;
  if (m && !g.cura && g.bonus != null) g.teste = !!m.ataque;
  if (g.cura) mira.quem = "aliado";
  // Fichas antigas dizem quanto causa cada dardo; aqui vão os três de uma vez.
  if (m?.id === "magic-missile") { g.efeito = "3d4+3"; g.dardos = mira.max = 3 + Math.max(0, gasto - circuloDe(l)); }
  g.efeito = maisForte(g.efeito, m, gasto - circuloDe(l));
  // Domínio da Vida: cura com espaço recupera mais 2 + o círculo.
  if (g.cura && gasto && (p.ficha.caracteristicas || []).some(([n]) => n === "Discípulo da Vida")) g.efeito = `${g.efeito}+0`.replace(/(?:\s*\+\s*(\d+))?\+0$/, (_, k) => `+${+(k || 0) + 2 + gasto}`);
  return g;
}
/** De que formas dá para conjurar agora. Vazio: acabou o espaço. */
function formasDe(p, l, m) {
  const c = circuloDe(l), dom = domLivre(p, l), luta = temLuta();
  if (!c) return [{ como: "truque" }];
  const segue = (p.concentra?.nome === l[1] && fere(l)) || (luta && p.conjurou === l[1] && RAIOS.includes(m?.id));
  // Magia que não melhora em círculo maior vai no menor espaço que sobrou: não há o que escolher.
  const espacos = espacosDe(p).filter((e) => e.circulo >= c && e.livres > 0);
  return [
    segue && { como: "de_novo", nome: RAIOS.includes(m?.id) ? "Mais um raio" : "Continuar a mesma magia", nota: "não gasta nada" },
    dom > 0 && { como: "dom", nome: "De graça", nota: `${dom > 1 ? `${dom} usos` : "1 uso"} até o descanso longo` },
    ...(m && !m.mais ? espacos.slice(0, 1) : espacos).map((e) => ({ como: "espaco", espaco: e.circulo, nome: `Espaço de ${e.circulo}º círculo`, nota: `${e.livres} de ${e.total}`, acima: e.circulo > c })),
    m?.ritual && !luta && { como: "ritual", nome: "Como ritual", nota: "não gasta espaço, leva 10 minutos a mais" },
  ].filter(Boolean);
}

/** Em que coisa ou lugar: uma porta, uma espada, quem aparece no mapa. Pode ficar em branco. */
function emQue(nome) {
  const pecas = mesa.mestre ? [] : mesa.visao.mapa?.pecas || [], nomes = [...new Set(pecas.map((x) => x.nome).filter(Boolean))].slice(0, 12);
  return dialogo(nome, (fechar) => {
    const texto = h("input", { type: "text", maxlength: 60, placeholder: "a porta, a minha espada, aquele canto…", onkeydown: (e) => e.key === "Enter" && (e.preventDefault(), fechar({ em: e.target.value.trim() })) });
    return h("div", { classe: "secoes" }, h("label", { classe: "campo" }, h("span", null, "Em quê, ou onde? Pode deixar em branco."), texto),
      nomes.length > 0 && h("div", { classe: "gente-xp alvos", role: "group", "aria-label": "No mapa" }, nomes.map((n) => h("button", { type: "button", onclick: () => fechar({ em: n }) }, h("span", null, n)))),
      h("div", { classe: "dialogo-botoes" }, botao("Desistir", () => fechar()), botao("Conjurar", () => fechar({ em: texto.value.trim() }), { classe: "principal" })));
  });
}

/** Escolhe como a magia sai. Só há um jeito? Vai direto. Devolve { conjuro, golpe } ou nada. */
export async function preparar(p, l) {
  livro ||= await grimorio();
  const m = livro?.achar(l[1]), formas = formasDe(p, l, m);
  if (!formas.length) { avisar(`Sem espaço de ${circuloDe(l)}º círculo ou maior. Eles voltam com descanso.`); return null; }
  const forma = formas.length === 1 ? formas[0] : await dialogo(l[1], (fechar) => h("div", { classe: "secoes" }, h("p", { classe: "dica" }, "Como conjurar?"),
    h("ul", { classe: "linhas armas" }, formas.map((f) => { const g = golpeDa(p, l, m, f); return h("li", null, h("button", { type: "button", onclick: () => fechar(f) }, h("b", null, f.nome), h("span", null, [f.nota, g && `${g.cura ? "cura " : ""}${g.efeito}`].filter(Boolean).join(" · ")))); })),
    m?.mais && formas.some((f) => f.acima) && h("p", { classe: "dica" }, h("b", null, "Num espaço maior: "), m.mais)));
  if (!forma) return null;
  return { golpe: golpeDa(p, l, m, forma), conjuro: { nome: l[1], como: forma.como, espaco: forma.espaco || 0, concentra: !!(m ? m.conc : /concentração/i.test(l[2] || "")), gasta: forma.como === "de_novo" && soDepois(l) ? "" : /^Ação Bônus/.test(m?.tempo || "") ? "bonus" : /^Reação/.test(m?.tempo || "") ? "reacao" : /^Ação/.test(m?.tempo || "Ação") ? "acao" : "" } };
}
let explicado = false; // uma vez basta
/** O botão Conjurar. Se a magia cai em alguém, escolhe em quem; se não, diz em quê, gasta o espaço e avisa a mesa. */
export async function conjurar(p, l, golpear = (g) => atacar({ personagem: p.id, ...g })) {
  if (mesa.ver) return;
  const x = await preparar(p, l);
  if (!x) return;
  if (x.conjuro.como === "truque" && !explicado) { explicado = true; avisar(`${l[1]} é um truque: não gasta espaço de magia.`); }
  const quem = x.golpe?.mira.quem, soltar = async () => { const r = await emQue(l[1]); return !!r && agir(p, "conjurar", { ...x.conjuro, em: r.em }); };
  // Fora da luta não há em quem rolar o dano: a magia sai, e o mestre conta o que acontece.
  if (x.golpe && (["aliado", "eu"].includes(quem) || temLuta() || mesa.mestre)) return golpear({ ...x.golpe, conjuro: x.conjuro, emOutraCoisa: quem !== "eu" && !x.golpe.efeito && soltar });
  if (!x.golpe && mirar(p, l, livro?.achar(l[1])).quem === "eu") return agir(p, "conjurar", x.conjuro);
  return soltar();
}

/* ---------- Recuperar espaços ---------- */

/** Mago e bruxo recuperam espaços sem o descanso longo; o feiticeiro troca pontos por espaços. */
function recuperacoes(p) {
  const f = p.ficha || {}, nivel = nivelDe(p), classe = classeDe(f), gastos = espacosDe(p).filter((e) => e.livres < e.total), livre = (nome) => (f.recursos || []).some((r) => r[0] === nome && (p.gastos?.[nome] || 0) < r[1]);
  if (!gastos.length || temLuta()) return [];
  const arcana = async () => {
    const pontos = Math.ceil(nivel / 2), servem = gastos.filter((e) => e.circulo <= 5), volta = new Map();
    // Já vem marcado o que mais vale: os maiores que cabem.
    let sobra = pontos;
    for (const e of servem.toReversed()) while (sobra >= e.circulo && (volta.get(e) || 0) < e.total - e.livres) { volta.set(e, (volta.get(e) || 0) + 1); sobra -= e.circulo; }
    const foi = await dialogo("Recuperação Arcana", (fechar) => {
      const caixa = h("div", { classe: "secoes" }), repintar = () => {
        const usa = [...volta].reduce((s, [e, n]) => s + e.circulo * n, 0);
        pintar(caixa, h("p", null, `Depois de um descanso curto, uma vez por dia: até ${pontos} ${pontos === 1 ? "círculo somado" : "círculos somados"}. Marcados: ${usa}.`),
          h("ul", { classe: "linhas" }, servem.map((e) => { const n = volta.get(e) || 0, por = (k) => { volta.set(e, k); repintar(); }; return h("li", { chave: e.nome }, h("div", null, h("b", null, `${e.circulo}º círculo`), h("small", null, `${e.total - e.livres} ${e.total - e.livres === 1 ? "gasto" : "gastos"}`)),
            h("span", { classe: "contador" }, botao("−", () => por(n - 1), { disabled: !n, "aria-label": "Recuperar um a menos" }), h("b", null, n), botao("+", () => por(n + 1), { disabled: n >= e.total - e.livres || usa + e.circulo > pontos, "aria-label": "Recuperar mais um" }))); })),
          h("div", { classe: "dialogo-botoes" }, botao("Agora não", () => fechar()), botao("Recuperar", () => fechar(true), { classe: "principal", disabled: !usa })));
      };
      repintar();
      return caixa;
    });
    if (foi) agir(p, "recuperar", { como: "arcana", espacos: [...volta].filter(([, n]) => n).map(([e, n]) => [e.circulo, n]) });
  };
  const astucia = () => agir(p, "recuperar", { como: "astucia" });
  const PONTOS = "Pontos de Feitiçaria", CUSTO = [0, 2, 3, 5, 6, 7], NIVEL = [0, 2, 3, 5, 7, 9], tem = (f.recursos || []).find((r) => r[0] === PONTOS)?.[1] - (p.gastos?.[PONTOS] || 0);
  const criaveis = tem > 0 ? gastos.filter((e) => e.circulo <= 5 && nivel >= NIVEL[e.circulo] && tem >= CUSTO[e.circulo]) : [];
  const criar = async () => {
    const e = await dialogo("Criar espaço de magia", (fechar) => h("div", { classe: "secoes" }, h("p", { classe: "dica" }, `Ação bônus. Você tem ${tem} ${tem === 1 ? "ponto" : "pontos"} de feitiçaria.`),
      h("ul", { classe: "linhas armas" }, criaveis.map((x) => h("li", null, h("button", { type: "button", onclick: () => fechar(x) }, h("b", null, `${x.circulo}º círculo`), h("span", null, `gasta ${CUSTO[x.circulo]} pontos`)))))));
    if (e) agir(p, "recuperar", { como: "pontos", circulo: e.circulo });
  };
  return [
    livre("Recuperação Arcana") && gastos.some((e) => e.circulo <= 5) && ["Recuperação Arcana", arcana],
    classe === "Bruxo" && nivel >= 2 && !p.gastos?.["Astúcia Mágica"] && ["Astúcia Mágica", astucia],
    criaveis.length > 0 && ["Criar espaço com pontos", criar],
  ].filter(Boolean);
}

/* ---------- A aba Magias ---------- */

const VOLTAM = (v) => (/curto/.test(v || "") ? "Voltam no descanso curto." : "Voltam no descanso longo.");
/** `topo` são os botões de escolher magias, que só alguns veem. */
export function painelDeMagias(p, { pode, topo, golpear }) {
  if (!livro) grimorio().then((g) => (livro = g));
  const f = p.ficha || {}, lista = f.magia.lista || [], espacos = espacosDe(p), ritual = (l) => !temLuta() && livro?.achar(l[1])?.ritual;
  const usar = (e, gasto) => pode && agir(p, "recurso", { nome: e.nome, gasto: Math.max(0, Math.min(e.total, gasto)) });
  const grupos = [...Map.groupBy(lista, circuloDe)].sort(([a], [b]) => a - b), extras = pode ? recuperacoes(p) : [];
  const magia = (l) => {
    const c = circuloDe(l), dom = c ? domLivre(p, l) : 0, nela = p.concentra?.nome === l[1], da = sobra(p, l) || ritual(l);
    return h("li", { classe: "magia" + (da ? "" : " apagada"), chave: "m" + l[1] },
      h("button", { type: "button", title: "Ler a magia inteira", onclick: () => verMagia(l[1], l[2]) }, h("b", null, l[1], nela && h("i", null, " ativa"), dom > 0 && h("i", null, ` ${dom} de graça`)), h("small", null, l[2])),
      pode && (da ? botao("Conjurar", () => conjurar(p, l, golpear), { classe: "ouro", "aria-label": `Conjurar ${l[1]}` }) : h("small", { classe: "sem-espaco" }, "sem espaço")));
  };
  return [
    espacos.length > 0 && h("section", { classe: "espacos", "aria-label": "Espaços de magia" },
      h("div", { classe: "linha" }, h("h3", { classe: "cresce" }, "Espaços de magia"), h("small", null, VOLTAM(espacos[0].volta))),
      h("ul", null, espacos.map((e) => h("li", { chave: e.nome, classe: e.livres ? "" : "vazio" }, h("b", null, `${e.circulo}º`),
        // O jogador só lê: quem apaga a bolinha é a magia, e quem acende é o descanso. O mestre acerta à mão.
        h("span", { classe: "bolas" }, Array.from({ length: e.total }, (_, i) => !mesa.mestre ? h("i", { classe: i < e.livres ? "cheia" : "", "aria-hidden": "true" }) : h("button", { type: "button", classe: i < e.livres ? "cheia" : "", disabled: !pode, title: i < e.livres ? "Marcar como gasto" : "Devolver", "aria-label": `${e.circulo}º círculo: ${i < e.livres ? "marcar um espaço como gasto" : "devolver um espaço"}`, onclick: () => usar(e, e.total - e.livres + (i < e.livres ? 1 : -1)) }))),
        h("small", null, e.livres ? `${e.livres} de ${e.total}` : "acabou")))),
      extras.length > 0 && h("div", { classe: "linha" }, extras.map(([nome, f_]) => botao(nome, f_, { classe: "pequeno" })))),
    p.concentra?.nome && h("div", { classe: "concentrando" }, h("span", { classe: "cresce" }, "Concentrando em ", h("b", null, p.concentra.nome)), pode && botao("Parar", () => agir(p, "condicao", { nome: "Concentrando" }), { classe: "pequeno" })),
    h("p", { classe: "dica" }, `${f.magia.atributo}: ataque ${f.magia.ataque}, e o inimigo resiste com CD ${f.magia.cd}.`),
    topo,
    grupos.map(([c, v]) => [h("h3", { chave: "h" + c }, c ? `${c}º círculo` : "Truques", !c && h("small", null, " não gastam espaço, pode usar à vontade")), h("ul", { classe: "linhas", chave: "u" + c }, v.map(magia))]),
    !lista.length && h("p", { classe: "dica" }, "Nenhuma magia na ficha ainda."),
  ];
}
