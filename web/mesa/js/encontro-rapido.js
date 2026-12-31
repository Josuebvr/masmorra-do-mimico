/* Encontro rápido: o site sorteia inimigos que combinam entre si, na medida do grupo, e a luta começa em um clique. */

import { doc, todos } from "./conexao.js";
import { botao, botaoIcone, campo, dialogo, escolha, h, pintar } from "./base.js";
import { rosto } from "./arquivos.js";
import { rostoDe } from "./palco.js";
import { bestiario } from "./prontos.js";
import { mostrarFicha, numerosDe, trazer } from "./bestiario.js";
import { DIFICULDADES, LUGARES, sortear, temasDe } from "./encontros.js";
import { mil, nivelDe } from "./niveis.js";

/** As escolhas ficam para a próxima vez. */
const st = { dificuldade: 1, lugar: "", tema: "", qtd: 4, nivel: null };

/** `grupo`: os personagens que vão lutar. `comecar` e `ajustar` recebem (nome, [[id, n]]), já com as criaturas na campanha.
    Com `usar`, a luta não começa: os inimigos só vão para o combate que está sendo preparado. */
export async function encontroRapido(grupo, { comecar, ajustar, usar }) {
  const b = await bestiario();
  if (!b) return;
  const niveis = () => (grupo.length ? grupo.map(nivelDe) : Array(st.qtd).fill(st.nivel ?? doc("config", 0)?.nivel ?? 1));
  let ideia = null;
  return dialogo("Encontro rápido", (fechar) => {
    const caixa = h("div", { classe: "secoes" });
    const novo = () => { ideia = sortear(b, { ...st, niveis: niveis(), evitar: ideia?.tema.nome }); repintar(); };
    const mudar = (campos) => { Object.assign(st, campos); novo(); };
    const levar = (f) => () => { const { tema, lista } = ideia; fechar(); f(tema.nome, lista.map(([id, n]) => [trazer(b.porId.get(id)), n])); };
    const numero = (rotulo, valor, max, f) => campo(rotulo, h("input", { type: "number", min: 1, max, valor, onchange: (e) => f(Math.min(max, Math.max(1, Math.trunc(+e.target.value) || 1))) }));
    const repintar = () => {
      const quantos = niveis().length;
      pintar(caixa,
        h("div", { classe: "segmentos", role: "group", "aria-label": "Dificuldade" }, DIFICULDADES.map((d, i) => h("button", { type: "button", "aria-pressed": String(st.dificuldade === i), onclick: () => mudar({ dificuldade: i }) }, d))),
        h("div", { classe: "grade-campos" },
          campo("Onde", escolha(st.lugar, [["", "Qualquer lugar"], ...LUGARES], (v) => mudar({ lugar: v, tema: temasDe(b.temas, { lugar: v, tema: st.tema }).length ? st.tema : "" }))),
          campo("Quem", escolha(st.tema, [["", "Surpresa"], ...temasDe(b.temas, { lugar: st.lugar }).map((t) => t.nome)], (v) => mudar({ tema: v }))),
          !grupo.length && [numero("Quantos jogadores", st.qtd, 12, (v) => mudar({ qtd: v })), numero("Nível deles", niveis()[0], 20, (v) => mudar({ nivel: v }))]),
        ideia ? h("section", { classe: "secoes ideia", chave: "ideia" }, h("h3", null, ideia.tema.nome),
          h("ul", { classe: "simples" }, ideia.lista.map(([id, n]) => { const c = b.porId.get(id), minha = todos("criatura").find((x) => x.pronta === c.nome); return h("li", { chave: id, classe: "linha" }, rosto(rostoDe(minha || c), c.nome), h("span", { classe: "cresce" }, h("b", null, `${n}× ${c.nome}`), h("small", null, numerosDe(c))), botaoIcone("olho", `Ver a ficha: ${c.nome}`, () => mostrarFicha(c))); })),
          h("p", { classe: "dica" }, `${mil(ideia.xp)} XP no total, para ${quantos === 1 ? "1 personagem" : `${quantos} personagens`}.`, !ideia.cabe && " Esses inimigos ficam mais fracos do que a dificuldade pedida."))
          : h("p", { classe: "dica" }, "Nenhum desses inimigos cabe neste grupo. Troque o lugar, quem ou a dificuldade."),
        h("div", { classe: "dialogo-botoes" }, botao("Outra ideia", novo, { classe: "esquerda" }), ideia && usar && botao("Usar estes", levar(usar), { classe: "principal" }), ideia && !usar && [botao("Ajustar", levar(ajustar)), botao("Começar a luta", levar(comecar), { classe: "principal" })]));
    };
    novo();
    return caixa;
  });
}
