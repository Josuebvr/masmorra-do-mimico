/* A lista de onde saem os inimigos: as criaturas da campanha e as do bestiário pronto, com a ficha de cada uma. */

import { gravar, todos } from "./conexao.js";
import { ATRIBUTOS, botao, botaoIcone, dialogo, escolha, h, normal, temTudo, novoId, pintar, sinal } from "./base.js";
import { rosto } from "./arquivos.js";
import { rostoDe } from "./palco.js";
import { rolar } from "./conversa.js";
import { CREDITO, bestiario } from "./prontos.js";
import { XP_POR_ND, mil } from "./niveis.js";

const FAIXAS = [["", "Qualquer desafio"], ["0-25", "ND 0 a 1/8"], ["50-100", "ND 1/4 e 1/2"], ["200-1100", "ND 1 a 4"], ["1800-5900", "ND 5 a 10"], ["7200-15000", "ND 11 a 16"], ["18000-999999", "ND 17 ou mais"]];
export const numerosDe = (c) => [c.nd && `ND ${c.nd}`, c.pv > 0 && `${c.pv} PV`, c.ca && `CA ${c.ca}`, (c.xp ?? XP_POR_ND[c.nd]) > 0 && `${mil(c.xp ?? XP_POR_ND[c.nd])} XP`].filter(Boolean).join(" · ");

/** As seis salvaguardas, na ordem da ficha: é com elas que a criatura resiste às magias. */
export const salvasDe = (f) => f.atributos.map(([v, s]) => s ?? Math.floor((v - 10) / 2));
/** Traz uma criatura pronta para a campanha. Se já veio antes, usa a mesma. */
export function trazer({ id: _, en, busca, grupo, ficha, ...c }) {
  const ja = todos("criatura").find((x) => x.pronta === c.nome);
  if (ja) return ja.id;
  const id = novoId();
  gravar("criatura", id, { ...structuredClone(c), salvas: salvasDe(ficha), lado: "Inimigo", mostrar_ferido: true, xp: XP_POR_ND[c.nd] || 0, pronta: c.nome });
  return id;
}

/* ---------- A ficha inteira ---------- */

/** Os dados do texto viram botões que rolam só para o mestre. */
const comDados = (texto, rotulo) => texto.split(/\((\d+d\d+(?: [+-] \d+)?)\)/).map((t, i) => (i % 2 ? h("button", { type: "button", classe: "dado", title: `Rolar ${t}, só para você`, onclick: () => rolar(rotulo, t, { secreta: true }) }, t) : t));
export function mostrarFicha(c) {
  const f = c.ficha;
  return dialogo(c.nome, () => h("div", { classe: "secoes ficha-criatura" },
    h("p", { classe: "dica" }, `${f.tipo} · ${numerosDe(c)}`),
    h("p", null, h("b", null, "Deslocamento "), c.desl, " · ", h("b", null, "Iniciativa "), sinal(c.iniciativa), " · ", h("b", null, "Dados de vida "), f.dv),
    h("ul", { classe: "atributos-criatura" }, f.atributos.map(([v, s], i) => { const m = Math.floor((v - 10) / 2); return h("li", { title: `${ATRIBUTOS[i][1]} ${v}` }, h("small", null, ATRIBUTOS[i][0]), h("b", null, sinal(m)), h("small", null, s == null || s === m ? v : `salva ${sinal(s)}`)); })),
    h("section", { classe: "junto" }, f.linhas.map(([r, t]) => h("p", null, h("b", null, r + " "), t))),
    f.partes.map(([titulo, itens]) => h("section", null, h("h3", null, titulo), titulo === "Ações lendárias" && h("p", { classe: "dica" }, "Até 3 por rodada, uma de cada vez, no fim do turno de outra criatura."),
      itens.map(([n, t]) => h("p", null, h("b", null, n + ". "), comDados(t, `${c.nome}: ${n}`))))),
    h("small", { classe: "credito" }, "SRD 5.2.1, Wizards of the Coast LLC, CC BY 4.0.")), { classe: "medio" });
}
/** A ficha original de uma criatura que veio do bestiário. */
export async function fichaDaPronta(nome) {
  const c = (await bestiario())?.porNome.get(nome);
  if (c) mostrarFicha(c);
}

