/* A tela do mestre: abas à esquerda, trabalho no centro, conversa e voz à direita.
   No alto fica sempre à vista o que os jogadores estão vendo e ouvindo. */

import { doc, enviar, mesa, ouvir } from "./conexao.js";
import { botaoIcone, corDe, h, icone, pintar, seguirVez } from "./base.js";
import { montarConversa, naoLidas } from "./conversa.js";
import { esconder, palco } from "./palco.js";
import { regular, som } from "./som.js";
import { abaCenas, cenaSeguinte, proximaCena } from "./mestre-cenas.js";
import { abaMapa, avisarAvistados, verMapa, verPainel } from "./mestre-mapa.js";
import { faixaDoMestre } from "./mestre-combate.js";
import { abaGente, verParte as verGente } from "./mestre-gente.js";
import { abaItens } from "./mestre-itens.js";
import { abaLivros, verParte as verLivros } from "./mestre-livros.js";
import { pararMusica } from "./mestre-som.js";
import { abaHistoria, verParte as verHistoria } from "./mestre-historia.js";
import { darXp } from "./mestre-nivel.js";
import { abaAjustes, convidar } from "./ajustes.js";

const ABAS = {
  cenas: ["Aventura", "cena", abaCenas], mapa: ["Mapa", "mapa", abaMapa], gente: ["Gente", "gente", abaGente], itens: ["Itens", "bolsa", abaItens],
  livros: ["Biblioteca", "livro", abaLivros], historia: ["Diário", "diario", abaHistoria], ajustes: ["Ajustes", "engrenagem", abaAjustes],
};
/** Lugares que ficam dentro de outra aba. */
const DENTRO = {
  combate: ["mapa", () => verPainel("luta")], sons: ["livros", () => verLivros("sons")], diario: ["historia", () => verHistoria("diario")],
  geradores: ["historia", () => verHistoria("geradores")], nivel: ["gente", () => verGente("nivel")],
};

