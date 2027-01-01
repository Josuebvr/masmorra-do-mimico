/* O caderno: uma janela que flutua sobre a cena, para desenhar enquanto é a vez dos outros.
   Fica guardado neste aparelho. Só sai daqui quando a pessoa baixa a imagem ou manda na conversa. */

import { enviar, mesa, ouvir } from "./conexao.js";
import { avisar, botao, botaoIcone, escolha, h, icone, pintar } from "./base.js";
import { baixar, subir } from "./arquivos.js";
import { outros } from "./conversa.js";

const L = 1200, A = 900, PAPEL = "#f7f1e3", MENOR = 270;
const CORES = [["#1b1426", "Preto"], ["#8a8296", "Cinza"], ["#d13438", "Vermelho"], ["#e8862e", "Laranja"], ["#e5bd2f", "Amarelo"], ["#3c9a4e", "Verde"], ["#2f74c9", "Azul"], ["#7d45c7", "Roxo"], ["#8a5a34", "Marrom"], ["#eab48f", "Pele"]];
const PONTAS = [[5, "Fina"], [14, "Média"], [38, "Grossa"]];

/** Cada risco é { c: cor, l: largura, p: [x, y, x, y…] }. { limpo: true } apaga tudo o que veio antes, e também pode ser desfeito. */
let riscos = [], refazer = [], cor = CORES[0][0], ponta = 5, borracha = false, para = "", janela = null, mandando = false, minhaVez = false;
let lugar = null; // { x, y, l, aberto, menor }

const chaveDe = () => `mdm-caderno-${mesa.id}-${mesa.eu}`;
const ler = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const desdeOLimpo = () => riscos.slice(riscos.findLastIndex((r) => r.limpo) + 1);
let semLugar = false;
function guardarDesenho() {
  if (!guardar(chaveDe(), desdeOLimpo()) && !semLugar) { semLugar = true; avisar("O desenho ficou grande demais para guardar aqui. Baixe a imagem para não perder."); }
}

/** Risca do ponto `de` em diante, com as curvas passando pelo meio de cada par de pontos. */
function riscar(c, { c: cor, l, p }, de = 0) {
  const n = p.length / 2, em = (i) => [p[i * 2], p[i * 2 + 1]], meio = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  c.strokeStyle = c.fillStyle = cor; c.lineWidth = l; c.lineCap = c.lineJoin = "round";
  c.beginPath();
  if (n === 1) { c.arc(...em(0), l / 2, 0, 7); return c.fill(); }
  c.moveTo(...(de > 1 ? meio(em(de - 2), em(de - 1)) : em(0)));
  for (let i = Math.max(1, de - 1); i < n - 1; i++) c.quadraticCurveTo(...em(i), ...meio(em(i), em(i + 1)));
  c.lineTo(...em(n - 1));
  c.stroke();
}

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

