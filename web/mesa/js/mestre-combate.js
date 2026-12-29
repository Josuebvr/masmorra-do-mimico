/* Combate: montar, rolar iniciativa e conduzir os turnos. As regras ficam no servidor. */

import { doc, enviar, gravar, todos } from "./conexao.js";
import { CONDICOES, avisar, botao, botaoIcone, campo, confirmar, dialogo, escolha, h, novoId, sinal, vazio } from "./base.js";
import { rosto } from "./arquivos.js";
import { barraVida, campoDeVida, marcasMorte, menuCondicoes, pvDe, pvMax, rolavel } from "./ficha.js";
import { rostoDe } from "./palco.js";
import { tocarClima } from "./mestre-som.js";
import { rolar } from "./conversa.js";
import { formulario } from "./form.js";
import { ataquesDe, camposCriatura } from "./mestre-gente.js";
import { atacar } from "./alvo.js";
import { dificuldade, fecharCombate } from "./mestre-nivel.js";
import { emMetros } from "./mapa.js";

export const lutar = (acao, extra = {}) => enviar({ tipo: "combate", acao, ...extra });

const montagem = { nome: "", encontro: null, fora: new Set(), criaturas: new Map() };
function abrirEncontro(e) {
  Object.assign(montagem, { nome: e.nome, encontro: e.id, criaturas: new Map(e.criaturas || []) });
}
export function iniciarEncontro(id) { const e = doc("encontro", id); if (e) abrirEncontro({ ...e, id }); }

function montar(refazer) {
  const gente = todos("personagem"), lista = [...montagem.criaturas].filter(([id, n]) => n > 0 && doc("criatura", id));
  const dentro = gente.filter((p) => !montagem.fora.has(p.id));
  const guardar = async () => {
    const v = await formulario("Guardar encontro", [["nome", "Nome", "texto", { largo: true }], ["clima", "Música", "escolha", { numero: true, lista: [["", "Nenhuma"], ...todos("clima").map((c) => [c.id, c.nome])] }], ["notas", "Notas", "area"]], { ...doc("encontro", montagem.encontro), nome: montagem.nome || "Encontro" });
    if (!v) return;
    montagem.encontro ??= novoId(); montagem.nome = v.nome;
    gravar("encontro", montagem.encontro, { ...v, criaturas: lista });
  };
  return h("div", { classe: "duas" },
    h("section", null, h("h2", null, "Encontros prontos"),
      todos("encontro").length ? h("ul", { classe: "cartoes" }, todos("encontro").map((e) => h("li", { chave: "e" + e.id, classe: "cartao" + (montagem.encontro === e.id ? " atual" : "") }, h("button", { type: "button", onclick: () => { abrirEncontro(e); refazer(); } }, h("b", null, e.nome), h("small", null, (e.criaturas || []).map(([id, n]) => `${n}× ${doc("criatura", id)?.nome || "?"}`).join(", "))), e.notas && h("p", { classe: "notas" }, e.notas))))
        : h("p", { classe: "dica" }, "Monte um ao lado e guarde para usar depois."),
      h("h3", null, "Criaturas"),
      todos("criatura").length ? h("ul", { classe: "simples" }, todos("criatura").map((c) => h("li", { chave: "c" + c.id, classe: "linha" }, rosto(rostoDe(c), c.nome), h("span", { classe: "cresce" }, c.nome, h("small", null, ` ${c.pv || "—"} PV, CA ${c.ca || "—"}`)),
        h("span", { classe: "contador" }, botao("−", () => { montagem.criaturas.set(c.id, Math.max(0, (montagem.criaturas.get(c.id) || 0) - 1)); refazer(); }, { "aria-label": `Menos ${c.nome}` }), h("b", null, montagem.criaturas.get(c.id) || 0), botao("+", () => { montagem.criaturas.set(c.id, (montagem.criaturas.get(c.id) || 0) + 1); refazer(); }, { "aria-label": `Mais ${c.nome}` })))))
        : h("p", { classe: "dica" }, "Crie criaturas na aba Gente.")),
    h("section", null, h("h2", null, "Esta luta"),
      campo("Nome", h("input", { valor: montagem.nome, placeholder: "Emboscada na estrada", oninput: (e) => (montagem.nome = e.target.value) })),
      h("div", { classe: "marcas" }, gente.map((p) => h("label", { classe: "opcao" }, h("input", { type: "checkbox", marcado: !montagem.fora.has(p.id), onchange: (e) => { montagem.fora[e.target.checked ? "delete" : "add"](p.id); refazer(); } }), h("span", null, p.nome)))),
      lista.length > 0 && h("p", null, lista.map(([id, n]) => `${n}× ${doc("criatura", id).nome}`).join(", ")),
      lista.length > 0 && h("p", { classe: "dica" }, dificuldade(lista.reduce((s, [id, n]) => s + (doc("criatura", id).lado === "Aliado" ? 0 : (doc("criatura", id).xp || 0) * n), 0), dentro)),
      h("div", { classe: "pilha linha" },
        botao("Chamar para a luta", () => {
          if (!dentro.length && !lista.length) return avisar("Escolha quem vai lutar.");
          lutar("montar", { nome: montagem.nome || "Combate", encontro: montagem.encontro, personagens: dentro.map((p) => p.id), criaturas: lista });
          const clima = doc("encontro", montagem.encontro)?.clima;
          if (clima != null) tocarClima(clima);
        }, { classe: "principal" }),
        botao("Guardar encontro", guardar), botao("Limpar", () => { Object.assign(montagem, { nome: "", encontro: null, criaturas: new Map(), fora: new Set() }); refazer(); }))));
}

