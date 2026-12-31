/* Tesouros do mestre: sorteia na medida do grupo, deixa trocar qualquer parte e entrega na bolsa de cada um. */

import { doc, enviar, todos } from "./conexao.js";
import { avisar, botao, botaoIcone, campo, chave, dialogo, escolha, h, pintar } from "./base.js";
import { itens, itensJa, paraSortear } from "./prontos.js";
import { abrirItens, mostrarItem } from "./itens.js";
import { ARMADURAS, ARMAS, PO, classeDe, dinheiro, reconhecer, usaArma, usaArmadura } from "./equipamento.js";
import { TAMANHOS, concreto, repartir, seGasta, sortearItem, sortearTesouro } from "./tesouros.js";
import { escolherGente } from "./mestre-nivel.js";
import { mil, nivelDe } from "./niveis.js";

const vivos = () => todos("personagem").filter((p) => (p.falhas || 0) < 3);
const novo = (so) => ({ tamanho: 1, magia: true, qtd: 4, nivel: null, contar: true, tesouro: null, donos: new Map(), fora: new Set(so?.length ? todos("personagem").filter((p) => !so.includes(p.id)).map((p) => p.id) : []) });
const grupoDe = (st) => vivos().filter((p) => !st.fora.has(p.id));
const niveisDe = (st) => { const g = grupoDe(st); return g.length ? g.map(nivelDe) : Array(st.qtd).fill(st.nivel ?? doc("config", 0)?.nivel ?? 1); };
/** Quem o mestre chama de “Guerreira” conta como classe desconhecida: não tira nada do sorteio. */
const classesDe = (st) => { const l = grupoDe(st).map((p) => classeDe(p.ficha)); return l.every((c) => c) ? l : []; };

/** Cada coisa já vem com um dono: quem sabe usar primeiro, e em rodízio para ninguém ficar sem. */
function sugerirDonos(st, c) {
  const g = grupoDe(st), conta = new Map(g.map((p) => [p.id, 0]));
  if (!g.length) return;
  const serve = (p, x) => {
    const r = reconhecer(x.nome, c.mapa), classe = classeDe(p.ficha);
    return (!r.item?.classes || r.item.classes.includes(classe)) && (!ARMAS[r.base] || usaArma(classe, ARMAS[r.base])) && (!ARMADURAS[r.base] || usaArmadura(classe, ARMADURAS[r.base]));
  };
  for (const x of [...st.tesouro.itens, ...st.tesouro.valiosos]) {
    if (st.donos.has(x) && conta.has(st.donos.get(x))) { conta.set(st.donos.get(x), conta.get(st.donos.get(x)) + 1); continue; }
    const podem = x.id ? g.filter((p) => serve(p, x)) : g, dono = (podem.length ? podem : g).reduce((s, p) => (conta.get(p.id) < conta.get(s.id) ? p : s));
    st.donos.set(x, dono.id);
    conta.set(dono.id, conta.get(dono.id) + 1);
  }
}
const nomeInteiro = (x) => (x.valor ? `${x.nome} (${mil(x.valor)} PO)` : x.nome);

