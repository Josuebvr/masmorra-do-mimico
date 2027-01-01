/* A tela do jogador: a cena no centro, a ficha de um lado e a conversa do outro.
   No celular, uma coisa de cada vez, com a barra embaixo. */

import { enviar, mesa, ouvir } from "./conexao.js";
import { avisar, botao, botaoIcone, corDe, dialogo, h, icone, markdown, pintar, seguirVez, vazio } from "./base.js";
import { imagem, rosto } from "./arquivos.js";
import { Mapa, emMetros } from "./mapa.js";
import { abrirAba, barraVida, condicoes, ficha, marcasMorte, pvDe } from "./ficha.js";
import { montarConversa, naoLidas } from "./conversa.js";
import { abrirPdf } from "./pdf.js";
import { som, regular } from "./som.js";
import { Particulas } from "./particulas.js";
import { teia } from "./teia.js";
import { comSinal } from "./niveis.js";
import { avisarSubida } from "./subida.js";
import { abrirMagias } from "./magias.js";
import { fimDaVez, faixaDaVez } from "./vez.js";
import { escolherLuz } from "./luz.js";
import { classeDe } from "./equipamento.js";
import { atacarAlvo, golpesDaFicha, naLutaPorId } from "./alvo.js";
import { criarPersonagem } from "./criar.js";
import { vitrine } from "./loja.js";
import { ePorta, tentarAbrir } from "./fechadura.js";
import { caderno } from "./caderno.js";
import { dados } from "./dados.js";
import { encolherJanelas, prepararJanelas, vezNasJanelas } from "./janela.js";
import { criarMimico } from "/assets/mimico.js";

let aba = "ficha", celular = "cena", escolhido = null, mimico = null;

