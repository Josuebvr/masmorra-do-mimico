/* As janelas do mestre para baús, caixotes e barris: ver, mudar, trancar e entregar o que há dentro. */

import { doc, enviar, gravar, ouvir, remover } from "./conexao.js";
import { avisar, botao, botaoIcone, campo, chave, confirmar, dialogo, escolha, h, pintar } from "./base.js";
import { abrirItens } from "./itens.js";
import { itensJa } from "./prontos.js";
import { dinheiro, plural } from "./equipamento.js";
import { concreto } from "./tesouros.js";
import { RECIPIENTES } from "./achados.js";
import { PORTAS, ePorta } from "./fechadura.js";
import { bausDo, encher, encherTodos, porBau, porPorta, vivos } from "./baus.js";

const dizer = (x) => (x.n > 1 ? `${x.n} ${x.plural || `× ${x.nome}`}` : x.nome);
const conteudo = (b) => [b.cobre > 0 && dinheiro(b.cobre), ...(b.itens || []).map(dizer)].filter(Boolean).join(", ") || "vazio";
const nomeDe = (b) => (RECIPIENTES[b.tipo] || PORTAS[b.tipo])?.nome || "Baú";
const DIFICULDADES = [[10, "Fácil: CD 10"], [15, "Média: CD 15"], [20, "Difícil: CD 20"], [25, "Muito difícil: CD 25"], [99, "Só com a chave: você abre"]];
const FEMININO = (b) => (ePorta(b) || ["estante", "carroca"].includes(b.tipo) ? "a" : "o");
/** A chave de trancar e, trancado, o quanto é difícil. */
const tranca = (id, b) => [
  chave(`Trancad${FEMININO(b)}: os jogadores precisam de um teste para abrir`, b.trancado, (v) => gravar("bau", id, { trancado: v, sabido: false, falhas: 0, cd: b.cd || 15 })),
  b.trancado && campo("Dificuldade da fechadura", escolha(b.cd || 15, DIFICULDADES, (v) => gravar("bau", id, { cd: +v }))),
  b.trancado && h("p", { classe: "dica" }, "Com ferramentas de ladrão, Destreza contra esta CD. Na força, 5 a mais. Os jogadores não veem o número."),
];

export async function novoBau(mapa, x, y, borda) {
  const tipo = await dialogo("O que fica aqui?", (fechar) => h("div", { classe: "escolhas" }, Object.entries({ ...RECIPIENTES, ...PORTAS }).map(([k, r]) => h("button", { type: "button", onclick: () => fechar(k) }, h("b", null, r.nome), h("small", null, r.dica)))));
  const id = tipo && (PORTAS[tipo] ? porPorta(mapa, tipo, borda) : await porBau(mapa, tipo, x, y));
  if (id) verBau(id);
}

function verPorta(id) {
  return dialogo(nomeDe(doc("bau", id)), (fechar) => {
    const caixa = h("div", { classe: "secoes" }), por = (campos) => gravar("bau", id, campos);
    const repintar = () => {
      const b = doc("bau", id);
      if (!b) return fechar();
      pintar(caixa,
        h("p", { classe: "dica" }, b.aberto ? (b.arrombado ? "Arrombada: os jogadores não conseguem mais fechar." : "Aberta: dá para passar.") : "Fechada: as peças dos jogadores não passam por ela. As suas passam."),
        h("div", { classe: "pilha linha" }, botao(b.aberto ? "Fechar" : "Abrir", () => por(b.aberto ? { aberto: false, arrombado: false } : { aberto: true, trancado: false }), { classe: "principal" }),
          botao("Girar", () => por({ larg: b.alt, alt: b.larg, solto: true }))),
        !b.aberto && tranca(id, b),
        chave("Secreta: os jogadores não veem que há uma porta", b.oculto, (v) => por({ oculto: v })),
        h("div", { classe: "dialogo-botoes" }, botao("Apagar", () => { remover(["bau", id]); fechar(); }, { classe: "perigo esquerda" }), botao("Pronto", () => fechar())));
    };
    repintar();
    const parar = ouvir("docs", (t) => { if (!t.has("bau")) return; if (caixa.isConnected) repintar(); else parar(); });
    return caixa;
  });
}

