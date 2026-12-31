/* A aba Itens do mestre: tesouros, lojas e os itens que ele mesmo inventou. */

import { doc, enviar, todos } from "./conexao.js";
import { avisar, botao, campo, dialogo, escolha, h, vazio } from "./base.js";
import { grimorio, itens, itensJa } from "./prontos.js";
import { COMO_LER, buscaNova, listaDeMagias } from "./magias.js";
import { abrirItens, mostrarItem } from "./itens.js";
import { ARMADURAS, ARMAS, PO, dinheiro } from "./equipamento.js";
import { VALOR } from "./tesouros.js";
import { abaTesouros } from "./tesouro.js";
import { abaLojas } from "./loja.js";
import { editarDoc } from "./form.js";
import { campoRetrato } from "./mestre-gente.js";

let parte = "tesouros";
export const verParte = (p) => { parte = p; };

const GRUPOS = ["Itens maravilhosos", "Armas", "Armaduras", "Poções", "Pergaminhos", "Anéis", "Varinhas e cajados", "Aventura", "Ferramentas", "Montarias e veículos", "Venenos"];
const campoPreco = ["preco", "", "livre", (v) => campo("Preço na loja, em PO", h("input", { type: "number", min: 0, step: "any", valor: v.preco == null ? "" : v.preco / PO, placeholder: "Vazio: pela raridade", title: `Pela raridade: ${Object.entries(VALOR).map(([r, n]) => `${r} ${n.toLocaleString("pt-BR")}`).join(", ")}`, oninput: (e) => (v.preco = e.target.value === "" ? null : Math.max(0, Math.round(+e.target.value * PO))) }))];
const campoBase = ["base", "", "livre", (v) => h("label", { classe: "campo" }, h("span", null, "Funciona como"), h("select", { valor: v.base ?? "", onchange: (e) => (v.base = e.target.value || null) }, h("option", { value: "" }, "Nenhuma arma ou armadura"),
  h("optgroup", { label: "Armas" }, Object.values(ARMAS).map((a) => h("option", { value: a.id }, a.nome))), h("optgroup", { label: "Armaduras" }, Object.values(ARMADURAS).map((a) => h("option", { value: a.id }, a.nome)))))];
export const editarItem = (id, padrao = {}) => editarDoc("item", id, id != null ? "Item da campanha" : "Novo item", [
  ["nome", "Nome", "texto", { largo: true, required: true, maxlength: 80, placeholder: "Lâmina do Rio" }],
  ["grupo", "Tipo", "escolha", { lista: GRUPOS }], ["raridade", "Raridade", "escolha", { lista: [["", "Sem magia"], ...["comum", "incomum", "raro", "muito raro", "lendário", "artefato"].map((r) => [r, r[0].toUpperCase() + r.slice(1)])] }],
  campoPreco, campoBase, ["bonus", "Bônus mágico", "escolha", { numero: true, lista: [[0, "Nenhum"], [1, "+1"], [2, "+2"], [3, "+3"]] }],
  ["texto", "O que faz", "area", { linhas: 5, dica: "O jogador lê isto quando encontra o item na loja ou na bolsa." }],
  ["sintonia", "Precisa de sintonia", "sim"], ["sorteia", "Pode aparecer em lojas e tesouros sorteados", "sim"], ["retrato", "Imagem", "livre", (v) => { const c = campoRetrato[3](v); c.firstChild.textContent = "Imagem"; return c; }],
], { nome: "", grupo: "Itens maravilhosos", raridade: "raro", preco: null, base: null, bonus: 0, texto: "", sintonia: false, sorteia: false, ...padrao });

/** Entrega direta, sem loja nem tesouro. */
const entregar = (x) => dialogo(`Entregar ${x.nome}`, (fechar) => h("div", { classe: "secoes" }, h("p", { classe: "dica" }, "Vai para a bolsa de quem?"),
  h("div", { classe: "dialogo-botoes" }, todos("personagem").map((p) => botao(p.nome, () => { if (enviar({ tipo: "personagem", id: p.id, acao: "bolsa", por: [x.nome], anunciar: true })) { fechar(); avisar(`${x.nome} está com ${p.nome}.`); } })))));

function meusItens(refazer) {
  const c = itensJa(), lista = todos("item");
  if (!c) itens().then((x) => x && refazer());
  return h("div", { classe: "duas" },
    h("section", { classe: "caixa" }, h("header", { classe: "linha" }, h("h2", { classe: "cresce" }, "Itens da campanha"), botao("Novo item", () => editarItem(null), { classe: "principal" })),
      h("p", { classe: "dica" }, "O que você registra aqui entra no catálogo. Dá para vender numa loja, pôr num tesouro ou entregar direto. Os jogadores só leem quando encontram."),
      lista.length ? h("ul", { classe: "simples estoque" }, lista.map((x) => { const y = c?.porId.get(`meu-${x.id}`); return h("li", { chave: "m" + x.id, classe: "linha" }, h("span", { classe: "marca-raridade", "data-raridade": x.raridade || "" }),
        h("button", { type: "button", classe: "cresce nome-item", onclick: () => y && mostrarItem(y) }, h("b", null, x.nome), h("small", null, [x.raridade || "sem magia", x.preco != null && dinheiro(x.preco), x.sorteia && "entra nos sorteios"].filter(Boolean).join(" · "))),
        todos("personagem").length > 0 && botao("Entregar", () => entregar(x), { classe: "pequeno" }), botao("Editar", () => editarItem(x.id), { classe: "pequeno" })); })) : vazio("Nenhum item seu ainda. Que tal a espada que a história pede?")),
    h("section", { classe: "caixa" }, h("h2", null, "Catálogo"), h("p", { classe: "dica" }, "Mais de 500 armas, armaduras, poções, venenos, montarias e itens mágicos, com o que cada um faz. Use um como ponto de partida para o seu."),
      botao("Abrir o catálogo", () => abrirItens("Catálogo de itens", { rotulo: "Copiar", escolher: (x) => { editarItem(null, { nome: `${x.nome} (cópia)`, grupo: x.grupo, raridade: x.raridade === "varia" ? "incomum" : x.raridade || "", preco: x.preco ?? null, base: ARMAS[x.id] || ARMADURAS[x.id] ? x.id : x.base?.length === 1 ? x.base[0] : null, bonus: x.bonus || 0, texto: (x.texto || []).join("\n\n"), sintonia: !!x.sintonia }); return ""; } }))));
}

let livro = null;
const busca = buscaNova();
function magias(refazer) {
  if (!livro) grimorio().then((g) => { if (g) { livro = g; refazer(); } });
  return h("section", { classe: "caixa secoes" }, h("p", { classe: "dica" }, COMO_LER), livro ? listaDeMagias(livro, busca, refazer) : h("p", { classe: "dica" }, "Abrindo o livro de magias…"));
}
export function abaItens(refazer) {
  return [h("nav", { classe: "subabas", role: "tablist" }, [["tesouros", "Tesouros"], ["lojas", "Lojas"], ["meus", "Meus itens"], ["magias", "Magias"]].map(([k, t]) => h("button", { type: "button", role: "tab", "aria-selected": String(parte === k), onclick: () => { parte = k; refazer(); } }, t))),
    h("div", { chave: "i" + parte, classe: "secoes" }, { tesouros: abaTesouros, lojas: abaLojas, meus: meusItens, magias }[parte](refazer))];
}
