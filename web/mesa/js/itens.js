/* O catálogo de itens: a lista com busca, a ficha de cada um e o que se faz com o que está na bolsa. */

import { doc, enviar, mesa } from "./conexao.js";
import { imagem } from "./arquivos.js";
import { avisar, botao, botaoIcone, campo, dialogo, escolha, h, markdown, normal, temTudo, pintar } from "./base.js";
import { CREDITO, itens } from "./prontos.js";
import { ARMADURAS, ARMAS, PO, ataqueDe, caVestindo, classeDe, dinheiro, dinheiroDe, menosUm, modsDe, notaDaArma, plural, reconhecer, usaArma, usaArmadura, vestido } from "./equipamento.js";
import { VALOR, seGasta } from "./tesouros.js";
import { redondo, valorDe as valorEmCobre } from "./lojas.js";
import { mil } from "./niveis.js";
import { golpesDeCura } from "./alvo.js";
import { dentroDoPacote, mantimentos } from "./comida.js";
import { verMagia } from "./magias.js";

const valorDe = (x) => (x.preco != null ? dinheiro(x.preco) + (x.junto ? ` (${x.junto})` : "") : VALOR[x.raridade] ? `vale perto de ${mil(VALOR[x.raridade] / (seGasta(x) ? 2 : 1))} PO` : "");
/** Uma linha: o que o item faz em números, ou de que tipo é. */
export function resumoDe(x) {
  const a = ARMAS[x.id], v = ARMADURAS[x.id];
  if (a) return [`${a.dado} ${a.tipo}`, notaDaArma(a)].filter(Boolean).join(" · ");
  if (v) return v.tipo === "escudo" ? "+2 na CA" : `CA ${v.base}${v.tipo === "leve" ? " + Destreza" : v.tipo === "média" ? " + Destreza (até 2)" : ""} · ${v.tipo}`;
  return x.raridade ? (x.raridade === "varia" ? "raridade varia" : x.raridade) : x.grupo;
}

/** "Pergaminho de magia: Sono (1º círculo)" → "Sono". */
const magiaDe = (t) => t.match(/: (.+) \((?:truque|\dº círculo)\)$/)?.[1];
/** A ficha de um item. `acoes(fechar)` põe botões embaixo; `titulo` é o nome escrito na bolsa; `valor: false` esconde o preço, que na loja é outro. */
export async function mostrarItem(x, { titulo = x.nome, base = x.id, acoes, raridade = x.raridade, valor = true } = {}) {
  if (x.base?.length === 1 && base === x.id) base = x.base[0];
  const c = await itens(), a = ARMAS[base], v = ARMADURAS[base];
  return dialogo(titulo, (fechar) => h("div", { classe: "secoes ficha-item" },
    h("p", { classe: "dica" }, [x.raridade ? `${x.grupo}, ${raridade === "varia" ? "raridade varia" : raridade}` : x.grupo, x.sintonia && `precisa de sintonia${x.classes ? ` (${x.classes.length > 7 ? "quem conjura magias" : x.classes.join(", ").toLowerCase()})` : ""}`, valor && valorDe({ ...x, raridade })].filter(Boolean).join(" · ")),
    x.arte != null && imagem(x.arte, x.nome, "arte-item"),
    x.meu && x.bonus > 0 && (a || v) && h("p", null, h("b", null, a ? `+${x.bonus} no acerto e no dano` : `+${x.bonus} na CA`)),
    a && h("p", null, h("b", null, a.nome === x.nome ? "" : `${a.nome}: `, `${a.dado} ${a.tipo}`), [`arma ${a.categoria}`, a.acuidade && "usa Força ou Destreza", a.leve && "leve", a.pesada && "pesada"].filter(Boolean).map((t) => ` · ${t}`), notaDaArma(a) && ` · ${notaDaArma(a).toLowerCase()}`),
    v && h("p", null, h("b", null, resumoDe(v)), v.forca > 0 && ` · pede Força ${v.forca}, senão anda 3 m a menos`, v.barulho && " · desvantagem em Furtividade"),
    (x.texto || []).length > 0 && h("div", { classe: "texto-item" }, markdown(x.texto.join("\n\n"))),
    a && c?.maestrias[a.maestria] && h("p", { classe: "dica" }, h("b", null, `Maestria, ${a.maestria}: `), c.maestrias[a.maestria], " Só bárbaro, guerreiro, ladino, paladino e patrulheiro usam maestria."),
    x.id === "spell-scroll" && magiaDe(titulo) && h("div", null, botao("Ler a magia do pergaminho", () => verMagia(magiaDe(titulo)))),
    acoes?.(fechar), !x.meu && !x.nosso && h("small", { classe: "credito" }, "SRD 5.2.1, Wizards of the Coast LLC, CC BY 4.0.")), { classe: "medio" });
}
export async function verItem(id, extra) {
  const x = (await itens())?.porId.get(id);
  if (x) mostrarItem(x, extra);
}

