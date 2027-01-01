/* A ficha de um personagem. A mesma para o jogador e para o mestre: clicar num número rola os dados. */

import { doc, enviar, mesa, ouvir } from "./conexao.js";
import { ATRIBUTOS, CONDICOES, PERICIAS, avisar, botao, botaoIcone, campo, chave, dialogo, h, marcasMorte, opcoes, sinal } from "./base.js";
import { imagem, reduzir, rosto, subir, escolherArquivos } from "./arquivos.js";
import { rolar } from "./conversa.js";
import { atacar, bonusDe, linhaDeAtaque, temLuta } from "./alvo.js";
import { linhasDe } from "./form.js";
import { poderesDe } from "./classes.js";
import { nivelDe, progresso } from "./niveis.js";
import { CONJURA, contagem, escolherMagias } from "./magias.js";
import { eEspaco, painelDeMagias } from "./conjurar.js";
import { classeDe } from "./equipamento.js";
import { caDe, pvDe, pvMax } from "./mira.js";
import { bolsa } from "./itens.js";
import { escolherLuz, fontesDe } from "./luz.js";
import { PODERES, usarPoder } from "./vez.js";

let modo = "normal";
const abas = new Map(); // personagem -> aba aberta
export const abrirAba = (id, aba) => abas.set(id, aba);
const agir = (p, acao, extra = {}) => enviar({ tipo: "personagem", id: p.id, acao, ...extra });
const mod = (p, a) => Math.floor(((p.ficha?.atributos?.[a] ?? 10) - 10) / 2);
export { pvDe, pvMax };
/** Quantos dados de vida a ficha tem: “3d8”, ou “3d8 + 2d6” com duas classes. */
export const dadosDeVida = (f) => String(f?.dv || "").split("+").reduce((s, t) => s + +(/^\s*(\d+)\s*d\s*\d+\s*$/.exec(t)?.[1] || 0), 0);

export function barraVida(parte, texto) {
  return h("div", { classe: "barra" + (parte <= 0.25 ? " critica" : parte <= 0.5 ? " ferida" : ""), role: "img", "aria-label": texto || `Vida em ${Math.round(parte * 100)}%` },
    h("i", { estilo: { width: `${Math.round(parte * 100)}%` } }), texto && h("span", null, texto));
}
export { marcasMorte };
export const condicoes = (lista) => lista?.length > 0 && h("div", { classe: "condicoes" }, lista.map((c) => h("span", { classe: "condicao" }, c)));

/** Pede um número e devolve a ação escolhida: dano, cura ou temporários. */
export function campoDeVida(aplicar) {
  const n = h("input", { type: "number", min: 0, max: 9999, inputmode: "numeric", placeholder: "0", "aria-label": "Quantidade", chave: "qtd" });
  const ir = (acao) => (e) => {
    const campo = e.target.closest(".vida-campo").querySelector("input");
    const valor = parseInt(campo.value, 10);
    if (!(valor >= 0)) return campo.focus();
    aplicar(acao, valor, e.shiftKey);
    campo.value = "";
  };
  return h("div", { classe: "vida-campo" }, n,
    botao("Dano", ir("dano"), { classe: "perigo", title: "Com Shift, conta como acerto crítico" }), botao("Cura", ir("cura"), { classe: "cura" }), botao("Temp.", ir("temporarios"), { title: "PV temporários. Zero limpa." }));
}
export function menuCondicoes(tem, aplicar, extra = "") {
  return h("select", { classe: "menu-condicoes", valor: "", "aria-label": "Condições" + extra, onchange: (e) => { if (e.target.value) aplicar(e.target.value); e.target.value = ""; } },
    h("option", { value: "" }, "Condição…"), CONDICOES.map((c) => h("option", { value: c }, (tem.includes(c) ? "✓ " : "") + c)));
}

