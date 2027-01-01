/* A luta, ao lado do mapa: começar num clique, conduzir os turnos e encerrar. As regras ficam no servidor. */

import { doc, enviar, gravar, mesa, remover, todos } from "./conexao.js";
import { CONDICOES, avisar, botao, botaoIcone, campo, confirmar, dialogo, escolha, h, novoId, pintar, sinal } from "./base.js";
import { rosto } from "./arquivos.js";
import { barraVida, campoDeVida, marcasMorte, menuCondicoes, pvDe, pvMax } from "./ficha.js";
import { mostrarMapa, palco, rostoDe } from "./palco.js";
import { tocarClima } from "./mestre-som.js";
import { rolar } from "./conversa.js";
import { formulario } from "./form.js";
import { ataquesDe, camposCriatura } from "./mestre-gente.js";
import { atacar, golpeDe, golpesDaFicha, linhaDeAtaque } from "./alvo.js";
import { dificuldade, fecharCombate } from "./mestre-nivel.js";
import { dialogoTesouro } from "./tesouro.js";
import { emMetros } from "./mapa.js";
import { arenaEm, mapaDaLuta, mapas, verMapa } from "./mestre-mapa.js";
import { abrirBestiario, fichaDaPronta, salvasDe } from "./bestiario.js";
import { bestiario } from "./prontos.js";
import { encontroRapido } from "./encontro-rapido.js";
import { caDe } from "./mira.js";
import { poderesDe } from "./classes.js";
import { nivelDe } from "./niveis.js";

export const lutar = (acao, extra = {}) => enviar({ tipo: "combate", acao, ...extra });
/** Diz de quem é a vez que acaba: um clique duplo não pula ninguém. */
const proximo = () => lutar("proximo", { vez: doc("combate", 0)?.vez });
const fichaDe = (p) => (p.personagem != null ? doc("personagem", p.personagem) || {} : null);
const nomeDe = (p) => (p.personagem != null ? doc("personagem", p.personagem)?.nome : p.ficha.nome) || "?";
const morto = (x) => (x.falhas || 0) >= 3;
function vidaDe(p) {
  const x = fichaDe(p), max = x ? pvMax(x) : p.ficha.pv || 0;
  return { max, pv: x ? pvDe(x) : Math.max(0, max - p.ferimento), temp: (x || p).temporarios };
}
const caiu = (p) => { const x = fichaDe(p), { pv, max } = vidaDe(p); return x ? morto(x) : max > 0 && pv === 0; };

/* ---------- Começar ---------- */

const vaziaMontagem = () => ({ nome: "", encontro: null, clima: null, mapa: undefined, fora: new Set(), criaturas: new Map() });
let montagem = vaziaMontagem();
const usarEncontro = (e) => Object.assign(montagem, { nome: e.nome, encontro: e.id, clima: e.clima ?? null, mapa: undefined, criaturas: new Map(e.criaturas || []) });
const listaDe = (criaturas) => criaturas.filter(([id, n]) => n > 0 && doc("criatura", id));
const lerLista = (lista) => lista.map(([id, n]) => `${n}× ${doc("criatura", id).nome}`).join(", ");
/** O nome de um combate que ninguém batizou é a própria lista. */
const semNome = (criaturas) => lerLista(listaDe(criaturas)).slice(0, 80);
const vivos = () => todos("personagem").filter((p) => !morto(p));

