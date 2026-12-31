/* Personagens dos jogadores, NPCs e criaturas. */

import { doc, enviar, gravar, mesa, todos } from "./conexao.js";
import { avisar, botao, botaoIcone, campo, chave, confirmar, corDe, escolha, h, normal, novoId, vazio } from "./base.js";
import { escolherArquivos, imagem, rosto, subirImagem } from "./arquivos.js";
import { barraVida, condicoes, ficha, pvDe, pvMax } from "./ficha.js";
import { mostrarImagem, rostoDe } from "./palco.js";
import { editarDoc } from "./form.js";
import { encarnar } from "./conversa.js";
import { NDS, XP_POR_ND, mil, nivelDe } from "./niveis.js";
import { abaNivel } from "./mestre-nivel.js";
import { abrirBestiario, fichaDaPronta } from "./bestiario.js";
import { criarPersonagem } from "./criar.js";

export const verParte = (p) => { parte = p; };
let parte = "personagens", aberto = null, busca = "";
const retratos = () => todos("imagem").filter((i) => i.tipo !== "Mapa");
export const campoRetrato = ["retrato", "Retrato", "livre", (v) => {
  const s = h("select", { valor: v.retrato ?? "", onchange: (e) => (v.retrato = e.target.value === "" ? null : +e.target.value) }, h("option", { value: "" }, "Sem retrato"), retratos().map((i) => h("option", { value: i.id }, i.nome)));
  return campo("Retrato", h("span", { classe: "linha" }, s, botao("Enviar imagem", async () => {
    const [f] = await escolherArquivos("image/*");
    if (!f) return;
    try {
      const id = novoId();
      gravar("imagem", id, { nome: v.nome || f.name.replace(/\.\w+$/, ""), tipo: "Retrato", ...(await subirImagem(f, { retrato: true })) });
      s.append(h("option", { value: id }, v.nome || f.name));
      s.value = v.retrato = id;
    } catch (e) { avisar(e.message); }
  })));
}];

/** Escolher o ND já põe o XP dele; o número continua editável. */
const campoNd = ["nd", "", "livre", (v) => {
  const xp = h("input", { type: "number", min: 0, valor: v.xp || 0, "aria-label": "XP", oninput: (e) => (v.xp = +e.target.value || 0) });
  return campo("Nível de desafio e XP", h("span", { classe: "linha" }, escolha(v.nd ?? "", [["", "Sem ND"], ...NDS.map((n) => [n, `ND ${n}`])], (n) => { v.nd = n || null; if (n) xp.value = v.xp = XP_POR_ND[n]; }, { "aria-label": "Nível de desafio" }), xp, "XP"));
}];
/** Ataques no formato das fichas: [nome, bônus com sinal, dano, nota]. Sem bônus, o dano vale direto. */
export const ataquesDe = (f) => (f.ataques || []).map((a) => (Array.isArray(a) ? a : [a.nome, a.bonus == null ? "" : a.bonus >= 0 ? `+${a.bonus}` : String(a.bonus), a.dano, a.nota]));
/** Só o básico à vista; o resto quase nunca se usa. `retrato` fica de fora quando a criatura já está na luta. */
export const camposCriatura = (retrato = null) => [
  ["nome", "Nome"], ["lado", "Lado", "escolha", { lista: ["Inimigo", "Aliado", "Neutro"] }], ["pv", "PV", "numero"], ["ca", "CA", "numero"],
  ["ataques", "Ataques", "linhas", { colunas: [["nome", "Nome", { classe: "cresce" }], ["bonus", "Acerto", { classe: "curto", numero: true }], ["dano", "Dano, 1d6+2 cortante"]], nova: { nome: "", bonus: 4, dano: "" }, acao: "Pôr ataque",
    ler: (v) => (v || []).map((a) => (Array.isArray(a) ? { nome: a[0], bonus: parseInt(String(a[1]).replace("−", "-"), 10) || 0, dano: a[2] } : a)) }],
  retrato,
  ["", "Mais opções", "grupo", [
    ["nome_publico", "Nome que os jogadores leem"], ["iniciativa", "Bônus de iniciativa", "numero"], ["con", "Salvaguarda de Constituição", "numero"], ["desl", "Deslocamento", "texto", { placeholder: "9 m" }], ["casas", "Casas no mapa", "numero", { min: 1, max: 4 }],
    campoNd,
    ["lendarias", "Ações lendárias", "numero"], ["resistencias", "Resistências lendárias", "numero"],
    ["fases", "Fases: mudam a criatura quando a vida baixa", "linhas", { colunas: [["pv", "% de PV", { classe: "curto", numero: true }], ["titulo", "Título"], ["notas", "O que muda", { classe: "cresce", area: true }]], nova: { pv: 50, titulo: "", notas: "" }, acao: "Pôr fase" }],
    ["membros", "Membros, se for um grupo que age junto", "linhas", { colunas: [["nome", "Nome"], ["notas", "O que faz", { classe: "cresce" }]], nova: { nome: "", notas: "", fora: false }, acao: "Pôr membro" }],
    ["notas", "Notas, só para você", "area"], ["mostrar_ferido", "Os jogadores veem quando está ferido", "sim"],
  ]],
];
export const editarCriatura = (id) => editarDoc("criatura", id, id != null ? "Criatura" : "Nova criatura", camposCriatura(campoRetrato), { nome: "", lado: "Inimigo", pv: 10, ca: 12, iniciativa: 0, con: 0, xp: 0, casas: 1, lendarias: 0, resistencias: 0, mostrar_ferido: true, ataques: [] });
const novaCriatura = () => abrirBestiario("Nova criatura", { campanha: false, doZero: () => editarCriatura(null), escolher: (id) => avisar(`${doc("criatura", id)?.nome} está na campanha. Mude o que quiser na engrenagem.`) });
export const editarNpc = (id, padrao = {}) => editarDoc("npc", id, id != null ? "NPC" : "Novo NPC", [["nome", "Nome"], ["nome_publico", "Nome que os jogadores leem"], ["papel", "Papel", "texto", { largo: true }], ["voz", "Voz e jeito", "texto", { largo: true }], ["desejo", "O que quer", "area", { linhas: 2 }], ["segredo", "Segredo", "area", { linhas: 2 }], ["sabe", "O que sabe", "area"], ["notas", "Notas", "area"], campoRetrato, ["vivo", "Está vivo", "sim"], ["conhecido", "Os jogadores já o conhecem", "sim"]], { nome: "", vivo: true, conhecido: false, ...padrao });

