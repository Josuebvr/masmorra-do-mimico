/* Torre de dados: um passatempo para enquanto é a vez dos outros. O dado balança, a pessoa solta, e a torre
   cresce até cair. Tudo acontece neste aparelho. Só vai para a conversa se a pessoa mandar contar. */

import { enviar, mesa } from "./conexao.js";
import { avisar, botao, h, icone, pintar } from "./base.js";
import { criarJanela, guardar, ler } from "./janela.js";
import { pintarDado } from "./formas.js";
import { CHANCES, MESA, Torre } from "./torre.js";

const L = 720, A = 800, E = 50; // pixels da folha, e quantos deles valem uma unidade da torre
const LARG = L / E, ALT = A / E, FOTO = 140, DESCANSO = 45; // segundos sem ninguém mexer até o jogo dormir
let torre = null, recorde = 0, contou = false, novoRecorde = false;
const chaveDe = () => `mdm-dados-${mesa.eu}`;

function montar(j) {
  const folha = h("canvas", { width: L, height: A, tabindex: 0, role: "button", "aria-label": "Soltar o dado" }), c = folha.getContext("2d");
  const placar = h("div", { classe: "dados-placar" }), fim = h("div"), pe = h("div", { classe: "janela-pe" }), mesa_ = h("div", { classe: "dados-mesa" }, folha, fim);
  let quadro = 0, antes = 0, parado = 0, visto = "", textos = [], acabou = 0, certeza = 0, derrubou = false;
  recorde = ler(chaveDe()) || 0;

  /* ---------- desenho ---------- */
  /** Dado parado vira uma foto: assim a torre alta não pesa no celular. */
  function mostrar(d) {
    if (!(d.quieto > 0.3 || !d.im)) { d.foto = null; return pintarDado(c, d, d.x, d.y, d.a, d.bola ? 2 : 1); }
    if (!d.foto) {
      d.foto = h("canvas", { width: FOTO, height: FOTO }); const f = d.foto.getContext("2d");
      f.setTransform(E, 0, 0, E, FOTO / 2, FOTO / 2); pintarDado(f, d, 0, 0, d.a);
    }
    const l = FOTO / E; c.drawImage(d.foto, d.x - l / 2, d.y - l / 2, l, l);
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
    for (const d of t.dados) if (d.y > cima - 3 && d.y < cima + ALT + 3) mostrar(d); else d.foto = null;
    if (t.mao) {
      const { x, y } = t.braco;
      c.strokeStyle = "#ffffff1f"; c.lineWidth = 0.05; c.setLineDash([0.2, 0.25]); c.beginPath(); c.moveTo(x, y + 1); c.lineTo(x, 0); c.stroke(); c.setLineDash([]);
      c.strokeStyle = "#d4a857"; c.lineWidth = 0.08; c.beginPath(); c.moveTo(x * 0.6, cima - 1); c.lineTo(x, y - 0.8); c.stroke();
      pintarDado(c, t.mao, x, y);
    }
    c.setTransform(E, 0, 0, E, 0, 0);
    if (!t.fim) { c.fillStyle = "#a99cc4"; c.textAlign = "right"; c.textBaseline = "alphabetic"; c.font = "600 .5px Inter, sans-serif"; c.fillText("Próximo", LARG - 0.35, 0.75); pintarDado(c, t.proximo, LARG - 1.15, 1.75, 0, 0.7); }
    c.textAlign = "center"; c.textBaseline = "middle"; c.font = "700 .74px Cinzel, Georgia, serif";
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
      if (a === "conjunto") textos.push({ texto: "Conjunto completo! +1 chance", cor: "#86efac", t: torre.tempo });
      if (a === "critico") textos.push({ texto: "20 natural! +1 chance", cor: "#f3d58a", t: torre.tempo });
      if (a === "fim") { acabou = torre.tempo; contou = false; novoRecorde = torre.melhor > recorde; if (novoRecorde) guardar(chaveDe(), (recorde = torre.melhor)); }
    }
    desenhar();
    // Só redesenha os botões quando algum número muda.
    const agoraE = [torre.empilhados, torre.melhor, torre.chances, torre.fim && torre.tempo - acabou > 1.8, !!torre.mao, torre.trocou, recorde, torre.tempo < certeza].join();
    if (agoraE !== visto) { visto = agoraE; pintarTudo(); }
    // Sem ninguém jogando, ou com a torre já no chão, o aparelho descansa.
    if (parado < DESCANSO && !(torre.fim && torre.tempo - acabou > 7)) ligar();
  }
  const ligar = () => { if (!quadro && j.viva) { quadro = requestAnimationFrame((t) => { if (t - antes > 200) antes = t; rodar(t); }); } };
  const mexeu = () => { const dormia = parado >= DESCANSO; parado = 0; ligar(); return dormia; };
  const largar = () => { if (!mexeu()) torre.largar(); };
  const comecar = () => { torre = new Torre(); textos = []; derrubou = false; certeza = 0; visto = ""; mexeu(); pintarTudo(); folha.focus({ preventScroll: true }); };
  // O teclado volta para a folha: o espaço continua soltando o dado.
  const trocar = () => { mexeu(); torre.trocar(); folha.focus({ preventScroll: true }); };
  // Acaba a partida, então pede um segundo toque.
  function derrubar() {
    mexeu();
    if (torre.tempo >= certeza) { certeza = torre.tempo + 3; return pintarTudo(); }
    certeza = 0; derrubou = true; torre.derrubar(); pintarTudo();
  }
  function contar() {
    const n = torre.melhor;
    contou = enviar({ tipo: "conversar", para: null, como: null, texto: `Empilhei ${n} ${n === 1 ? "dado" : "dados"} na torre de dados!${novoRecorde ? " É o meu recorde." : ""}` });
    if (contou) avisar("Contado na conversa."); pintarTudo();
  }
  function pintarTudo() {
    if (!torre) return;
    pintar(placar, h("span", null, "Torre ", h("b", null, torre.fim ? torre.melhor : torre.empilhados)), h("span", null, "Recorde ", h("b", null, Math.max(recorde, torre.melhor))),
      h("span", { classe: "dados-chances", role: "img", "aria-label": `${torre.chances} de ${CHANCES} chances` }, Array.from({ length: CHANCES }, (_, i) => h("span", { classe: i < torre.chances ? "" : "perdida" }, icone("dado", 18)))));
    pintar(fim, torre.fim && torre.tempo - acabou > 1.8 && h("div", { classe: "dados-fim" }, h("h3", null, novoRecorde ? "Novo recorde!" : derrubou ? "Torre derrubada!" : "Fim de jogo!"),
      h("p", null, `Você empilhou ${torre.melhor} ${torre.melhor === 1 ? "dado" : "dados"}.`), botao("Jogar de novo", comecar, { classe: "principal" }), torre.melhor > 0 && botao(contou ? "Contado" : "Contar na conversa", contar, { disabled: contou })));
    pintar(pe, botao("Trocar", trocar, { classe: "pequeno", disabled: !torre.mao || torre.trocou || torre.fim, title: "Troca pelo próximo, uma vez por dado. Tecla T" }),
      h("span", { classe: "cresce" }), botao(torre.tempo < certeza ? "Derrubar mesmo?" : "Derrubar", derrubar, { classe: `pequeno${torre.tempo < certeza ? " perigo" : ""}`, disabled: torre.fim || !torre.dados.length, title: "Um d20 gigante atravessa a torre, e a partida acaba" }));
  }
  folha.onpointerdown = (e) => { if (!e.button) { e.preventDefault(); folha.focus({ preventScroll: true }); largar(); } };
  folha.onkeydown = (e) => { if ([" ", "Enter"].includes(e.key) && !e.repeat) { e.preventDefault(); largar(); } else if (e.key.toLowerCase() === "t" && !e.ctrlKey && !e.metaKey) trocar(); };
  return { partes: [placar, mesa_, pe], pintar: pintarTudo, abrir() { torre ??= new Torre(); parado = 0; ligar(); }, mudou: () => { parado = 0; ligar(); } };
}
export const dados = criarJanela({ chave: "dados", nome: "Torre de dados", ic: "dado", classe: "torre-dados", prop: A / L, sobra: 130, esquerda: true, montar });
