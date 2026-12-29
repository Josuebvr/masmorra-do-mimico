/* A tela do jogador: a cena no centro, a ficha de um lado e a conversa do outro.
   No celular, uma coisa de cada vez, com a barra embaixo. */

import { enviar, mesa, ouvir } from "./conexao.js";
import { $, avisar, botao, botaoIcone, corDe, dialogo, h, icone, markdown, pintar, vazio } from "./base.js";
import { imagem, rosto } from "./arquivos.js";
import { Mapa, emMetros } from "./mapa.js";
import { barraVida, condicoes, ficha, marcasMorte } from "./ficha.js";
import { montarConversa, naoLidas } from "./conversa.js";
import { abrirPdf } from "./pdf.js";
import { som, regular } from "./som.js";
import { Particulas } from "./particulas.js";
import { teia } from "./teia.js";
import { comSinal } from "./niveis.js";

let aba = "ficha", celular = "cena", escolhido = null;

export function telaJogador(raiz, sairDaMesa) {
  const V = mesa.visao;
  const topo = h("header", { classe: "topo" }), turnos = h("div", { classe: "turnos-caixa" }), palco = h("main", { classe: "palco", "aria-label": "Cena" });
  const lado = h("aside", { classe: "lado", "aria-label": "Ficha e livros" }), conversa = h("aside", { classe: "conversa-lado", "aria-label": "Conversa e voz" }), barra = h("nav", { classe: "barra-baixo", "aria-label": "Telas" });
  const corpo = h("div", { classe: "tela jogador" }, topo, turnos, lado, palco, conversa, barra);
  raiz.replaceChildren(corpo);
  const particulas = new Particulas();

  const mapa = new Mapa({
    mover: (p, x, y) => enviar({ tipo: "mover", peca: p.id, x, y }),
    apontar: (x, y) => V.mapa && enviar({ tipo: "apontar", mapa: V.mapa.id, x, y }),
  });
  /** Quanto ainda dá para andar: a linha do arrasto fica vermelha quando passa. */
  const limitar = () => { const k = V.combate; mapa.sobra = k?.minha_vez && k.limite != null ? Math.max(0, k.limite - (k.andou || 0)) : null; mapa.desenhar(); };
  const ferramentas = h("div", { classe: "ferramentas" });
  const pintarFerramentas = () => pintar(ferramentas,
    [["mover", "mover", "Mover: arraste sua peça. Setas também andam."], ["regua", "regua", "Medir distância"], ["apontar", "alvo", "Apontar um lugar para todos"]].map(([f, i, t]) =>
      botaoIcone(i, t, () => { mapa.usar(f); pintarFerramentas(); }, { "aria-pressed": String(mapa.ferramenta === f) })),
    botaoIcone("todos", "Ver o mapa inteiro", () => mapa.enquadrar()),
    botaoIcone("ficha", "Ir até minha peça", () => { const p = V.mapa?.pecas.find((x) => x.minha); if (p) mapa.focar(p.x, p.y, 0.4); else avisar("Sua peça não está neste mapa."); }));

  const pintarTopo = () => pintar(topo,
    botaoIcone("casa", "Minhas mesas", sairDaMesa),
    h("h1", null, mesa.nome), mesa.ver && h("span", { classe: "olhando" }, `Vendo como ${mesa.ver}`),
    h("div", { classe: "topo-gente" }, [mesa.dono, ...mesa.jogadores].filter(Boolean).map((n) => h("span", { classe: "rosto mini" + (mesa.online.has(n) ? " aqui" : ""), title: `${n}${n === mesa.dono ? ", mestre" : ""}${mesa.online.has(n) ? "" : " (fora)"}`, estilo: { "--cor": corDe(n) } }, [...n][0]))),
    h("label", { classe: "volume", title: "Volume da música e dos efeitos" }, icone("som", 18), h("input", { type: "range", min: 0, max: 1, step: 0.02, valor: som.volume, "aria-label": "Volume da música", oninput: (e) => regular(+e.target.value) })));

  function pintarPalco() {
    const p = V.palco || { modo: "nada" }, veMapa = p.modo === "mapa" && V.mapa;
    if (veMapa) mapa.mostrar({ ...V.mapa, desenho: { grade: V.mapa.grade }, pecas: V.mapa.pecas.map((x) => ({ ...x, revelada: true })) });
    pintar(palco,
      veMapa ? [mapa.el, ferramentas, V.mapa.arquivo == null && h("p", { classe: "espera" }, "O mestre está preparando o mapa…")]
        : p.modo === "imagem" && p.arquivo != null ? h("div", { classe: "cena-imagem", chave: "i" + p.arquivo }, imagem(p.arquivo, p.titulo || "Cena"))
        : p.modo === "texto" ? h("div", { classe: "cena-texto pergaminho", chave: "t" }, markdown(p.texto || ""))
        : h("div", { classe: "cena-vazia", chave: "v" }, h("img", { src: "/assets/favicon.svg", alt: "", width: 84 }), h("p", null, mesa.online.has(mesa.dono) ? "O mestre ainda não mostrou nada." : "Esperando o mestre chegar.")),
      particulas.el,
      p.titulo && p.modo !== "nada" && h("div", { classe: "cena-titulo", chave: "titulo" + p.titulo + p.vez }, p.titulo));
    particulas.usar(p.modo === "nada" ? "nenhuma" : p.particulas);
    if (veMapa) mapa.desenhar();
  }
  const pintarTurnos = () => pintar(turnos, faixaDeTurnos(V.combate, V.meus || [], (id) => mostrarNoMapa(id)));
  function mostrarNoMapa(id) {
    const p = V.mapa?.pecas.find((x) => x.personagem === id);
    if (p) mapa.focar(p.x, p.y);
  }

  const abas = { ficha: "Ficha", grupo: "Grupo", livros: "Biblioteca", historia: "História" };
  function pintarLado() {
    const meus = V.meus || [], p = meus.find((x) => x.id === escolhido) || meus[0];
    const paginas = {
      ficha: () => p ? [meus.length > 1 && h("div", { classe: "segmentos" }, meus.map((x) => h("button", { type: "button", "aria-pressed": String(x === p), onclick: () => { escolhido = x.id; pintarLado(); } }, x.nome))), ficha(p, pintarLado)]
        : vazio("Você ainda não tem personagem. O mestre cria a ficha e entrega para você."),
      grupo: () => (V.grupo || []).map((c) => h("article", { classe: "companheiro", chave: "g" + c.id }, rosto(c.mini, c.nome, c.cor),
        h("div", null, h("b", null, c.nome), h("small", null, `${c.dono || "sem jogador"} · nível ${c.nivel}`), barraVida(c.vida / 100), condicoes(c.condicoes), c.morte && marcasMorte(c.morte)))),
      livros: () => (V.biblioteca || []).length ? h("ul", { classe: "estante" }, V.biblioteca.map((b) => h("li", { chave: b.tipo + b.id }, h("button", { type: "button", onclick: () => abrirItem(b) }, icone(b.tipo === "imagem" ? "cena" : b.mime === "application/pdf" ? "livro" : "ficha"), h("span", null, b.nome))))) : vazio("O que o mestre entregar a você fica guardado aqui."),
      historia: () => historia(V.historia || {}),
    };
    pintar(lado, h("nav", { classe: "abas-lado", role: "tablist" }, Object.entries(abas).map(([k, t]) => h("button", { type: "button", role: "tab", "aria-selected": String(aba === k), onclick: () => { aba = k; pintarLado(); lado.querySelector(".lado-corpo").scrollTop = 0; } }, t))),
      h("div", { classe: "lado-corpo" }, h("div", { chave: aba }, paginas[aba]())));
  }
  const pintarBarra = () => {
    corpo.dataset.celular = celular;
    if (celular === "conversa") naoLidas.n = 0;
    pintar(barra, [["cena", "mapa", "Cena"], ["lado", "ficha", "Ficha"], ["conversa", "conversa", "Conversa"]].map(([k, i, t]) =>
      h("button", { type: "button", "aria-pressed": String(celular === k), onclick: () => { celular = k; pintarBarra(); if (k === "cena") mapa.desenhar(); } }, icone(i), t, k === "conversa" && naoLidas.n > 0 && h("b", { classe: "contagem" }, naoLidas.n))));
  };
  corpo.addEventListener("naolida", pintarBarra);

  const tudo = () => { pintarTopo(); pintarPalco(); pintarTurnos(); pintarLado(); pintarBarra(); pintarFerramentas(); };
  let jaEraVez = false;
  const ganhos = new Map((V.meus || []).map((p) => [p.id, p.ganho?.quando]));
  const contarGanhos = () => (V.meus || []).forEach((p) => {
    const g = p.ganho;
    if (g && g.quando !== ganhos.get(p.id) && !mesa.ver) avisar(`${p.nome}: ${comSinal(g.n)} XP${g.motivo ? `, ${g.motivo}` : ""}`, 5000);
    ganhos.set(p.id, g?.quando);
  });
  const fins = [
    ouvir("visao", (t) => {
      if (t.has("palco") || t.has("mapa")) pintarPalco();
      if (t.has("combate") || t.has("meus")) pintarTurnos();
      if (t.has("combate")) limitar();
      if (t.has("meus")) contarGanhos();
      if (["meus", "grupo", "biblioteca", "historia"].some((x) => t.has(x))) pintarLado();
      const vez = !!V.combate?.minha_vez;
      if (vez && !jaEraVez && !mesa.ver) { avisar("É a sua vez!", 5000); navigator.vibrate?.(200); }
      jaEraVez = vez;
    }),
    ouvir("presenca", () => { pintarTopo(); pintarPalco(); }),
    ouvir("apontar", (e) => e.mapa === V.mapa?.id && mapa.ping(e.x, e.y, e.nome)),
    ouvir("trazer", (e) => { mapa.focar(e.x, e.y, e.largura); celular = "cena"; pintarBarra(); }),
    ouvir("peca_volta", pintarPalco),
    montarConversa(conversa),
    () => particulas.usar("nenhuma"),
  ];
  tudo(); limitar();
  return () => fins.forEach((f) => f());
}

