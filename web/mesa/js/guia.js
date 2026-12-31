/* Os primeiros passos, no alto de Aventura, até a mesa estar pronta para jogar. */

import { doc, gravar, mesa, todos } from "./conexao.js";
import { botao, botaoIcone, h } from "./base.js";
import { convidar } from "./ajustes.js";
import { carregarExemplo, temExemplo } from "./exemplo.js";

/** `fazer`: o que cada passo abre na cena que está na tela (mestre-cenas.js). */
export function guia(refazer, irPara, fazer) {
  if (doc("config", 0)?.guia_fechado) return null;
  const cenas = todos("cena").length > 0, passos = [
    [cenas, "Escreva a primeira cena", "Onde a história começa? Duas frases já bastam.", "Escrever", fazer.escrever],
    [todos("encontro").length > 0, "Ponha um combate nela", "Escolha os inimigos, ou deixe o site sortear.", "Pôr combate", cenas && fazer.combate],
    [todos("imagem").some((i) => i.tipo === "Mapa"), "Ponha um mapa", "Gere um na hora, ou envie uma imagem.", "Pôr mapa", cenas && fazer.mapa],
    [mesa.jogadores.length > 0, "Convide os jogadores", "Eles abrem o link e entram.", "Convidar", convidar],
    [todos("personagem").length > 0, "Tenha os personagens", "Cada jogador cria o seu, ou você cria.", "Criar personagem", () => irPara("gente", "personagens")],
    [(doc("palco", 0)?.modo || "nada") !== "nada", "Comece a cena", "O mapa, a imagem ou o texto aparece na tela deles.", "Começar", cenas && fazer.comecar],
  ];
  const feitos = passos.filter((p) => p[0]).length, atual = passos.findIndex((p) => !p[0]);
  if (feitos === passos.length) return null;
  const esconder = botaoIcone("fechar", "Esconder os primeiros passos", () => { gravar("config", 0, { guia_fechado: true }); refazer(); });
  // Com uma cena aberta, só o próximo passo: a página de escrever é que manda.
  if (cenas) {
    const [, nome, dica, acao, f] = passos[atual];
    return h("section", { classe: "guia curta linha", chave: "guia-curta" }, h("span", { classe: "passo", "aria-hidden": "true" }, atual + 1), h("div", { classe: "cresce" }, h("b", null, nome), h("small", null, `${dica} ${feitos} de ${passos.length} passos feitos.`)), botao(acao, () => f(), { classe: "principal" }), esconder);
  }
  return h("section", { classe: "guia", chave: "guia" }, h("header", { classe: "linha" }, h("h2", { classe: "cresce" }, "Primeiros passos"), h("small", null, `${feitos} de ${passos.length}`), esconder),
    h("ol", null, passos.map(([feito, nome, dica, acao, f], i) => h("li", { chave: "g" + i, classe: feito ? "feito" : i === atual ? "agora" : "" }, h("span", { classe: "passo", "aria-hidden": "true" }, feito ? "✓" : i + 1), h("div", null, h("b", null, nome), h("small", null, feito ? "Feito" : dica)), !feito && f && botao(acao, () => f(), { classe: i === atual ? "principal" : "" })))),
    !temExemplo() && h("div", { classe: "linha guia-exemplo" }, h("span", { classe: "cresce" }, "Quer ver como fica antes de montar a sua?"), botao("Carregar uma aventura de exemplo", carregarExemplo)));
}
