/* A página do gerador de mapas. Funciona sem conta. */

import { $, avisar, botao, chave, h, obra } from "../../mesa/js/base.js";
import { editorDeMapa } from "./editor.js";

const quero = { numeros: false, grade: false };
function baixar(e) {
  e.tela(quero).toBlob((b) => {
    if (!b) return avisar("Não consegui montar a imagem. Tente um mapa menor.");
    const a = h("a", { href: URL.createObjectURL(b), download: `mapa-${e.mapa.codigo}.png` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  }, "image/png");
}
const editor = editorDeMapa({
  codigo: decodeURIComponent(location.hash.slice(1)),
  aoMudar: (c) => history.replaceState(null, "", "#" + c),
  rodape: (e) => h("div", { classe: "linha g-baixar" }, chave("Com a grade", quero.grade, (v) => (quero.grade = v)), chave("Com os números", quero.numeros, (v) => (quero.numeros = v)), botao("Baixar imagem", () => baixar(e), { classe: "principal" })),
});
$("#raiz").replaceChildren(h("main", { classe: "g-pagina" },
  h("header", { classe: "linha" }, h("div", { classe: "cresce" }, h("h1", null, "Gerador de mapas"), h("p", { classe: "dica" }, "Masmorras, cavernas, florestas, estradas, acampamentos, tavernas, casas e cidades prontos para jogar. Sorteie, ajuste e baixe.")), h("a", { classe: "botao", href: "/mesa/" }, "Minhas mesas"), h("a", { classe: "botao", href: "/" }, "Voltar para o site")),
  editor.el,
  h("p", { classe: "dica" }, "Vai jogar numa mesa daqui? Na cena, clique em Imagem ou mapa e depois em Gerar um mapa: ele já chega com a grade, os lugares e a névoa."), obra()));