const nomeDe = (p) => (p.personagem != null ? doc("personagem", p.personagem)?.nome : p.ficha.nome) || "?";
const encerrar = async (k) => { const v = await fecharCombate(k); if (v) lutar("encerrar", v); };

/** Quanto quem está na vez andou e pode andar. A conta que vale é a do servidor (nucleo.rs, `limite`). */
export function deslocamentoDaVez() {
  const k = doc("combate", 0), p = k?.rodada > 0 && k.participantes.find((x) => x.id === k.vez);
  if (!p) return null;
  const x = p.personagem != null ? doc("personagem", p.personagem) || {} : null, desl = (x ? x.ficha : p.ficha)?.desl;
  const [, n, pes] = /(\d+(?:\.\d+)?)\s*(p[ée]|ft)?/i.exec(String(desl ?? "").replace(",", ".")) || [], metros = n == null ? 9 : +n * (pes ? 0.3 : 1);
  const preso = ((x || p).condicoes || []).some((c) => ["Agarrado", "Contido", "Inconsciente", "Paralisado", "Petrificado"].includes(c));
  const solto = k.sem_limite || doc("config", 0)?.movimento === "livre";
  return { andou: k.andou || 0, corridas: k.corridas || 0, solto, limite: solto ? null : preso ? 0 : metros * (1 + (k.corridas || 0)) };
}
function andar() {
  const d = deslocamentoDaVez();
  return d && h("div", { classe: "linha andar" }, h("span", null, "Andou ", h("b", null, emMetros(d.andou)), d.limite != null ? ` de ${emMetros(d.limite)}` : ", sem limite"),
    d.limite != null && botao(d.corridas ? "Correr mais" : "Correr", () => enviar({ tipo: "correr", vezes: d.corridas + 1 }), { classe: "pequeno", disabled: d.corridas >= 3 }), d.corridas > 0 && botao("Não correr", () => enviar({ tipo: "correr", vezes: d.corridas - 1 }), { classe: "pequeno" }),
    doc("config", 0)?.movimento !== "livre" && botao(d.solto ? "Voltar a limitar" : "Sem limite neste turno", () => lutar("sem_limite", { ligado: !d.solto }), { classe: "pequeno" }));
}