/** Monta, põe as peças, mostra o mapa, toca a música e rola por quem não tem jogador. */
async function comecarLuta({ nome, encontro = null, criaturas, personagens = vivos().map((p) => p.id), clima = null, mapa = mapaDaLuta(encontro), inimigos = null }) {
  if (doc("combate", 0)) return avisar("Já há uma luta. Encerre antes de começar outra."), false;
  const lista = listaDe(criaturas);
  if (!lista.length && !personagens.length) return avisar("Escolha quem vai lutar."), false;
  // Criaturas trazidas antes de as fichas terem salvaguardas, defesas e ataques por turno: o bestiário completa.
  const incompletas = lista.map(([id]) => [id, doc("criatura", id)]).filter(([, c]) => c.pronta && (!c.salvas || c.defesas == null));
  if (incompletas.length) {
    const b = await bestiario().catch(() => null);
    for (const [id, c] of incompletas) { const x = b?.porNome.get(c.pronta); if (x) gravar("criatura", id, { salvas: c.salvas || salvasDe(x.ficha), defesas: c.defesas ?? x.defesas ?? "", golpes: c.golpes || x.golpes || 1 }); }
  }
  if (!lutar("montar", { nome: nome || "Combate", encontro, personagens, criaturas: lista, sozinho: true, arena: mapa != null ? { ...arenaEm(mapa), ...(inimigos && { inimigos }) } : null, clima })) return false;
  if (clima != null) tocarClima(clima);
  montagem = vaziaMontagem();
  if (mapa != null) {
    verMapa(mapa);
    const p = palco();
    if (p.modo !== "mapa" || p.mapa !== mapa || p.escondido) await mostrarMapa(mapa);
  }
  return true;
}
/** Quem o grupo acabou de avistar no mapa entra na luta: abre uma nova, ou chega como reforço na que já corre. */
export async function comecarBando({ bando, pecas, criaturas }, mapa) {
  const meio = (c) => pecas.reduce((s, p) => s + p[c], 0) / pecas.length, k = doc("combate", 0);
  if (k) return criaturas.every(([criatura, n]) => lutar("incluir", { criatura, n }));
  return comecarLuta({ nome: bando, criaturas, mapa, inimigos: [meio("x"), meio("y")] });
}
export async function comecarEncontro(id, irPara) {
  const e = doc("encontro", id);
  if (e) await comecarLuta({ nome: e.nome, encontro: id, criaturas: e.criaturas || [], clima: e.clima ?? null });
  irPara("combate");
}
/** Quem está no combate. Vazio quando o nome já diz isso. */
export const resumoDoCombate = (e) => { const t = lerLista(listaDe(e.criaturas || [])) || "sem inimigos"; return t.slice(0, 80) === e.nome ? "" : t; };
const linhasDeInimigos = (lista, mudar) => h("ul", { classe: "simples" }, lista.map(([id, n]) => { const c = doc("criatura", id); return h("li", { chave: "c" + id, classe: "linha" }, rosto(rostoDe(c), c.nome), h("span", { classe: "cresce" }, c.nome), h("span", { classe: "contador" }, botao("−", () => mudar(id, -1), { "aria-label": `Menos ${c.nome}` }), h("b", null, n), botao("+", () => mudar(id, 1), { "aria-label": `Mais ${c.nome}` }))); }));
const quantoPesa = (lista, grupo) => lista.length > 0 && grupo.length > 0 && h("p", { classe: "dica" }, dificuldade(lista.reduce((s, [id, n]) => s + (doc("criatura", id).lado === "Aliado" ? 0 : (doc("criatura", id).xp || 0) * n), 0), grupo));