export function ficha(p, repintar, { mestre = false } = {}) {
  const f = p.ficha || {}, eu = mestre ? null : p.nome;
  const pode = !mesa.ver;
  const exausto = p.exaustao || 0;
  const d20 = (rotulo, puro) => { if (!pode) return; const bonus = puro - 2 * exausto; rolar(rotulo, `1d20${bonus >= 0 ? "+" : ""}${bonus}`, { modo, personagem: p.id }); modo = "normal"; repintar(); };
  const teste = (rotulo, bonus, classe, treinado) => h("button", { type: "button", classe, "data-treinado": treinado, title: `Rolar ${rotulo}`, onclick: () => d20(rotulo, bonus) }, h("span", null, rotulo), h("b", null, sinal(bonus)));
  /** Na luta, escolhe o alvo e já tira a vida. Fora dela, rola o ataque e o dano. */
  const golpear = async (g) => { const foi = await atacar({ personagem: p.id, modo, ...g }); if (modo !== "normal") { modo = "normal"; repintar(); } return foi; };
  const pv = pvDe(p), max = pvMax(p), cond = p.condicoes || [];
  /** O que a própria pessoa pode largar: a concentração, a luz, a fúria e as magias que ela mesma lançou. */
  const larga = (c) => ["Concentrando", "Em fúria"].includes(c) || / acesa$/.test(c) || (p.ficha?.magia?.lista || []).some((l) => l[1] === c);
  const chamado = pode && (mestre ? doc("combate", 0)?.participantes.some((x) => x.personagem === p.id && x.iniciativa == null) : (mesa.visao.combate?.falta_iniciativa || []).includes(p.id));
  const aba = abas.get(p.id) || "acoes";
  const trocar = (a) => { abas.set(p.id, a); repintar(); };

  const cabeca = h("header", { classe: "ficha-topo", estilo: { "--cor": p.cor || "var(--ouro)" } },
    h("button", { type: "button", classe: "ficha-foto", title: pode ? "Trocar a foto" : "", onclick: () => pode && trocarFoto(p) }, rosto(p.mini, p.nome, p.cor)),
    h("div", null, h("h2", null, p.nome), h("p", null, [p.epiteto || f.epiteto, ...(f.linha || [])].filter(Boolean).join(" · "))),
    pode && (mestre || p.editavel) && botaoIcone("engrenagem", "Editar a ficha", () => editarFicha(p)));

  const vida = h("section", { classe: "ficha-vida" },
    barraVida(pv / max, `${pv} / ${max} PV${p.temporarios ? ` +${p.temporarios}` : ""}`),
    h("div", { classe: "ficha-numeros" },
      h("span", { title: caDe(p) !== (f.ca || 0) ? `${f.ca ?? "—"} sem as magias` : f.caNota || "" }, h("small", null, "CA"), h("b", null, caDe(p) || "—")),
      // Rola-se uma vez, quando a luta é chamada.
      h(chamado ? "button" : "span", chamado && { type: "button", title: "Rolar iniciativa", onclick: () => { agir(p, "iniciativa", { modo }); modo = "normal"; repintar(); } }, h("small", null, "Iniciativa"), h("b", null, sinal(mod(p, "DES")))),
      h("span", null, h("small", null, "Desloc."), h("b", null, f.desl || "9 m")),
      h("span", null, h("small", null, "Profic."), h("b", null, sinal(f.prof || 2)))),
    pode && mestre && campoDeVida((acao, n, critico) => agir(p, acao, { n, critico })),
    pv === 0 && h("div", { classe: "alerta-morte" },
      p.falhas >= 3 ? h("b", null, "Morreu") : p.sucessos >= 3 ? h("b", null, "Estável, a 0 PV") : [h("b", null, "Teste contra a morte"),
        temLuta() && !mestre ? h("span", null, "sai sozinho no começo da sua vez")
          : p.testou ? (mestre ? botao("Liberar outro teste", () => agir(p, "liberar_morte")) : h("span", null, "feito; o próximo, quando o mestre liberar"))
          : pode && botao("Rolar d20", () => agir(p, "morte"), { classe: "principal" })],
      marcasMorte([p.sucessos || 0, p.falhas || 0])),
    (p.testes || []).length > 0 && h("div", { classe: "alerta-morte" }, h("b", null, `Concentração: CD ${p.testes[0]}`), pode && botao("Rolar Constituição", () => { agir(p, "concentracao", { modo }); modo = "normal"; repintar(); }, { classe: "principal" })),
    h("div", { classe: "ficha-condicoes" },
      cond.map((c) => (pode && (mestre || larga(c)) ? h("button", { type: "button", classe: "condicao", title: "Clique para tirar", onclick: () => agir(p, "condicao", { nome: c }) }, c, " ×") : h("span", { classe: "condicao" }, c))),
      pode && fontesDe(p).length > 0 && h("button", { type: "button", classe: "condicao", title: "Acender ou apagar tocha, vela ou lanterna", onclick: () => escolherLuz(p) }, "Luz"),
      pode && mestre && menuCondicoes(cond, (nome) => agir(p, "condicao", { nome }))),
    (exausto > 0 || p.fome > 0) && h("div", { classe: "exaustao" },
      h("p", { classe: "dica" }, exausto > 0 && [h("b", null, `Exaustão ${exausto} de 6: `), `−${2 * exausto} em todo d20 e anda ${(1.5 * exausto).toLocaleString("pt-BR")} m a menos. Um descanso longo, com comida e bebida, tira 1. `], p.fome > 0 && `Sem comer há ${p.fome} ${p.fome === 1 ? "dia" : "dias"}.`),
      mestre && exausto > 0 && h("span", { classe: "contador" }, botao("−", () => agir(p, "exaustao", { n: exausto - 1 }), { "aria-label": "Tirar um nível de exaustão" }), h("b", null, exausto), botao("+", () => agir(p, "exaustao", { n: exausto + 1 }), { "aria-label": "Pôr um nível de exaustão" }))));

  const modos = pode && h("div", { classe: "segmentos", role: "group", "aria-label": "Próximo d20" }, [["desvantagem", "Desvantagem"], ["normal", "Normal"], ["vantagem", "Vantagem"]].map(([m, t]) =>
    h("button", { type: "button", "aria-pressed": String(modo === m), onclick: () => { modo = m; repintar(); } }, t)));

  const ataque = (a) => linhaDeAtaque(a, pode && (mestre || pv > 0) && golpear);
  const recurso = ([nome, maximo, volta]) => {
    const reserva = !maximo && nome.match(/^(.*?):\s*(\d+)\s*pontos?/), total = reserva ? +reserva[2] : maximo, gasto = Math.min(total, p.gastos?.[nome] || 0);
    if (!total) return h("li", { classe: "recurso" }, h("div", null, h("b", null, nome), h("small", null, volta)));
    // Quem joga só gasta. Devolver é o descanso, ou o mestre.
    const usar = (n) => pode && (mestre || n > gasto) && agir(p, "recurso", { nome, gasto: Math.max(0, Math.min(total, n)) });
    const poder = pode && PODERES[(reserva ? reserva[1] : nome) === "Canalizar Divindade" ? "Centelha Divina" : reserva ? reserva[1] : nome];
    return h("li", { classe: "recurso" }, h("div", null, h("b", null, reserva ? reserva[1] : nome), h("small", null, volta)),
      poder && botao("Usar", () => usarPoder(p, poder.nome), { classe: "pequeno ouro", disabled: gasto >= total, "aria-label": `Usar ${poder.nome}` }),
      reserva || total > 8
        ? h("span", { classe: "contador" }, (mestre || !poder) && botao("−", () => usar(gasto + 1), { "aria-label": "Gastar 1" }), h("b", null, `${total - gasto}/${total}`), mestre && botao("+", () => usar(gasto - 1), { "aria-label": "Devolver 1" }))
        : h("span", { classe: "bolas" }, Array.from({ length: total }, (_, i) => h("button", { type: "button", classe: i < total - gasto ? "cheia" : "", disabled: !mestre && (!!poder || i >= total - gasto), "aria-label": `${total - gasto} de ${total}`, onclick: () => usar(i < total - gasto ? total - i : total - i - 1) }))));
  };
  const blocos = (lista) => (lista || []).map(([n, t]) => h("details", { chave: "c" + n }, h("summary", null, n), h("p", null, t)));

  const ataqueMagico = bonusDe(f.magia?.ataque), classe = classeDe(f), editar = pode, magias = f.magia && contagem(f.magia.lista, classe, nivelDe(p));
  const porMagias = () => { let agora = f; return escolherMagias({ nome: p.nome, classe, nivel: nivelDe(p), livre: mestre, ler: () => agora, gravar: (nova) => { if (agir(p, "ficha", { ficha: nova })) agora = nova; } }); };
  const dvTotal = dadosDeVida(f);
  const art = f.artefato, poderes = poderesDe(f, nivelDe(p));
  const paginas = {
    acoes: ["Ações", () => [
      // Na luta, a vantagem se escolhe junto com o alvo.
      !temLuta() && modos,
      (f.ataques || []).length > 0 && [h("h3", null, "Ataques"), h("ul", { classe: "linhas" }, f.ataques.map((a) => ataque(a)))],
      h("h3", null, "Recursos"),
      h("ul", { classe: "linhas" }, (f.recursos || []).filter((r) => !f.magia || !eEspaco(r[0])).map(recurso),
        dvTotal > 0 && h("li", { classe: "recurso" }, h("div", null, h("b", null, `Dados de vida, ${f.dv}`), h("small", null, `rolam sozinhos no descanso curto · feitos ${p.curtos || 0} de 2`)),
          h("span", { classe: "contador" }, h("b", null, `${Math.max(0, dvTotal - (p.dados_gastos || 0))}/${dvTotal}`), mestre && p.ferimento > 0 && (p.dados_gastos || 0) < dvTotal && botao("Rolar", () => agir(p, "dado_de_vida"))))),
      !f.magia && editar && CONJURA[classe] && h("div", null, botao("Escolher magias", porMagias)),
    ]],
    ...(f.magia && { magias: ["Magias", () => painelDeMagias(p, { pode, golpear, topo: [
      editar && h("div", { classe: "linha" }, h("p", { classe: "dica cresce" }, magias ? `${magias.texto}.` : ""), botao(magias?.faltam ? "Escolher mais magias" : "Trocar magias", porMagias, { classe: magias?.faltam ? "pequeno ouro" : "pequeno" })),
      !(f.magia.lista || []).length && ataqueMagico != null && pode && h("div", null, botao(`Atacar com magia ${f.magia.ataque}`, () => golpear({ nome: "Ataque mágico", bonus: ataqueMagico, efeito: "" }))),
    ] })] }),
    testes: ["Testes", () => [
      modos,
      h("div", { classe: "atributos" }, ATRIBUTOS.map(([a, nome]) => h("div", { classe: "atributo" },
        h("button", { type: "button", title: `Teste de ${nome}`, onclick: () => d20(nome, mod(p, a)) }, h("small", null, a), h("b", null, sinal(mod(p, a))), h("i", null, f.atributos?.[a] ?? 10)),
        teste("Salvaguarda", mod(p, a) + ((f.salvaguardas || []).includes(a) ? f.prof || 2 : 0), "salva", (f.salvaguardas || []).includes(a))))),
      h("h3", null, "Perícias"),
      h("div", { classe: "pericias" }, Object.entries(PERICIAS).map(([nome, a]) => {
        const treino = (f.pericias || []).includes(nome), dobro = (f.especialidades || []).includes(nome);
        return teste(nome, mod(p, a) + (treino ? (f.prof || 2) * (dobro ? 2 : 1) : 0), "pericia", treino);
      })),
      [["Resistências", f.resistencias], ["Sentidos", f.sentidos], ["Idiomas", f.idiomas], ["Proficiências", f.proficiencias]].map(([r, t]) => t && h("p", { classe: "dica" }, h("b", null, r + ": "), t)),
    ]],
    poderes: ["Poderes", () => [
      art && h("section", { classe: "artefato" }, h("h3", null, art.nome), art.titulo && h("p", { classe: "dica" }, art.titulo),
        [].concat(art.historia || []).map((t) => h("p", null, t)), art.efeito && [].concat(art.efeito).map((t) => h("p", null, typeof t === "string" ? t : t.join(": "))),
        art.numeros && h("p", { classe: "dica" }, [].concat(art.numeros).flat().join(" · ")), (art.ataques || []).length > 0 && h("ul", { classe: "linhas" }, art.ataques.map((a) => ataque(a)))),
      p.carta && h("div", { classe: "carta" }, [p.carta.frente, p.carta.verso].filter((x) => x != null).map((x) => imagem(x, "Carta do item especial"))),
      blocos(poderes),
      !poderes.length && !art && h("p", { classe: "dica" }, "Nada por aqui ainda."),
    ]],
    bolsa: ["Bolsa", () => [
      bolsa(p, { mestre, golpear }),
      texto(p, "inventario", "Outras coisas", "Pistas, dívidas, o que ficou guardado na taverna…"),
      texto(p, "anotacoes", "Anotações", mestre ? "Notas do jogador" : "Só você e o mestre leem"),
    ]],
    passado: ["Passado", () => (f.cena || []).length || p.arte ? [p.arte != null && imagem(p.arte, p.nome, "arte"), h("h3", null, (f.cena || [])[0]), (f.cena || []).slice(1).map((t) => h("p", null, t))] : h("p", { classe: "dica" }, "A ficha ainda não conta a história deste personagem.")],
  };
  const vista = paginas[aba] ? aba : "acoes";
  return h("article", { classe: "ficha", chave: "ficha" + p.id }, cabeca, vida, progresso(p, mestre),
    h("nav", { classe: "subabas", role: "tablist" }, Object.entries(paginas).map(([k, [t]]) => h("button", { type: "button", role: "tab", "aria-selected": String(vista === k), onclick: () => trocar(k) }, t))),
    h("div", { classe: "ficha-pagina", chave: "pag" + vista }, paginas[vista][1]()));
}

