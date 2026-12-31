/* A aba Diário: o que aconteceu em cada sessão e, nas ferramentas avançadas, acontecimentos, caminhos que o grupo pode tomar, relações e relógios. */

import { doc, gravar, gravarVarios, todos } from "./conexao.js";
import { botao, botaoIcone, campo, chave, h, novoId, vazio } from "./base.js";
import { mostrarImagem, rostoDe } from "./palco.js";
import { editarDoc } from "./form.js";
import { relogio } from "./jogador.js";
import { teia } from "./teia.js";
import { abaDiario, abaGeradores, sessaoAtual } from "./mestre-diario.js";
import { darXp, xpJaDado } from "./mestre-nivel.js";

let parte = "diario";
export const verParte = (p) => { parte = p; };

/** Consequências: o que muda depois, e quantas fatias de um relógio isso enche. */
const consequencias = (chaveDo = "consequencias") => (v) => {
  const caixa = h("fieldset", null), lista = (v[chaveDo] ??= []);
  const pintar = () => caixa.replaceChildren(h("legend", null, "Consequências"), ...lista.map((c, i) => h("div", { classe: "linha" },
    h("input", { classe: "cresce", valor: c.texto || "", placeholder: "O que muda depois", "aria-label": "Consequência", oninput: (e) => (c.texto = e.target.value) }),
    h("select", { valor: c.relogio ?? "", "aria-label": "Relógio", onchange: (e) => (c.relogio = e.target.value ? +e.target.value : null) }, h("option", { value: "" }, "sem relógio"), todos("relogio").map((r) => h("option", { value: r.id }, r.nome))),
    h("input", { type: "number", classe: "curto", valor: c.fatias || 0, "aria-label": "Fatias", oninput: (e) => (c.fatias = +e.target.value) }),
    botaoIcone("lixo", "Tirar", () => { lista.splice(i, 1); pintar(); }))), botao("Pôr consequência", () => { lista.push({ texto: "", relogio: null, fatias: 0, resolvida: false }); pintar(); }));
  pintar();
  return caixa;
};
const editarAcontecimento = (id) => editarDoc("acontecimento", id, id != null ? "Acontecimento" : "Novo acontecimento", [["titulo", "Título"], ["ato", "Ato", "numero"], ["ordem", "Ordem no ato", "numero"], ["publico", "O que os jogadores leem depois que acontecer", "area"], ["segredo", "Só para você", "area"], ["imagem", "Imagem", "escolha", { numero: true, lista: [["", "Nenhuma"], ...todos("imagem").filter((i) => i.tipo !== "Mapa").map((i) => [i.id, i.nome])] }], ["c", "", "livre", consequencias()]], { titulo: "", ato: 1, ordem: todos("acontecimento").length, sessao: null, consequencias: [] });

function tempo() {
  const lista = todos("acontecimento", (a, b) => (a.ato || 0) - (b.ato || 0) || (a.ordem || 0) - (b.ordem || 0));
  return [botao("Novo acontecimento", () => editarAcontecimento(null), { classe: "principal" }),
    [...Map.groupBy(lista, (a) => a.ato || 0)].map(([ato, v]) => [h("h3", null, ato ? `Ato ${ato}` : "Prólogo"), h("ol", { classe: "linha-do-tempo mestre" }, v.map((a) => h("li", { chave: "a" + a.id, classe: a.sessao != null ? "vivido" : "" },
      h("div", { classe: "linha" }, h("b", { classe: "cresce" }, a.titulo), a.sessao != null && h("small", null, `sessão ${a.sessao}`),
        botao(a.sessao != null ? "Desfazer" : "Aconteceu", () => gravar("acontecimento", a.id, { sessao: a.sessao != null ? null : sessaoAtual()?.numero ?? 1 }), { classe: a.sessao != null ? "pequeno" : "pequeno principal" }),
        a.sessao != null && (xpJaDado("acontecimento:" + a.id) ? h("small", { classe: "selo" }, "XP dado") : botaoIcone("estrela", "Dar XP por isto", () => darXp({ motivo: a.titulo, origem: "acontecimento:" + a.id }))),
        a.imagem != null && botaoIcone("cena", "Mostrar a imagem", () => mostrarImagem(a.imagem)), botaoIcone("engrenagem", "Editar", () => editarAcontecimento(a.id))),
      a.publico && h("p", null, a.publico), a.segredo && h("p", { classe: "segredo" }, a.segredo),
      (a.consequencias || []).map((c, i) => c.texto && chave(c.texto, c.resolvida, (r) => gravar("acontecimento", a.id, { consequencias: a.consequencias.map((x, j) => (j === i ? { ...x, resolvida: r } : x)) }))))))]),
    !lista.length && vazio("Anote o que pode acontecer. Quando acontecer, marque: os jogadores passam a ler a versão deles.")];
}