/** Prepara um combate dentro de uma cena, sem começar nada. */
export function editarCombate(id, cena = null) {
  const e = id != null ? doc("encontro", id) : null, v = { nome: e && e.nome !== semNome(e.criaturas || []) ? e.nome : "", notas: e?.notas || "", clima: e?.clima ?? null, criaturas: new Map(e?.criaturas || []) };
  return dialogo(e ? "Combate" : "Novo combate", (fechar) => {
    const caixa = h("div", { classe: "secoes" }), grupo = vivos();
    const mudar = (c, d) => { v.criaturas.set(c, Math.min(20, Math.max(0, (v.criaturas.get(c) || 0) + d))); repintar(); };
    const guardar = () => {
      const lista = listaDe([...v.criaturas]);
      if (!lista.length) return avisar("Escolha pelo menos um inimigo.");
      gravar("encontro", id ?? novoId(), { nome: v.nome.trim() || semNome(lista), notas: v.notas, clima: v.clima, criaturas: lista, ...(!e && { cena }) });
      avisar("Combate guardado na cena. Quando chegar a hora, clique em Começar a luta.", 5000);
      fechar(true);
    };
    const repintar = () => {
      const lista = listaDe([...v.criaturas]);
      pintar(caixa, h("p", { classe: "dica" }, "Quem os jogadores enfrentam aqui? Nada aparece para eles antes de você começar a luta."),
        lista.length > 0 && linhasDeInimigos(lista, mudar), quantoPesa(lista, grupo),
        h("div", { classe: "linha" }, botao(lista.length ? "Pôr mais inimigos" : "Escolher inimigos", () => abrirBestiario("Escolher inimigos", { escolher: (c) => mudar(c, 1), quantos: (c) => v.criaturas.get(c) || 0 }), { classe: lista.length ? "" : "principal" }),
          botao(lista.length ? "Sortear outros" : "Sortear para mim", () => encontroRapido(grupo, { usar: (nome, criaturas) => { v.criaturas = new Map(criaturas); v.nome ||= nome; repintar(); } }), { title: "O site escolhe inimigos na medida do grupo" })),
        campo("Nome do combate", h("input", { valor: v.nome, maxlength: 80, placeholder: "Emboscada na estrada", oninput: (x) => (v.nome = x.target.value) })),
        campo("Notas, só para você", h("textarea", { rows: 2, valor: v.notas, placeholder: "Como começa, o que eles querem, quando fogem", oninput: (x) => (v.notas = x.target.value) })),
        todos("clima").length > 0 && campo("Música da luta", escolha(v.clima, [["", "Não mudar"], ...todos("clima").map((c) => [c.id, c.nome])], (x) => { v.clima = x === "" ? null : +x; })),
        h("div", { classe: "dialogo-botoes" }, e && botao("Apagar", async () => { if (await confirmar("Apagar o combate", `“${e.nome}” sai da cena.`, "Apagar")) { remover(["encontro", id]); fechar(); } }, { classe: "perigo esquerda" }), botao("Cancelar", () => fechar()), botao("Guardar", guardar, { classe: "principal" })));
    };
    repintar();
    return caixa;
  }, { classe: "medio" });
}
function montar(refazer) {
  const gente = todos("personagem"), lista = listaDe([...montagem.criaturas]), dentro = gente.filter((p) => !montagem.fora.has(p.id) && !morto(p));
  const mudar = (id, d) => { montagem.criaturas.set(id, Math.min(20, Math.max(0, (montagem.criaturas.get(id) || 0) + d))); refazer(); };
  const mapa = montagem.mapa === undefined ? mapaDaLuta(montagem.encontro) : montagem.mapa;
  const guardar = async () => {
    const v = await formulario("Guardar encontro", [["nome", "Nome", "texto", { largo: true, required: true }], ["cena", "Cena", "escolha", { numero: true, lista: [["", "Nenhuma"], ...todos("cena").map((c) => [c.id, c.nome])] }], ["clima", "Música", "escolha", { numero: true, lista: [["", "Nenhuma"], ...todos("clima").map((c) => [c.id, c.nome])] }], ["notas", "Notas", "area"]], { ...doc("encontro", montagem.encontro), nome: montagem.nome || lerLista(lista), clima: montagem.clima });
    if (!v) return;
    const id = montagem.encontro ?? novoId();
    gravar("encontro", id, { ...v, criaturas: lista });
    montagem = vaziaMontagem();
    avisar("Encontro guardado. Ele começa com um clique.");
    refazer();
  };
  const prontos = todos("encontro");
  return [
    prontos.length > 0 && h("section", { classe: "secoes", chave: "prontos" }, h("h3", null, "Encontros prontos"), h("ul", { classe: "encontros" }, prontos.map((e) => h("li", { chave: "e" + e.id, classe: montagem.encontro === e.id ? "atual" : "", title: e.notas || "" },
      h("div", null, h("b", null, e.nome), h("small", null, resumoDoCombate(e))),
      botaoIcone("engrenagem", `Ajustar ${e.nome}`, () => { usarEncontro(e); refazer(); }), botao("Começar", () => comecarLuta({ nome: e.nome, encontro: e.id, criaturas: e.criaturas || [], clima: e.clima ?? null }), { classe: "principal", "aria-label": `Começar ${e.nome}` }))))),
    h("section", { classe: "secoes", chave: "montar" }, h("h3", null, montagem.encontro != null ? `Ajustar: ${montagem.nome}` : "Montar uma luta"),
      lista.length > 0 && linhasDeInimigos(lista, mudar),
      !lista.length && botao("Encontro rápido", () => encontroRapido(dentro, {
        comecar: (nome, criaturas) => comecarLuta({ nome, criaturas, personagens: dentro.map((p) => p.id), clima: montagem.clima, mapa }),
        ajustar: (nome, criaturas) => { Object.assign(montagem, { nome, encontro: null, criaturas: new Map(criaturas) }); refazer(); },
      }), { classe: "principal", title: "O site sorteia inimigos na medida do grupo" }),
      botao(lista.length ? "Pôr mais inimigos" : "Escolher inimigos", () => abrirBestiario("Escolher inimigos", { escolher: (id) => mudar(id, 1), quantos: (id) => montagem.criaturas.get(id) || 0 })),
      quantoPesa(lista, dentro),
      (lista.length > 0 || gente.length > 0) && h("details", { classe: "mais-opcoes", chave: "mais" }, h("summary", null, "Quem luta, onde e a música"), h("div", { classe: "secoes" },
        gente.map((p) => h("label", { classe: "opcao" }, h("input", { type: "checkbox", marcado: !montagem.fora.has(p.id) && !morto(p), disabled: morto(p), onchange: (e) => { montagem.fora[e.target.checked ? "delete" : "add"](p.id); refazer(); } }), h("span", null, p.nome, morto(p) && h("small", null, " morreu")))),
        campo("Mapa", escolha(mapa, [["", "Sem mapa"], ...mapas().map((m) => [m.id, m.nome])], (v) => { montagem.mapa = v === "" ? null : +v; refazer(); })),
        campo("Música", escolha(montagem.clima, [["", "Não mudar"], ...todos("clima").map((c) => [c.id, c.nome])], (v) => { montagem.clima = v === "" ? null : +v; })),
        campo("Nome da luta", h("input", { valor: montagem.nome, placeholder: "Emboscada na estrada", oninput: (e) => (montagem.nome = e.target.value) })))),
      lista.length > 0 && [botao("Começar a luta", () => comecarLuta({ nome: montagem.nome, encontro: montagem.encontro, criaturas: lista, personagens: dentro.map((p) => p.id), clima: montagem.clima, mapa }), { classe: "principal grande" }),
        h("div", { classe: "linha" }, botao("Guardar para depois", guardar, { classe: "pequeno" }), botao("Limpar", () => { montagem = vaziaMontagem(); refazer(); }, { classe: "pequeno" }))],
      !lista.length && h("p", { classe: "dica" }, "O site põe as peças no mapa, rola a iniciativa dos inimigos e pede a dos jogadores.")),
  ];
}

