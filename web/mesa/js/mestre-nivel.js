/* Aba Nível: dar XP, calcular o XP de um combate, subir de nível e ver o que já foi dado. */

import { doc, enviar, gravar, gravarVarios, todos } from "./conexao.js";
import { avisar, botao, botaoIcone, campo, chave, dialogo, escolha, h, hora, pintar, vazio } from "./base.js";
import { rosto } from "./arquivos.js";
import { rostoDe } from "./palco.js";
import { formulario } from "./form.js";
import { LIMIARES, NDS, ORCAMENTO, XP_POR_ND, barraXp, comSinal, mil, nivelDe, podeSubir, subirDeNivel, xpDe } from "./niveis.js";

const morto = (p) => (p.falhas || 0) >= 3;
const dobro = () => !!doc("config", 0)?.golpe_dobro;
const nomeDoPersonagem = (id) => doc("personagem", id)?.nome || "?";
const lerPartes = (partes) => partes.map(([id, n]) => `${nomeDoPersonagem(id)} ${comSinal(n)}`).join(", ");

function dar(partes, motivo, origem = null) {
  partes = partes.filter(([, n]) => n);
  if (!partes.length) return avisar("Escolha quem ganha e quanto."), false;
  if (!enviar({ tipo: "xp", acao: "dar", partes, motivo, origem })) return false;
  avisar(`${lerPartes(partes)}${motivo ? `. ${motivo}` : ""}`);
  return true;
}
export const escolherGente = (fora, repintar, gente = todos("personagem")) =>
  h("div", { classe: "gente-xp", role: "group", "aria-label": "Quem ganha" }, gente.map((p) => h("button", { type: "button", chave: "q" + p.id, "aria-pressed": String(!fora.has(p.id)), onclick: () => { fora[fora.has(p.id) ? "delete" : "add"](p.id); repintar(); } }, rosto(rostoDe(p), p.nome, p.cor), h("span", null, p.nome))),
    gente.length > 1 && botao(gente.some((p) => fora.has(p.id)) ? "Todos" : "Ninguém", () => { const todosDentro = gente.every((p) => !fora.has(p.id)); gente.forEach((p) => fora[todosDentro ? "add" : "delete"](p.id)); repintar(); }, { classe: "pequeno" }));

/* ---------- Dar XP ----------
   Fora de combate o livro deixa o valor com o mestre, na medida de um desafio baixo, moderado
   ou alto. O “pequeno” é metade do baixo, para premiar um momento sem subir rápido demais. */

const MOTIVOS = ["Atuação", "Boa ideia", "Conversa ou negociação", "Exploração", "Desafio vencido", "Objetivo cumprido"];
const PORTES = [["Pequeno", "um bom momento", ([b]) => Math.round(b / 2)], ["Baixo", "marco menor", ([b]) => b], ["Moderado", "deu trabalho", ([, m]) => m], ["Alto", "marco importante", ([, , a]) => a]];
const novaDoacao = (extra = {}) => ({ fora: new Set(todos("personagem").filter(morto).map((p) => p.id)), motivo: "Atuação", valor: "", ...extra });

function painelDar(st, repintar, depois) {
  const quem = todos("personagem").filter((p) => !st.fora.has(p.id));
  const ir = (partes) => { if (dar(partes, st.motivo.trim(), st.origem)) { st.valor = ""; repintar(); depois?.(); } };
  return [
    escolherGente(st.fora, repintar),
    h("div", { classe: "linha motivos" }, MOTIVOS.map((m) => h("button", { type: "button", classe: "efeito", "aria-pressed": String(st.motivo === m), onclick: () => { st.motivo = m; repintar(); } }, m))),
    campo("Motivo, os jogadores leem", h("input", { valor: st.motivo, maxlength: 200, oninput: (e) => { st.motivo = e.target.value; repintar(); } })),
    h("div", { classe: "portes" }, PORTES.map(([nome, dica, conta]) => {
      const partes = quem.map((p) => [p.id, conta(ORCAMENTO[nivelDe(p) - 1])]), v = partes.map((x) => x[1]), [de, ate] = [Math.min(...v), Math.max(...v)];
      return h("button", { type: "button", disabled: !quem.length, onclick: () => ir(partes) }, h("small", null, nome), h("b", null, quem.length ? (de === ate ? `+${mil(de)}` : `+${mil(de)} a ${mil(ate)}`) : "—"), h("small", null, dica));
    })),
    h("form", { classe: "linha", onsubmit: (e) => { e.preventDefault(); ir(quem.map((p) => [p.id, Math.trunc(+st.valor) || 0])); } },
      h("input", { type: "number", classe: "valor-livre", valor: st.valor, placeholder: "Outro valor", "aria-label": "Outro valor para cada um", title: "Negativo tira XP", oninput: (e) => (st.valor = e.target.value) }), h("button", { classe: "botao principal", disabled: !quem.length }, "Dar a cada um")),
  ];
}
/** Abre de qualquer aba: do alto da tela, de uma mensagem ou de um acontecimento. */
export function darXp({ so, motivo, origem } = {}) {
  if (!todos("personagem").length) return avisar("Crie os personagens antes, em Gente.");
  const st = novaDoacao({ ...(motivo && { motivo }), origem });
  if (so) st.fora = new Set(todos("personagem").filter((p) => p.id !== so).map((p) => p.id));
  return dialogo("Dar XP", (fechar) => {
    const caixa = h("div", { classe: "secoes" }), repintar = () => pintar(caixa, painelDar(st, repintar, () => fechar(true)));
    repintar();
    return caixa;
  }, { classe: "medio" });
}
export const xpJaDado = (origem) => todos("xp").some((x) => x.origem === origem);