export function abrirItem(b) {
  if (b.tipo === "arquivo") return b.mime === "application/pdf" ? abrirPdf(b.arquivo, b.nome) : dialogo(b.nome, () => imagem(b.arquivo, b.nome, "inteira"), { classe: "grande" });
  return dialogo(b.nome, () => (b.tipo === "imagem" ? imagem(b.arquivo, b.nome, "inteira") : h("div", { classe: "pergaminho" }, markdown(b.corpo || ""))), { classe: "grande" });
}

/** A ordem dos turnos, igual para todos os jogadores. */
function faixaDeTurnos(k, meus, focar) {
  if (!k) return null;
  if (k.rodada === 0) {
    const falta = meus.filter((p) => (k.falta_iniciativa || []).includes(p.id));
    return h("section", { classe: "turnos chamada" }, h("b", null, falta.length ? "O combate vai começar!" : "Iniciativa rolada. Esperando os outros."),
      !mesa.ver && falta.map((p) => [botao(`Rolar iniciativa de ${p.nome}`, () => enviar({ tipo: "personagem", id: p.id, acao: "iniciativa" }), { classe: "principal" }), botao("Com vantagem", () => enviar({ tipo: "personagem", id: p.id, acao: "iniciativa", modo: "vantagem" }))]));
  }
  return h("section", { classe: "turnos" + (k.minha_vez ? " minha-vez" : "") },
    h("span", { classe: "rodada" }, h("small", null, "Rodada"), h("b", null, k.rodada)),
    h("ol", null, k.lista.map((p) => h("li", { chave: "t" + p.id + (p.personagem || ""), classe: [p.ativo && "ativo", p.caido && "caido", p.lado === "Inimigo" && "inimigo"].filter(Boolean).join(" "), "aria-current": p.ativo ? "step" : null },
      h("button", { type: "button", onclick: () => p.personagem && focar(p.personagem), title: [p.nome, ...(p.condicoes || [])].join(" · ") }, rosto(p.mini, p.nome, p.cor || (p.lado === "Inimigo" ? "#f87171" : "")),
        h("span", null, p.nome, p.ferido && h("small", null, "Ferido"), p.vida != null && barraVida(p.vida / 100)))))),
    k.minha_vez && !mesa.ver && h("div", { classe: "vez-acoes" }, h("span", null, "Andou ", h("b", null, emMetros(k.andou || 0)), k.limite != null && ` de ${emMetros(k.limite)}`),
      k.limite != null && botao(k.corridas ? "Correr mais" : "Correr", () => enviar({ tipo: "correr", vezes: k.corridas + 1 }), { title: "Usa a ação do turno e soma o deslocamento de novo", disabled: k.corridas >= 3 }),
      k.corridas > 0 && botao("Não correr", () => enviar({ tipo: "correr", vezes: k.corridas - 1 })), botao("Passar a vez", () => enviar({ tipo: "passar_vez" }), { classe: "principal" })));
}