function linha(k, p) {
  const x = p.personagem != null ? doc("personagem", p.personagem) || {} : null, f = p.ficha || {}, ativo = k.rodada > 0 && k.vez === p.id;
  const [pv, max, temp, cond] = x ? [pvDe(x), pvMax(x), x.temporarios, x.condicoes || []] : [Math.max(0, (f.pv || 0) - p.ferimento), f.pv || 0, p.temporarios, p.condicoes];
  const caiu = x ? (x.falhas || 0) >= 3 : max > 0 && pv === 0, fase = !x && (f.fases || [])[p.fase], ataques = x ? x.ficha?.ataques || [] : ataquesDe(f);
  const golpe = (g, semAlvo) => atacar({ ...(x ? { personagem: p.personagem } : { participante: p.id }), ...g, semAlvo });
  const id = p.id, editar = (campos) => lutar("editar", { id, campos });
  const bolinhas = (rotulo, total, gastas, acao) => total > 0 && h("span", { classe: "bolas", title: rotulo }, h("small", null, rotulo), Array.from({ length: total }, (_, i) => h("button", { type: "button", classe: i < total - gastas ? "cheia" : "", "aria-label": `${rotulo}: ${total - gastas} de ${total}`, onclick: () => lutar(acao, { id, gastas: i < total - gastas ? total - i : total - i - 1 }) })));
  return h("li", { chave: "l" + id, classe: ["lutador", ativo && "ativo", caiu && "caido", p.oculto && "oculto", x ? "" : f.lado === "Aliado" ? "aliado" : "inimigo"].filter(Boolean).join(" ") },
    h("div", { classe: "lutador-topo" },
      h("input", { type: "number", classe: "iniciativa", valor: p.iniciativa ?? "", placeholder: "—", "aria-label": `Iniciativa de ${nomeDe(p)}`, title: "Iniciativa", onchange: (e) => lutar("iniciativa", { id, valor: e.target.value === "" ? null : Math.trunc(+e.target.value) }) }),
      rosto(x ? rostoDe(x) : rostoDe(f), nomeDe(p), x?.cor), h("b", { classe: "cresce" }, nomeDe(p), p.oculto && h("small", null, " oculto")), h("span", { classe: "ca" }, `CA ${(x ? x.ficha?.ca : f.ca) || "—"}`),
      botaoIcone("semOlho", p.oculto ? "Revelar aos jogadores" : "Esconder dos jogadores", () => lutar("oculto", { id }), { "aria-pressed": String(p.oculto) }),
      k.rodada > 0 && !ativo && botaoIcone("play", "Passar a vez para este", () => lutar("vez", { id })),
      h("span", { classe: "setas" }, h("button", { type: "button", "aria-label": "Subir", onclick: () => lutar("ordem", { id, passo: -1 }) }, "▲"), h("button", { type: "button", "aria-label": "Descer", onclick: () => lutar("ordem", { id, passo: 1 }) }, "▼")),
      botaoIcone("lixo", "Tirar do combate", async () => { if (await confirmar("Tirar do combate", `${nomeDe(p)} sai da ordem de turnos.`, "Tirar")) lutar("retirar", { id }); })),
    max > 0 && barraVida(pv / max, `${pv} / ${max}${temp ? ` +${temp}` : ""}`),
    x && pv === 0 && marcasMorte([x.sucessos || 0, x.falhas || 0]),
    h("div", { classe: "lutador-acoes" }, max > 0 && campoDeVida((acao, n, critico) => lutar(acao, { id, n, ...(acao === "dano" && { critico }) })),
      h("span", { classe: "linha" }, menuCondicoes(cond, (nome) => lutar("condicao", { id, nome, rodadas: 0 }), ` de ${nomeDe(p)}`), botao("Com prazo…", () => comPrazo(id, nomeDe(p)), { classe: "pequeno" }))),
    cond.length > 0 && h("div", { classe: "condicoes" }, cond.map((c) => { const t = p.prazos.find((z) => z.condicao === c); return h("button", { type: "button", classe: "condicao", title: "Clique para tirar", onclick: () => lutar("condicao", { id, nome: c }) }, c, t && ` (${t.rodadas})`, " ×"); })),
    p.testes.length > 0 && h("div", { classe: "alerta-morte" }, h("b", null, `Concentração: CD ${p.testes[0]}`), !x && botao(`Rolar ${sinal(f.con || 0)}`, () => rolar(`${nomeDe(p)}: concentração`, `1d20${f.con >= 0 ? "+" : ""}${f.con || 0}`, { secreta: true })), botao("Manteve", () => lutar("concentracao", { id, passou: true })), botao("Perdeu", () => lutar("concentracao", { id, passou: false }))),
    !x && h("div", { classe: "linha" }, bolinhas("Lendárias", f.lendarias, p.lendarias_gastas, "lendaria"), bolinhas("Resistências", f.resistencias, p.resistencias_gastas, "resistencia")),
    fase && pv * 100 <= max * fase.pv && h("div", { classe: "alerta-morte" }, h("div", null, h("b", null, fase.titulo), h("p", null, fase.notas)), botao("Entrar nesta fase", () => { lutar("fase", { id }); if (fase.clima != null) tocarClima(fase.clima); }, { classe: "principal" })),
    (f.membros || []).length > 0 && h("ul", { classe: "simples" }, f.membros.map((m, i) => h("li", null, h("label", { classe: "opcao" }, h("input", { type: "checkbox", marcado: !m.fora, onchange: (e) => editar({ membros: f.membros.map((y, j) => (j === i ? { ...y, fora: !e.target.checked } : y)) }) }), h("span", null, h("b", null, m.nome), m.notas && `: ${m.notas}`))))),
    ativo && [andar(), ataques.length > 0 && h("div", { classe: "ataques-vez" }, ataques.map(([nome, bonus, dano]) => h("span", null, h("b", null, nome),
        rolavel(bonus) && h("button", { type: "button", title: "Rolar o ataque", onclick: () => golpe({ nome, bonus: parseInt(bonus.replace("−", "-"), 10), efeito: dano }, () => rolar(`${x ? nomeDe(p) : f.nome_publico || nomeDe(p)}: ${nome}`, `1d20${bonus}`)) }, bonus),
        dano && h("button", { type: "button", title: "Rolar o dano. Com Shift, crítico.", onclick: (e) => { const critico = e.shiftKey; golpe({ nome, efeito: dano, critico }, () => rolar(`${nome}: dano`, dano, { critico })); } }, dano)))),
      f.notas && h("p", { classe: "notas" }, f.notas), !x && botao("Mudar os números desta criatura", async () => { const v = await formulario(nomeDe(p), camposCriatura(), f); if (v) editar(v); }, { classe: "pequeno" })]);
}
const comPrazo = (id, nome) => dialogo(`Condição em ${nome}`, (fechar) => h("form", { onsubmit: (e) => { e.preventDefault(); const [c, r] = e.target.elements; lutar("condicao", { id, nome: c.value, rodadas: +r.value || 0 }); fechar(); } },
  campo("Condição", h("select", null, CONDICOES.map((c) => h("option", null, c)))), campo("Acaba depois de quantos turnos dele", h("input", { type: "number", min: 1, max: 100, value: 1 })), h("div", { classe: "dialogo-botoes" }, h("button", { classe: "botao principal" }, "Aplicar"))));