/* ---------- Dividir o XP de um combate ----------
   A regra: soma o XP de quem foi vencido e divide igual entre quem participou. */

function dividir(st) {
  const quem = todos("personagem").filter((p) => !st.fora.has(p.id)), valem = st.itens.filter((x) => x.conta), partes = new Map(quem.map((p) => [p.id, 0]));
  for (const x of valem) {
    const golpe = dobro() && partes.has(x.por) ? x.por : null, um = (x.xp * x.n) / (quem.length + st.ajudantes + (golpe != null));
    for (const id of partes.keys()) partes.set(id, partes.get(id) + um * (id === golpe ? 2 : 1));
  }
  return { quem, total: valem.reduce((s, x) => s + x.xp * x.n, 0), partes: [...partes].map(([id, n]) => [id, Math.floor(n + 1e-6)]) };
}
export function dificuldade(xp, quem) {
  if (!quem.length) return "";
  const [b, m, a] = quem.map((p) => ORCAMENTO[nivelDe(p) - 1]).reduce((s, o) => s.map((x, i) => x + o[i]), [0, 0, 0]);
  return `${mil(xp)} XP: dificuldade ${xp > a ? "acima da alta" : xp > m ? "alta" : xp > b ? "moderada" : "baixa"} para ${quem.length === 1 ? "1 personagem" : `${quem.length} personagens`}`;
}
function painelDivisao(st, repintar, tirar) {
  const { quem, total, partes } = dividir(st);
  return [
    h("ul", { classe: "linhas itens-xp" }, st.itens.map((x, i) => h("li", { chave: "i" + i, classe: x.conta ? "" : "fora" },
      tirar ? h("b", { classe: "cresce" }, `${x.n > 1 ? `${x.n}× ` : ""}${x.nome}`) : h("label", { classe: "opcao cresce" }, h("input", { type: "checkbox", marcado: x.conta, onchange: (e) => { x.conta = e.target.checked; repintar(); } }), h("span", null, x.nome, x.nota && h("small", null, ` ${x.nota}`))),
      dobro() && x.conta && escolha(x.por ?? "", [["", "Quem derrubou?"], ...quem.map((p) => [p.id, p.nome])], (v) => { x.por = v === "" ? null : +v; repintar(); }, { "aria-label": `Quem derrubou ${x.nome}` }),
      h("label", { classe: "xp-de" }, h("input", { type: "number", min: 0, valor: x.xp, "aria-label": `XP de ${x.nome}`, onchange: (e) => { x.xp = Math.max(0, Math.trunc(+e.target.value) || 0); repintar(); } }), "XP"),
      tirar && botaoIcone("lixo", `Tirar ${x.nome}`, () => tirar(i))))),
    escolherGente(st.fora, repintar),
    h("div", { classe: "linha" }, h("span", { classe: "cresce" }, "NPCs que ajudaram bastante também contam na divisão"), h("span", { classe: "contador" }, botao("−", () => { st.ajudantes = Math.max(0, st.ajudantes - 1); repintar(); }, { "aria-label": "Menos um ajudante" }), h("b", null, st.ajudantes), botao("+", () => { st.ajudantes++; repintar(); }, { "aria-label": "Mais um ajudante" }))),
    total > 0 && quem.length > 0 && h("div", { classe: "resultado-xp" }, h("p", null, dificuldade(total, quem)), h("ul", null, partes.map(([id, n]) => h("li", { chave: "r" + id }, nomeDoPersonagem(id), " ", h("b", null, comSinal(n)))))),
  ];
}