const editarCaminho = (id) => editarDoc("caminho", id, id != null ? "Caminho" : "Novo caminho", [["pergunta", "A pergunta", "texto", { largo: true }], ["ato", "Ato", "numero"], ["decidem", "Quem decide", "varios", { lista: todos("personagem").map((p) => [p.id, p.nome]) }], ["notas", "Notas", "area"],
  ["o", "", "livre", (v) => {
    const caixa = h("div", { classe: "secoes" }), lista = (v.opcoes ??= []);
    const pintar = () => caixa.replaceChildren(...lista.map((o, i) => h("section", { classe: "caixa" }, h("div", { classe: "linha" }, h("input", { classe: "cresce", valor: o.nome || "", placeholder: `Resposta ${i + 1}`, "aria-label": "Resposta", oninput: (e) => (o.nome = e.target.value) }), botaoIcone("lixo", "Tirar resposta", () => { lista.splice(i, 1); pintar(); })), consequencias()(o))), botao("Pôr resposta", () => { lista.push({ id: novoId(), nome: "", consequencias: [] }); pintar(); }));
    pintar();
    return caixa;
  }]], { pergunta: "", ato: 1, decidem: [], escolhas: {}, opcoes: [] });
function caminhos() {
  const lista = todos("caminho", (a, b) => (a.ato || 0) - (b.ato || 0));
  return [botao("Novo caminho", () => editarCaminho(null), { classe: "principal" }),
    lista.map((c) => h("section", { classe: "caixa", chave: "c" + c.id }, h("div", { classe: "linha" }, h("h3", { classe: "cresce" }, c.pergunta), h("small", null, `Ato ${c.ato}`), botaoIcone("engrenagem", "Editar", () => editarCaminho(c.id))), c.notas && h("p", { classe: "notas" }, c.notas),
      (c.decidem || []).map((p) => campo(doc("personagem", p)?.nome || "?", h("select", { valor: c.escolhas?.[p] ?? "", onchange: (e) => gravar("caminho", c.id, { escolhas: { ...c.escolhas, [p]: e.target.value ? +e.target.value : null } }) }, h("option", { value: "" }, "Ainda não decidiu"), (c.opcoes || []).map((o) => h("option", { value: o.id }, o.nome))))),
      (c.opcoes || []).map((o) => { const quem = Object.entries(c.escolhas || {}).filter(([, x]) => x === o.id).map(([p]) => doc("personagem", +p)?.nome); return h("div", { classe: "opcao-caminho" + (quem.length ? " tomada" : "") }, h("b", null, o.nome), quem.length > 0 && h("small", null, quem.join(", ")), (o.consequencias || []).map((x) => h("p", null, x.texto))); }))),
    !lista.length && vazio("Os caminhos guardam as grandes decisões e o que cada uma provoca.")];
}

const pessoas = () => [...todos("personagem").map((p) => ({ chave: `personagem:${p.id}`, nome: p.nome, mini: rostoDe(p), cor: p.cor })), ...todos("npc").map((n) => ({ chave: `npc:${n.id}`, nome: n.nome, mini: rostoDe(n) }))];
const editarLaco = (id) => { const g = pessoas().map((p) => [p.chave, p.nome]); return editarDoc("laco", id, id != null ? "Laço" : "Novo laço", [["de", "De", "escolha", { lista: g }], ["para", "Para", "escolha", { lista: g }], ["texto", "O que os liga (os jogadores leem se revelado)", "texto", { largo: true }], ["segredo", "Segredo", "area", { linhas: 2 }], ["revelado", "Revelado aos jogadores", "sim"]], { de: g[0]?.[0], para: g[1]?.[0], texto: "", revelado: false }).then((n) => {
  // Laço à vista de todos: as duas pontas passam a ser conhecidas.
  const l = n && doc("laco", n);
  if (l?.revelado) gravarVarios([l.de, l.para].filter((c) => c?.startsWith("npc:")).map((c) => ({ doc: "npc", id: +c.slice(4), campos: { conhecido: true } })));
}); };
const relacoes = () => [botao("Novo laço", () => editarLaco(null), { classe: "principal" }), h("p", { classe: "dica" }, "Linhas tracejadas só você vê. Clique num laço da lista para editar ou revelar."),
  todos("laco").length ? teia(pessoas(), todos("laco").map((l) => ({ ...l, escondido: !l.revelado })), (l) => editarLaco(l.id)) : vazio("Ligue personagens e NPCs para ver a teia.")];