export function historia(H) {
  const vazia = !["acontecimentos", "lacos", "relogios"].some((x) => H[x]?.length) && !(H.pessoas || []).some((p) => p.chave.startsWith("npc"));
  if (vazia) return vazio("A história do grupo vai se escrevendo aqui, conforme vocês jogam.");
  return [
    H.relogios?.length > 0 && h("div", { classe: "relogios" }, H.relogios.map((r) => h("figure", { classe: "relogio-figura" }, relogio(r.cheias, r.fatias), h("figcaption", null, r.nome)))),
    H.pessoas?.length > 1 && H.lacos?.length > 0 && [h("h3", null, "Relações"), teia(H.pessoas, H.lacos)],
    H.pessoas?.some((p) => p.chave.startsWith("npc")) && [h("h3", null, "Quem vocês conhecem"), h("ul", { classe: "conhecidos" }, H.pessoas.filter((p) => p.chave.startsWith("npc")).map((p) => h("li", { classe: p.vivo ? "" : "morto" }, rosto(p.mini, p.nome), h("span", null, p.nome, !p.vivo && h("small", null, " morreu")))))],
    H.acontecimentos?.length > 0 && [h("h3", null, "O que aconteceu"), h("ol", { classe: "linha-do-tempo" }, H.acontecimentos.map((a) => h("li", null, h("b", null, a.titulo), a.arquivo != null && imagem(a.arquivo, a.titulo), markdown(a.texto || ""))))],
  ];
}
export function relogio(cheias, fatias) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "-52 -52 104 104");
  s.setAttribute("class", "relogio");
  s.setAttribute("role", "img");
  s.setAttribute("aria-label", `${cheias} de ${fatias}`);
  for (let i = 0; i < fatias; i++) {
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path"), a = (n) => (n / fatias) * 2 * Math.PI - Math.PI / 2;
    const [x1, y1, x2, y2] = [Math.cos(a(i)) * 50, Math.sin(a(i)) * 50, Math.cos(a(i + 1)) * 50, Math.sin(a(i + 1)) * 50];
    p.setAttribute("d", fatias === 1 ? "M-50 0A50 50 0 1 1 50 0A50 50 0 1 1-50 0" : `M0 0L${x1} ${y1}A50 50 0 ${fatias === 1 ? 1 : 0} 1 ${x2} ${y2}Z`);
    if (i < cheias) p.setAttribute("class", "cheia");
    s.append(p);
  }
  return s;
}