/* ---------- Conduzir ---------- */

const encerrar = async (k) => {
  const v = await fecharCombate(k);
  if (!v) return;
  const { tesouro, ...pedido } = v;
  lutar("encerrar", pedido);
  if (tesouro) dialogoTesouro(k.participantes.map((p) => p.personagem).filter((x) => x != null));
};

/** Quanto quem está na vez andou e pode andar. A conta que vale é a do servidor (nucleo.rs, `limite`). */
export function deslocamentoDaVez() {
  const k = doc("combate", 0), p = k?.rodada > 0 && k.participantes.find((x) => x.id === k.vez);
  if (!p) return null;
  const x = fichaDe(p), desl = (x ? x.ficha : p.ficha)?.desl;
  const [, n, pes] = /(\d+(?:\.\d+)?)\s*(p[ée]|ft)?/i.exec(String(desl ?? "").replace(",", ".")) || [], metros = n == null ? 9 : +n * (pes ? 0.3 : 1);
  const preso = ((x || p).condicoes || []).some((c) => ["Agarrado", "Contido", "Inconsciente", "Paralisado", "Petrificado"].includes(c));
  const solto = k.sem_limite || doc("config", 0)?.movimento === "livre";
  return { andou: k.andou || 0, corridas: k.corridas || 0, solto, limite: solto ? null : preso ? 0 : metros * (1 + (k.corridas || 0)) };
}
function andar(livre) {
  const d = deslocamentoDaVez();
  return d && h("div", { classe: "linha andar" }, h("span", { classe: "cresce" }, "Andou ", h("b", null, emMetros(d.andou)), d.limite != null ? ` de ${emMetros(d.limite)}` : ", sem limite"),
    d.limite != null && livre && botao(d.corridas ? "Correr mais" : "Correr", () => enviar({ tipo: "correr", vezes: d.corridas + 1 }), { classe: "pequeno", disabled: d.corridas >= 3 }), d.corridas > 0 && botao("Não correr", () => enviar({ tipo: "correr", vezes: d.corridas - 1 }), { classe: "pequeno" }),
    doc("config", 0)?.movimento !== "livre" && botao(d.solto ? "Limitar" : "Sem limite", () => lutar("sem_limite", { ligado: !d.solto }), { classe: "pequeno", title: "Vale só neste turno" }));
}

