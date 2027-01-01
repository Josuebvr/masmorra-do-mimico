/* Tochas, velas e lanternas da bolsa. Quem acende, desconta e decide o que se vê é o servidor (src/mesa/luz.rs). */

import { botao, dialogo, h } from "./base.js";
import { enviar } from "./conexao.js";
import { dentroDoPacote } from "./comida.js";

/* [como o servidor chama, nome, quanto alcança] */
const FONTES = [["tocha", "Tocha", "12 m, por 1 hora"], ["lanterna", "Lanterna", "18 m, por 6 horas"], ["lâmpada", "Lâmpada", "13,5 m, por 6 horas"], ["vela", "Vela", "3 m, por 1 hora"]];
const quantas = (itens, nome) => {
  let n = 0;
  for (const t of itens) { const m = t.toLowerCase().match(/^(?:(\d+) )?(tocha|lanterna|lâmpada|vela)(?:s| |$)/); if (m?.[2] === nome) n += +(m[1] || 1); }
  return n || (itens.some((t) => dentroDoPacote(t)?.some((x) => quantas([x], nome))) ? 1 : 0);
};
/** O que a pessoa pode acender, com o que já está aceso. */
export function fontesDe(p) {
  const itens = p.ficha?.equipamento || [], cond = p.condicoes || [];
  return FONTES.map(([id, nome, alcance]) => ({ id, nome, alcance, n: quantas(itens, id), acesa: cond.includes(`${nome} acesa`) })).filter((f) => f.n > 0 || f.acesa);
}
const acender = (p, f) => enviar(f.acesa ? { tipo: "personagem", id: p.id, acao: "condicao", nome: `${f.nome} acesa` } : { tipo: "personagem", id: p.id, acao: "acender", fonte: f.id });

/** Acender ou apagar, com a mesma janela para quem joga e para quem mestra. */
export function escolherLuz(p) {
  const fontes = fontesDe(p), visao = /visão no escuro/i.test(p.ficha?.sentidos || ""), truque = (p.ficha?.magia?.lista || []).some((l) => l[1] === "Luz");
  return dialogo("Luz", (fechar) => [
    fontes.length ? h("div", { classe: "escolhas" }, fontes.map((f) => h("button", { type: "button", onclick: () => { acender(p, f); fechar(); } }, h("b", null, f.acesa ? `Apagar a ${f.nome.toLowerCase()}` : `Acender ${f.nome.toLowerCase()}`), h("small", null, `Ilumina ${f.alcance}.`))))
      : h("p", null, `${p.nome} não tem tocha, vela nem lanterna na bolsa.`),
    truque && h("p", { classe: "dica" }, "O truque Luz, na aba Magias, ilumina 12 m sem gastar nada."),
    visao && h("p", { classe: "dica" }, `${p.nome} já enxerga no escuro: ${p.ficha.sentidos.toLowerCase()}.`),
    h("div", { classe: "dialogo-botoes" }, botao("Fechar", () => fechar())),
  ]);
}