/* Cada texto espera a própria pausa: escrever no inventário e logo depois nas anotações salva os dois.
   Sair do campo, voltar a conexão ou fechar a página salva na hora. */
const porSalvar = new Map(); // "personagem/campo" -> { p, c, valor, t }
function salvarTexto(k) {
  const x = porSalvar.get(k);
  if (!x) return;
  clearTimeout(x.t);
  if (agir(x.p, x.c, { texto: x.valor })) porSalvar.delete(k);
}
const salvarTudo = () => [...porSalvar.keys()].forEach(salvarTexto);
ouvir("pronto", salvarTudo);
addEventListener("pagehide", salvarTudo);
function texto(p, c, rotulo, dica) {
  const k = `${p.id}/${c}`;
  const mudou = (e) => {
    clearTimeout(porSalvar.get(k)?.t);
    porSalvar.set(k, { p, c, valor: e.target.value, t: setTimeout(salvarTexto, 900, k) });
  };
  return campo(rotulo, h("textarea", { rows: 6, valor: porSalvar.get(k)?.valor ?? p[c] ?? "", placeholder: dica, maxlength: 12000, readonly: !!mesa.ver, oninput: mudou, onchange: () => salvarTexto(k) }));
}

async function trocarFoto(p) {
  const [arquivo] = await escolherArquivos("image/*");
  if (!arquivo) return;
  try {
    const { blob } = await reduzir(arquivo, 512);
    agir(p, "foto", { arquivo: await subir(blob, "foto.webp") });
  } catch (e) { avisar(e.message || "Não consegui abrir essa imagem."); }
}