export function abaCombate(refazer) {
  const k = doc("combate", 0);
  if (!k) return montar(refazer);
  const faltam = k.participantes.filter((p) => p.iniciativa == null), dentro = new Set(k.participantes.map((p) => p.personagem));
  return [
    h("header", { classe: "secao" }, h("h2", null, k.nome, h("small", null, k.rodada ? ` rodada ${k.rodada}` : " iniciativa")),
      k.rodada === 0 ? [botao("Rolar pelos inimigos", () => lutar("rolar_inimigos")), botao(faltam.length ? `Começar (faltam ${faltam.length})` : "Começar", () => lutar("comecar"), { classe: "principal" })] : botao("Próximo turno", () => lutar("proximo"), { classe: "principal" }),
      escolha("", [["", "Chamar mais alguém…"], ...todos("personagem").filter((p) => !dentro.has(p.id)).map((p) => ["p" + p.id, p.nome]), ...todos("criatura").map((c) => ["c" + c.id, c.nome])], (v) => { if (v) lutar(...(v[0] === "p" ? ["incluir_personagem", { personagem: +v.slice(1) }] : ["incluir", { criatura: +v.slice(1), n: 1 }])); refazer(); }, { "aria-label": "Chamar mais alguém" }),
      botao("Encerrar", () => encerrar(k), { classe: "perigo" })),
    k.rodada === 0 && h("p", { classe: "dica" }, "Os jogadores já receberam o pedido de iniciativa. Você também pode digitar os números aqui."),
    h("ol", { classe: "lutadores" }, k.participantes.map((p) => linha(k, p))),
    !k.participantes.length && vazio("Ninguém na luta ainda."),
  ];
}

/** A faixa que acompanha o mestre em qualquer aba. */
export function faixaDoMestre(abrir) {
  const k = doc("combate", 0);
  if (!k) return null;
  return h("section", { classe: "turnos" }, h("button", { type: "button", classe: "rodada", onclick: abrir }, h("small", null, k.rodada ? "Rodada" : "Iniciativa"), h("b", null, k.rodada || "…")),
    h("ol", null, k.participantes.map((p) => {
      const x = p.personagem != null ? doc("personagem", p.personagem) || {} : null, max = x ? pvMax(x) : p.ficha.pv || 0, pv = x ? pvDe(x) : Math.max(0, max - p.ferimento);
      return h("li", { chave: "t" + p.id, classe: [k.rodada && k.vez === p.id && "ativo", (x ? x.falhas >= 3 : max > 0 && pv === 0) && "caido", !x && p.ficha.lado === "Inimigo" && "inimigo", p.oculto && "oculto"].filter(Boolean).join(" ") },
        h("button", { type: "button", onclick: abrir, title: nomeDe(p) }, rosto(rostoDe(x || p.ficha), nomeDe(p), x?.cor || (p.ficha?.lado === "Inimigo" ? "#f87171" : "")), h("span", null, nomeDe(p), max > 0 ? barraVida(pv / max) : null, k.rodada === 0 && h("small", null, p.iniciativa ?? "falta"))));
    })),
    k.rodada > 0 ? botao("Próximo", () => lutar("proximo"), { classe: "principal" }) : botao("Conduzir", abrir, { classe: "principal" }));
}