/** No fim da luta. Devolve o pedido de encerrar, ou nada se a pessoa desistiu. */
export function fecharCombate(k) {
  const todosDaLuta = [...k.participantes, ...(k.sairam || [])], presentes = new Set(todosDaLuta.map((p) => p.personagem).filter((x) => x != null));
  const saiu = new Set((k.sairam || []).map((p) => p.id));
  const itens = todosDaLuta.filter((p) => p.personagem == null && p.ficha.lado !== "Aliado").map((p) => {
    const caiu = p.ficha.pv > 0 && p.ferimento >= p.ficha.pv;
    return { nome: p.ficha.nome, xp: p.ficha.xp || 0, n: 1, conta: caiu, por: p.derrubado_por ?? null, nota: caiu ? "" : saiu.has(p.id) ? "saiu da luta" : "ainda de pé" };
  });
  const st = { itens, fora: new Set(todos("personagem").filter((p) => !presentes.has(p.id)).map((p) => p.id)), ajudantes: k.participantes.filter((p) => p.personagem == null && p.ficha.lado === "Aliado").length };
  let limpar = true, tesouro = false;
  const caidos = itens.filter((x) => x.conta).length;
  return dialogo("Encerrar a luta", (fechar) => {
    const caixa = h("div", { classe: "secoes" });
    const repintar = () => {
      const { partes, total } = dividir(st), ganha = total > 0 && partes.some(([, n]) => n > 0);
      pintar(caixa,
        itens.length > 0 && presentes.size > 0 && k.rodada > 0 && [h("p", null, "Marque quem foi vencido. Afugentar, capturar ou enganar também vale XP."), painelDivisao(st, repintar)],
        caidos > 0 && chave("Tirar do mapa as peças dos derrotados", limpar, (v) => { limpar = v; }),
        presentes.size > 0 && chave("Sortear um tesouro em seguida", tesouro, (v) => { tesouro = v; }),
        h("p", { classe: "dica" }, "A música de antes volta, e o resumo vai para o diário."),
        h("div", { classe: "dialogo-botoes" }, botao("Voltar", () => fechar()), botao(ganha ? "Encerrar sem XP" : "Encerrar", () => fechar({ limpar, tesouro }), { classe: ganha ? "" : "principal" }),
          ganha && botao("Encerrar e dar o XP", () => fechar({ limpar, tesouro, xp: { partes, motivo: `Combate: ${k.nome}`, nota: itens.filter((x) => x.conta).map((x) => x.nome).join(", ") } }), { classe: "principal" })));
    };
    repintar();
    return caixa;
  }, { classe: "medio" });
}

/* ---------- A aba ---------- */

let doacao = null, conta = null, nd = "1", quantos = 1, verTudo = false;

