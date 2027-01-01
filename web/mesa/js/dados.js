/* Torre de dados: um passatempo para enquanto é a vez dos outros. O dado balança, a pessoa solta, e a torre
   cresce até cair. Tudo acontece neste aparelho. Só vai para a conversa se a pessoa mandar contar. */

import { enviar, mesa } from "./conexao.js";
import { avisar, botao, h, icone, pintar } from "./base.js";
import { criarJanela, guardar, ler } from "./janela.js";
import { corpo } from "./fisica.js";
import { CHANCES, DADOS, MESA, Torre } from "./torre.js";

const L = 720, A = 800, E = 50; // pixels da folha, e quantos deles valem uma unidade da torre
const LARG = L / E, ALT = A / E, DESCANSO = 45; // segundos sem ninguém mexer até o jogo dormir
/** Cada conjunto de sete tem a sua cor: [dado, face da frente, risco, número]. */
const CORES = [
  ["#5b35b5", "#7c55dd", "#2c1763", "#f3d58a"], ["#a3262f", "#cc434c", "#4f0d13", "#ffe9c9"], ["#1f7a52", "#35a374", "#0b3b26", "#f3f7d8"],
  ["#245a9e", "#3f7fce", "#0e2b50", "#ffffff"], ["#d9cdb4", "#f1e8d3", "#8a7a58", "#3a2413"], ["#2b2733", "#453f52", "#0c0a10", "#f3d58a"], ["#b5651d", "#dc8a3c", "#5a2e08", "#fff3dc"],
];
const CRITICO = ["#c8932e", "#f0c75e", "#6b4708", "#3a1d00"];

/** A face da frente de cada dado, menor que o contorno. Os riscos ligam cada canto ao canto mais perto dela. */
const roda = (n, r, g) => Array.from({ length: n }, (_, i) => [r * Math.cos(g + i * 2 * Math.PI / n), r * Math.sin(g + i * 2 * Math.PI / n)]);
const FORMAS = Object.fromEntries(Object.entries(DADOS).map(([tipo, d]) => {
  const pts = corpo(d.cantos, 0, 0).pts;
  const face = tipo === "d20" ? roda(3, 0.72, -Math.PI / 2) : tipo === "d12" ? roda(5, 0.68, -Math.PI / 2) : tipo.startsWith("d1") || tipo === "d%" ? [[0, -0.62], [0.72, 0.12], [0, 0.5], [-0.72, 0.12]] : pts.map(([x, y]) => [x * 0.68, y * 0.68]);
  const riscos = pts.flatMap((p) => { const d = face.map((f) => Math.hypot(f[0] - p[0], f[1] - p[1])), m = Math.min(...d); return face.filter((_, i) => d[i] < m + 0.02).map((f) => [p, f]); });
  return [tipo, { pts, face, riscos }];
}));

let torre = null, recorde = 0, contou = false, novoRecorde = false;
const chaveDe = () => `mdm-dados-${mesa.eu}`;

