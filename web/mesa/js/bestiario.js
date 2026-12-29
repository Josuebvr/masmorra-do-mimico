/* A lista de onde saem os inimigos: as criaturas da campanha e as prontas, já preenchidas. */

import { gravar, todos } from "./conexao.js";
import { botao, dialogo, escolha, h, normal, novoId, pintar } from "./base.js";
import { rosto } from "./arquivos.js";
import { rostoDe } from "./palco.js";
import { CREDITO, CRIATURAS } from "./prontos.js";
import { XP_POR_ND, mil } from "./niveis.js";

const GRUPOS = [...new Set(CRIATURAS.map((c) => c.grupo))];
/** Traz uma criatura pronta para a campanha. Se já veio antes, usa a mesma. */
function trazer({ grupo, ...c }) {
  const ja = todos("criatura").find((x) => x.pronta === c.nome);
  if (ja) return ja.id;
  const id = novoId();
  gravar("criatura", id, { ...structuredClone(c), xp: XP_POR_ND[c.nd] || 0, pronta: c.nome });
  return id;
}

/** `escolher(id)` recebe cada toque. Com `quantos(id)` a lista fica aberta e mostra a conta;
    sem ela, fecha no primeiro. `gente` são outros que podem entrar: [{ chave, nome, mini, cor, escolher }]. */
export function abrirBestiario(titulo, { escolher, quantos, gente = [], doZero, campanha = true }) {
  let busca = "", grupo = "";
  return dialogo(titulo, (fechar) => {
    const caixa = h("div", { classe: "secoes" });
    const toque = (f) => () => { f(); if (quantos) repintar(); else fechar(); };
    const linha = (chave, c, f, n) => h("li", { chave }, h("button", { type: "button", classe: n ? "marcada" : "", onclick: toque(f) }, rosto(rostoDe(c), c.nome, c.cor), h("span", null, h("b", null, c.nome), h("small", null, c.nota ?? [c.nd && `ND ${c.nd}`, c.pv > 0 && `${c.pv} PV`, c.ca && `CA ${c.ca}`, c.xp > 0 && `${mil(c.xp)} XP`].filter(Boolean).join(" · "))), n > 0 && h("strong", null, `${n}×`)));
    const repintar = () => {
      const b = normal(busca), acha = (c) => !b || normal(`${c.nome} ${c.grupo || ""}`).includes(b);
      const daMesa = campanha ? todos("criatura").filter(acha) : [], prontas = CRIATURAS.filter((c) => acha(c) && (!grupo || c.grupo === grupo));
      const conta = (c) => { const ja = quantos && todos("criatura").find((x) => x.pronta === c.nome); return ja ? quantos(ja.id) : 0; };
      const outros = gente.filter(acha);
      pintar(caixa,
        h("div", { classe: "linha", chave: "busca" }, h("input", { type: "search", classe: "cresce", placeholder: "Procurar: goblin, lobo…", "aria-label": "Procurar criatura", valor: busca, oninput: (e) => { busca = e.target.value; repintar(); } }),
          escolha(grupo, [["", "Todos os tipos"], ...GRUPOS], (v) => { grupo = v; repintar(); }, { "aria-label": "Tipo" }),
          doZero && botao("Criar do zero", () => { fechar(); doZero(); }), quantos && botao("Pronto", () => fechar(), { classe: "principal" })),
        h("div", { classe: "bestiario", chave: "lista" },
          outros.length > 0 && [h("h3", null, "Personagens"), h("ul", null, outros.map((g) => linha(g.chave, g, g.escolher)))],
          daMesa.length > 0 && !grupo && [h("h3", null, "Da sua campanha"), h("ul", null, daMesa.map((c) => linha("k" + c.id, c, () => escolher(c.id), quantos?.(c.id))))],
          [...Map.groupBy(prontas, (c) => c.grupo)].map(([g, v]) => [h("h3", null, g), h("ul", null, v.map((c) => linha("p" + c.nome, { ...c, xp: XP_POR_ND[c.nd] }, () => escolher(trazer(c)), conta(c))))]),
          !outros.length && !daMesa.length && !prontas.length && h("p", { classe: "dica" }, "Nada com esse nome."),
          h("small", { classe: "credito" }, CREDITO)));
    };
    repintar();
    return caixa;
  }, { classe: "medio" });
}
