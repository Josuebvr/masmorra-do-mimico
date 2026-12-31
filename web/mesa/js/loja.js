/* A loja do mercador. O mestre configura, sorteia o estoque, muda o que quiser e põe na tela;
   o jogador olha a vitrine e compra com as moedas da bolsa. */

import { doc, enviar, gravar, mesa, remover, todos } from "./conexao.js";
import { avisar, botao, botaoIcone, campo, confirmar, dialogo, escolha, h, novoId, pintar, vazio } from "./base.js";
import { itens, itensJa, paraSortear } from "./prontos.js";
import { abrirItens, avaliar, mostrarItem, resumoDe } from "./itens.js";
import { ARMADURAS, ARMAS, classeDe, dinheiro, dinheiroDe, plural, reconhecer, usaArma, usaArmadura } from "./equipamento.js";
import { concreto } from "./tesouros.js";
import { COMPRA, MAGIA, PORTES, PRECOS, TIPOS_LOJA, batizar, comPreco, linhaDaLoja, montarEstoque, valorDe } from "./lojas.js";
import { comPalco, palco } from "./palco.js";
import { nivelDe } from "./niveis.js";

const comLote = (x, n = 1) => { const t = (x.lote || 1) * n; return t === 1 ? x.nome : x.plural ? `${t} ${x.plural}` : `${t} × ${x.nome}`; };
const verDaLoja = (c, x, acoes) => { const y = c?.porId.get(x.id); return y && mostrarItem(y, { titulo: x.nome, base: reconhecer(x.nome, c.mapa).base || x.id, raridade: x.raridade, valor: false, acoes }); };
/** Na ordem de quem procura: primeiro o que chama a atenção, depois por tipo. */
const porGrupo = (c, lista) => [...Map.groupBy(lista, (x) => { const y = c?.porId.get(x.id); return y?.meu ? "Peças especiais" : x.raridade && y?.grupo !== "Poções" ? "Mágicos" : y?.grupo || "Outros"; })]
  .sort(([a], [b]) => ["Peças especiais", "Mágicos", "Poções", "Armas", "Armaduras", "Aventura", "Ferramentas", "Outros"].indexOf(a) - ["Peças especiais", "Mágicos", "Poções", "Armas", "Armaduras", "Aventura", "Ferramentas", "Outros"].indexOf(b));

/* ---------- Mestre ---------- */

let aberta = null;
const nivelDoGrupo = () => { const l = todos("personagem").filter((p) => (p.falhas || 0) < 3).map(nivelDe); return l.length ? Math.round(l.reduce((s, n) => s + n, 0) / l.length) : doc("config", 0)?.nivel || 1; };
const classesDoGrupo = () => { const l = todos("personagem").map((p) => classeDe(p.ficha)); return l.every(Boolean) ? l : []; };
const naTela = (l) => { const p = palco(); return p.modo === "loja" && p.loja === l.id && !p.escondido; };
const mostrar = (l) => comPalco({ modo: "loja", loja: l.id, titulo: "" });
const fecharLoja = () => comPalco({ modo: "nada", titulo: "" });

