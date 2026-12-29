/* Os primeiros passos, no alto de Cenas, até a mesa estar pronta para jogar. */

import { doc, gravar, mesa, todos } from "./conexao.js";
import { botao, botaoIcone, h } from "./base.js";
import { convidar } from "./ajustes.js";
import { carregarExemplo, temExemplo } from "./exemplo.js";
import { mapas, novoMapa } from "./mestre-mapa.js";
import { mostrarMapa } from "./palco.js";

export function guia(refazer, irPara) {
  if (doc("config", 0)?.guia_fechado) return null;
  const mapa = mapas()[0], passos = [
    [mesa.jogadores.length > 0, "Convide os jogadores", "Eles abrem o link e entram.", "Convidar", convidar],
    [todos("personagem").length > 0, "Tenha os personagens", "Cada jogador cria o seu, ou você cria.", "Criar personagem", () => irPara("gente", "personagens")],
    [!!mapa, "Ponha um mapa", "Qualquer imagem serve.", "Enviar mapa", async () => { if (await novoMapa()) irPara("mapa"); }],
    [(doc("palco", 0)?.modo || "nada") !== "nada", "Mostre aos jogadores", "O que você mostra aparece na tela deles.", mapa ? `Mostrar ${mapa.nome}` : null, () => { mostrarMapa(mapa.id); irPara("mapa"); }],
  ];
  const feitos = passos.filter((p) => p[0]).length, atual = passos.findIndex((p) => !p[0]);
  if (feitos === passos.length) return null;
  return h("section", { classe: "guia", chave: "guia" }, h("header", { classe: "linha" }, h("h2", { classe: "cresce" }, "Primeiros passos"), h("small", null, `${feitos} de ${passos.length}`), botaoIcone("fechar", "Esconder os primeiros passos", () => { gravar("config", 0, { guia_fechado: true }); refazer(); })),
    h("ol", null, passos.map(([feito, nome, dica, acao, f], i) => h("li", { chave: "g" + i, classe: feito ? "feito" : i === atual ? "agora" : "" }, h("span", { classe: "passo", "aria-hidden": "true" }, feito ? "✓" : i + 1), h("div", null, h("b", null, nome), h("small", null, feito ? "Feito" : dica)), !feito && acao && botao(acao, () => f(), { classe: i === atual ? "principal" : "" })))),
    !temExemplo() && h("div", { classe: "linha guia-exemplo" }, h("span", { classe: "cresce" }, "Quer ver como fica antes de montar a sua?"), botao("Carregar uma aventura de exemplo", carregarExemplo)));
}