const NUMEROS = { dois: 2, duas: 2, "três": 3, quatro: 4, cinco: 5, seis: 6 };
/** Quantos golpes cabem numa ação. A conta que vale é a do servidor (juiz.rs, `golpes_por_acao`). */
function golpesDe(p) {
  const x = fichaDe(p);
  if (!x) return +p.ficha.golpes || NUMEROS[/(dois|duas|três|quatro|cinco|seis) ataques/i.exec(p.ficha.notas || "")?.[1].toLowerCase()] || 1;
  const tem = new Set(poderesDe(x.ficha || {}, nivelDe(x)).map(([n]) => n)), guerreiro = /guerreir/i.test((x.ficha?.linha || []).join(" ")) ? nivelDe(x) : 0;
  return tem.has("Três Ataques Extras") || guerreiro >= 20 ? 4 : tem.has("Dois Ataques Extras") || guerreiro >= 11 ? 3 : tem.has("Ataque Extra") ? 2 : 1;
}
/** Em que pé está a ação de quem está na vez: { total, feitos, livre }. */
const acaoDaVez = (k, p) => { const total = golpesDe(p), feitos = k.golpes || 0; return { total, feitos, livre: !k.acao || (feitos > 0 && feitos < total) }; };
/** O turno passo a passo: o que falta fazer e o que já foi. */
function passoDaVez(k, p) {
  const { total, feitos, livre } = acaoDaVez(k, p), liberar = (qual) => botao("Liberar", () => enviar({ tipo: "turno", qual, com: "" }), { classe: "pequeno", title: "Deixa usar de novo neste turno" });
  return h("div", { classe: "passo-da-vez" + (livre ? "" : " feito"), chave: "passo" },
    h("div", { classe: "linha" }, h("b", { classe: "cresce" }, feitos > 0 && livre ? `Ataque ${feitos + 1} de ${total}` : livre ? (total > 1 ? `Ação livre: até ${total} ataques` : "Ação livre: um ataque") : `Ação usada: ${k.acao}`), !!k.acao && liberar("acao")),
    k.bonus && h("div", { classe: "linha" }, h("span", { classe: "cresce" }, `Ação bônus usada: ${k.bonus}`), liberar("bonus")),
    !livre && h("small", null, "Pode andar o que falta, ou passar para o próximo turno."));
}

/* Usado pelo mapa: tocar numa peça durante a luta. */
export const participanteDaPeca = (d) => doc("combate", 0)?.participantes.find((p) => (d.personagem != null ? p.personagem === d.personagem : d.participante != null && p.id === d.participante));
export function quemEstaNaVez() {
  const k = doc("combate", 0), p = k?.rodada > 0 && k.participantes.find((x) => x.id === k.vez), x = p && fichaDe(p);
  if (!p) return null;
  return { id: p.id, nome: nomeDe(p), ...(x ? { personagem: p.personagem, golpes: golpesDaFicha(x.ficha, { ...x, id: p.personagem }) } : { participante: p.id, golpes: ataquesDe(p.ficha).map(golpeDe).filter(Boolean) }) };
}
export const vidaDoParticipante = (p) => campoDeVida((acao, n, critico) => lutar(acao, { id: p.id, n, ...(acao === "dano" && { critico }) }));