/** O formulário vale para a loja nova e para mudar uma que já existe. Devolve as escolhas. */
function configurar(l) {
  const v = l ? { ...l } : { tipo: "geral", porte: 1, nivel: nivelDoGrupo(), precos: 1, magia: 1, compra: 0.5, ...batizar("geral") };
  let batizada = !l;
  return dialogo(l ? "Configurar a loja" : "Nova loja", (fechar) => {
    const caixa = h("div", { classe: "secoes" });
    const por = (campos) => { Object.assign(v, campos); repintar(); }, numeros = (lista, k) => escolha(v[k], lista, (x) => por({ [k]: +x }));
    const repintar = () => pintar(caixa,
      h("div", { classe: "escolhas", role: "group", "aria-label": "Tipo de mercador" }, Object.entries(TIPOS_LOJA).map(([k, t]) => h("button", { type: "button", chave: k, "aria-pressed": String(v.tipo === k), onclick: () => por({ tipo: k, ...(batizada && batizar(k)) }) }, h("b", null, t.nome), h("small", null, t.resumo)))),
      h("div", { classe: "grade-campos" },
        campo("Tamanho", escolha(v.porte, PORTES.map(([n, d], i) => [i, `${n}: ${d.toLowerCase()}`]), (x) => por({ porte: +x }))),
        campo("Nível dos personagens", h("input", { type: "number", min: 1, max: 20, valor: v.nivel, onchange: (e) => por({ nivel: Math.min(20, Math.max(1, Math.trunc(+e.target.value) || 1)) }) })),
        campo("Itens mágicos", numeros(MAGIA, "magia")), campo("Preços", numeros(PRECOS, "precos")), campo("Compra dos jogadores por", numeros(COMPRA, "compra"))),
      h("p", { classe: "dica" }, "Quanto maior o nível, mais raros os itens mágicos. Até o nível 4, as armaduras mais caras ficam de fora."),
      h("div", { classe: "grade-campos" }, campo("Nome da loja", h("span", { classe: "linha" }, h("input", { classe: "cresce", valor: v.nome, maxlength: 80, oninput: (e) => { v.nome = e.target.value; batizada = false; } }), botaoIcone("dado", "Sortear outro nome", () => { batizada = true; por(batizar(v.tipo)); })), "largo"),
        campo("O que o mercador diz", h("input", { valor: v.fala || "", maxlength: 200, oninput: (e) => { v.fala = e.target.value; batizada = false; } }), "largo")),
      h("div", { classe: "dialogo-botoes" }, l && botao("Apagar", async () => { if (await confirmar("Apagar", `“${l.nome}” some para sempre.`, "Apagar")) { if (naTela(l)) fecharLoja(); remover(["loja", l.id]); fechar(); } }, { classe: "perigo esquerda" }),
        botao("Cancelar", () => fechar()), l && botao("Só salvar", () => fechar({ ...v, sortear: false })), botao(l ? "Salvar e sortear de novo" : "Montar a loja", () => fechar({ ...v, sortear: true }), { classe: "principal" })));
    repintar();
    return caixa;
  }, { classe: "grande" });
}
const estoque = (c, v, ficam) => montarEstoque(paraSortear(c), { ...v, classes: classesDoGrupo(), ficam });
const comNovosPrecos = (lista, precos) => lista.map((x) => ({ ...x, preco: comPreco(x.valor, precos) }));
async function salvar(l) {
  const v = await configurar(l), c = v && (await itens());
  if (!c) return;
  const { sortear, id: _, itens: __, ...campos } = v, antes = l ? doc("loja", l.id)?.itens || [] : [], id = l?.id ?? novoId();
  gravar("loja", id, { ...campos, nome: v.nome.trim() || TIPOS_LOJA[v.tipo].nome, itens: sortear ? estoque(c, v, comNovosPrecos(antes.filter((x) => x.fixo), v.precos)) : comNovosPrecos(antes, v.precos) });
  aberta = id;
}

