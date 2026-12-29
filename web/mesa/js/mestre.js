/* A tela do mestre: abas à esquerda, trabalho no centro, conversa e voz à direita.
   No alto fica sempre à vista o que os jogadores estão vendo e ouvindo. */

import { doc, mesa, ouvir } from "./conexao.js";
import { botao, botaoIcone, corDe, h, icone, pintar } from "./base.js";
import { montarConversa, naoLidas } from "./conversa.js";
import { esconder, palco } from "./palco.js";
import { regular, som } from "./som.js";
import { abaCenas } from "./mestre-cenas.js";
import { abaMapa, verMapa } from "./mestre-mapa.js";
import { abaCombate, faixaDoMestre } from "./mestre-combate.js";
import { abaGente } from "./mestre-gente.js";
import { abaLivros } from "./mestre-livros.js";
import { abaSons, pararMusica } from "./mestre-som.js";
import { abaHistoria } from "./mestre-historia.js";
import { abaDiario, abaGeradores } from "./mestre-diario.js";
import { abaNivel, darXp } from "./mestre-nivel.js";
import { abaAjustes } from "./ajustes.js";

const ABAS = {
  cenas: ["Cenas", "cena", abaCenas], mapa: ["Mapa", "mapa", abaMapa], combate: ["Combate", "espadas", abaCombate], gente: ["Gente", "gente", abaGente],
  livros: ["Biblioteca", "livro", abaLivros], sons: ["Sons", "som", abaSons], historia: ["História", "historia", abaHistoria], diario: ["Diário", "diario", abaDiario],
  nivel: ["Nível", "estrela", abaNivel], geradores: ["Geradores", "dado", abaGeradores], ajustes: ["Ajustes", "engrenagem", abaAjustes],
};

export function telaMestre(raiz, sairDaMesa) {
  let aba = sessionStorage.getItem("mdm-aba") || "cenas", celular = "aba";
  if (!ABAS[aba]) aba = "cenas";
  const topo = h("header", { classe: "topo" }), turnos = h("div", { classe: "turnos-caixa" }), trilho = h("nav", { classe: "trilho-mestre", "aria-label": "Abas do mestre" });
  const centro = h("main", { classe: "centro", tabindex: -1 }), conversa = h("aside", { classe: "conversa-lado", "aria-label": "Conversa e voz" });
  const tela = h("div", { classe: "tela mestre" }, topo, turnos, trilho, centro, conversa);
  raiz.replaceChildren(tela);

  const irPara = (nova, alvo) => {
    if (nova === "mapa" && alvo != null) verMapa(alvo);
    [aba, celular] = [nova, "aba"];
    sessionStorage.setItem("mdm-aba", aba);
    pintarTrilho(); pintarAba();
    centro.scrollTop = 0;
  };
  const pintarAba = () => pintar(centro, h("div", { classe: "aba aba-" + aba, chave: "aba-" + aba }, ABAS[aba][2](pintarAba, irPara)));
  const pintarTurnos = () => pintar(turnos, faixaDoMestre(() => irPara("combate")));
  const pintarTrilho = () => {
    tela.dataset.celular = celular;
    if (celular === "conversa") naoLidas.n = 0;
    pintar(trilho, Object.entries(ABAS).map(([k, [t, i]]) => h("button", { type: "button", "aria-current": aba === k && celular === "aba" ? "page" : null, onclick: () => irPara(k) }, icone(i), h("span", null, t))),
      h("button", { type: "button", classe: "so-celular", "aria-current": celular === "conversa" ? "page" : null, onclick: () => { celular = "conversa"; pintarTrilho(); } }, icone("conversa"), h("span", null, "Conversa"), naoLidas.n > 0 && h("b", { classe: "contagem" }, naoLidas.n)));
  };
  const pintarTopo = () => {
    const p = palco(), m = doc("som", 0)?.musica;
    const vendo = p.escondido ? "Tela escondida" : p.modo === "mapa" ? doc("imagem", p.mapa)?.nome : p.modo === "imagem" ? doc("imagem", p.imagem)?.nome : p.modo === "texto" ? p.titulo || "Um texto" : "Nada ainda";
    pintar(topo, botaoIcone("casa", "Minhas mesas", sairDaMesa), h("h1", null, mesa.nome),
      h("div", { classe: "no-palco" + (p.escondido ? " escondido" : "") }, h("small", null, "Os jogadores veem"), h("b", null, vendo || "Nada ainda")),
      botao(p.escondido ? "Mostrar a tela" : "Esconder a tela", () => esconder(!p.escondido), { classe: p.escondido ? "principal" : "", "aria-pressed": String(!!p.escondido) }),
      botao("Dar XP", () => darXp()),
      m && h("div", { classe: "no-palco" }, h("small", null, "Tocando"), h("b", null, m.nome)), m && botaoIcone("parar", "Parar a música", pararMusica),
      h("div", { classe: "topo-gente" }, mesa.jogadores.map((n) => h("span", { classe: "rosto mini" + (mesa.online.has(n) ? " aqui" : ""), title: n + (mesa.online.has(n) ? "" : " (fora)"), estilo: { "--cor": corDe(n) } }, [...n][0]))),
      h("label", { classe: "volume", title: "Volume só para você" }, icone("som", 18), h("input", { type: "range", min: 0, max: 1, step: 0.02, valor: som.volume, "aria-label": "Seu volume", oninput: (e) => regular(+e.target.value) })));
  };
  tela.addEventListener("naolida", pintarTrilho);

  const fins = [
    ouvir("docs", (t) => {
      if (t.has("combate") || t.has("personagem") || t.has("imagem")) pintarTurnos();
      if (["palco", "som", "imagem"].some((x) => t.has(x))) pintarTopo();
      pintarAba();
    }),
    ouvir("presenca", () => { pintarTopo(); if (["gente", "ajustes"].includes(aba)) pintarAba(); }),
    ouvir("dar_xp", darXp),
    montarConversa(conversa),
  ];
  pintarTopo(); pintarTurnos(); pintarTrilho(); pintarAba();
  return () => fins.forEach((f) => f());
}