/* ---------- A lista ---------- */

const RARIDADES = [["", "Qualquer raridade"], ["nada", "Sem magia"], ["comum", "Comum"], ["incomum", "Incomum"], ["raro", "Raro"], ["muito raro", "Muito raro"], ["lendário", "Lendário"], ["artefato", "Artefato"]];
/** Um pergaminho para cada magia, a partir da ficha única do livro. */
const pergaminhos = (c) => { const x = c.porId.get("spell-scroll"); return !x ? [] : c.magias.map(([magia, n]) => { const nome = `${x.nome}: ${magia} (${n ? `${n}º círculo` : "truque"})`; return { ...x, chave: "p" + magia, nome, magia, circulo: n, raridade: n < 2 ? "comum" : n < 4 ? "incomum" : n < 6 ? "raro" : n < 9 ? "muito raro" : "lendário", busca: normal(nome) }; }); };
/** `escolher(item, raridade)` devolve o que avisar. A lista continua aberta para pôr mais de um. */
export async function abrirItens(titulo, { escolher, rotulo = "Pôr", outro }) {
  const c = await itens();
  if (!c) return;
  const lista = c.itens.flatMap((x) => (x.id === "spell-scroll" ? [{ ...x, nome: `${x.nome}, sorteado` }, ...pergaminhos(c)] : [x])), grupos = [...new Set(lista.map((x) => x.grupo))];
  let busca = "", grupo = "", raridade = "";
  const combina = (x) => !raridade || (raridade === "nada" ? !x.raridade : x.raridade === raridade || (x.raridade === "varia" && (x.id === "spell-scroll" || x.versoes?.some(([, r]) => r === raridade))));
  return dialogo(titulo, (fechar) => {
    const caixa = h("div", { classe: "secoes" });
    const repintar = () => {
      const q = normal(busca), acham = lista.filter((x) => (!x.magia || q || grupo === x.grupo) && (!q || temTudo(x.busca, q)) && (!grupo || x.grupo === grupo) && combina(x));
      pintar(caixa,
        h("div", { classe: "linha busca-bestiario", chave: "busca" }, h("input", { type: "search", classe: "cresce", placeholder: "Procurar: poção, anel, +1, longsword…", "aria-label": "Procurar item", valor: busca, oninput: (e) => { busca = e.target.value; repintar(); } }),
          escolha(grupo, [["", "Todos os tipos"], ...grupos], (v) => { grupo = v; repintar(); }, { "aria-label": "Tipo" }), escolha(raridade, RARIDADES, (v) => { raridade = v; repintar(); }, { "aria-label": "Raridade" }),
          botao("Pronto", () => fechar(), { classe: "principal" })),
        h("div", { classe: "bestiario itens", chave: "lista" },
          outro && busca.trim() && h("div", { chave: "outro" }, botao(`Pôr “${busca.trim()}” como escrevi`, () => { avisar(outro(busca.trim())); busca = ""; repintar(); })),
          [...Map.groupBy(acham, (x) => (x.meu ? "Itens da campanha" : x.grupo))].map(([g, v]) => [h("h3", null, g), h("ul", null, v.map((x) => h("li", { chave: x.chave || x.id },
            h("button", { type: "button", onclick: () => mostrarItem(x) }, h("span", { classe: "marca-raridade", "data-raridade": x.raridade || "" }), h("span", null, h("b", null, x.nome), h("small", null, [resumoDe(x), x.preco != null && dinheiro(x.preco)].filter(Boolean).join(" · ")))),
            escolher && botao(rotulo, () => { const t = escolher(x, raridade); if (t) avisar(t); }, { classe: "pequeno", "aria-label": `${rotulo} ${x.nome}` }))))]),
          !acham.length && h("p", { classe: "dica" }, outro ? "Nada com esse nome no catálogo, mas você pode pôr assim mesmo." : "Nada com esse nome."),
          h("small", { classe: "credito" }, CREDITO)));
    };
    repintar();
    return caixa;
  }, { classe: "medio" });
}

/* ---------- A bolsa do personagem ---------- */

const mexer = (p, campos) => enviar({ tipo: "personagem", id: p.id, acao: "bolsa", ...campos });
const nomeNaBolsa = (x) => (x.junto ? `${x.junto} ${plural(x.nome)}` : x.nome);