export function abaLojas(refazer) {
  const c = itensJa(), lojas = todos("loja"), l = lojas.find((x) => x.id === aberta) || lojas.find(naTela) || lojas[0];
  if (!c) { itens().then((x) => x && refazer()); return h("p", { classe: "dica" }, "Abrindo o catálogo…"); }
  if (!l) return vazio("Encontraram um mercador? Escolha o tipo, e o estoque sai pronto na medida do grupo. Você muda o que quiser antes de mostrar.", botao("Nova loja", () => salvar(), { classe: "principal" }));
  const lista = l.itens || [], mudar = (k, campos) => gravar("loja", l.id, { itens: (doc("loja", l.id)?.itens || []).map((x) => (x.k === k ? { ...x, ...campos } : x)) });
  const por = (x, extra) => { const atual = doc("loja", l.id)?.itens || []; gravar("loja", l.id, { itens: [linhaDaLoja(x, { precos: l.precos, k: Math.max(0, ...atual.map((y) => y.k)) + 1, fixo: true, ...extra }), ...atual] }); };
  const porItem = () => abrirItens(`Pôr em ${l.nome}`, { rotulo: "Pôr", escolher: (x, raridade) => {
    const y = x.raridade && !x.meu ? concreto(x, { magias: c.magias, ...(x.raridade === "varia" && raridade && raridade !== "nada" && { raridade }) }) : { nome: x.nome, raridade: x.raridade };
    const valor = valorDe(x, y.raridade);
    por(x, { nome: y.nome, raridade: y.raridade || "", valor: valor ?? 0, qtd: x.raridade ? 1 : null });
    return valor == null ? `${y.nome} entrou de graça: ponha um preço na lista.` : `${y.nome} entrou na loja por ${dinheiro(comPreco(valor, l.precos))}.`;
  } });
  const linha = (x) => h("li", { chave: "i" + x.k, classe: "linha" }, h("span", { classe: "marca-raridade", "data-raridade": x.raridade || "" }), h("button", { type: "button", classe: "cresce nome-item", title: "Ver o que é", onclick: () => verDaLoja(c, x) }, h("b", null, comLote(x)), h("small", null, [x.raridade || "", x.fixo && "posto por você", x.qtd === 0 && "esgotado"].filter(Boolean).join(" · "))),
    h("label", { classe: "xp-de" }, h("input", { type: "number", min: 0, step: "any", valor: x.preco / 100, "aria-label": `Preço de ${x.nome} em peças de ouro`, onchange: (e) => { const preco = Math.min(1e9, Math.max(0, Math.round((+e.target.value || 0) * 100))); mudar(x.k, { preco, valor: Math.round(preco / l.precos) }); } }), "PO"),
    h("label", { classe: "xp-de" }, h("input", { type: "number", min: 0, max: 999, valor: x.qtd ?? "", placeholder: "∞", title: "Vazio: não acaba", "aria-label": `Quantos ${x.nome} há na loja; vazio, não acaba`, onchange: (e) => mudar(x.k, { qtd: e.target.value === "" ? null : Math.min(999, Math.max(0, Math.trunc(+e.target.value) || 0)) }) }), "un."),
    botaoIcone("lixo", `Tirar ${x.nome}`, () => gravar("loja", l.id, { itens: (doc("loja", l.id)?.itens || []).filter((y) => y.k !== x.k) })));
  return [
    h("div", { classe: "linha lojas" }, lojas.map((x) => h("button", { type: "button", chave: "l" + x.id, classe: "botao", "aria-pressed": String(x === l), onclick: () => { aberta = x.id; refazer(); } }, x.nome, naTela(x) && " · na tela")), botao("Nova loja", () => salvar(), { classe: lojas.length ? "" : "principal" })),
    h("section", { classe: "caixa", chave: "loja" + l.id }, h("header", { classe: "linha" }, h("div", { classe: "cresce" }, h("h2", null, l.nome), h("p", { classe: "dica" }, [TIPOS_LOJA[l.tipo]?.nome, PORTES[l.porte]?.[0].toLowerCase(), `nível ${l.nivel}`, l.precos !== 1 && `preços ${PRECOS.find(([n]) => n === l.precos)?.[1].toLowerCase()}`].filter(Boolean).join(" · "))),
      naTela(l) ? botao("Fechar a loja", fecharLoja) : botao("Mostrar aos jogadores", () => mostrar(l), { classe: "principal" })),
      h("div", { classe: "pilha linha" }, botao("Configurar", () => salvar(l)), botao("Outro estoque", async () => { if (!lista.length || await confirmar("Outro estoque", "Os itens sorteados são trocados. Os que você pôs à mão ficam.", "Sortear", false)) gravar("loja", l.id, { itens: estoque(c, l, (doc("loja", l.id)?.itens || []).filter((x) => x.fixo)) }); }), botao("Pôr um item", porItem)),
      naTela(l) && h("p", { classe: "dica" }, "Os jogadores estão vendo. O que você mudar aqui muda na tela deles, e cada compra aparece na conversa."),
      porGrupo(c, lista).map(([g, v]) => [h("h3", { chave: "h" + g }, g), h("ul", { classe: "simples estoque", chave: "g" + g }, v.map(linha))]),
      !lista.length && h("p", { classe: "dica" }, "A loja está vazia. Sorteie um estoque ou ponha itens.")),
  ];
}

/* ---------- Jogador ---------- */

/** Se já se sabe que a classe não é treinada com a peça, melhor dizer antes da compra. */
function semTreino(c, x, p) {
  const r = c && reconhecer(x.nome, c.mapa), classe = classeDe(p?.ficha), y = c?.porId.get(x.id);
  if (!r || !TREINADAS.has(classe)) return "";
  if (y?.classes && !y.classes.includes(classe)) return `${classe} não consegue usar`;
  return (ARMAS[r.base] && !usaArma(classe, ARMAS[r.base], p?.ficha?.regras?.treino)) || (ARMADURAS[r.base] && !usaArmadura(classe, ARMADURAS[r.base], p?.ficha?.regras?.treino)) ? `${classe} não tem treino com isso` : "";
}
const TREINADAS = new Set(["Bárbaro", "Bardo", "Bruxo", "Clérigo", "Druida", "Feiticeiro", "Guerreiro", "Ladino", "Mago", "Monge", "Paladino", "Patrulheiro"]);