function montar(j) {
  const folha = h("canvas", { width: L, height: A, tabindex: 0, role: "button", "aria-label": "Soltar o dado" }), c = folha.getContext("2d");
  const placar = h("div", { classe: "dados-placar" }), fim = h("div"), pe = h("div", { classe: "janela-pe" }), mesa_ = h("div", { classe: "dados-mesa" }, folha, fim);
  let quadro = 0, antes = 0, parado = 0, visto = "", textos = [], acabou = 0;
  recorde = ler(chaveDe()) || 0;

  /* ---------- desenho ---------- */
  const caminho = (p) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
  function dado(d, x, y, a = 0, k = 1) {
    const { pts, face, riscos } = FORMAS[d.tipo], [fundo, frente, risco, numero] = d.critico ? CRITICO : CORES[d.jogo % CORES.length];
    c.save(); c.translate(x, y); c.rotate(a); c.scale(k, k);
    c.lineJoin = "round"; c.lineWidth = 0.09; c.strokeStyle = risco;
    caminho(pts); c.fillStyle = fundo; c.fill(); c.stroke();
    c.lineWidth = 0.05; c.beginPath(); for (const [p, q] of riscos) { c.moveTo(...p); c.lineTo(...q); } c.stroke();
    caminho(face); c.fillStyle = frente; c.fill(); c.stroke();
    c.fillStyle = numero; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `700 ${d.tipo === "d20" ? 0.52 : 0.64}px Cinzel, Georgia, serif`;
    c.fillText(d.numero, 0, d.tipo === "d20" ? 0.1 : 0.03);
    c.restore();
  }
  function desenhar() {
    const t = torre, cima = Math.min(-ALT + 2.4, t.topo - 6.4);
    c.setTransform(1, 0, 0, 1, 0, 0);
    const g = c.createLinearGradient(0, 0, 0, A); g.addColorStop(0, "#130b22"); g.addColorStop(1, "#24163b"); c.fillStyle = g; c.fillRect(0, 0, L, A);
    c.setTransform(E, 0, 0, E, L / 2, -cima * E);
    // A parede de pedra passa devagar atrás da torre: é o que mostra que ela está subindo.
    c.strokeStyle = "#ffffff0d"; c.lineWidth = 0.05; c.beginPath();
    const lento = cima * 0.5;
    for (let n = Math.floor((cima - lento) / 1.8) - 1; n * 1.8 + lento < cima + ALT; n++) {
      const y = n * 1.8 + lento; c.moveTo(-LARG, y); c.lineTo(LARG, y);
      for (let x = -9 + (n & 1) * 1.6; x < 9; x += 3.2) { c.moveTo(x, y); c.lineTo(x, y + 1.8); }
    }
    c.stroke();
    c.fillStyle = "#6b4423"; c.fillRect(-MESA, 0, MESA * 2, 0.6); c.fillStyle = "#d4a857"; c.fillRect(-MESA, 0, MESA * 2, 0.1);
    c.fillStyle = "#3f2714"; c.fillRect(-0.5, 0.6, 1, 3);
    for (const d of t.dados) if (d.y > cima - 3 && d.y < cima + ALT + 3) dado(d, d.x, d.y, d.a, d.bola ? 2 : 1);
    if (t.mao) {
      const { x, y } = t.braco;
      c.strokeStyle = "#ffffff1f"; c.lineWidth = 0.05; c.setLineDash([0.2, 0.25]); c.beginPath(); c.moveTo(x, y + 1); c.lineTo(x, 0); c.stroke(); c.setLineDash([]);
      c.strokeStyle = "#d4a857"; c.lineWidth = 0.08; c.beginPath(); c.moveTo(x * 0.6, cima - 1); c.lineTo(x, y - 0.8); c.stroke();
      dado(t.mao, x, y);
    }
    c.setTransform(E, 0, 0, E, 0, 0);
    if (!t.fim) { c.fillStyle = "#a99cc4"; c.textAlign = "right"; c.textBaseline = "alphabetic"; c.font = "600 .5px Inter, sans-serif"; c.fillText("Próximo", LARG - 0.35, 0.75); dado(t.proximo, LARG - 1.15, 1.75, 0, 0.7); }
    c.textAlign = "center"; c.textBaseline = "middle"; c.font = "700 .8px Cinzel, Georgia, serif";
    textos = textos.filter((x) => t.tempo - x.t < 1.8);
    textos.forEach((x, i) => { c.globalAlpha = 1 - (t.tempo - x.t) / 1.8; c.fillStyle = x.cor; c.fillText(x.texto, LARG / 2, 4.6 + i - (t.tempo - x.t) * 0.6); }); c.globalAlpha = 1;
    if (parado >= DESCANSO || (!t.dados.length && !t.fim)) { c.fillStyle = "#ebe5f7"; c.font = "600 .58px Inter, sans-serif"; c.fillText(parado >= DESCANSO ? "Toque para continuar" : "Toque para soltar o dado", LARG / 2, 7.6); }
  }

  /* ---------- o jogo ---------- */
  function rodar(agora) {
    quadro = 0;
    if (!j.viva) return;
    const s = Math.min((agora - antes) / 1000, 0.05); antes = agora;
    parado += s; torre.andar(s);
    for (const a of torre.avisos.splice(0)) {
      if (a === "caiu") textos.push({ texto: "Caiu!", cor: "#f87171", t: torre.tempo });
      if (a === "critico") textos.push({ texto: "20 natural! +1 chance", cor: "#f3d58a", t: torre.tempo });
      if (a === "fim") { acabou = torre.tempo; contou = false; novoRecorde = torre.melhor > recorde; if (novoRecorde) guardar(chaveDe(), (recorde = torre.melhor)); }
    }
    desenhar();
    // Só redesenha os botões quando algum número muda.
    const agoraE = [torre.empilhados, torre.melhor, torre.chances, torre.fim && torre.tempo - acabou > 1.8, !!torre.mao, torre.trocou, recorde].join();
    if (agoraE !== visto) { visto = agoraE; pintarTudo(); }
    // Sem ninguém jogando, ou com a torre já no chão, o aparelho descansa.
    if (parado < DESCANSO && !(torre.fim && torre.tempo - acabou > 7)) ligar();
  }
  const ligar = () => { if (!quadro && j.viva) { quadro = requestAnimationFrame((t) => { if (t - antes > 200) antes = t; rodar(t); }); } };
  const mexeu = () => { const dormia = parado >= DESCANSO; parado = 0; ligar(); return dormia; };
  const largar = () => { if (!mexeu()) torre.largar(); };
  const comecar = () => { torre = new Torre(); textos = []; visto = ""; mexeu(); pintarTudo(); folha.focus({ preventScroll: true }); };
  function contar() {
    const n = torre.melhor;
    contou = enviar({ tipo: "conversar", para: null, como: null, texto: `Empilhei ${n} ${n === 1 ? "dado" : "dados"} na torre de dados!${novoRecorde ? " É o meu recorde." : ""}` });
    if (contou) avisar("Contado na conversa."); pintarTudo();
  }
  function pintarTudo() {
    if (!torre) return;
    pintar(placar, h("span", null, "Torre ", h("b", null, torre.fim ? torre.melhor : torre.empilhados)), h("span", null, "Recorde ", h("b", null, Math.max(recorde, torre.melhor))),
      h("span", { classe: "dados-chances", role: "img", "aria-label": `${torre.chances} de ${CHANCES} chances` }, Array.from({ length: CHANCES }, (_, i) => h("span", { classe: i < torre.chances ? "" : "perdida" }, icone("dado", 18)))));
    pintar(fim, torre.fim && torre.tempo - acabou > 1.8 && h("div", { classe: "dados-fim" }, h("h3", null, novoRecorde ? "Novo recorde!" : "A torre caiu!"),
      h("p", null, `Você empilhou ${torre.melhor} ${torre.melhor === 1 ? "dado" : "dados"}.`), botao("Jogar de novo", comecar, { classe: "principal" }), torre.melhor > 0 && botao(contou ? "Contado" : "Contar na conversa", contar, { disabled: contou })));
    pintar(pe, botao("Trocar", () => { mexeu(); torre.trocar(); }, { classe: "pequeno", disabled: !torre.mao || torre.trocou || torre.fim, title: "Troca pelo próximo, uma vez por dado" }),
      h("span", { classe: "cresce" }), botao("Derrubar", () => { mexeu(); torre.derrubar(); }, { classe: "pequeno", disabled: torre.fim || !torre.dados.length, title: "Um d20 gigante atravessa a torre, e a partida acaba" }));
  }
  folha.onpointerdown = (e) => { if (!e.button) { e.preventDefault(); folha.focus({ preventScroll: true }); largar(); } };
  folha.onkeydown = (e) => { if ([" ", "Enter"].includes(e.key) && !e.repeat) { e.preventDefault(); largar(); } };
  return { partes: [placar, mesa_, pe], pintar: pintarTudo, abrir() { torre ??= new Torre(); parado = 0; ligar(); }, mudou: () => { parado = 0; ligar(); } };
}
export const dados = criarJanela({ chave: "dados", nome: "Torre de dados", ic: "dado", classe: "torre-dados", prop: A / L, sobra: 130, esquerda: true, montar });