export function verBau(id) {
  if (!doc("bau", id)) return;
  if (ePorta(doc("bau", id))) return verPorta(id);
  return dialogo(nomeDe(doc("bau", id)), (fechar) => {
    const caixa = h("div", { classe: "secoes" });
    // O que o mestre muda à mão não é mais sorteado de novo quando o grupo sobe de nível.
    const mudar = (campos) => gravar("bau", id, { ...campos, mao: true });
    const repintar = () => {
      const b = doc("bau", id);
      if (!b) return fechar();
      const lista = b.itens || [], gente = vivos();
      const trocar = (i, campos) => mudar({ itens: campos ? lista.map((x, j) => (j === i ? { ...x, ...campos } : x)) : lista.filter((_, j) => j !== i) });
      const porItem = () => abrirItens(`Pôr: ${nomeDe(b)}`, { rotulo: "Pôr", outro: (nome) => { mudar({ itens: [...doc("bau", id).itens, { nome, n: 1 }] }); return `${nome} está dentro.`; }, escolher: (x, raridade) => {
        const y = x.raridade ? concreto(x, { magias: itensJa().magias, ...(x.raridade === "varia" && raridade && raridade !== "nada" && { raridade }) }) : { nome: x.nome };
        mudar({ itens: [...doc("bau", id).itens, { nome: y.nome, ...(!x.meu && (!x.raridade || x.grupo === "Poções") && { plural: plural(y.nome) }), n: x.junto || 1 }] });
        return `${y.nome} está dentro.`;
      } });
      pintar(caixa,
        h("p", { classe: "dica" }, b.aberto ? `Aberto${b.por ? ` por ${b.por}` : ""}. Isto é o que havia dentro.` : "Só você vê o que tem dentro. Para pegar, o jogador chega perto com a peça e clica."),
        !b.aberto && h("ul", { classe: "simples" },
          h("li", { classe: "linha", chave: "moedas" }, h("b", { classe: "cresce" }, "Moedas"), h("label", { classe: "xp-de" }, h("input", { type: "number", min: 0, max: 999999, step: 0.01, valor: b.cobre / 100, "aria-label": "Moedas, em peças de ouro", onchange: (e) => mudar({ cobre: Math.round(Math.min(999999, Math.max(0, +e.target.value || 0)) * 100) }) }), "PO")),
          lista.map((x, i) => h("li", { classe: "linha", chave: `${i}${x.nome}` }, h("b", { classe: "cresce" }, x.nome),
            x.plural && h("label", { classe: "xp-de" }, h("input", { type: "number", min: 1, max: 99, valor: x.n, "aria-label": `Quantos: ${x.nome}`, onchange: (e) => trocar(i, { n: Math.min(99, Math.max(1, Math.trunc(+e.target.value) || 1)) }) })),
            botaoIcone("lixo", `Tirar ${x.nome}`, () => trocar(i, null)))),
          !lista.length && !b.cobre && h("li", { chave: "nada", classe: "dica" }, "Está vazio. Quem abrir não acha nada.")),
        b.aberto && h("p", null, conteudo(b)),
        !b.aberto && h("div", { classe: "pilha linha" }, botao("Pôr um item", porItem), botao("Sortear de novo", async () => gravar("bau", id, await encher(b.tipo, bausDo(b.mapa).filter((x) => x.tipo === b.tipo).length)))),
        !b.aberto && tranca(id, b),
        chave("Escondido: os jogadores não veem que dá para abrir", b.oculto, (v) => gravar("bau", id, { oculto: v })),
        !b.aberto && gente.length > 0 && campo("Abrir por alguém", escolha("", [["", "Escolha quem fica com tudo"], ...gente.map((p) => [p.id, p.nome])], (v) => { if (v !== "") enviar({ tipo: "personagem", id: +v, acao: "abrir", bau: id }); })),
        h("div", { classe: "dialogo-botoes" }, botao("Apagar", () => { remover(["bau", id]); fechar(); }, { classe: "perigo esquerda" }),
          b.aberto && botao("Fechar e encher de novo", async () => gravar("bau", id, await encher(b.tipo, bausDo(b.mapa).filter((x) => x.tipo === b.tipo).length))), botao("Pronto", () => fechar(), { classe: "principal" })));
    };
    repintar();
    const parar = ouvir("docs", (t) => { if (!t.has("bau")) return; if (caixa.isConnected) repintar(); else parar(); });
    return caixa;
  }, { classe: "medio" });
}

/** A parte dos baús no painel do mapa. */
export function painelBaus(mapa, focar, por) {
  const todos = bausDo(mapa), lista = todos.filter((b) => !ePorta(b)), portas = todos.filter(ePorta), fechados = lista.filter((b) => !b.aberto);
  return [
    h("h3", null, "Baús, caixotes e portas"),
    h("p", { classe: "dica" }, lista.length ? `${fechados.length} de ${lista.length} ainda fechados. O que tem dentro segue o nível do grupo.` : "Nenhum baú neste mapa. Ponha onde quiser: já vem com alguma coisa dentro."),
    h("div", { classe: "pilha" }, botao("Pôr um baú ou uma porta", por), fechados.length > 0 && botao("Sortear todos de novo", async () => { if (await confirmar("Sortear de novo", "Troca o que há em todos os fechados, menos nos que você arrumou à mão.", "Sortear", false)) avisar(`Prontos: ${await encherTodos(mapa)}.`); })),
    lista.length > 0 && h("details", { classe: "mais-opcoes", chave: "lista-baus" }, h("summary", null, "Ver o que tem em cada um"), h("ul", { classe: "simples" }, lista.map((b) => h("li", { chave: "b" + b.id, classe: "linha-sala" },
      h("button", { type: "button", classe: b.aberto ? "oculta" : "", title: "Ir até lá", onclick: () => focar(b.x, b.y) }, h("span", null, h("b", null, nomeDe(b), b.aberto && ", aberto", !b.aberto && b.trancado && ", trancado", b.oculto && ", escondido"), h("br"), h("small", null, conteudo(b)))),
      botaoIcone("engrenagem", `Ver e mudar: ${nomeDe(b)}`, () => verBau(b.id)))))),
    portas.length > 0 && h("details", { classe: "mais-opcoes", chave: "lista-portas" }, h("summary", null, `Portas e grades (${portas.length})`), h("ul", { classe: "simples" }, portas.map((b) => h("li", { chave: "b" + b.id, classe: "linha-sala" },
      h("button", { type: "button", title: "Ir até lá", onclick: () => focar(b.x, b.y) }, h("span", null, h("b", null, nomeDe(b)), h("br"), h("small", null, [b.aberto ? (b.arrombado ? "arrombada" : "aberta") : b.trancado ? `trancada, ${(b.cd || 15) >= 40 ? "só com a chave" : `CD ${b.cd || 15}`}` : "fechada", b.oculto && "secreta"].filter(Boolean).join(", ")))),
      botaoIcone("engrenagem", `Ver e mudar: ${nomeDe(b)}`, () => verBau(b.id)))))),
  ];
}