function comprar(l, x, p, c) {
  const max = Math.min(x.qtd ?? 99, 99, x.preco > 0 ? Math.floor(dinheiroDe(p) / x.preco) : 99);
  let n = 1;
  return dialogo(`Comprar ${comLote(x)}?`, (fechar) => {
    const caixa = h("div", { classe: "secoes" });
    const repintar = () => pintar(caixa, semTreino(c, x, p) && h("p", { classe: "dica" }, `${semTreino(c, x, p)}. Pode servir para outra pessoa.`),
      max > 1 && h("div", { classe: "linha" }, h("span", { classe: "cresce" }, "Quantos"), h("span", { classe: "contador" }, botao("−", () => { n--; repintar(); }, { disabled: n <= 1, "aria-label": "Menos" }), h("b", null, n), botao("+", () => { n++; repintar(); }, { disabled: n >= max, "aria-label": "Mais" }))),
      h("p", null, h("b", null, x.preco ? dinheiro(x.preco * n) : "De graça"), `. ${p.nome} fica com ${dinheiro(dinheiroDe(p) - x.preco * n)}.`),
      h("div", { classe: "dialogo-botoes" }, botao("Cancelar", () => fechar()), botao("Comprar", () => { if (enviar({ tipo: "personagem", id: p.id, acao: "comprar", loja: l.id, item: x.k, quantos: n, preco: x.preco })) { fechar(); avisar(`${comLote(x, n)}: está na bolsa.`); } }, { classe: "principal" })));
    repintar();
    return caixa;
  });
}

/** O que está na tela quando o mestre mostra uma loja. `quem`: o personagem escolhido; `trocar(id)` muda. */
export function vitrine(l, meus, quem, trocar, repintar) {
  const c = itensJa(), p = quem;
  if (!c) itens().then((x) => x && repintar());
  const tem = p ? dinheiroDe(p) : 0, pode = p && !mesa.ver;
  const vende = c && pode && l.compra > 0 ? (p.ficha?.equipamento || []).map((t) => [t, avaliar(t, c, l.compra)]).filter(([, v]) => v) : [];
  const linha = (x) => {
    const y = c?.porId.get(x.id), falta = x.preco - tem, acabou = x.qtd === 0, treino = semTreino(c, x, p), pagar = () => comprar(l, x, p, c);
    return h("li", { chave: "v" + x.k, classe: acabou ? "acabou" : "" }, h("span", { classe: "marca-raridade", "data-raridade": x.raridade || "" }),
      h("button", { type: "button", classe: "cresce nome-item", onclick: () => verDaLoja(c, x, pode && !acabou && falta <= 0 ? (fechar) => h("div", { classe: "dialogo-botoes" }, botao(`Comprar por ${dinheiro(x.preco)}`, () => { fechar(); pagar(); }, { classe: "principal" })) : null) }, h("b", null, comLote(x)), h("small", null, [y && !y.meu ? resumoDe(y) : x.raridade || y?.grupo, x.qtd > 0 && x.qtd <= 5 && (x.qtd === 1 ? "só um" : `restam ${x.qtd}`), treino].filter(Boolean).join(" · "))),
      h("span", { classe: "preco-loja" }, h("b", null, x.preco ? dinheiro(x.preco) : "De graça"), !acabou && pode && falta > 0 && h("small", null, `faltam ${dinheiro(falta >= 100 ? Math.ceil(falta / 100) * 100 : falta)}`)),
      acabou ? h("span", { classe: "dica" }, "Acabou") : pode && botao("Comprar", pagar, { classe: falta > 0 ? "" : "ouro", disabled: falta > 0, "aria-label": `Comprar ${x.nome}` }));
  };
  return h("section", { classe: "vitrine", "aria-label": l.nome },
    h("header", null, h("h2", null, l.nome), l.fala && h("p", null, l.fala),
      p && h("div", { classe: "linha dinheiro" }, meus.length > 1 ? escolha(p.id, meus.map((x) => [x.id, x.nome]), (v) => trocar(+v), { "aria-label": "Quem compra" }) : h("span", null, `Bolsa de ${p.nome}`), h("b", { classe: "cresce" }, dinheiro(tem)))),
    porGrupo(c, l.itens || []).map(([g, v]) => h("section", { chave: "s" + g }, h("h3", null, g), h("ul", { classe: "simples" }, v.map(linha)))),
    !(l.itens || []).length && h("p", { classe: "dica" }, "As prateleiras estão vazias."),
    vende.length > 0 && h("details", { classe: "mais-opcoes", chave: "vender" }, h("summary", null, "Vender da sua bolsa"), h("ul", { classe: "simples" }, vende.map(([t, v], i) => h("li", { chave: `b${i}${t}` }, h("span", { classe: "cresce" }, t), h("span", { classe: "preco-loja" }, h("b", null, dinheiro(v.preco)), v.resta && h("small", null, "cada")), botao(v.resta ? "Vender 1" : "Vender", async () => (await confirmar(`Vender ${v.resta ? "1 de " : ""}${t}?`, `${l.nome} paga ${dinheiro(v.preco)}.`, "Vender", false)) && enviar({ tipo: "personagem", id: p.id, acao: "bolsa", tirar: [t], por: v.resta ? [v.resta] : [], cobre: v.preco }), { "aria-label": `Vender ${t}` }))))),
  );
}
