/* A teia de relações: gente em círculo e uma linha para cada laço. Clicar em alguém destaca os laços dele. */

import { corDe, h, pintar } from "./base.js";
import { rosto } from "./arquivos.js";

let foco = null;
export function teia(pessoas, lacos, aoClicarLaco) {
  const caixa = h("div", { classe: "teia" });
  const usadas = pessoas.filter((p) => lacos.some((l) => l.de === p.chave || l.para === p.chave));
  const desenhar = () => {
    if (!usadas.some((p) => p.chave === foco)) foco = null;
    const lugar = new Map(usadas.map((p, i) => { const a = (i / usadas.length) * 2 * Math.PI - Math.PI / 2; return [p.chave, [50 + 40 * Math.cos(a), 50 + 40 * Math.sin(a)]]; }));
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    for (const l of lacos) {
      const [a, b] = [lugar.get(l.de), lugar.get(l.para)];
      if (!a || !b) continue;
      const p = document.createElementNS("http://www.w3.org/2000/svg", "path"), meio = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      p.setAttribute("d", `M${a} Q${50 + (meio[0] - 50) * 0.5} ${50 + (meio[1] - 50) * 0.5} ${b}`);
      p.setAttribute("class", [foco && ![l.de, l.para].includes(foco) && "apagado", l.escondido && "escondido"].filter(Boolean).join(" "));
      p.style.stroke = corDe(l.de);
      svg.append(p);
    }
    const nome = (c) => pessoas.find((p) => p.chave === c)?.nome || "?";
    const texto = (l) => [h("b", null, `${nome(l.de)} → ${nome(l.para)}`), " ", l.texto || "(sem texto)"];
    pintar(caixa, h("div", { classe: "teia-roda" }, svg, usadas.map((p) => {
      const [x, y] = lugar.get(p.chave);
      return h("button", { type: "button", classe: foco === p.chave ? "foco" : "", "aria-pressed": String(foco === p.chave), estilo: { left: x + "%", top: y + "%" }, onclick: () => { foco = foco === p.chave ? null : p.chave; desenhar(); } }, rosto(p.mini, p.nome, p.cor), h("span", null, p.nome));
    })), h("ul", { classe: "teia-lacos" }, lacos.filter((l) => !foco || [l.de, l.para].includes(foco)).map((l) =>
      h("li", { classe: l.escondido ? "escondido" : "" }, aoClicarLaco ? h("button", { type: "button", onclick: () => aoClicarLaco(l) }, texto(l)) : texto(l)))));
  };
  desenhar();
  return caixa;
}