export function telaMestre(raiz, sairDaMesa) {
  let aba = sessionStorage.getItem("mdm-aba-" + mesa.id) || "cenas", celular = "aba";
  if (!ABAS[aba]) aba = DENTRO[aba]?.[0] || "cenas";
  const topo = h("header", { classe: "topo" }), turnos = h("div", { classe: "turnos-caixa" }), trilho = h("nav", { classe: "trilho-mestre", "aria-label": "Abas do mestre" });
  const centro = h("main", { classe: "centro", tabindex: -1 }), conversa = h("aside", { classe: "conversa-lado", "aria-label": "Conversa e voz" });
  const tela = h("div", { classe: "tela mestre" }, topo, turnos, trilho, centro, conversa);
  raiz.replaceChildren(tela);

  const irPara = (nova, alvo) => {
    if (nova === "mapa" && alvo != null) { verMapa(alvo); verPainel("mapa"); }
    if (nova === "gente" && alvo) verGente(alvo);
    if (DENTRO[nova]) { DENTRO[nova][1](); nova = DENTRO[nova][0]; }
    [aba, celular] = [nova, "aba"];
    sessionStorage.setItem("mdm-aba-" + mesa.id, aba);
    pintarTrilho(); pintarAba();
    centro.scrollTop = 0;
  };
  const pintarAba = () => pintar(centro, h("div", { classe: "aba aba-" + aba, chave: "aba-" + aba }, ABAS[aba][2](pintarAba, irPara)));
  const pintarTurnos = () => { pintar(turnos, faixaDoMestre(() => irPara("combate"))); seguirVez(turnos); };
  const pintarTrilho = () => {
    [tela.dataset.celular, tela.dataset.aba] = [celular, aba];
    if (celular === "conversa") naoLidas.n = 0;
    pintar(trilho, Object.entries(ABAS).map(([k, [t, i]]) => h("button", { type: "button", "aria-current": aba === k && celular === "aba" ? "page" : null, onclick: () => irPara(k) }, icone(i), h("span", null, t))),
      h("button", { type: "button", classe: "so-celular", "aria-current": celular === "conversa" ? "page" : null, onclick: () => { celular = "conversa"; pintarTrilho(); } }, icone("conversa"), h("span", null, "Conversa"), naoLidas.n > 0 && h("b", { classe: "contagem" }, naoLidas.n)));
  };
  const doTopo = (ic, nome, f, classe = "") => h("button", { type: "button", classe: "botao com-icone " + classe, title: nome, "aria-label": nome, onclick: () => f() }, icone(ic, 18), h("span", null, nome));
  const pintarTopo = () => {
    const p = palco(), ultima = mesa.ultima, m = doc("som", 0)?.musica, vem = cenaSeguinte();
    const vendo = p.escondido ? "Tela escondida" : p.modo === "mapa" ? doc("imagem", p.mapa)?.nome : p.modo === "imagem" ? doc("imagem", p.imagem)?.nome : p.modo === "texto" ? p.titulo || "Um texto" : p.modo === "loja" ? doc("loja", p.loja)?.nome : "Nada ainda";
    pintar(topo, botaoIcone("casa", "Minhas mesas", sairDaMesa), h("h1", null, mesa.nome),
      h("div", { classe: "no-palco" + (p.escondido ? " escondido" : "") }, h("small", null, "Os jogadores veem"), h("b", null, vendo || "Nada ainda")),
      doTopo(p.escondido ? "olho" : "semOlho", p.escondido ? "Mostrar a tela" : "Esconder a tela", () => esconder(!p.escondido), p.escondido ? "principal" : ""),
      vem && h("button", { type: "button", classe: "botao com-icone proxima", title: `Próxima cena: ${vem.nome}. Troca o mapa, a música e o texto`, "aria-label": `Próxima cena: ${vem.nome}`, onclick: () => proximaCena(irPara) }, icone("play", 18), h("span", null, h("small", null, "Próxima cena"), h("b", null, vem.nome))),
      ultima && doTopo("voltar", `Desfazer: ${ultima}`, () => enviar({ tipo: "desfazer" }), "so-icone"),
      doTopo("estrela", "Dar XP", () => darXp()), doTopo("convite", "Convidar", convidar, mesa.jogadores.length ? "" : "principal"),
      m && h("div", { classe: "no-palco so-som" }, h("small", null, "Tocando"), h("b", null, m.nome)), m && botaoIcone("parar", "Parar a música", pararMusica),
      h("div", { classe: "topo-gente" }, mesa.jogadores.map((n) => h("span", { classe: "rosto mini" + (mesa.online.has(n) ? " aqui" : ""), title: n + (mesa.online.has(n) ? "" : " (fora)"), estilo: { "--cor": corDe(n) } }, [...n][0]))),
      h("label", { classe: "volume", title: "Volume só para você" }, icone("som", 18), h("input", { type: "range", min: 0, max: 1, step: 0.02, valor: som.volume, "aria-label": "Seu volume", oninput: (e) => regular(+e.target.value) })));
  };
  tela.addEventListener("naolida", pintarTrilho);
  let haviaLuta = !!doc("combate", 0);

  const fins = [
    ouvir("docs", (t) => {
      const lutando = !!doc("combate", 0);
      if (lutando && !haviaLuta) verPainel("luta");
      haviaLuta = lutando;
      if (t.has("combate") || t.has("personagem") || t.has("imagem")) pintarTurnos();
      if (t.has("peca")) avisarAvistados();
      if (["palco", "som", "imagem", "cena"].some((x) => t.has(x))) pintarTopo();
      pintarAba();
    }),
    ouvir("presenca", () => { pintarTopo(); if (["cenas", "gente", "ajustes"].includes(aba)) pintarAba(); }),
    ouvir("dar_xp", darXp),
    ouvir("ultima", () => { pintarTopo(); if (aba === "mapa") pintarAba(); }),
    montarConversa(conversa),
  ];
  pintarTopo(); pintarTurnos(); pintarTrilho(); pintarAba();
  return () => fins.forEach((f) => f());
}