function criarJanela() {
  const folha = h("canvas", { width: L, height: A, classe: "caderno-folha", role: "img", "aria-label": "Folha de desenho" }), c = folha.getContext("2d");
  const titulo = h("b", null, "Caderno"), barra = h("div", { classe: "caderno-barra" }), pe = h("div", { classe: "caderno-pe" });
  const menor = h("span"), topo = h("header", { tabindex: 0, title: "Arraste para mover", "aria-label": "Caderno. As setas movem a janela" }, icone("lapis", 18), titulo, menor, botaoIcone("fechar", "Fechar o caderno", () => abrirCaderno(false)));
  const canto = h("button", { type: "button", classe: "caderno-canto", "aria-label": "Mudar o tamanho. Arraste ou use as setas", title: "Arraste para mudar o tamanho" });
  const el = h("section", { classe: "caderno", "aria-label": "Caderno de desenho" }, topo, barra, folha, pe, canto);

  const tudo = () => { c.fillStyle = PAPEL; c.fillRect(0, 0, L, A); desdeOLimpo().forEach((r) => riscar(c, r)); };
  const mudou = () => { guardarDesenho(); pintarBarra(); };
  const desfaz = () => { if (riscos.length) { refazer.push(riscos.pop()); tudo(); mudou(); } };
  const refaz = () => { if (refazer.length) { riscos.push(refazer.pop()); tudo(); mudou(); } };
  const pintarBarra = () => {
    const vazia = !desdeOLimpo().length;
    pintar(menor, botao(lugar.menor ? "Abrir" : "Encolher", () => { lugar.menor = !lugar.menor; encaixar(); pintarBarra(); }, { classe: "pequeno" }));
    pintar(titulo, minhaVez ? "É a sua vez!" : "Caderno");
    el.classList.toggle("na-vez", minhaVez);
    el.classList.toggle("menor", !!lugar.menor);
    pintar(barra,
      h("div", { classe: "caderno-cores", role: "group", "aria-label": "Cor" },
        CORES.map(([k, nome]) => h("button", { type: "button", chave: k, title: nome, "aria-label": nome, "aria-pressed": String(!borracha && cor === k), estilo: { "--cor": k }, onclick: () => { [cor, borracha] = [k, false]; pintarBarra(); } })),
        h("label", { chave: "outra", classe: "outra-cor" + (!borracha && !CORES.some(([k]) => k === cor) ? " atual" : ""), title: "Outra cor" }, h("input", { type: "color", "aria-label": "Outra cor", valor: cor, oninput: (e) => { [cor, borracha] = [e.target.value, false]; pintarBarra(); } }))),
      h("div", { classe: "caderno-pontas", role: "group", "aria-label": "Ponta" },
        PONTAS.map(([n, nome]) => h("button", { type: "button", chave: "p" + n, title: `Ponta ${nome.toLowerCase()}`, "aria-label": `Ponta ${nome.toLowerCase()}`, "aria-pressed": String(ponta === n), onclick: () => { ponta = n; pintarBarra(); } }, h("i", { estilo: { "--n": `${4 + n / 3}px` } })))),
      h("div", { classe: "caderno-acoes" },
        botaoIcone("borracha", "Borracha", () => { borracha = !borracha; pintarBarra(); }, { "aria-pressed": String(borracha) }),
        botaoIcone("voltar", "Desfazer o risco", desfaz, { disabled: !riscos.length }),
        botaoIcone("voltar", "Refazer o risco", refaz, { classe: "virado", disabled: !refazer.length }),
        botaoIcone("lixo", "Limpar a folha", () => { riscos.push({ limpo: true }); refazer = []; tudo(); mudou(); }, { disabled: vazia })));
    if (para && !outros().includes(para)) para = "";
    pintar(pe,
      botao("Baixar", () => folha.toBlob((b) => b && baixar(b, nomeDoArquivo() + ".png"), "image/png"), { classe: "pequeno", disabled: vazia, title: "Guardar como imagem neste aparelho" }),
      h("span", { classe: "cresce" }),
      escolha(para, [["", "Para todos"], ...outros().map((n) => [n, `Só ${n}${n === mesa.dono ? " (mestre)" : ""}`])], (x) => { para = x; }, { "aria-label": "Quem recebe" }),
      botao(mandando ? "Mandando…" : "Mandar", mandar, { classe: "pequeno principal", disabled: vazia || mandando }));
  };
  async function mandar() {
    const quem = para;
    mandando = true; pintarBarra();
    try {
      const b = await new Promise((r) => folha.toBlob(r, "image/webp", 0.9));
      const arquivo = await subir(b, `${nomeDoArquivo()}.${b.type === "image/webp" ? "webp" : "png"}`);
      if (enviar({ tipo: "desenho", arquivo, para: quem || null })) avisar(quem ? `Desenho mandado só para ${quem}.` : "Desenho mandado para todos.");
    } catch (e) { avisar(e.message || "Não consegui mandar o desenho. Tente de novo."); }
    mandando = false; pintarBarra();
  }

  /* ---------- riscar ---------- */
  let atual = null, dedo = null;
  const ponto = (e) => { const q = folha.getBoundingClientRect(); return [Math.round(((e.clientX - q.left) / q.width) * L), Math.round(((e.clientY - q.top) / q.height) * A)]; };
  folha.onpointerdown = (e) => {
    if (e.button || dedo != null) return;
    e.preventDefault();
    dedo = e.pointerId; folha.setPointerCapture(dedo);
    // A borracha é mais larga que a ponta: apagar com um fio não serve.
    atual = { c: borracha ? PAPEL : cor, l: borracha ? ponta * 2.5 : ponta, p: ponto(e) };
    riscar(c, atual);
  };
  folha.onpointermove = (e) => {
    if (e.pointerId !== dedo) return;
    const de = atual.p.length / 2, vieram = e.getCoalescedEvents?.() || [];
    for (const x of vieram.length ? vieram : [e]) {
      const [u, v] = ponto(x), n = atual.p.length;
      if (Math.hypot(u - atual.p[n - 2], v - atual.p[n - 1]) >= 3) atual.p.push(u, v);
    }
    if (atual.p.length / 2 > de) riscar(c, atual, de);
  };
  const soltar = () => { dedo = null; riscos.push(atual); atual = null; refazer = []; tudo(); mudou(); };
  folha.onpointerup = folha.onpointercancel = (e) => { if (e.pointerId === dedo) soltar(); };
  el.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || !/^[zy]$/i.test(e.key)) return;
    e.preventDefault();
    if (e.key.toLowerCase() === "y" || e.shiftKey) refaz(); else desfaz();
  });

  /* ---------- a janela ---------- */
  function encaixar() {
    const [W, H] = [innerWidth, innerHeight];
    el.style.width = `${(lugar.l = Math.round(Math.max(MENOR, Math.min(lugar.l, W - 8, ((H - 180) * L) / A))))}px`;
    const alto = el.offsetHeight || 0;
    lugar.x = Math.round(Math.max(4, Math.min(lugar.x, W - el.offsetWidth - 4)));
    lugar.y = Math.round(Math.max(4, Math.min(lugar.y, H - alto - 4)));
    [el.style.left, el.style.top] = [`${lugar.x}px`, `${lugar.y}px`];
  }
  const lembrar = () => guardar("mdm-caderno-janela", lugar);
  let solto = null; // onde o dedo já chegou, mesmo fora da tela
  const andar = (campos) => (dx, dy) => { solto ??= { ...lugar }; campos(solto, dx, dy); Object.assign(lugar, solto); encaixar(); };
  const parou = () => { solto = null; lembrar(); };
  arrastar(topo, andar((s, dx, dy) => { s.x += dx; s.y += dy; }), parou);
  // Vale o lado que andou mais: a folha cresce sempre na mesma proporção.
  arrastar(canto, andar((s, dx, dy) => { s.l += Math.abs(dx) >= Math.abs(dy) ? dx : (dy * L) / A; }), parou);
  addEventListener("resize", () => el.isConnected && encaixar());
  ouvir("presenca", () => el.isConnected && pintarBarra());
  return {
    el,
    // A tela pode ser montada de novo no meio de um risco, e aí ninguém avisa que o dedo soltou.
    abrir() { if (atual) soltar(); tudo(); pintarBarra(); encaixar(); }, pintarBarra, lembrar };
}
const nomeDoArquivo = () => `desenho-${new Date().toLocaleDateString("sv")}`;