let aberta = null, vezVista = null;
function linha(k, p, refazer) {
  const x = fichaDe(p), f = p.ficha || {}, id = p.id, comecou = k.rodada > 0, ativo = comecou && k.vez === id, aberto = ativo || aberta === id;
  const { pv, max, temp } = vidaDe(p), cond = (x || p).condicoes || [], fora = caiu(p), testes = p.testes || [];
  const fase = !x && (f.fases || [])[p.fase], naFase = fase && pv * 100 <= max * fase.pv;
  const rostinho = rosto(rostoDe(x || f), nomeDe(p), x?.cor);
  const cabeca = h("div", { classe: "lutador-topo" },
    h("button", { type: "button", classe: "lutador-nome", "aria-expanded": String(aberto), disabled: ativo, onclick: () => { aberta = aberta === id ? null : id; refazer(); } }, rostinho,
      h("span", null, h("b", null, nomeDe(p), p.oculto && h("small", null, " escondido")), max > 0 && barraVida(pv / max, `${pv}/${max}${temp ? ` +${temp}` : ""}`), !aberto && cond.length > 0 && h("small", null, cond.join(", ")))),
    comecou ? (naFase || testes.length > 0) && !aberto && h("span", { classe: "contagem", title: "Precisa da sua atenção" }, "!")
      : h("input", { type: "number", classe: "iniciativa", valor: p.iniciativa ?? "", placeholder: "falta", "aria-label": `Iniciativa de ${nomeDe(p)}`, title: "Iniciativa", onchange: (e) => lutar("iniciativa", { id, valor: e.target.value === "" ? null : Math.trunc(+e.target.value) }) }));
  return h("li", { chave: "l" + id, classe: ["lutador", ativo && "ativo", fora && "caido", p.oculto && "oculto", x ? "" : f.lado === "Aliado" ? "aliado" : "inimigo"].filter(Boolean).join(" ") }, cabeca, aberto && detalhes(k, p, { x, f, pv, max, cond, ativo, fase: naFase && fase, testes }));
}
function detalhes(k, p, { x, f, pv, max, cond, ativo, fase, testes }) {
  const id = p.id, editar = (campos) => lutar("editar", { id, campos }), ataques = x ? x.ficha?.ataques || [] : ataquesDe(f);
  const golpes = ataques.length > 0 && h("ul", { classe: "linhas" }, ataques.map((a) => linhaDeAtaque(a, (g) => atacar({ ...(x ? { personagem: p.personagem } : { participante: id }), ...g }))));
  const bolinhas = (rotulo, total, gastas, acao) => total > 0 && h("span", { classe: "bolas", title: rotulo }, h("small", null, rotulo), Array.from({ length: total }, (_, i) => h("button", { type: "button", classe: i < total - gastas ? "cheia" : "", "aria-label": `${rotulo}: ${total - gastas} de ${total}`, onclick: () => lutar(acao, { id, gastas: i < total - gastas ? total - i : total - i - 1 }) })));
  return h("div", { classe: "lutador-corpo", chave: "corpo" },
    x && pv === 0 && h("div", { classe: "alerta-morte" }, h("b", null, morto(x) ? "Morreu" : (x.sucessos || 0) >= 3 ? "Estável, a 0 PV" : "A 0 PV: testa a morte sozinho no começo da vez"), marcasMorte([x.sucessos || 0, x.falhas || 0])),
    testes.length > 0 && h("div", { classe: "alerta-morte" }, h("b", null, `Concentração: CD ${testes[0]}`), !x && botao(`Rolar ${sinal(f.con || 0)}`, () => rolar(`${nomeDe(p)}: concentração`, `1d20${f.con >= 0 ? "+" : ""}${f.con || 0}`, { secreta: true })), botao("Manteve", () => lutar("concentracao", { id, passou: true })), botao("Perdeu", () => lutar("concentracao", { id, passou: false }))),
    fase && h("div", { classe: "alerta-morte" }, h("div", null, h("b", null, fase.titulo), h("p", null, fase.notas)), botao("Entrar nesta fase", () => { lutar("fase", { id }); if (fase.clima != null) tocarClima(fase.clima); }, { classe: "principal" })),
    ativo && !(x && pv === 0) && [passoDaVez(k, p), andar(!k.acao || doc("config", 0)?.regras === false)],
    // O jogador ataca pela tela dele; aqui fica guardado para quando ele faltar.
    x?.dono ? golpes && h("details", { classe: "mais-opcoes", chave: "golpes" }, h("summary", null, `Atacar por ${x.nome}`), golpes) : golpes,
    max > 0 && vidaDoParticipante(p),
    cond.length > 0 && h("div", { classe: "condicoes" }, cond.map((c) => { const t = p.prazos.find((z) => z.condicao === c); return h("button", { type: "button", classe: "condicao", title: "Clique para tirar", onclick: () => lutar("condicao", { id, nome: c }) }, c, t && ` (${t.rodadas})`, " ×"); })),
    h("div", { classe: "linha" }, menuCondicoes(cond, (nome) => lutar("condicao", { id, nome, rodadas: 0 }), ` de ${nomeDe(p)}`), h("small", null, `CA ${(x ? caDe(x) : caDe(p, +f.ca || 0, 0)) || "—"}`)),
    !x && (f.lendarias > 0 || f.resistencias > 0) && h("div", { classe: "linha" }, bolinhas("Lendárias", f.lendarias, p.lendarias_gastas, "lendaria"), bolinhas("Resistências", f.resistencias, p.resistencias_gastas, "resistencia")),
    (f.membros || []).length > 0 && h("ul", { classe: "simples" }, f.membros.map((m, i) => h("li", null, h("label", { classe: "opcao" }, h("input", { type: "checkbox", marcado: !m.fora, onchange: (e) => editar({ membros: f.membros.map((y, j) => (j === i ? { ...y, fora: !e.target.checked } : y)) }) }), h("span", null, h("b", null, m.nome), m.notas && `: ${m.notas}`))))),
    !x && f.defesas && h("p", { classe: "dica" }, h("b", null, "Defesas: "), f.defesas),
    f.notas && h("p", { classe: "notas" }, f.notas),
    !x && f.pronta && botao("Ver a ficha completa", () => fichaDaPronta(f.pronta), { classe: "pequeno" }),
    h("details", { classe: "mais-opcoes", chave: "mais" }, h("summary", null, "Mais opções"), h("div", { classe: "linha" },
      botao(p.oculto ? "Revelar aos jogadores" : "Esconder dos jogadores", () => lutar("oculto", { id }), { classe: "pequeno" }), k.rodada > 0 && !ativo && botao("Passar a vez para este", () => lutar("vez", { id }), { classe: "pequeno" }),
      botao("Condição com prazo", () => comPrazo(id, nomeDe(p)), { classe: "pequeno" }), k.rodada > 0 && [botao("Subir na ordem", () => lutar("ordem", { id, passo: -1 }), { classe: "pequeno" }), botao("Descer na ordem", () => lutar("ordem", { id, passo: 1 }), { classe: "pequeno" })],
      !x && botao("Mudar os números", async () => { const v = await formulario(nomeDe(p), camposCriatura(), f); if (v) editar(v); }, { classe: "pequeno" }),
      botao("Tirar da luta", async () => { if (await confirmar("Tirar da luta", `${nomeDe(p)} sai da ordem de turnos.`, "Tirar")) lutar("retirar", { id }); }, { classe: "pequeno perigo" }))));
}
const comPrazo = (id, nome) => dialogo(`Condição em ${nome}`, (fechar) => h("form", { onsubmit: (e) => { e.preventDefault(); const [c, r] = e.target.elements; lutar("condicao", { id, nome: c.value, rodadas: +r.value || 0 }); fechar(); } },
  campo("Condição", h("select", null, CONDICOES.map((c) => h("option", null, c)))), campo("Acaba depois de quantos turnos dele", h("input", { type: "number", min: 1, max: 100, value: 1 })), h("div", { classe: "dialogo-botoes" }, h("button", { classe: "botao principal" }, "Aplicar"))));