/** O que se achou, ganhou ou fez. Comprar é na loja, quando o mestre mostra uma. */
const porItem = (p) => abrirItens("Pôr na bolsa", { rotulo: "Guardar", outro: (t) => (mexer(p, { por: [t] }) ? `${t} foi para a bolsa.` : ""), escolher: (x) => (mexer(p, { por: [nomeNaBolsa(x)] }) ? `${x.nome} foi para a bolsa.` : "") });
function mudarDinheiro(p, editar) {
  return dialogo("Dinheiro", (fechar) => {
    const cx = [["PO", 100], ["PP", 10], ["PC", 1]].map(([m, vale]) => [m, vale, h("input", { type: "number", min: 0, max: 9999999, inputmode: "numeric", placeholder: "0" })]);
    const mover = (s) => () => {
      const cobre = cx.reduce((n, [, vale, e]) => n + vale * Math.max(0, Math.trunc(+e.value) || 0), 0);
      if (!cobre) return cx[0][2].focus();
      if (s < 0 && cobre > dinheiroDe(p)) return avisar(`A bolsa só tem ${dinheiro(dinheiroDe(p))}.`);
      if (mexer(p, { cobre: s * cobre })) fechar();
    };
    return h("div", { classe: "secoes" }, h("p", null, "Na bolsa: ", h("b", null, dinheiro(dinheiroDe(p)))), h("div", { classe: "grade-campos" }, cx.map(([m, , e]) => campo({ PO: "Peças de ouro", PP: "Peças de prata", PC: "Peças de cobre" }[m], e))),
      h("p", { classe: "dica" }, "1 de ouro vale 10 de prata, e 1 de prata vale 10 de cobre."), h("div", { classe: "dialogo-botoes" }, botao("Gastar", mover(-1), { classe: editar ? "" : "principal" }), editar && botao("Receber", mover(1), { classe: "principal" })));
  });
}

/** A loja que está na tela agora, para poder vender. */
const lojaNaTela = () => { if (!mesa.mestre) return mesa.visao.palco?.modo === "loja" ? mesa.visao.palco.loja : null; const l = doc("palco", 0); return l?.modo === "loja" && !l.escondido ? doc("loja", l.loja) : null; };
/** Quanto o mercador paga por uma unidade do que está escrito, e o que sobra na bolsa: { preco, resta }. Nada se ele não quer. */
export function avaliar(texto, c, compra) {
  const r = reconhecer(texto, c.mapa), { item, base, magico } = r, objeto = texto.match(/\(([\d.]+) PO\)$/)?.[1];
  // Um objeto de valor traz o preço no nome, "Cálice de prata (100 PO)", e vale inteiro.
  if (objeto) return { preco: +objeto.replaceAll(".", "") * PO, resta: null };
  if (!item) return null;
  const circulo = item.id === "spell-scroll" && +(texto.match(/(\d)º círculo/)?.[1] || 0), raridade = circulo !== false ? [1, 3, 5, 8, 9].findIndex((n) => circulo <= n) : null;
  const r2 = raridade != null ? ["comum", "incomum", "raro", "muito raro", "lendário"][raridade] : (item.versoes || []).find(([n]) => n === r.nome)?.[1] || item.raridade;
  const valor = (valorEmCobre(item, r2) || 0) + (magico && item.preco == null ? c.porId.get(base)?.preco || 0 : 0), bruto = (valor / (item.junto || 1)) * compra, preco = bruto >= 100 ? redondo(bruto) : Math.floor(bruto);
  return preco > 0 ? { preco, resta: menosUm(texto, r) } : null;
}