async function novoPersonagem() {
  const p = await criarPersonagem({ nivel: doc("config", 0)?.nivel || 1, donos: donos() });
  if (!p) return;
  aberto = novoId();
  gravar("personagem", aberto, { ...p, nivel: doc("config", 0)?.nivel || 1, ferimento: 0, condicoes: [], gastos: {}, ficha_aberta: true });
}
const donos = () => [["", "Sem jogador"], ...mesa.jogadores.map((n) => [n, n])];
const agir = (id, acao) => enviar({ tipo: "personagem", id, acao });
async function descansar(tipo) {
  const longo = tipo === "descanso_longo";
  if (await confirmar(longo ? "Descanso longo" : "Descanso curto", longo ? "Todo o grupo recupera PV, recursos e dados de vida." : "O grupo recupera os recursos de descanso curto. Os dados de vida cada um rola na própria ficha.", "Descansar", false)) todos("personagem").forEach((p) => agir(p.id, tipo));
}

function personagens(refazer) {
  const lista = todos("personagem"), p = lista.find((x) => x.id === aberto) || lista[0];
  if (!p) return vazio("Cada jogador pode criar o seu na tela dele, em cinco passos. Você também pode criar aqui e escolher quem joga.", botao("Novo personagem", novoPersonagem, { classe: "principal" }));
  const carta = p.carta || {};
  return h("div", { classe: "duas gente" },
    h("section", null,
      h("div", { classe: "pilha linha" }, botao("Novo personagem", novoPersonagem), botao("Descanso curto", () => descansar("descanso_curto")), botao("Descanso longo", () => descansar("descanso_longo"))),
      h("ul", { classe: "cartoes" }, lista.map((x) => h("li", { chave: "p" + x.id, classe: "cartao" + (x.id === p.id ? " atual" : "") }, h("button", { type: "button", classe: "companheiro", onclick: () => { aberto = x.id; refazer(); } }, rosto(rostoDe(x), x.nome, x.cor), h("div", null, h("b", null, x.nome), h("small", null, `${x.dono || "sem jogador"} · nível ${nivelDe(x)}`), barraVida(pvDe(x) / pvMax(x), `${pvDe(x)}/${pvMax(x)}`), condicoes(x.condicoes)))))),
      h("section", { classe: "caixa", chave: "c" + p.id }, h("h3", null, `Só o mestre: ${p.nome}`),
        campo("Quem joga", escolha(p.dono, p.dono && !mesa.jogadores.includes(p.dono) ? [...donos(), [p.dono, `${p.dono} (não entrou ainda)`]] : donos(), (x) => gravar("personagem", p.id, { dono: x || null }))),
        p.dono && botao(`Ver a tela de ${p.dono}`, () => open(`/mesa/?ver=${encodeURIComponent(p.dono)}#${mesa.id}`, "_blank")),
        chave("O jogador pode editar a ficha", p.ficha_aberta, (v) => gravar("personagem", p.id, { ficha_aberta: v })),
        (carta.frente != null || p.ficha?.artefato) && chave("Entregar o item especial", carta.entregue, (v) => gravar("personagem", p.id, { carta: { ...carta, entregue: v } })),
        (p.falhas || 0) >= 3 && botao("Trazer de volta com 1 PV", () => agir(p.id, "reviver"), { classe: "principal" }),
        campo("Segredos e planos", h("textarea", { rows: 4, valor: p.segredo || "", onchange: (e) => gravar("personagem", p.id, { segredo: e.target.value }) })),
        h("div", { classe: "pilha linha" }, botao("Dados do personagem", () => editarDoc("personagem", p.id, p.nome, [["nome", "Nome"], ["epiteto", "Epíteto"], ["cor", "Cor", "texto", { type: "color" }], campoRetrato])),
          p.retrato != null && botao("Mostrar o retrato", () => mostrarImagem(p.retrato, p.nome))))),
    h("section", { classe: "caixa" }, ficha({ ...p, mini: rostoDe(p) }, refazer, { mestre: true })));
}
function npcs(refazer) {
  const b = normal(busca), lista = todos("npc").filter((n) => normal([n.nome, n.papel, n.notas].join(" ")).includes(b));
  return [h("div", { classe: "linha" }, h("input", { type: "search", placeholder: "Procurar", valor: busca, "aria-label": "Procurar NPC", oninput: (e) => { busca = e.target.value; refazer(); } }), botao("Novo NPC", () => editarNpc(null), { classe: "principal" })),
    h("ul", { classe: "cartoes grade" }, lista.map((n) => h("li", { chave: "n" + n.id, classe: "cartao npc" + (n.vivo === false ? " morto" : "") },
      h("header", null, rosto(rostoDe(n), n.nome), h("div", null, h("b", null, n.nome), h("small", null, n.papel)), botaoIcone("conversa", `Falar como ${n.nome}`, () => encarnar(n.nome_publico || n.nome)), n.retrato != null && botaoIcone("cena", "Mostrar o retrato aos jogadores", () => { mostrarImagem(n.retrato, n.nome_publico || n.nome); gravar("npc", n.id, { conhecido: true }); }), botaoIcone("engrenagem", "Editar", () => editarNpc(n.id))),
      [["Voz", n.voz], ["Quer", n.desejo], ["Segredo", n.segredo], ["Sabe", n.sabe], ["", n.notas]].map(([r, t]) => t && h("p", null, r && h("b", null, r + ": "), t)),
      chave("Os jogadores já conhecem", n.conhecido, (v) => gravar("npc", n.id, { conhecido: v }))))),
    !lista.length && vazio(busca ? "Nada encontrado." : "Nenhum NPC ainda. Os geradores, em História, também criam pessoas.")];
}
function criaturas() {
  return [botao("Nova criatura", novaCriatura, { classe: "principal" }),
    h("ul", { classe: "cartoes grade" }, todos("criatura").map((c) => h("li", { chave: "k" + c.id, classe: "cartao npc" }, h("header", null, rosto(rostoDe(c), c.nome), h("div", null, h("b", null, c.nome), h("small", null, `${c.lado}${c.pv ? ` · ${c.pv} PV · CA ${c.ca}` : ""}${c.nd ? ` · ND ${c.nd}` : ""}${c.xp ? ` · ${mil(c.xp)} XP` : ""}`)), c.pronta && botaoIcone("olho", "Ver a ficha completa", () => fichaDaPronta(c.pronta)), botaoIcone("mais", "Fazer uma cópia", () => { const { id, ...resto } = c; gravar("criatura", novoId(), { ...resto, nome: c.nome + " (cópia)" }); }), botaoIcone("engrenagem", "Editar", () => editarCriatura(c.id))),
      ataquesDe(c).map(([n, b, d]) => h("p", null, h("b", null, n), " ", [b, d].filter(Boolean).join(", "))), c.notas && h("p", null, c.notas)))),
    !todos("criatura").length && vazio("Escolha uma criatura pronta, como goblin ou lobo, ou crie do zero. Na luta elas também aparecem na lista.")];
}
export function abaGente(refazer) {
  return [h("nav", { classe: "subabas", role: "tablist" }, [["personagens", "Personagens"], ["npcs", "NPCs"], ["criaturas", "Criaturas"], ["nivel", "Nível e XP"]].map(([k, t]) => h("button", { type: "button", role: "tab", "aria-selected": String(parte === k), onclick: () => { parte = k; refazer(); } }, t))),
    h("div", { chave: "g" + parte, classe: "secoes" }, { personagens, npcs, criaturas, nivel: abaNivel}[parte](refazer))];
}