function chamar(k) {
  const dentro = new Set(k.participantes.map((p) => p.personagem));
  abrirBestiario("Chamar para a luta", { escolher: (id) => lutar("incluir", { criatura: id, n: 1 }),
    gente: todos("personagem").filter((p) => !dentro.has(p.id)).map((p) => ({ chave: "g" + p.id, nome: p.nome, cor: p.cor, retrato: p.retrato, foto: p.foto, nota: p.dono || "sem jogador", escolher: () => lutar("incluir_personagem", { personagem: p.id }) })) });
}

/** Volta o último ataque, magia, dano ou passagem de turno. */
const botaoDesfazer = () => mesa.ultima && h("button", { type: "button", classe: "botao pequeno desfazer", chave: "desfazer", title: "Volta como estava antes disso", onclick: () => enviar({ tipo: "desfazer" }) }, `Desfazer: ${mesa.ultima}`);
/** O painel ao lado do mapa. */
export function painelLuta(refazer) {
  const k = doc("combate", 0);
  if (!k) { vezVista = null; return montar(refazer); }
  const ativo = k.rodada > 0 && k.participantes.find((p) => p.id === k.vez), faltam = k.participantes.filter((p) => p.iniciativa == null);
  const inimigos = k.participantes.filter((p) => p.personagem == null && p.ficha.lado === "Inimigo"), venceram = k.rodada > 0 && inimigos.length > 0 && inimigos.every(caiu);
  if (ativo && ativo.id !== vezVista) {
    [vezVista, aberta] = [ativo.id, null];
    requestAnimationFrame(() => document.querySelector(".lutador.ativo")?.scrollIntoView({ block: "nearest" }));
  }
  return [
    h("header", { classe: "luta-topo", chave: "topo" }, h("div", null, h("small", null, venceram ? "Vitória" : k.rodada ? `Rodada ${k.rodada}${ativo ? ", vez de" : ""}` : k.nome), h("b", null, venceram ? "Todos os inimigos caíram" : ativo ? nomeDe(ativo) : k.rodada ? k.nome : "Iniciativa")),
      k.rodada > 0 && (venceram ? botao("Encerrar a luta", () => encerrar(k), { classe: "principal" }) : botao("Próximo turno", proximo, { classe: "proximo" + (ativo && acaoDaVez(k, ativo).livre && !caiu(ativo) && vidaDe(ativo).pv > 0 ? "" : " principal pronto") }))),
    botaoDesfazer(),
    k.rodada === 0 && (faltam.length ? h("div", { classe: "secoes" }, h("p", { classe: "dica" }, `Esperando a iniciativa de ${faltam.map(nomeDe).join(", ")}. A luta começa sozinha.`), botao("Rolar por quem falta", () => lutar("rolar_inimigos", { todos: true }), { classe: "principal" }))
      : botao("Começar", () => lutar("comecar"), { classe: "principal" })),
    h("ol", { classe: "lutadores" }, k.participantes.map((p) => linha(k, p, refazer))),
    h("div", { classe: "linha" }, botao("Chamar mais alguém", () => chamar(k)), !venceram && botao("Encerrar a luta", () => encerrar(k), { classe: "perigo" })),
  ];
}