export const cadernoAberto = () => !!lugar?.aberto;
let casa = null, aoMudar = () => {};
/** A tela do jogador é montada de novo quando a conexão volta: o caderno aberto continua aberto. */
export function prepararCaderno(tela, perto, mudou) {
  casa = [tela, perto]; aoMudar = mudou;
  if (!lugar) { lugar = { ...ler("mdm-caderno-janela"), aberto: false, menor: false }; const v = ler(chaveDe()); riscos = Array.isArray(v) ? v : []; }
  if (lugar.aberto) abrirCaderno(true);
}
export function abrirCaderno(sim) {
  lugar.aberto = sim;
  if (sim) {
    const q = casa[1].getBoundingClientRect(), livre = q.width ? q : { right: innerWidth, top: 60, width: innerWidth };
    // Abre do tamanho que cabe em cima da cena, sem tapar os botões da vez.
    lugar.l ||= Math.max(300, Math.min(440, livre.width - 24, (((livre.height || 560) - 150) * L) / A));
    lugar.x ??= livre.right - lugar.l - 12;
    lugar.y ??= livre.top + 12;
    janela ??= criarJanela();
    casa[0].append(janela.el);
    janela.abrir();
  } else { janela?.lembrar(); janela?.el.remove(); }
  aoMudar();
}
/** Quem está distraído desenhando vê no próprio caderno que chegou a vez. */
export function vezNoCaderno(sim) { if (sim !== minhaVez) { minhaVez = sim; if (lugar?.aberto) janela?.pintarBarra(); } }