/* ---------- Editar ---------- */

const linhas = (t) => t.split("\n").map((x) => x.trim()).filter(Boolean);
const juntar = (v) => (v || []).map((l) => (Array.isArray(l) ? l.join(" | ") : l)).join("\n");

export function editarFicha(p) {
  const f = structuredClone(p.ficha || {});
  f.atributos ??= {};
  const entrada = (o, c, extra = {}) => h("input", { valor: o[c] ?? "", ...extra, oninput: (e) => (o[c] = extra.type === "number" ? +e.target.value : e.target.value) });
  const num = (o, c, extra) => entrada(o, c, { type: "number", ...extra });
  const area = (rotulo, valor, guardar, dica, rows = 4) => campo(rotulo, h("textarea", { rows, valor, placeholder: dica, onchange: (e) => guardar(e.target.value) }), "largo");
  const marcar = (c, lista) => h("div", { classe: "marcas" }, lista.map((x) => chave(x, (f[c] || []).includes(x), (v) => (f[c] = v ? [...(f[c] || []), x] : f[c].filter((y) => y !== x)))));
  const magia = f.magia || { atributo: "", cd: 10, ataque: "", lista: [] };
  magia.lista ??= [];
  const NOME = [0, "Nome", { classe: "cresce" }], cheias = (v) => v.filter((l) => String(l[0] || l[1] || "").trim());
  const mais = (rotulo, ...campos) => h("details", { classe: "largo mais-opcoes" }, h("summary", null, rotulo), h("div", { classe: "grade-campos" }, campos));
  return dialogo(`Ficha de ${p.nome}`, (fechar) => h("form", { classe: "grade-campos", onsubmit: (e) => {
    e.preventDefault();
    for (const c of ["ataques", "recursos", "caracteristicas"]) f[c] = cheias(f[c]);
    f.recursos = f.recursos.map(([n, m, v]) => [n, m || 0, v || "descanso longo"]);
    magia.lista = cheias(magia.lista);
    if (magia.atributo || magia.lista.length) f.magia = magia; else delete f.magia;
    agir(p, "ficha", { ficha: f });
    fechar();
  } },
    campo("PV máximo", num(f, "pv")), campo("CA", num(f, "ca")), campo("Proficiência", num(f, "prof")), campo("Deslocamento", entrada(f, "desl")), campo("Dados de vida", entrada(f, "dv", { placeholder: "3d8" })),
    h("div", { classe: "largo atributos-editar" }, ATRIBUTOS.map(([a]) => campo(a, num(f.atributos, a)))),
    area("Classe, espécie e origem", juntar(f.linha), (t) => (f.linha = linhas(t)), "Uma por linha: Paladino 3", 3),
    linhasDe("Ataques", (f.ataques ??= []), [[0, "Arma", { classe: "cresce" }], [1, "Acerto, +5", { classe: "curto" }], [2, "Dano, 1d8+3 cortante"], [3, "Nota"]], ["", "", "", ""], "Pôr ataque"),
    area("Equipamento", juntar(f.equipamento), (t) => (f.equipamento = linhas(t)), "Um item por linha"),
    mais("Perícias e salvaguardas",
      h("fieldset", { classe: "largo" }, h("legend", null, "Perícias treinadas"), marcar("pericias", Object.keys(PERICIAS))),
      h("fieldset", { classe: "largo" }, h("legend", null, "Especialidade (proficiência em dobro)"), marcar("especialidades", Object.keys(PERICIAS))),
      h("fieldset", { classe: "largo" }, h("legend", null, "Salvaguardas"), marcar("salvaguardas", ATRIBUTOS.map((a) => a[0])))),
    mais("Recursos e características",
      linhasDe("Recursos que se gastam", (f.recursos ??= []), [NOME, [1, "Usos", { classe: "curto", numero: true }], [2, "Quando volta"]], ["", 1, "descanso longo"], "Pôr recurso"),
      linhasDe("Características", (f.caracteristicas ??= []), [[0, "Nome"], [1, "O que faz", { classe: "cresce", area: true }]], ["", ""], "Pôr característica")),
    mais("Magias",
      campo("Atributo de magia", entrada(magia, "atributo")), campo("CD", num(magia, "cd")), campo("Ataque mágico", entrada(magia, "ataque", { placeholder: "+5" })),
      linhasDe("Magias", magia.lista, [[0, "Círculo, 1º", { classe: "curto" }], [1, "Nome"], [2, "O que faz", { classe: "cresce", area: true }]], ["1º", "", ""], "Pôr magia")),
    mais("Outros detalhes",
      campo("Resistências", entrada(f, "resistencias")), campo("Sentidos", entrada(f, "sentidos")), campo("Idiomas", entrada(f, "idiomas")),
      area("História", (f.cena || []).join("\n\n"), (t) => (f.cena = t.split(/\n{2,}/).map((x) => x.trim()).filter(Boolean)), "Primeiro parágrafo: o título. Depois, o texto.", 6)),
    h("div", { classe: "dialogo-botoes largo" }, botao("Cancelar", () => fechar()), h("button", { classe: "botao principal" }, "Salvar ficha"))), { classe: "grande" });
}