/** A faixa que acompanha o mestre nas outras abas. */
export function faixaDoMestre(abrir) {
  const k = doc("combate", 0);
  if (!k) return null;
  return h("section", { classe: "turnos" }, h("button", { type: "button", classe: "rodada", onclick: () => abrir() }, h("small", null, k.rodada ? "Rodada" : "Iniciativa"), h("b", null, k.rodada || "…")),
    h("ol", null, k.participantes.map((p) => {
      const x = fichaDe(p), { pv, max } = vidaDe(p);
      return h("li", { chave: "t" + p.id, classe: [k.rodada && k.vez === p.id && "ativo", caiu(p) && "caido", !x && p.ficha.lado === "Inimigo" && "inimigo", p.oculto && "oculto"].filter(Boolean).join(" ") },
        h("button", { type: "button", onclick: () => { aberta = p.id; abrir(); }, title: nomeDe(p) }, rosto(rostoDe(x || p.ficha), nomeDe(p), x?.cor || (p.ficha?.lado === "Inimigo" ? "#f87171" : "")), h("span", null, nomeDe(p), max > 0 ? barraVida(pv / max) : null, k.rodada === 0 && h("small", null, p.iniciativa ?? "falta"))));
    })),
    k.rodada > 0 ? botao("Próximo turno", proximo, { classe: "principal" }) : botao("Abrir a luta", () => abrir(), { classe: "principal" }));
}