/* ---------- A lista ---------- */

/** `escolher(id)` recebe cada toque. Com `quantos(id)` a lista fica aberta e mostra a conta;
    sem ela, fecha no primeiro. `gente` são outros que podem entrar: [{ chave, nome, mini, cor, escolher }]. */
export async function abrirBestiario(titulo, { escolher, quantos, gente = [], doZero, campanha = true }) {
  const b = await bestiario(), criaturas = b?.criaturas || [], grupos = [...new Set(criaturas.map((c) => c.grupo))];
  let busca = "", grupo = "", faixa = "";
  return dialogo(titulo, (fechar) => {
    const caixa = h("div", { classe: "secoes" });
    const toque = (f) => () => { f(); if (quantos) repintar(); else fechar(); };
    const linha = (chave, c, f, n, ficha) => h("li", { chave }, h("button", { type: "button", classe: n ? "marcada" : "", onclick: toque(f) }, rosto(rostoDe(c), c.nome, c.cor), h("span", null, h("b", null, c.nome), h("small", null, c.nota ?? numerosDe(c))), n > 0 && h("strong", null, `${n}×`)),
      ficha && botaoIcone("olho", `Ver a ficha: ${c.nome}`, ficha));
    const repintar = () => {
      const q = normal(busca), acha = (c) => !q || temTudo(c.busca ?? normal(c.nome), q), [de, ate] = faixa.split("-").map(Number), xp = (c) => XP_POR_ND[c.nd] || 0;
      const livre = !grupo && !faixa, daMesa = campanha && livre ? todos("criatura").filter(acha) : [], outros = livre ? gente.filter(acha) : [];
      const prontas = criaturas.filter((c) => acha(c) && (!grupo || c.grupo === grupo) && (!faixa || (xp(c) >= de && xp(c) <= ate)));
      const conta = (c) => { const ja = quantos && todos("criatura").find((x) => x.pronta === c.nome); return ja ? quantos(ja.id) : 0; };
      pintar(caixa,
        h("div", { classe: "linha busca-bestiario", chave: "busca" }, h("input", { type: "search", classe: "cresce", placeholder: "Procurar: goblin, lobo, owlbear…", "aria-label": "Procurar criatura", valor: busca, oninput: (e) => { busca = e.target.value; repintar(); } }),
          escolha(grupo, [["", "Todos os tipos"], ...grupos], (v) => { grupo = v; repintar(); }, { "aria-label": "Tipo" }), escolha(faixa, FAIXAS, (v) => { faixa = v; repintar(); }, { "aria-label": "Nível de desafio" }),
          doZero && botao("Criar do zero", () => { fechar(); doZero(); }), quantos && botao("Pronto", () => fechar(), { classe: "principal" })),
        h("div", { classe: "bestiario", chave: "lista" },
          outros.length > 0 && [h("h3", null, "Personagens"), h("ul", null, outros.map((g) => linha(g.chave, g, g.escolher)))],
          daMesa.length > 0 && [h("h3", null, "Da sua campanha"), h("ul", null, daMesa.map((c) => linha("k" + c.id, c, () => escolher(c.id), quantos?.(c.id), c.pronta && b?.porNome.has(c.pronta) && (() => mostrarFicha(b.porNome.get(c.pronta))))))],
          [...Map.groupBy(prontas, (c) => c.grupo)].map(([g, v]) => [h("h3", null, g), h("ul", null, v.map((c) => linha("p" + c.id, c, () => escolher(trazer(c)), conta(c), () => mostrarFicha(c))))]),
          !outros.length && !daMesa.length && !prontas.length && h("p", { classe: "dica" }, "Nada com esse nome."),
          h("small", { classe: "credito" }, CREDITO)));
    };
    repintar();
    return caixa;
  }, { classe: "medio" });
}