function cartao(p) {
  const ajustar = async () => {
    const v = await formulario(`Nível de ${p.nome}`, [["nivel", "Nível", "numero", { min: 1, max: 20, step: 1 }], ["xp", "XP total", "numero", { min: 0, step: 1 }], ["", "", "livre", () => h("p", { classe: "dica" }, "Corrige só os números, sem mexer nos PV nem no resto da ficha. Para isso, use Subir de nível.")]], { nivel: nivelDe(p), xp: xpDe(p) });
    if (!v) return;
    const nivel = Math.min(20, Math.max(1, Math.trunc(v.nivel) || 1));
    gravar("personagem", p.id, { nivel, xp: Math.max(LIMIARES[nivel - 1], Math.trunc(v.xp) || 0) });
  };
  return h("li", { chave: "p" + p.id, classe: "cartao" + (podeSubir(p) ? " atual" : "") },
    h("header", null, rosto(rostoDe(p), p.nome, p.cor), h("div", null, h("b", null, p.nome), h("small", null, p.dono || "sem jogador")), botaoIcone("engrenagem", "Corrigir nível e XP", ajustar)),
    barraXp(p),
    h("div", { classe: "linha" }, botao("Dar XP", () => darXp({ so: p.id }), { classe: "pequeno" }), nivelDe(p) < 20 && botao(`Subir para o nível ${nivelDe(p) + 1}`, () => subirDeNivel(p, true), { classe: podeSubir(p) ? "pequeno principal" : "pequeno" })));
}
function calculadora(refazer) {
  conta ??= { itens: [], fora: new Set(), ajudantes: 0 };
  const por = (nome, xp, n) => {
    const ja = conta.itens.find((x) => x.nome === nome && x.xp === xp);
    if (ja) ja.n += n; else conta.itens.push({ nome, xp, n, conta: true, por: null });
    refazer();
  };
  const criaturas = todos("criatura").filter((c) => c.lado !== "Aliado"), { partes, total } = dividir(conta);
  return h("section", { classe: "caixa" }, h("h2", null, "Calculadora"),
    h("p", { classe: "dica" }, "Para lutas que o site não conduziu, ou para planejar. O XP dos vencidos é somado e dividido igual entre quem participou."),
    h("div", { classe: "linha" }, h("input", { type: "number", classe: "curto", min: 1, max: 99, valor: quantos, "aria-label": "Quantidade", onchange: (e) => (quantos = Math.max(1, Math.trunc(+e.target.value) || 1)) }),
      escolha(nd, NDS.map((x) => [x, `ND ${x} (${mil(XP_POR_ND[x])} XP)`]), (x) => (nd = x), { "aria-label": "Nível de desafio" }), botao("Somar", () => por(`ND ${nd}`, XP_POR_ND[nd], quantos))),
    criaturas.length > 0 && escolha("", [["", "Somar uma criatura da campanha…"], ...criaturas.map((c) => [c.id, `${c.nome} (${mil(c.xp || 0)} XP)`])], (v) => { const c = doc("criatura", +v); if (c) por(c.nome, c.xp || 0, quantos); }, { "aria-label": "Criatura da campanha" }),
    conta.itens.length > 0 && [painelDivisao(conta, refazer, (i) => { conta.itens.splice(i, 1); refazer(); }),
      h("div", { classe: "linha" }, botao("Dar este XP", () => { if (dar(partes, "Combate")) { conta = null; refazer(); } }, { classe: "principal", disabled: !total || !partes.length }), botao("Limpar", () => { conta = null; refazer(); }))]);
}
/** Quem ainda usava o nível do grupo guarda o seu antes: mudar aqui só vale para quem chegar. */
const mudarInicial = (nivel) => gravarVarios([...todos("personagem").filter((p) => !p.nivel).map((p) => ({ doc: "personagem", id: p.id, campos: { nivel: nivelDe(p) } })), { doc: "config", id: 0, campos: { nivel } }]);
function historico(refazer) {
  const lista = todos("xp", (a, b) => b.quando - a.quando || b.id - a.id);
  return h("section", { classe: "caixa" }, h("h2", null, "O que já foi dado"),
    lista.length ? h("ul", { classe: "linhas" }, lista.slice(0, verTudo ? undefined : 12).map((x) => h("li", { chave: "x" + x.id }, h("div", null, h("b", null, x.motivo || "XP"), h("span", null, lerPartes(x.partes || [])), h("small", null, hora(x.quando), x.nota && ` · ${x.nota}`)), botao("Desfazer", () => enviar({ tipo: "xp", acao: "desfazer", id: x.id }), { classe: "pequeno", title: "Tira de volta este XP. O nível não desce sozinho." }))))
      : h("p", { classe: "dica" }, "Cada XP dado aparece aqui e pode ser desfeito."),
    lista.length > 12 && !verTudo && botao(`Ver todos (${lista.length})`, () => { verTudo = true; refazer(); }));
}
export function abaNivel(refazer) {
  const grupo = todos("personagem"), cfg = doc("config", 0) || {};
  if (!grupo.length) return vazio("Crie os personagens primeiro. O XP e o nível de cada um aparecem aqui.");
  doacao ??= novaDoacao();
  return [
    h("ul", { classe: "cartoes grade" }, grupo.map(cartao)),
    h("div", { classe: "duas" },
      h("section", { classe: "secoes" },
        h("section", { classe: "caixa" }, h("h2", null, "Dar XP"), painelDar(doacao, refazer)),
        h("section", { classe: "caixa" }, h("h2", null, "Regras"),
          chave("Quem derruba a criatura ganha em dobro", cfg.golpe_dobro, (v) => gravar("config", 0, { golpe_dobro: v })),
          h("p", { classe: "dica" }, "O livro de 2024 divide igual, sem prêmio pelo golpe final. Ligada, quem derrubou fica com duas partes e o total não muda."),
          chave("O jogador sobe de nível sozinho quando tem o XP", cfg.subir_sozinho !== false, (v) => gravar("config", 0, { subir_sozinho: v })),
          campo("Nível de quem começa agora", h("input", { type: "number", min: 1, max: 20, valor: cfg.nivel || 1, onchange: (e) => mudarInicial(Math.min(20, Math.max(1, Math.trunc(+e.target.value) || 1))) })))),
      h("section", { classe: "secoes" }, calculadora(refazer), historico(refazer))),
  ];
}