export function telaJogador(raiz, sairDaMesa) {
  const V = mesa.visao;
  const topo = h("header", { classe: "topo" }), turnos = h("div", { classe: "turnos-caixa" }), palco = h("main", { classe: "palco", "aria-label": "Cena" });
  const lado = h("aside", { classe: "lado", "aria-label": "Ficha e livros" }), conversa = h("aside", { classe: "conversa-lado", "aria-label": "Conversa e voz" }), vez = h("div", { classe: "vez-caixa" }), barra = h("nav", { classe: "barra-baixo", "aria-label": "Telas" });
  const corpo = h("div", { classe: "tela jogador" }, topo, turnos, lado, palco, vez, conversa, barra);
  raiz.replaceChildren(corpo);
  const particulas = new Particulas();
  mimico ??= criarMimico();
  mimico._fixo = true; // ele se mexe sozinho; redesenhar a tela não toca nele

  const mapa = new Mapa({
    mover: (p, x, y) => enviar({ tipo: "mover", peca: p.id, x, y }),
    apontar: (x, y) => V.mapa && enviar({ tipo: "apontar", mapa: V.mapa.id, x, y }),
    clicarPeca: tocarPeca,
    clicarBau: abrirBau,
  });
  /** Abre quem está mais perto, entre os meus que estão no mapa. O servidor confere a distância e a vez. */
  let tocado = 0, forcando = null;
  const pertoDe = (b) => { const longe = (p) => Math.hypot(p.x - b.x, (p.y - b.y) * mapa.prop); return (V.mapa?.pecas || []).filter((p) => p.minha && p.personagem != null).sort((x, y) => longe(x) - longe(y))[0]; };
  const diante = (id) => { forcando = null; tentarAbrir(id, () => { const b = V.mapa?.baus?.find((x) => x.id === id), p = b && pertoDe(b); return p && (V.meus || []).find((x) => x.id === p.personagem); }); };
  /** Descobriu agora que está trancado: a mesma tela já mostra como tentar. */
  const conferirTranca = () => { const b = forcando && V.mapa?.baus?.find((x) => x.id === forcando.id); if (b?.trancado && Date.now() < forcando.ate) diante(b.id); };
  function abrirBau(b) {
    if (mesa.ver || Date.now() - tocado < 700) return; // dois toques seguidos valem um
    tocado = Date.now();
    if (b.aberto && !ePorta(b)) return avisar("Já está aberto, e não sobrou nada.");
    const p = pertoDe(b);
    if (!p) return avisar("A sua peça não está neste mapa.");
    if (b.trancado) return diante(b.id);
    forcando = { id: b.id, ate: Date.now() + 5000 };
    enviar({ tipo: "personagem", id: p.personagem, acao: "abrir", bau: b.id });
  }
  /** O que saiu do baú, numa janela: é um momento, e não um aviso de canto. */
  const mostrarAchado = (p) => dialogo(p.achado.lista.length ? `${p.nome} achou ${p.achado.onde}` : "Nada", (fechar) => h("div", { classe: "secoes achado" },
    p.achado.lista.length ? [h("ul", { classe: "simples" }, p.achado.lista.map((t) => h("li", null, t))), h("p", { classe: "dica" }, "Já está na aba Bolsa da ficha.")] : h("p", null, `${p.nome} procurou ${p.achado.onde}, mas não havia nada.`),
    h("div", { classe: "dialogo-botoes" }, botao(p.achado.lista.length ? "Guardar" : "Fechar", () => fechar(), { classe: "principal" }))));
  /** Meus personagens que estão na luta. O da vez vem primeiro. */
  const naLuta = () => (V.combate?.lista || []).filter((x) => x.meu && !x.caido).sort((a, b) => !!b.ativo - !!a.ativo).map((x) => (V.meus || []).find((p) => p.id === x.personagem)).filter(Boolean);
  /** E de pé: quem está a 0 PV não ataca. */
  const lutando = () => naLuta().filter((p) => pvDe(p) > 0);
  /** Na luta, tocar em alguém é escolher com que arma atacar, ou como curar. */
  function tocarPeca(p) {
    const alvo = !mesa.ver && !p.minha && V.combate?.rodada > 0 && p.alvo != null && naLutaPorId(p.alvo), quem = lutando();
    if (alvo && quem.length) atacarAlvo(alvo, quem.map((x) => ({ nome: x.nome, personagem: x.id, golpes: golpesDaFicha(x.ficha, x) })), { aviso: !V.combate.minha_vez && (V.combate.lista.some((x) => x.meu && x.reagiu) ? "Ainda não é a sua vez, e a reação desta rodada já foi." : "Ainda não é a sua vez. Um ataque agora gasta a sua reação desta rodada.") });
  }
  /** No turno de quem olha: o que dá para fazer agora, junto do mapa (vez.js). */
  function pintarVez() {
    const k = V.combate, p = k?.minha_vez && !mesa.ver && naLuta()[0];
    if (!p) fimDaVez();
    pintar(vez, p && faixaDaVez(p, { varios: (V.meus || []).length > 1, repintar: pintarVez, verMagias: () => { abrirAba(p.id, "magias"); escolhido = p.id; aba = "ficha"; celular = "lado"; pintarLado(); pintarBarra(); } }));
  }
  const criar = async () => {
    const p = await criarPersonagem({ nivel: V.config?.nivel || 1 });
    if (p && enviar({ tipo: "criar_personagem", ...p })) avisar(`Ficha pronta: ${p.nome}. Bom jogo!`);
  };
  /** Quanto ainda dá para andar: a linha do arrasto fica vermelha quando passa. */
  const limitar = () => { const k = V.combate; mapa.livre = V.config?.movimento === "livre"; mapa.sobra = k?.minha_vez && k.limite != null ? Math.max(0, k.limite - (k.andou || 0)) : null; mapa.desenhar(); };
  const ferramentas = h("div", { classe: "ferramentas" }), ferramenta = (i, nome, title, onclick, extra = {}) => h("button", { type: "button", title, onclick, ...extra }, icone(i), h("span", null, nome));
  const pintarFerramentas = () => pintar(ferramentas,
    [["mover", "mover", "Mover", "Arraste sua peça. Setas também andam."], ["regua", "regua", "Medir", "Medir distância"], ["apontar", "alvo", "Apontar", "Apontar um lugar para todos"]].map(([f, i, nome, t]) =>
      ferramenta(i, nome, t, () => { mapa.usar(f); pintarFerramentas(); }, { "aria-pressed": String(mapa.ferramenta === f) })),
    V.mapa?.escuro && !mesa.ver && ferramenta("chama", "Luz", "Acender ou apagar a sua luz", () => { const meu = V.mapa.pecas.find((x) => x.minha && x.personagem != null), p = (V.meus || []).find((x) => x.id === (escolhido ?? meu?.personagem)) || (V.meus || [])[0]; if (p) escolherLuz(p); }),
    ferramenta("todos", "Inteiro", "Ver o mapa inteiro", () => mapa.enquadrar()),
    ferramenta("ficha", "Eu", "Ir até minha peça", () => { const p = V.mapa?.pecas.find((x) => x.minha); if (p) mapa.focar(p.x, p.y, 0.4); else avisar("Sua peça não está neste mapa."); }));

  let vezDe = null, noEscuro = false, mapaAberto = null;
  const pintarTopo = () => pintar(topo,
    botaoIcone("casa", "Minhas mesas", sairDaMesa),
    h("h1", null, mesa.nome), mesa.ver && h("span", { classe: "olhando" }, `Vendo como ${mesa.ver}`),
    h("div", { classe: "topo-gente" }, [mesa.dono, ...mesa.jogadores].filter(Boolean).map((n) => h("span", { classe: "rosto mini" + (mesa.online.has(n) ? " aqui" : ""), title: `${n}${n === mesa.dono ? ", mestre" : ""}${mesa.online.has(n) ? "" : " (fora)"}`, estilo: { "--cor": corDe(n) } }, [...n][0]))),
    !mesa.ver && [[caderno, "lapis", "Desenhar", "Caderno de desenho"], [dados, "dado", "Dados", "Jogo de empilhar dados"]].map(([j, ic, curto, nome]) =>
      h("button", { type: "button", classe: "botao com-icone", title: nome, "aria-label": nome, "aria-pressed": String(j.aberta), onclick: () => j.abrir(!j.aberta) }, icone(ic, 18), h("span", null, curto))),
    h("label", { classe: "volume", title: "Volume da música e dos efeitos" }, icone("som", 18), h("input", { type: "range", min: 0, max: 1, step: 0.02, valor: som.volume, "aria-label": "Volume da música", oninput: (e) => regular(+e.target.value) })));

  function pintarPalco() {
    const p = V.palco || { modo: "nada" }, veMapa = p.modo === "mapa" && V.mapa;
    if (!!V.mapa?.escuro !== noEscuro) { noEscuro = !!V.mapa?.escuro; pintarFerramentas(); }
    if (veMapa) mapa.mostrar({ ...V.mapa, desenho: { grade: V.mapa.grade }, pecas: V.mapa.pecas.map((x) => ({ ...x, revelada: true })) });
    // No celular, o mapa inteiro fica pequeno demais: abre já em volta da minha peça.
    if (veMapa && V.mapa.id !== mapaAberto) { const eu = V.mapa.pecas.find((x) => x.minha); if (eu && matchMedia("(max-width: 960px)").matches) mapa.focar(eu.x, eu.y, 0.45); }
    mapaAberto = veMapa ? V.mapa.id : null;
    pintar(palco,
      veMapa ? [mapa.el, ferramentas, V.mapa.arquivo == null && h("p", { classe: "espera" }, "O mestre está preparando o mapa…")]
        : p.modo === "imagem" && p.arquivo != null ? h("div", { classe: "cena-imagem", chave: "i" + p.arquivo }, imagem(p.arquivo, p.titulo || "Cena"))
        : p.modo === "loja" && p.loja ? h("div", { classe: "cena-loja", chave: "l" + p.loja.id }, vitrine(p.loja, V.meus || [], (V.meus || []).find((x) => x.id === escolhido) || (V.meus || [])[0], (id) => { escolhido = id; pintarPalco(); pintarLado(); }, pintarPalco))
        : p.modo === "texto" ? h("div", { classe: "cena-texto pergaminho", chave: "t" }, markdown(p.texto || ""))
        : h("div", { classe: "cena-vazia", chave: "v" }, mimico, h("p", null, mesa.online.has(mesa.dono) ? "O mestre ainda não mostrou nada." : "Esperando o mestre chegar.")),
      particulas.el,
      p.titulo && p.modo !== "nada" && h("div", { classe: "cena-titulo" + (p.modo === "texto" ? "" : " some"), chave: "titulo" + p.titulo + p.vez }, p.titulo));
    particulas.usar(p.modo === "nada" ? "nenhuma" : p.particulas);
    if (veMapa) mapa.desenhar();
  }
  const pintarTurnos = () => { pintar(turnos, faixaDeTurnos(V.combate, V.meus || [], (id) => mostrarNoMapa(id))); seguirVez(turnos); };
  function mostrarNoMapa(id) {
    const p = V.mapa?.pecas.find((x) => x.personagem === id);
    if (p) mapa.focar(p.x, p.y);
  }

  const abas = { ficha: "Ficha", grupo: "Grupo", livros: "Biblioteca", historia: "História" };
  function pintarLado() {
    const meus = V.meus || [], p = meus.find((x) => x.id === escolhido) || meus[0];
    const paginas = {
      ficha: () => p ? [meus.length > 1 && h("div", { classe: "segmentos" }, meus.map((x) => h("button", { type: "button", "aria-pressed": String(x === p), onclick: () => { escolhido = x.id; pintarLado(); } }, x.nome))), ficha(p, pintarLado)]
        : V.config?.criar_personagem && !mesa.ver ? vazio("Você ainda não tem personagem. É passo a passo, e tudo já vem sugerido.", botao("Criar meu personagem", criar, { classe: "principal" }))
        : vazio("Você ainda não tem personagem. O mestre cria a ficha e entrega para você."),
      grupo: () => (V.grupo || []).map((c) => h("article", { classe: "companheiro", chave: "g" + c.id }, rosto(c.mini, c.nome, c.cor),
        h("div", null, h("b", null, c.nome), h("small", null, `${c.dono || "sem jogador"} · nível ${c.nivel}`), barraVida(c.vida / 100), condicoes(c.condicoes), c.morte && marcasMorte(c.morte)))),
      livros: () => [h("ul", { classe: "estante" }, h("li", { chave: "magias" }, h("button", { type: "button", onclick: () => abrirMagias(classeDe(p?.ficha)) }, icone("livro"), h("span", null, "Livro de magias")))), (V.biblioteca || []).length ? h("ul", { classe: "estante" }, V.biblioteca.map((b) => h("li", { chave: b.tipo + b.id }, h("button", { type: "button", onclick: () => abrirItem(b) }, icone(b.tipo === "imagem" ? "cena" : b.mime === "application/pdf" ? "livro" : "ficha"), h("span", null, b.nome))))) : vazio("O que o mestre entregar a você fica guardado aqui.")],
      historia: () => historia(V.historia || {}),
    };
    pintar(lado, h("nav", { classe: "abas-lado", role: "tablist" }, Object.entries(abas).map(([k, t]) => h("button", { type: "button", role: "tab", "aria-selected": String(aba === k), onclick: () => { aba = k; pintarLado(); lado.querySelector(".lado-corpo").scrollTop = 0; } }, t))),
      h("div", { classe: "lado-corpo" }, h("div", { chave: aba }, paginas[aba]())));
  }
  const pintarBarra = () => {
    corpo.dataset.celular = celular;
    if (celular === "conversa") naoLidas.n = 0;
    pintar(barra, [["cena", "mapa", "Cena"], ["lado", "ficha", "Ficha"], ["conversa", "conversa", "Conversa"]].map(([k, i, t]) =>
      h("button", { type: "button", "aria-pressed": String(celular === k), onclick: () => { if (k !== celular) encolherJanelas(); celular = k; pintarBarra(); if (k === "cena") mapa.desenhar(); if (k === "lado") pintarLado(); } }, icone(i), t, k === "conversa" && naoLidas.n > 0 && h("b", { classe: "contagem" }, naoLidas.n))));
  };
  corpo.addEventListener("naolida", pintarBarra);

  const tudo = () => { pintarTopo(); pintarPalco(); pintarTurnos(); pintarVez(); pintarLado(); pintarBarra(); pintarFerramentas(); };
  const digitando = () => !!document.querySelector("dialog[open]") || (/^(TEXTAREA|INPUT)$/.test(document.activeElement?.tagName) && !!document.activeElement.value);
  let jaEraVez = false, naLoja = V.palco?.modo === "loja" ? V.palco.loja?.id : null;
  const ganhos = new Map((V.meus || []).map((p) => [p.id, p.ganho?.quando])), achados = new Map((V.meus || []).map((p) => [p.id, p.achado?.n])), subidas = new Map((V.meus || []).map((p) => [p.id, p.subida?.nivel]));
  const contarGanhos = () => (V.meus || []).forEach((p) => {
    const g = p.ganho;
    if (g && g.quando !== ganhos.get(p.id) && !mesa.ver) avisar(`${p.nome}: ${comSinal(g.n)} XP${g.motivo ? `, ${g.motivo}` : ""}`, 5000);
    ganhos.set(p.id, g?.quando);
    if (subidas.has(p.id) && p.subida && p.subida.nivel !== subidas.get(p.id) && !mesa.ver) avisarSubida(p.id);
    subidas.set(p.id, p.subida?.nivel);
    if (p.achado?.lista && p.achado.n !== achados.get(p.id) && !mesa.ver) mostrarAchado(p);
    else if (p.achado && p.achado.n !== achados.get(p.id) && !mesa.ver) avisar(`${p.nome} recebeu ${p.achado.texto}. Está na aba Bolsa.`, 7000);
    achados.set(p.id, p.achado?.n);
  });
  const fins = [
    ouvir("visao", conferirTranca),
    ouvir("visao", (t) => {
      const loja = V.palco?.modo === "loja" ? V.palco.loja : null;
      if (t.has("palco") || t.has("mapa") || (loja && (t.has("meus") || t.has("itens")))) pintarPalco();
      if (loja && loja.id !== naLoja && !mesa.ver) { avisar(`${loja.nome}: a loja está aberta.`, 5000); if (!digitando()) { celular = "cena"; pintarBarra(); } }
      naLoja = loja?.id;
      if (t.has("combate") || t.has("meus")) { pintarTurnos(); pintarVez(); }
      if (t.has("combate")) limitar();
      if (t.has("meus")) contarGanhos();
      // A ficha aberta acompanha a vez: com dois personagens, aparece a de quem age agora.
      const daVez = V.combate?.minha_vez && V.combate.lista.find((x) => x.ativo && x.meu)?.id;
      if (daVez && daVez !== vezDe && (V.meus || []).some((x) => x.id === daVez)) { escolhido = daVez; pintarLado(); }
      vezDe = daVez || null;
      if (["meus", "grupo", "biblioteca", "historia", "config", "combate", "itens"].some((x) => t.has(x))) pintarLado();
      const vez = !!V.combate?.minha_vez;
      if (vez && !jaEraVez && !mesa.ver) { avisar("É a sua vez!", 5000); navigator.vibrate?.(200); if (!digitando()) { celular = "cena"; pintarBarra(); mapa.desenhar(); } }
      jaEraVez = vez;
      vezNasJanelas(vez);
    }),
    ouvir("presenca", () => { pintarTopo(); pintarPalco(); }),
    ouvir("apontar", (e) => e.mapa === V.mapa?.id && mapa.ping(e.x, e.y, e.nome)),
    ouvir("remendo", (e) => mapa.remendar(e).catch(() => {})),
    ouvir("trazer", (e) => { mapa.focar(e.x, e.y, e.largura); celular = "cena"; pintarBarra(); }),
    ouvir("peca_volta", pintarPalco),
    montarConversa(conversa),
    () => particulas.usar("nenhuma"),
  ];
  tudo(); limitar();
  vezNasJanelas(!!V.combate?.minha_vez);
  if (!mesa.ver) prepararJanelas(corpo, palco, pintarTopo);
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
      !mesa.ver && falta.map((p) => botao(`Rolar iniciativa de ${p.nome}`, () => enviar({ tipo: "personagem", id: p.id, acao: "iniciativa" }), { classe: "principal" })));
  }
  return h("section", { classe: "turnos" + (k.minha_vez ? " minha-vez" : "") },
    h("span", { classe: "rodada" }, h("small", null, "Rodada"), h("b", null, k.rodada)),
    h("ol", null, k.lista.map((p) => h("li", { chave: "t" + p.id + (p.personagem || ""), classe: [p.ativo && "ativo", p.caido && "caido", p.lado === "Inimigo" && "inimigo"].filter(Boolean).join(" "), "aria-current": p.ativo ? "step" : null },
      h("button", { type: "button", onclick: () => p.personagem && focar(p.personagem), title: [p.nome, ...(p.condicoes || [])].join(" · ") }, rosto(p.mini, p.nome, p.cor || (p.lado === "Inimigo" ? "#f87171" : "")),
        h("span", null, p.nome, p.ferido && h("small", null, "Ferido"), p.vida != null && barraVida(p.vida / 100)))))));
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