export function cheias(r) {
  const vividas = todos("acontecimento").filter((a) => a.sessao != null).flatMap((a) => a.consequencias || []);
  const tomadas = todos("caminho").flatMap((c) => (c.opcoes || []).filter((o) => Object.values(c.escolhas || {}).includes(o.id)).flatMap((o) => o.consequencias || []));
  return Math.max(0, Math.min(r.fatias || 1, (r.marcas || 0) + [...vividas, ...tomadas].filter((c) => c.relogio === r.id).reduce((s, c) => s + (c.fatias || 0), 0)));
}
const editarRelogio = (id) => editarDoc("relogio", id, id != null ? "Relógio" : "Novo relógio", [["nome", "Nome, só para você"], ["publico", "Nome que os jogadores leem"], ["fatias", "Fatias", "numero", { min: 1, max: 24 }], ["ao_encher", "Quando encher", "area", { linhas: 2 }], ["notas", "Notas", "area"], ["mostrar", "Mostrar aos jogadores", "sim"]], { nome: "", publico: "", fatias: 6, marcas: 0 });
const relogios = () => [botao("Novo relógio", () => editarRelogio(null), { classe: "principal" }),
  h("ul", { classe: "cartoes grade" }, todos("relogio").map((r) => { const n = cheias(r); return h("li", { chave: "r" + r.id, classe: "cartao relogio-cartao" }, relogio(n, r.fatias || 1), h("div", null, h("div", { classe: "linha" }, h("b", { classe: "cresce" }, r.nome), botaoIcone("engrenagem", "Editar", () => editarRelogio(r.id))),
    h("span", { classe: "contador" }, botao("−", () => gravar("relogio", r.id, { marcas: (r.marcas || 0) - 1 }), { "aria-label": "Tirar fatia", disabled: n <= 0 }), h("b", null, `${n}/${r.fatias}`), botao("+", () => gravar("relogio", r.id, { marcas: (r.marcas || 0) + 1 }), { "aria-label": "Pôr fatia", disabled: n >= r.fatias })),
    n >= r.fatias && r.ao_encher && h("p", { classe: "segredo" }, r.ao_encher), r.notas && h("p", null, r.notas), r.mostrar && h("small", { classe: "selo" }, r.publico ? "os jogadores veem" : "dê um nome público para eles verem"))); })),
  !todos("relogio").length && vazio("Um relógio enche conforme o perigo se aproxima.")];

/** O diário na frente; o que só alguns mestres usam fica num lugar só. */
const FERRAMENTAS = { tempo: ["Linha do tempo", "O que pode acontecer, e quando aconteceu.", tempo], caminhos: ["Caminhos", "As grandes decisões do grupo e o que cada uma provoca.", caminhos], relacoes: ["Relações", "Quem está ligado a quem.", relacoes], relogios: ["Relógios", "Perigos que se aproximam aos poucos.", relogios], geradores: ["Geradores", "Nomes, tavernas e pessoas na hora.", abaGeradores] };
let ultima = "tempo";
export function abaHistoria(refazer) {
  const f = FERRAMENTAS[parte];
  if (f) ultima = parte;
  const abrir = (p) => () => { parte = p; refazer(); };
  return [h("nav", { classe: "subabas", role: "tablist" }, [["O que aconteceu", !f, "diario"], ["Ferramentas avançadas", !!f, ultima]].map(([t, ligada, p]) => h("button", { type: "button", role: "tab", "aria-selected": String(ligada), onclick: abrir(p) }, t))),
    f && [h("div", { classe: "segmentos", role: "group", "aria-label": "Ferramenta" }, Object.entries(FERRAMENTAS).map(([k, [t]]) => h("button", { type: "button", "aria-pressed": String(parte === k), onclick: abrir(k) }, t))), h("p", { classe: "dica" }, f[1])],
    h("div", { chave: "h" + parte, classe: "secoes" }, (f ? f[2] : abaDiario)(refazer))];
}