/** Um item da bolsa: o que é e o que dá para fazer com ele. */
async function abrirDaBolsa(p, texto, { editar, golpear }) {
  const c = await itens();
  if (!c) return;
  const r = reconhecer(texto, c.mapa), { item, base, magico } = r, f = p.ficha || {}, classe = classeDe(f), a = ARMAS[base], v = ARMADURAS[base];
  const loja = lojaNaTela(), venda = loja?.compra > 0 && avaliar(texto, c, loja.compra), total = /\([\d.]+ PO\)$/.test(texto);
  const resta = menosUm(texto, r), tirarUm = (extra) => mexer(p, { tirar: [texto], por: resta && !total ? [resta] : [], ...extra });
  const mudarFicha = (campos) => enviar({ tipo: "personagem", id: p.id, acao: "ficha", ficha: { ...structuredClone(f), ...campos } });
  const acoes = (fechar) => {
    const faz = (t, g, extra) => botao(t, () => { if (g() !== false) fechar(); }, extra), cura = golpesDeCura(item), roupa = v && vestido(f, c.mapa);
    const usa = roupa && (base === "shield" ? !!roupa.escudo && roupa.escudo.magico === magico : roupa.armadura?.id === base && roupa.armadura.magico === magico);
    const vestir = (depois, dizer) => { const novo = caVestindo(f, roupa, depois); if (mudarFicha(novo)) avisar(`${dizer} CA ${f.ca} → ${novo.ca}.`, 5000); };
    const nome = item && r.n > 1 ? item.nome : r.nome;
    return [
      mesa.ver ? null : h("div", { classe: "linha acoes-item" },
        editar && dentroDoPacote(texto) && faz("Abrir o pacote", () => { if (mexer(p, { tirar: [texto], por: dentroDoPacote(texto) })) avisar("O que havia no pacote está solto na bolsa."); }, { classe: "principal" }),
        cura && faz("Beber ou dar", () => { golpear({ nome: item.nome, efeito: cura, cura: true, bonus: null }).then((foi) => foi && tirarUm()); }, { classe: "principal" }),
        a && editar && !(f.ataques || []).some(([n]) => n === nome) && faz("Pôr nos ataques", () => {
          const monge = classe === "Monge" ? (f.ataques || []).find(([n]) => n === "Golpe desarmado")?.[2]?.match(/^1d\d+/)?.[0] : null;
          if (mudarFicha({ ataques: [...(f.ataques || []), ataqueDe(a, { x: modsDe(f), prof: f.prof || 2, treinado: usaArma(classe, a, f.regras?.treino), magico, monge, regras: f.regras, nome })] })) avisar(`${nome} está nos ataques.${usaArma(classe, a, f.regras?.treino) ? "" : " Sem a proficiência no acerto: a classe não é treinada com essa arma."}`, 5000);
        }, { classe: "principal" }),
        v && editar && (base === "shield" ? faz(usa ? "Guardar o escudo" : "Usar o escudo", () => vestir({ ...roupa, escudo: usa ? null : { magico } }, usa ? "Escudo guardado." : "Escudo no braço."), { classe: "principal" })
          : faz(usa ? "Tirar do corpo" : "Vestir", () => vestir({ ...roupa, armadura: usa ? null : { id: base, magico } }, usa ? "Armadura guardada." : `${ARMADURAS[base].nome} no corpo.`), { classe: "principal" })),
        venda && faz(`Vender ${venda.resta ? "1 " : ""}por ${dinheiro(venda.preco)}`, () => mexer(p, { tirar: [texto], por: venda.resta ? [venda.resta] : [], cobre: venda.preco })),
        r.n > 1 && !total && faz("Usar ou tirar 1", () => tirarUm()), faz(r.n > 1 && !total ? "Tirar tudo" : seGasta(item || {}) && !cura ? "Usar" : "Tirar da bolsa", () => mexer(p, { tirar: [texto] }))),
      v && editar && !usaArmadura(classe, v, f.regras?.treino) && h("p", { classe: "dica" }, `${classe} não é treinado com isso: vestindo, tem desvantagem em testes de Força e Destreza e não conjura magias.`),
      (a || v) && !editar && h("p", { classe: "dica" }, "O mestre fechou a edição da ficha: peça a ele para mudar os ataques ou a CA."),
    ];
  };
  if (item) return mostrarItem(item, { titulo: texto, base: base || item.id, raridade: (item.versoes || []).find(([n]) => n === r.nome)?.[1] || item.raridade, acoes });
  return dialogo(texto, (fechar) => h("div", { classe: "secoes ficha-item" }, h("p", { classe: "dica" }, total ? "Um objeto de valor. Um mercador paga o quanto vale." : "Este item não está no catálogo."), acoes(fechar)));
}

/** A parte de cima da aba Bolsa: dinheiro e equipamento. */
export function bolsa(p, { editar, golpear }) {
  const m = mantimentos(p.ficha?.equipamento), dias = (n) => (n === 1 ? "1 dia" : `${n} dias`);
  const lista = (p.ficha?.equipamento || []).filter((t) => p.dinheiro != null || !/^[\d.]+ (PO|PP|PC)\b/.test(t));
  return [
    h("div", { classe: "linha dinheiro" }, h("b", { classe: "cresce" }, dinheiro(dinheiroDe(p))), !mesa.ver && botao(editar ? "Gastar ou receber" : "Gastar", () => mudarDinheiro(p, editar), { classe: "pequeno" })),
    h("div", { classe: "linha" }, h("h3", { classe: "cresce" }, "Equipamento"), !mesa.ver && editar && botao("Pôr item", () => porItem(p), { classe: "pequeno" })),
    h("p", { classe: "dica" }, m.comida || m.bebida ? `Mantimentos: comida para ${dias(m.comida)}, bebida para ${dias(m.bebida)}. Gastam no descanso longo.` : "Sem comida nem bebida para o descanso longo."),
    lista.length ? h("ul", { classe: "simples bolsa" }, lista.map((t, i) => h("li", { chave: `${i}${t}` }, h("button", { type: "button", onclick: () => abrirDaBolsa(p, t, { editar, golpear }) }, t)))) : h("p", { classe: "dica" }, "A bolsa está vazia."),
  ];
}
