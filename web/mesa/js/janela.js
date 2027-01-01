/* Janelas que flutuam sobre a cena do jogador: o caderno e a torre de dados.
   Movem pela barra, mudam de tamanho pelo canto e lembram o lugar neste aparelho. */

import { botao, botaoIcone, h, icone, pintar } from "./base.js";

export const ler = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
export const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

const todas = [], MENOR = 270, LADO = 184;
let casa = null, aoMudar = () => {}, minhaVez = false;

/** Arrastar com o dedo ou o mouse, ou andar com as setas. `mover(dx, dy)` recebe o quanto andou. */
function arrastar(el, mover, fim) {
  let de = null;
  el.onpointerdown = (e) => { if (e.button || e.target.closest("button, select, input") !== (el.matches("button") ? el : null)) return; de = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); };
  el.onpointermove = (e) => { if (!de) return; mover(e.clientX - de[0], e.clientY - de[1]); de = [e.clientX, e.clientY]; };
  el.onpointerup = el.onpointercancel = () => { if (de) { de = null; fim(); } };
  el.onkeydown = (e) => {
    const s = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key];
    if (s && e.target === el) { e.preventDefault(); mover(...s); fim(); }
  };
}

/** `prop` é a altura da folha para cada pixel de largura, e `sobra`, o que a barra e os botões ocupam.
    `montar(janela)` roda na primeira vez e devolve { partes, abrir, pintar, mudou }. */
export function criarJanela({ chave, nome, ic, classe, prop, sobra, esquerda, montar }) {
  const lugar = { ...ler(`mdm-${chave}-janela`), aberto: false, menor: false };
  let el, dentro, titulo, menor;
  const j = {
    get aberta() { return lugar.aberto; },
    /** À vista de verdade: aberta, na tela e sem estar encolhida. */
    get viva() { return lugar.aberto && !lugar.menor && !!el?.isConnected; },
    abrir(sim) {
      lugar.aberto = sim;
      if (sim) {
        const q = casa[1].getBoundingClientRect(), livre = q.width ? q : { left: 0, right: innerWidth, top: 60, width: innerWidth };
        // Abre do tamanho que cabe em cima da cena, sem tapar os botões da vez.
        lugar.l ||= Math.max(300, Math.min(440, livre.width - 24, ((livre.height || 560) - sobra) / prop));
        lugar.x ??= esquerda ? livre.left + 12 : livre.right - lugar.l - 12;
        lugar.y ??= livre.top + 12;
        if (!el) fazer();
        casa[0].append(el);
        frente(); dentro.abrir(); j.pintar(); encaixar();
      } else { lembrar(); el?.remove(); dentro?.mudou?.(); }
      aoMudar();
    },
    encolher() { lugar.menor = !lugar.menor; j.pintar(); encaixar(); dentro.mudou?.(); },
    pintar() {
      if (!el) return;
      pintar(menor, botao(lugar.menor ? "Abrir" : "Encolher", j.encolher, { classe: "pequeno" }));
      pintar(titulo, minhaVez ? "É a sua vez!" : nome);
      el.classList.toggle("na-vez", minhaVez);
      el.classList.toggle("menor", !!lugar.menor);
      dentro.pintar();
    },
  };
  const lembrar = () => guardar(`mdm-${chave}-janela`, lugar);
  const frente = () => todas.forEach((o) => o.ordem(o.j === j));
  function encaixar() {
    const [W, H] = [innerWidth, innerHeight];
    // O lugar escolhido não muda aqui: se o teclado do celular abrir e fechar, a janela volta ao tamanho de antes.
    // Celular deitado: os botões vão para o lado da folha, e ela usa a altura toda.
    const baixa = H < 480 && W > H; el.classList.toggle("baixa", baixa);
    const cabe = baixa ? Math.min(W - 8 - LADO, (H - 64) / prop) : Math.min(W - 8, (H - sobra - 30) / prop);
    const l = Math.round(Math.max(Math.min(MENOR, Math.max(cabe, 210)), Math.min(lugar.l, cabe)));
    el.style.width = `${baixa && !lugar.menor ? l + LADO : l}px`;
    const x = Math.round(Math.max(4, Math.min(lugar.x, W - el.offsetWidth - 4))), y = Math.round(Math.max(4, Math.min(lugar.y, H - el.offsetHeight - 4)));
    [el.style.left, el.style.top] = [`${x}px`, `${y}px`];
    return { l, x, y };
  }
  function fazer() {
    titulo = h("b", null, nome); menor = h("span");
    const topo = h("header", { tabindex: 0, title: "Arraste para mover", "aria-label": `${nome}. As setas movem a janela` }, icone(ic, 18), titulo, menor, botaoIcone("fechar", `Fechar: ${nome}`, () => j.abrir(false)));
    const canto = h("button", { type: "button", classe: "janela-canto", "aria-label": "Mudar o tamanho. Arraste ou use as setas", title: "Arraste para mudar o tamanho" });
    el = h("section", { classe: `janela ${classe}`, "aria-label": nome }, topo);
    dentro = montar(j, el);
    el.append(...dentro.partes, canto);
    let solto = null; // onde o dedo já chegou, mesmo fora da tela
    const andar = (campos) => (dx, dy) => { solto ??= { ...lugar, ...encaixar() }; campos(solto, dx, dy); Object.assign(lugar, solto); encaixar(); };
    const parou = () => { solto = null; Object.assign(lugar, encaixar()); lembrar(); };
    arrastar(topo, andar((s, dx, dy) => { s.x += dx; s.y += dy; }), parou);
    // Vale o lado que andou mais: a folha cresce sempre na mesma proporção.
    arrastar(canto, andar((s, dx, dy) => { s.l += Math.abs(dx) >= Math.abs(dy) ? dx : dy / prop; }), parou);
    el.addEventListener("pointerdown", frente, true);
    addEventListener("resize", () => el.isConnected && encaixar());
  }
  todas.push({ j, ordem: (sim) => el && (el.style.zIndex = sim ? 21 : 20) });
  return j;
}

/** A tela do jogador é montada de novo quando a conexão volta: o que estava aberto continua aberto. */
export function prepararJanelas(tela, perto, mudou) {
  casa = [tela, perto]; aoMudar = mudou;
  for (const { j } of todas) if (j.aberta) j.abrir(true);
}
/** No celular, quem troca de página quer ver a página: as janelas ficam só com a barra. */
export function encolherJanelas() { for (const { j } of todas) if (j.viva) j.encolher(); }
/** Quem está distraído vê na própria janela que chegou a vez. */
export function vezNasJanelas(sim) { if (sim !== minhaVez) { minhaVez = sim; for (const { j } of todas) if (j.aberta) j.pintar(); } }