function painel(st, c, repintar, feito) {
  const t = st.tesouro, g = grupoDe(st), niveis = niveisDe(st), todosVivos = vivos();
  const catalogo = { ...paraSortear(c), classes: classesDe(st) };
  const sortear = () => { st.tesouro = sortearTesouro(catalogo, { niveis, tamanho: st.tamanho, magia: st.magia }); st.donos = new Map(); sugerirDonos(st, c); repintar(); };
  const mudar = (campos) => { Object.assign(st, campos); if (st.tesouro) sortear(); else repintar(); };
  const numero = (rotulo, valor, max, f) => campo(rotulo, h("input", { type: "number", min: 1, max, valor, onchange: (e) => f(Math.min(max, Math.max(1, Math.trunc(+e.target.value) || 1))) }));
  const dono = (x) => g.length > 0 && escolha(st.donos.get(x) ?? "", [["", "Ninguém"], ...g.map((p) => [p.id, p.nome])], (v) => { st.donos.set(x, v === "" ? null : +v); }, { "aria-label": `Quem fica com ${x.nome}` });
  const tirar = (lista, x) => botaoIcone("lixo", `Tirar ${x.nome}`, () => { lista.splice(lista.indexOf(x), 1); st.donos.delete(x); repintar(); });
  const outro = (x) => {
    const de = c.porId.get(x.id), y = sortearItem(catalogo, { nivel: Math.round(niveis.reduce((s, n) => s + n, 0) / niveis.length), classes: catalogo.classes, gasta: !!de && seGasta(de), fora: new Set(t.itens.map((i) => i.id)) });
    if (!y) return;
    t.itens[t.itens.indexOf(x)] = y;
    st.donos.delete(x);
    sugerirDonos(st, c);
    repintar();
  };
  const contar = () => enviar({ tipo: "conversar", para: null, como: null, texto: `O tesouro: ${[t.cobre > 0 && dinheiro(t.cobre), ...t.valiosos.map((x) => x.nome), ...t.itens.map((x) => x.nome), t.curiosidade].filter(Boolean).join("; ")}.` }) && avisar("Está na conversa, para todos verem.");
  const entregar = () => {
    if (!g.length) return avisar("Escolha quem recebe.");
    const partes = repartir(t.cobre, g.length), leva = (p) => [...t.itens, ...t.valiosos].filter((x) => st.donos.get(x) === p.id), sobrou = [...t.itens, ...t.valiosos].filter((x) => !g.some((p) => p.id === st.donos.get(x)));
    const foi = g.filter((p, i) => { const por = leva(p).map(nomeInteiro); return (partes[i] || por.length) && enviar({ tipo: "personagem", id: p.id, acao: "bolsa", por, cobre: partes[i], anunciar: st.contar }); });
    if (!foi.length) return;
    avisar(sobrou.length ? `Entregue. Ficou sem dono: ${sobrou.map((x) => x.nome).join(", ")}.` : "Entregue. Está na aba Bolsa de cada um.", 5000);
    st.tesouro = sobrou.length ? { cobre: 0, valiosos: t.valiosos.filter((x) => sobrou.includes(x)), itens: t.itens.filter((x) => sobrou.includes(x)), curiosidade: null } : null;
    st.mudou?.(st.tesouro);
    if (sobrou.length) repintar(); else feito();
  };
  const porDoCatalogo = () => abrirItens("Pôr no tesouro", { rotulo: "Pôr", outro: (nome) => { por({ nome, raridade: "" }); return `${nome} entrou no tesouro.`; }, escolher: (x, raridade) => {
    const y = x.raridade ? concreto(x, { magias: c.magias, ...(x.raridade === "varia" && raridade && raridade !== "nada" && { raridade }) }) : { id: x.id, nome: x.nome, raridade: "" };
    por(y);
    return `${y.nome} entrou no tesouro.`;
  } });
  const por = (x) => { st.tesouro ??= { cobre: 0, valiosos: [], itens: [], curiosidade: null }; st.tesouro.itens.push(x); sugerirDonos(st, c); repintar(); };
  const linha = (x, lista, nota, ...botoes) => h("li", { classe: "linha", chave: nomeInteiro(x) }, h("span", { classe: "marca-raridade", "data-raridade": x.raridade || "" }), h("span", { classe: "cresce" }, h("b", null, x.nome), h("small", null, nota)), dono(x), botoes, tirar(lista, x));
  return [
    h("div", { classe: "segmentos", role: "group", "aria-label": "Tamanho" }, TAMANHOS.map(([nome, dica], i) => h("button", { type: "button", title: dica, "aria-pressed": String(st.tamanho === i), onclick: () => mudar({ tamanho: i }) }, nome))),
    h("p", { classe: "dica" }, TAMANHOS[st.tamanho][1]),
    todosVivos.length ? escolherGente(st.fora, () => { if (st.tesouro) sugerirDonos(st, c); repintar(); }, todosVivos)
      : h("div", { classe: "grade-campos" }, numero("Quantos jogadores", st.qtd, 12, (v) => mudar({ qtd: v })), numero("Nível deles", niveis[0], 20, (v) => mudar({ nivel: v }))),
    chave("Com itens mágicos", st.magia, (v) => mudar({ magia: v })),
    t && h("section", { classe: "secoes ideia tesouro", chave: "tesouro" },
      h("ul", { classe: "simples" },
        h("li", { classe: "linha", chave: "moedas" }, h("span", { classe: "cresce" }, h("b", null, "Moedas"), h("small", null, t.cobre > 0 && g.length > 1 ? `${dinheiro(Math.floor(t.cobre / g.length))} para cada um` : dinheiro(t.cobre))),
          h("label", { classe: "xp-de" }, h("input", { type: "number", min: 0, max: 9999999, valor: Math.floor(t.cobre / PO), "aria-label": "Moedas de ouro", onchange: (e) => { t.cobre = Math.min(9999999, Math.max(0, Math.trunc(+e.target.value) || 0)) * PO; repintar(); } }), "PO")),
        t.itens.map((x) => linha(x, t.itens, x.raridade || "comum, sem magia", x.id && botaoIcone("olho", `Ver ${x.nome}`, () => mostrarItem(c.porId.get(x.id), { titulo: x.nome, base: reconhecer(x.nome, c.mapa).base || x.id, raridade: x.raridade })), c.porId.get(x.id)?.raridade && botaoIcone("dado", `Sortear outro no lugar de ${x.nome}`, () => outro(x)))),
        t.valiosos.map((x) => linha(x, t.valiosos, `vale ${mil(x.valor)} PO`))),
      t.curiosidade && h("p", { classe: "dica" }, `E também: ${t.curiosidade}. `, botao("Tirar", () => { t.curiosidade = null; repintar(); }, { classe: "pequeno" }))),
    t && !st.guardar && g.length > 0 && chave("Contar a todos o que cada um recebeu", st.contar, (v) => { st.contar = v; }),
    h("div", { classe: "dialogo-botoes" }, botao(t ? "Outra ideia" : "Sortear", sortear, { classe: t ? "" : "principal" }), botao("Pôr um item", porDoCatalogo), st.guardar ? t && botao("Guardar na cena", () => { st.guardar(t); feito(); }, { classe: "principal" }) : [t && botao("Mostrar na conversa", contar), t && g.length > 0 && botao("Entregar", entregar, { classe: "principal" })]),
  ];
}

export const resumoDoTesouro = (t) => [t.cobre > 0 && dinheiro(t.cobre), ...t.itens.map((x) => x.nome), ...t.valiosos.map((x) => x.nome)].filter(Boolean).join(", ") || "vazio";

/** Depois de uma luta, ou preparado numa cena. `so`: quem lutou. `guardar(t)`: só prepara, sem entregar.
    `tesouro`: um já preparado; `mudou(resto)` avisa o que sobrou depois da entrega, ou nada. */
export async function dialogoTesouro(so, { guardar, tesouro, mudou } = {}) {
  const c = await itens();
  if (!c) return;
  const st = Object.assign(novo(so), { guardar, mudou });
  return dialogo("Tesouro", (fechar) => {
    const caixa = h("div", { classe: "secoes" }), repintar = () => pintar(caixa, painel(st, c, repintar, () => fechar()));
    st.tesouro = tesouro ? structuredClone({ cobre: tesouro.cobre, valiosos: tesouro.valiosos, itens: tesouro.itens, curiosidade: tesouro.curiosidade }) : sortearTesouro({ ...paraSortear(c), classes: classesDe(st) }, { niveis: niveisDe(st), tamanho: st.tamanho, magia: st.magia });
    sugerirDonos(st, c);
    repintar();
    return caixa;
  }, { classe: "medio" });
}

/* ---------- A aba ---------- */

let guardado = null;
export function abaTesouros(refazer) {
  guardado ??= novo();
  const c = itensJa();
  if (!c) itens().then((x) => x && refazer());
  return h("section", { classe: "caixa" }, h("h2", null, "Sortear um tesouro"), h("p", { classe: "dica" }, "Na medida do nível do grupo. Dá para trocar qualquer parte antes de entregar, e nada aparece para os jogadores até lá. O que você entrega cai na aba Bolsa de cada um."),
    c ? painel(guardado, c, refazer, () => { guardado = novo(); refazer(); }) : h("p", { classe: "dica" }, "Abrindo o catálogo…"));
}
