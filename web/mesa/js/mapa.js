/* O mapa: imagem, névoa, grade, peças, áreas e as ferramentas de quem olha.
   Posições são frações da imagem (0 a 1), iguais às do servidor. O jogador recebe a imagem
   já coberta; aqui a névoa só é desenhada para o mestre, meio transparente. */

import { soltar, url } from "./arquivos.js";
import { ePorta } from "./fechadura.js";
import { corDe } from "./base.js";
import { Muro, entreCantos, lerLinhas } from "./paredes.js";
import { arranjar, encostam } from "./pecas.js";

const CASA_M = 1.5;
export const FERRAMENTAS = {
  mover: "Mover", regua: "Medir", apontar: "Apontar",
  sala: "Abrir ou fechar sala", poligono: "Desenhar sala", abrir: "Abrir a névoa", cobrir: "Cobrir de névoa",
  area: "Área de efeito", grade: "Acertar a grade", marcador: "Marcador", bau: "Pôr um baú", parede: "Desenhar paredes", luz: "Pôr uma luz",
};

const lerPontos = (t = "") => t.trim().split(/\s+/).filter(Boolean).map((p) => p.split(",").map(Number));
export const escreverPontos = (v) => v.map((p) => p.map((n) => n.toFixed(4)).join(",")).join(" ");
/** "x,y,n": a casa em que começa e quantas seguem na mesma linha. */
const lerCorridas = (t = "") => t.split(/[\s;]+/).filter(Boolean).map((p) => p.split(",").map(Number));
/** Uma corrida em frações do mapa, com uma folga que deixa ver a parede. */
const FOLGA = 0.22;
const retangulo = ([x, y, n], [c, ox, oy], prop) => [(x + ox - FOLGA) / c, (y + oy - FOLGA) / c / prop, (x + ox + n + FOLGA) / c, (y + oy + 1 + FOLGA) / c / prop];
const casasDa = (g) => Math.min(300, Math.max(4, g?.casas || 30));

function dentro(v, [x, y]) {
  let c = false;
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    const [a, b] = [v[i], v[j]];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
const areaDe = (v) => Math.abs(v.reduce((s, p, i) => s + p[0] * v[(i + 1) % v.length][1] - v[(i + 1) % v.length][0] * p[1], 0) / 2);
/** Distância entre dois pontos. Com a grade ligada conta casas, e a diagonal vale uma. */
export function metros(a, b, grade, prop) {
  const c = casasDa(grade), e = (p) => [p[0] * c - (grade?.x || 0), p[1] * prop * c - (grade?.y || 0)];
  const [p, q] = [e(a), e(b)];
  // A folga é a mesma do servidor: peça de tamanho par fica em cima da linha.
  const casa = (v) => Math.floor(v + 1e-6);
  const n = grade?.ligada ? Math.max(Math.abs(casa(p[0]) - casa(q[0])), Math.abs(casa(p[1]) - casa(q[1]))) : Math.hypot(p[0] - q[0], p[1] - q[1]);
  return n * CASA_M;
}
export const emMetros = (m) => `${m.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} m`;
/** Encaixa a peça nas casas. */
function encaixar([x, y], n, grade, prop) {
  if (!grade?.ligada) return [x, y];
  const c = casasDa(grade), meio = n % 2 ? 0.5 : 0;
  const um = (v, o) => (n % 2 ? Math.floor(v - o) : Math.round(v - o)) + meio + o;
  return [um(x * c, grade.x || 0) / c, um(y * prop * c, grade.y || 0) / c / prop];
}
/** A borda de casa mais perto, para portas: em pé na linha de lado, deitada na de cima. */
export function naBorda([x, y], grade, prop) {
  const c = casasDa(grade), [ox, oy] = grade?.ligada ? [grade.x || 0, grade.y || 0] : [0, 0], u = x * c - ox, v = y * prop * c - oy;
  const falta = (n) => Math.abs(n - Math.round(n)), emPe = falta(u) <= falta(v);
  const [a, b] = emPe ? [Math.round(u), Math.floor(v) + 0.5] : [Math.floor(u) + 0.5, Math.round(v)];
  return { x: (a + ox) / c, y: (b + oy) / c / prop, larg: emPe ? 0.5 : 1, alt: emPe ? 1 : 0.5 };
}
/** Abre ou fecha uma sala: tira os gestos antigos dela e põe um novo por cima. */
export function alternarSala(desenho, sala) {
  const aberta = [...(desenho.passos || [])].reverse().find((p) => p.sala === sala)?.abre;
  return { ...desenho, passos: [...(desenho.passos || []).filter((p) => p.sala !== sala), { sala, abre: !aberta }] };
}

/** Pinta a névoa em `c`: opaca em tudo, menos onde os gestos abriram. */
function pintarNevoa(c, desenho, L, A) {
  c.globalCompositeOperation = "source-over";
  c.fillStyle = "#0b0714";
  c.fillRect(0, 0, L, A);
  const salas = new Map((desenho.salas || []).map((s) => [s.id, lerPontos(s.pontos)]));
  c.lineCap = c.lineJoin = "round";
  c.strokeStyle = "#0b0714";
  for (const p of desenho.passos || []) {
    if (p.casas) {
      c.globalCompositeOperation = p.abre ? "destination-out" : "source-over";
      c.beginPath();
      for (const r of lerCorridas(p.casas)) { const [x0, y0, x1, y1] = retangulo(r, p.g, A / L); c.roundRect(x0 * L, y0 * A, (x1 - x0) * L, (y1 - y0) * A, (FOLGA * L) / p.g[0]); }
      c.fill();
      continue;
    }
    const v = p.sala != null ? salas.get(p.sala) : lerPontos(p.pontos);
    if (!v?.length) continue;
    c.globalCompositeOperation = p.abre ? "destination-out" : "source-over";
    c.beginPath();
    v.forEach(([x, y]) => c.lineTo(x * L, y * A));
    if (p.sala != null) { c.closePath(); c.fill(); }
    else {
      if (v.length === 1) c.lineTo(v[0][0] * L + 0.01, v[0][1] * A);
      c.lineWidth = p.raio * 2 * L;
      c.stroke();
    }
  }
  c.globalCompositeOperation = "source-over";
}
/** A cópia que os jogadores recebem: o que está coberto não existe nela. Com `parte` ([x0, y0, x1, y1], em frações),
    só aquele pedaço. Devolve também o lugar exato dele, já em pixels inteiros. */
export async function comporPublica(arquivo, desenho, parte = [0, 0, 1, 1]) {
  const img = await carregar(arquivo);
  const e = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
  const [L, A] = [Math.round(img.naturalWidth * e), Math.round(img.naturalHeight * e)];
  const [x0, y0] = [Math.max(0, Math.floor(parte[0] * L)), Math.max(0, Math.floor(parte[1] * A))];
  const [l, a] = [Math.min(L, Math.ceil(parte[2] * L)) - x0, Math.min(A, Math.ceil(parte[3] * A)) - y0];
  const nevoa = new OffscreenCanvas(l, a), tela = new OffscreenCanvas(l, a), n = nevoa.getContext("2d"), c = tela.getContext("2d");
  n.translate(-x0, -y0);
  pintarNevoa(n, desenho, L, A);
  c.drawImage(img, x0 / e, y0 / e, l / e, a / e, 0, 0, l, a);
  c.drawImage(nevoa, 0, 0);
  return { blob: await tela.convertToBlob({ type: "image/webp", quality: 0.84 }), x: x0 / L, y: y0 / A, larg: l / L, alt: a / A };
}
/** O pedaço do mapa em que a névoa mudou entre dois desenhos: [x0, y0, x1, y1], nada, ou "tudo". */
export function ondeMudou(antes, agora, prop) {
  if (JSON.stringify(antes.salas || []) !== JSON.stringify(agora.salas || [])) return "tudo";
  const chave = (p) => JSON.stringify(p), velhos = antes.passos || [], novos = agora.passos || [];
  const tinha = new Set(velhos.map(chave)), tem = new Set(novos.map(chave)), esticados = new Set(), salas = new Map((agora.salas || []).map((s) => [s.id, s.pontos])), r = [1, 1, 0, 0];
  const junta = (pontos, raio) => { for (const [x, y] of lerPontos(pontos)) { r[0] = Math.min(r[0], x - raio); r[1] = Math.min(r[1], y - raio / prop); r[2] = Math.max(r[2], x + raio); r[3] = Math.max(r[3], y + raio / prop); } };
  const corridas = (t, g) => { for (const x of lerCorridas(t)) { const [x0, y0, x1, y1] = retangulo(x, g, prop); r[0] = Math.min(r[0], x0); r[1] = Math.min(r[1], y0); r[2] = Math.max(r[2], x1); r[3] = Math.max(r[3], y1); } };
  const inteiro = (p) => (p.casas ? corridas(p.casas, p.g) : p.sala != null ? junta(salas.get(p.sala) || "", 0) : junta(p.pontos, p.raio));
  for (const p of novos) {
    if (tinha.has(chave(p))) continue;
    // O que já foi visto só cresce, e a trilha de quem anda também: basta o pedaço novo.
    const u = p.casas && velhos.find((x) => x.casas && x.abre === p.abre && String(x.g) === String(p.g) && p.casas.startsWith(x.casas + ";"));
    if (u) { esticados.add(u); corridas(p.casas.slice(u.casas.length), p.g); continue; }
    const v = p.peca != null && velhos.find((x) => x.peca === p.peca && x.raio === p.raio && x.abre === p.abre && p.pontos.startsWith(x.pontos + " "));
    if (v) { esticados.add(v); junta(p.pontos.slice(v.pontos.lastIndexOf(" ") + 1), p.raio); } else inteiro(p);
  }
  for (const p of velhos) if (!tem.has(chave(p)) && !esticados.has(p)) inteiro(p);
  const F = 0.002, [x0, y0, x1, y1] = [Math.max(0, r[0] - F), Math.max(0, r[1] - F), Math.min(1, r[2] + F), Math.min(1, r[3] + F)];
  return x1 > x0 && y1 > y0 ? [x0, y0, x1, y1] : null;
}

/* Os desenhos do gerador, para o baú posto à mão. Só vêm quando um deles aparece. */
let objetos = null, pedidos = null;
function desenhoDoObjeto(tipo, avisar) {
  if (!objetos) pedidos ??= import("../../mapas/js/objetos.js").then((m) => { objetos = m.OBJETOS; avisar(); }).catch(() => { pedidos = null; });
  return objetos?.[tipo];
}
const imagens = new Map();
function carregar(id) {
  if (!imagens.has(id)) {
    const p = url(id).then(async (u) => { const i = new Image(); i.src = u; await i.decode(); return i; });
    p.catch(() => imagens.delete(id));
    imagens.set(id, p);
  }
  return imagens.get(id);
}
const prontas = new Map();
function imagemPronta(id, avisar) {
  if (id == null) return null;
  if (!prontas.has(id)) {
    prontas.set(id, null);
    carregar(id).then((i) => { prontas.set(id, i); avisar(); }).catch(() => prontas.delete(id));
  }
  return prontas.get(id);
}

/** Em quanto tempo a névoa se desfaz na tela. */
const SOME_MS = 220;
const semMovimento = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export class Mapa {
  /** `acoes`: mover(peca,x,y), apontar(x,y), clicarPeca(peca), tocarSala(id), novaSala(pontos),
      pincel(abre,raio,pontos), novaArea(a), medirGrade(casas,x,y), novoMarcador(x,y), clicarMarcador(i), moverArea(id,x,y),
      clicarBau(bau), moverBau(bau,x,y), novoBau(x,y), novaParede(linhas), novaLuz(x,y), tirarLuz(i) */
  constructor(acoes, { mestre = false } = {}) {
    Object.assign(this, { acoes, mestre, dados: null, ferramenta: "mover", raio: 0.04, forma: "esfera", tamanho: 6, vista: { x: 0.5, y: 0.5, z: 1 }, toques: new Map(), gesto: null, pings: [], animadas: new Map(), fundo: null, remendos: [], ate: 0 });
    const tela = (this.tela = document.createElement("canvas"));
    tela.className = "mapa-tela";
    tela.tabIndex = 0;
    tela.setAttribute("aria-label", "Mapa. Arraste para andar, use a roda para aproximar.");
    this.sobra = null; // metros que a peça da vez ainda pode andar; nulo não limita
    this.el = Object.assign(document.createElement("div"), { className: "mapa" });
    this.el.dataset.k = "mapa";
    this.el._fixo = true;
    this.el.append(tela);
    new ResizeObserver(() => { if (this.guardado && this.el.clientWidth) { const v = this.guardado; this.guardado = null; this.focar(...v); } this.desenhar(); }).observe(this.el);
    tela.onpointerdown = (e) => this.descer(e);
    tela.onpointermove = (e) => this.andar(e);
    tela.onpointerup = tela.onpointercancel = (e) => this.subir(e);
    tela.ondblclick = (e) => this.ferramenta === "mover" && this.acoes.apontar?.(...this.ponto(e));
    tela.oncontextmenu = (e) => e.preventDefault();
    tela.addEventListener("wheel", (e) => { e.preventDefault(); this.aproximar(Math.exp(-e.deltaY * 0.0015), this.local(e)); }, { passive: false });
    tela.onkeydown = (e) => this.tecla(e);
  }

  /** dados: { id, arquivo, largura, altura, desenho, pecas, areas, marcadores, baus } */
  mostrar(dados) {
    const mudouMapa = dados?.id !== this.dados?.id;
    if (mudouMapa) { this.vista = { x: 0.5, y: 0.5, z: 1 }; this.animadas.clear(); this.gesto = null; this.guardado = null; this.fundo = this.antes = null; this.remendos = []; this.falhas = 0; this.ate = 0; this.selecionada = null; }
    this.dados = dados;
    this.muro = null;
    this.breu = null;
    if (dados?.arquivo != null) {
      // A cópia nova só entra depois de baixada: a névoa abre sem piscar.
      const pedido = (this.pedido = dados.arquivo), ate = dados.ate || 0;
      carregar(dados.arquivo).then((i) => {
        if (this.pedido !== pedido) return;
        if (this.aberto != null && this.aberto !== pedido) { imagens.delete(this.aberto); soltar(this.aberto); }
        this.aberto = pedido;
        this.falhas = 0;
        // No mesmo mapa, a névoa que saiu se desfaz aos poucos.
        if (this.fundo && this.fundo !== i && !semMovimento()) [this.antes, this.troca] = [{ fundo: this.fundo, remendos: this.remendos }, performance.now()];
        this.fundo = i;
        // Os pedaços que já vieram dentro da cópia nova não são mais precisos.
        this.ate = ate;
        this.remendos = this.remendos.filter((r) => r.n > ate);
        this.desenhar();
      }).catch(() => {
        // A internet piscou: tenta de novo, em vez de deixar o mapa preto.
        if (this.pedido === pedido && (this.falhas = (this.falhas || 0) + 1) < 6) setTimeout(() => this.pedido === pedido && this.mostrar(this.dados), 1000 * this.falhas);
      });
    }
    this.nevoaVelha = true;
    this.desenhar();
  }
  /** Um pedaço do mapa em que a névoa acabou de mudar, antes de a cópia inteira ficar pronta. */
  async remendar({ mapa, n, x, y, larg, alt, dados }) {
    const img = new Image();
    img.src = dados;
    await img.decode();
    if (this.dados?.id !== mapa || !(n > this.ate)) return;
    this.remendos = [...this.remendos, { n, x, y, larg, alt, img, t: semMovimento() ? -SOME_MS : performance.now() }].sort((a, b) => a.n - b.n);
    this.desenhar();
  }
  usar(f) { this.ferramenta = f; this.gesto = null; this.poligono = null; this.desenhar(); }
  get prop() { return this.dados?.largura > 0 ? this.dados.altura / this.dados.largura : 1; }
  get grade() { return this.dados?.desenho?.grade; }

  /** O caminho a pé de quem arrasta a própria peça. O mestre passa por cima de tudo. */
  caminho(g) {
    const p = this.dados?.paredes;
    if (this.mestre || !p?.linhas) return null;
    if (g.rota?.ate !== g.ate) {
      this.muro ??= new Muro(p, this.prop, (this.dados.baus || []).filter((b) => ePorta(b) && !b.aberto));
      g.rota = { ate: g.ate, r: this.muro.rota(g.de, g.ate) };
    }
    return g.rota.r || { barrado: true };
  }
  /** A grade das paredes: a delas, se já há alguma, ou a do mapa. */
  get gradeDasParedes() { const p = this.dados?.desenho?.paredes, g = this.grade; return p?.linhas ? p : { casas: casasDa(g), x: g?.x || 0, y: g?.y || 0 }; }
  /** O traço que o gesto desenha: de canto a canto ou, num clique, a linha mais perto. */
  traco(g) {
    const { casas: c, x: ox = 0, y: oy = 0 } = this.gradeDasParedes, em = ([x, y]) => [x * c - ox, y * this.prop * c - oy];
    if (g.moveu) return entreCantos(em(g.de).map(Math.round), em(g.ate).map(Math.round));
    const [u, v] = em(g.de), falta = (n) => Math.abs(n - Math.round(n));
    return [falta(u) <= falta(v) ? `v${Math.round(u)},${Math.floor(v)}` : `h${Math.floor(u)},${Math.round(v)}`];
  }

  /* ---------- posições ---------- */
  medidas() {
    const L = this.el.clientWidth, A = this.el.clientHeight;
    const base = Math.min(L, A / this.prop) * 0.98 * this.vista.z;
    return { L, A, larg: base, alt: base * this.prop, x0: L / 2 - this.vista.x * base, y0: A / 2 - this.vista.y * base * this.prop };
  }
  local(e) { const r = this.tela.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  ponto(e) { const m = this.medidas(), [x, y] = this.local(e); return [(x - m.x0) / m.larg, (y - m.y0) / m.alt]; }
  naTela([x, y]) { const m = this.medidas(); return [m.x0 + x * m.larg, m.y0 + y * m.alt]; }
  aproximar(k, [px, py]) {
    const m = this.medidas(), z = Math.min(14, Math.max(0.6, this.vista.z * k)), real = z / this.vista.z;
    const fx = (px - m.x0) / m.larg, fy = (py - m.y0) / m.alt;
    this.vista = { z, x: fx - (px - m.L / 2) / (m.larg * real), y: fy - (py - m.A / 2) / (m.alt * real) };
    this.desenhar();
  }
  focar(x, y, largura) {
    // Escondido, o mapa não tem tamanho para fazer a conta: o pedido espera ele aparecer.
    if (!this.el.clientWidth || !this.el.clientHeight) { this.guardado = [x, y, largura]; return; }
    const de = { ...this.vista }, inicio = performance.now();
    const z = largura ? Math.min(14, Math.max(0.6, this.medidas().L / (largura * (this.medidas().larg / this.vista.z)))) : this.vista.z;
    const passo = (t) => {
      const k = Math.min(1, (t - inicio) / 450), s = k * k * (3 - 2 * k);
      this.vista = { x: de.x + (x - de.x) * s, y: de.y + (y - de.y) * s, z: de.z + (z - de.z) * s };
      this.desenhar();
      if (k < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }
  enquadrar() { this.vista = { x: 0.5, y: 0.5, z: 1 }; this.desenhar(); }

  /* ---------- toques ---------- */
  /** A peça debaixo do dedo, onde ela está desenhada. Entre duas, a mais perto. */
  pecaEm([x, y]) {
    const { larg, alt } = this.medidas(), pecas = this.dados?.pecas || [], a = arranjar(pecas, larg / casasDa(this.grade), (p) => [p[0] * larg, p[1] * alt]);
    const falta = (p) => { const e = a.get(p.id); return Math.hypot(e.x + e.dx - x * larg, e.y + e.dy - y * alt) / Math.max(e.r, 14); };
    return pecas.map((p) => [falta(p), p]).filter(([f]) => f <= 1).sort((m, n) => m[0] - n[0])[0]?.[1];
  }
  /** O jogador não termina o passo em cima de quem está de pé. O servidor também confere. */
  cheia(g) {
    if (this.mestre || this.livre || (g.ate[0] === g.de[0] && g.ate[1] === g.de[1])) return false;
    const eu = { x: g.ate[0], y: g.ate[1], casas: g.peca.casas };
    return this.dados.pecas.some((p) => p.id !== g.peca.id && !p.caido && encostam(eu, p, casasDa(this.grade), this.prop, !!this.grade?.ligada));
  }
  /** O baú debaixo do dedo. Longe, com o mapa pequeno, ainda dá para acertar. */
  bauEm([x, y]) {
    const { larg } = this.medidas(), c = casasDa(this.grade), meio = (n) => Math.max(n / 2 / c, 14 / larg);
    // Com uma porta e um baú colados, vale o que está mais perto do dedo.
    const falta = (b) => Math.hypot(Math.max(0, Math.abs(b.x - x) - (b.larg || 1) / 2 / c), Math.max(0, Math.abs(b.y - y) * this.prop - (b.alt || 1) / 2 / c)) * 1000 + Math.hypot(b.x - x, (b.y - y) * this.prop);
    return (this.dados?.baus || []).filter((b) => Math.abs(b.x - x) <= meio(b.larg || 1) && Math.abs(b.y - y) * this.prop <= meio(b.alt || 1)).sort((a, b) => falta(a) - falta(b))[0];
  }
  /** Quem encosta numa porta fechada cobre parte dela com a peça. Um clique parado nessa faixa é na porta; arrastar move a peça. */
  portaEm([x, y]) {
    const c = casasDa(this.grade);
    return (this.dados?.baus || []).findLast((b) => ePorta(b) && !b.aberto && Math.abs(b.x - x) <= (b.larg || 1) / 2 / c && Math.abs(b.y - y) * this.prop <= (b.alt || 1) / 2 / c);
  }
  descer(e) {
    if (!this.dados) return;
    this.tela.setPointerCapture(e.pointerId);
    this.toques.set(e.pointerId, this.local(e));
    if (this.toques.size === 2) { this.gesto = { tipo: "pinca", d: this.abertura() }; return; }
    const p = this.ponto(e), f = e.button === 0 ? this.ferramenta : "andar";
    const g = (this.gesto = { tipo: "andar", de: p, ate: p, inicio: this.local(e), vista: { ...this.vista } });
    if (f === "mover") {
      const peca = this.pecaEm(p);
      if (peca) Object.assign(g, { tipo: peca.minha || this.mestre ? "peca" : "olhar", peca, porta: this.portaEm(p), dx: peca.x - p[0], dy: peca.y - p[1], de: [peca.x, peca.y], ate: [peca.x, peca.y] });
      else {
        const m = (this.dados.marcadores || []).findIndex((m) => this.perto(m, p)), bau = this.bauEm(p);
        const a = this.mestre && [...(this.dados.areas || [])].reverse().find((a) => this.perto(a, p));
        if (m >= 0) Object.assign(g, { tipo: "marcador", i: m });
        else if (bau) Object.assign(g, { tipo: this.mestre ? "bau" : "olharBau", bau, dx: bau.x - p[0], dy: bau.y - p[1], ate: [bau.x, bau.y] });
        else if (a) Object.assign(g, { tipo: "moverArea", area: a, de: [a.x, a.y], ate: [a.x, a.y] });
      }
    } else if (f === "abrir" || f === "cobrir") Object.assign(g, { tipo: "pincel", abre: f === "abrir", pontos: [p] });
    else if (f === "poligono") Object.assign(g, { tipo: "laco", pontos: [p] });
    else if (f !== "andar") g.tipo = { marcador: "marcadorNovo", bau: "bauNovo" }[f] || f;
    this.desenhar();
  }
  perto(m, p) { return Math.hypot(m.x - p[0], (m.y - p[1]) * this.prop) * this.medidas().larg < 16; }
  abertura() { const [a, b] = [...this.toques.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; }
  andar(e) {
    if (!this.toques.has(e.pointerId)) {
      if (this.poligono) { this.cursor = this.ponto(e); this.desenhar(); }
      else if (this.ferramenta === "abrir" || this.ferramenta === "cobrir") { this.cursor = this.ponto(e); this.desenhar(); }
      const p = this.ponto(e), sobre = this.ferramenta === "mover" ? (this.pecaEm(p) ? this.portaEm(p) : this.bauEm(p))?.id : null;
      const nome = this.ferramenta === "mover" ? this.pecaEm(p)?.id : null;
      if (nome !== this.nomeDe) { this.nomeDe = nome; this.desenhar(); }
      if (sobre !== this.sobre) { this.sobre = sobre; this.tela.style.cursor = sobre != null ? "pointer" : ""; this.desenhar(); }
      return;
    }
    this.toques.set(e.pointerId, this.local(e));
    const g = this.gesto, p = this.ponto(e);
    if (!g) return;
    const l = this.local(e);
    if (g.tipo === "pinca" && this.toques.size === 2) {
      const n = this.abertura(), m = this.medidas();
      this.vista.x -= (n.c[0] - g.d.c[0]) / m.larg;
      this.vista.y -= (n.c[1] - g.d.c[1]) / m.alt;
      this.aproximar(n.d / g.d.d, n.c);
      g.d = n;
      return;
    }
    if (Math.hypot(l[0] - g.inicio[0], l[1] - g.inicio[1]) > 5) g.moveu = true;
    if (g.tipo === "andar" || g.tipo === "sala" || g.tipo === "marcador" || g.tipo === "olhar" || g.tipo === "olharBau") {
      if (!g.moveu) return;
      const m = this.medidas();
      this.vista = { z: g.vista.z, x: g.vista.x - (l[0] - g.inicio[0]) / m.larg, y: g.vista.y - (l[1] - g.inicio[1]) / m.alt };
    } else if (g.tipo === "peca") g.ate = encaixar([p[0] + g.dx, p[1] + g.dy], g.peca.casas || 1, this.grade, this.prop).map((n) => Math.min(1, Math.max(0, n)));
    else if (g.tipo === "bau") {
      const [x, y] = [p[0] + g.dx, p[1] + g.dy];
      if (ePorta(g.bau)) { const { x: bx, y: by, ...medida } = naBorda([x, y], this.grade, this.prop); g.ate = [bx, by]; Object.assign(g.bau, medida); g.medida = medida; return this.desenhar(); }
      const em = (n) => encaixar([x, y], n || 1, this.grade, this.prop);
      g.ate = [em(g.bau.larg)[0], em(g.bau.alt)[1]].map((n) => Math.min(1, Math.max(0, n)));
    } else if (g.tipo === "pincel" || g.tipo === "laco") {
      const u = g.pontos[g.pontos.length - 1];
      if (Math.hypot(u[0] - p[0], u[1] - p[1]) * this.medidas().larg > 5) g.pontos.push(p);
      this.cursor = p;
    } else g.ate = p;
    this.desenhar();
  }
  subir(e) {
    this.toques.delete(e.pointerId);
    const g = this.gesto;
    if (!g) return;
    if (g.tipo === "pinca") { if (!this.toques.size) this.gesto = null; return; }
    this.gesto = null;
    const p = this.ponto(e), a = this.acoes;
    if (e.type === "pointercancel") return this.desenhar();
    switch (g.tipo) {
      case "peca":
        if (g.moveu) {
          this.animadas.set(g.peca.id, { x: g.ate[0], y: g.ate[1] });
          [g.peca.x, g.peca.y] = g.ate; // já fica no lugar enquanto o servidor confirma
          a.mover?.(g.peca, ...g.ate);
        } else if (g.porta) a.clicarBau?.(g.porta);
        else { this.selecionada = g.peca.id; a.clicarPeca?.(g.peca); }
        break;
      case "olhar": if (!g.moveu) g.porta ? a.clicarBau?.(g.porta) : a.clicarPeca?.(g.peca); break;
      case "olharBau": if (!g.moveu) a.clicarBau?.(g.bau); break;
      case "bau":
        if (g.moveu) { [g.bau.x, g.bau.y, g.bau.solto] = [...g.ate, true]; a.moverBau?.(g.bau, ...g.ate, g.medida); } else a.clicarBau?.(g.bau);
        break;
      case "marcador": if (!g.moveu) a.clicarMarcador?.(g.i); break;
      case "moverArea": a.moverArea?.(g.area, ...(g.moveu ? g.ate : [null, null])); break;
      case "apontar": a.apontar?.(...p); break;
      case "sala": if (!g.moveu) {
        const s = (this.dados.desenho?.salas || []).map((x) => ({ id: x.id, v: lerPontos(x.pontos) })).filter((x) => dentro(x.v, p)).sort((x, y) => areaDe(x.v) - areaDe(y.v))[0];
        if (s) a.tocarSala?.(s.id);
      } break;
      case "pincel": a.pincel?.(g.abre, this.raio, g.pontos); break;
      case "laco":
        // Arrastar desenha à mão livre; cliques põem os cantos um a um.
        if (g.moveu && g.pontos.length > 4 && !this.poligono) a.novaSala?.(g.pontos);
        else {
          const v = (this.poligono ??= []);
          const fecha = v.length > 2 && Math.hypot(v[0][0] - p[0], (v[0][1] - p[1]) * this.prop) * this.medidas().larg < 14;
          if (fecha) { this.poligono = null; a.novaSala?.(v); } else v.push(p);
        }
        break;
      case "area": a.novaArea?.({ forma: this.forma, x: g.de[0], y: g.de[1], metros: this.tamanho, angulo: this.angulo(g) }); break;
      case "grade": if (g.moveu) {
        const n = Math.max(1, Math.round(this.casasDoGesto || 5)), larg = Math.abs(p[0] - g.de[0]) / n;
        if (larg > 0.002) {
          const c = 1 / larg, resto = (v) => ((v % 1) + 1) % 1;
          a.medirGrade?.(+c.toFixed(3), +resto(Math.min(p[0], g.de[0]) * c).toFixed(3), +resto(Math.min(p[1], g.de[1]) * this.prop * c).toFixed(3));
        }
      } break;
      case "marcadorNovo": a.novoMarcador?.(...p); break;
      case "luz": {
        const i = (this.dados.desenho?.luzes || []).findIndex((l) => this.perto(l, p));
        if (!g.moveu) i >= 0 ? a.tirarLuz?.(i) : a.novaLuz?.(...encaixar(p, 1, this.grade, this.prop));
        break;
      }
      case "parede": { const t = this.traco(g); if (t.length) a.novaParede?.(t, this.gradeDasParedes); break; }
      case "bauNovo": if (!g.moveu) a.novoBau?.(...encaixar(p, 1, this.grade, this.prop), naBorda(p, this.grade, this.prop)); break;
    }
    this.desenhar();
  }
  angulo(g) { return (Math.atan2((g.ate[1] - g.de[1]) * this.prop, g.ate[0] - g.de[0]) * 180) / Math.PI; }
  tecla(e) {
    const passos = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === "Escape") { this.poligono = null; this.gesto = null; return this.desenhar(); }
    if (e.key === "+" || e.key === "=" || e.key === "-") return this.aproximar(e.key === "-" ? 0.8 : 1.25, [this.el.clientWidth / 2, this.el.clientHeight / 2]);
    if (!passos || !this.dados) return;
    e.preventDefault();
    // Sem peça escolhida, o jogador anda com a dele.
    const p = this.dados.pecas.find((x) => x.id === this.selecionada && (x.minha || this.mestre)) || (!this.mestre && this.dados.pecas.find((x) => x.minha));
    if (!p) return;
    const c = casasDa(this.grade);
    const [x, y] = encaixar([p.x + passos[0] / c, p.y + passos[1] / c / this.prop], p.casas || 1, this.grade, this.prop);
    if (this.caminho({ de: [p.x, p.y], ate: [x, y] })?.barrado) return; // de encontro à parede não há o que perguntar ao servidor
    if (this.cheia({ peca: p, de: [p.x, p.y], ate: [x, y] })) return;
    [p.x, p.y] = [x, y];
    this.acoes.mover?.(p, x, y);
    this.desenhar();
  }
  ping(x, y, nome) { this.pings.push({ x, y, nome, t: performance.now() }); this.desenhar(); }

  /* ---------- desenho ---------- */
  desenhar() {
    if (this.marcado) return;
    this.marcado = true;
    requestAnimationFrame((t) => { this.marcado = false; if (this.el.isConnected) this.quadro(t); });
  }
  quadro(t) {
    const { L, A, larg, alt, x0, y0 } = this.medidas(), dpr = Math.min(2, devicePixelRatio || 1);
    if (this.tela.width !== Math.round(L * dpr) || this.tela.height !== Math.round(A * dpr)) [this.tela.width, this.tela.height] = [Math.round(L * dpr), Math.round(A * dpr)];
    const c = this.tela.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, L, A);
    const d = this.dados;
    if (!d) return;
    c.fillStyle = "#0b0714";
    c.fillRect(x0, y0, larg, alt);
    const passou = (quando) => Math.min(1, Math.max(0, (t - quando) / SOME_MS));
    const remendar = (lista) => { for (const r of lista) { const k = passou(r.t); if (k < 1) this.desenhar(); c.globalAlpha = k; c.drawImage(r.img, x0 + r.x * larg, y0 + r.y * alt, r.larg * larg, r.alt * alt); } c.globalAlpha = 1; };
    const surge = this.antes ? passou(this.troca) : 1;
    if (surge < 1) { c.drawImage(this.antes.fundo, x0, y0, larg, alt); remendar(this.antes.remendos); c.globalAlpha = surge; this.desenhar(); } else this.antes = null;
    if (this.fundo) c.drawImage(this.fundo, x0, y0, larg, alt);
    remendar(this.fundo ? this.remendos : []);
    const casa = larg / casasDa(this.grade), P = (p) => [x0 + p[0] * larg, y0 + p[1] * alt];
    if (this.grade?.ligada) this.pintarGrade(c, x0, y0, larg, alt, casa);
    if (this.mestre && d.desenho?.nevoa) this.pintarNevoaDoMestre(c, x0, y0, larg, alt);
    if (this.mestre && ["sala", "poligono"].includes(this.ferramenta)) for (const s of d.desenho?.salas || []) {
      const v = lerPontos(s.pontos).map(P);
      this.linha(c, v, "#f3d58a", 1.5, true);
      const cx = v.reduce((a, p) => a + p[0], 0) / v.length, cy = v.reduce((a, p) => a + p[1], 0) / v.length;
      this.rotulo(c, s.nome || "Sala", cx, cy);
    }
    if (d.escuro) this.pintarBreu(c, x0, y0, larg, alt);
    for (const b of d.baus || []) this.bau(c, b, P, casa);
    if (this.mestre) for (const l of d.desenho?.luzes || []) this.luz(c, l, P, casa);
    for (const a of d.areas || []) this.area(c, a, P, casa);
    (d.marcadores || []).forEach((m) => this.marcador(c, m, P([m.x, m.y])));
    let anima = false;
    const daVez = this.sobra != null && (d.pecas || []).find((p) => p.ativo && (p.minha || this.mestre));
    if (daVez) this.alcance(c, daVez, P, casa, this.gesto?.peca?.id === daVez.id ? this.gesto.de : [daVez.x, daVez.y]);
    // Quem é arrastado fica por cima, do tamanho inteiro; os outros se ajeitam sem ele.
    const naMao = this.gesto?.tipo === "peca" && this.gesto.moveu ? this.gesto.peca.id : null, pecas = d.pecas || [], ordem = (p) => (p.id === naMao ? 2 : p.caido ? 0 : 1);
    this.arranjo = arranjar(pecas.filter((p) => p.id !== naMao), casa, P);
    this.nomes = [];
    for (const p of [...pecas].sort((a, b) => ordem(a) - ordem(b))) anima = this.peca(c, p, P, casa) || anima;
    this.porNomes(c);
    anima = this.pintarGesto(c, P, casa, larg) || anima;
    this.pings = this.pings.filter((p) => t - p.t < 2600);
    for (const p of this.pings) {
      const k = ((t - p.t) % 1300) / 1300, [x, y] = P([p.x, p.y]);
      c.strokeStyle = corDe(p.nome); c.lineWidth = 3; c.globalAlpha = 1 - k;
      c.beginPath(); c.arc(x, y, 8 + k * 46, 0, 7); c.stroke(); c.globalAlpha = 1;
      this.rotulo(c, p.nome, x, y + 26);
      anima = true;
    }
    if (anima) this.desenhar();
  }
  pintarGrade(c, x0, y0, larg, alt, casa) {
    if (casa < 5) return;
    const g = this.grade;
    c.strokeStyle = "#ffffff2e"; c.lineWidth = 1; c.beginPath();
    for (let x = ((g.x || 0) % 1) * casa; x <= larg; x += casa) { c.moveTo(x0 + x, y0); c.lineTo(x0 + x, y0 + alt); }
    for (let y = ((g.y || 0) % 1) * casa; y <= alt; y += casa) { c.moveTo(x0, y0 + y); c.lineTo(x0 + larg, y0 + y); }
    c.stroke();
  }
  /** No escuro, o que ninguém do grupo está vendo agora fica apagado. Um pixel por casa: a beirada sai macia. */
  pintarBreu(c, x0, y0, larg, alt) {
    if (!this.breu) {
      const p = this.dados.paredes, g = this.grade, portas = (this.dados.baus || []).filter((b) => b.tipo === "porta" && !b.aberto);
      const muro = new Muro(p?.linhas ? p : { casas: casasDa(g), x: g?.x || 0, y: g?.y || 0, linhas: "" }, this.prop, portas), claro = new Map();
      const { olhos = [], luzes = [] } = this.dados.escuro, k = (x, y) => x * 4096 + y, por = (x, y, q) => claro.set(k(x, y), Math.max(claro.get(k(x, y)) || 0, q));
      for (const [x, y, raio] of olhos) muro.clarear([x, y], raio, por);
      const acesas = new Map();
      for (const [x, y, raio] of luzes) muro.clarear([x, y], raio, (a, b, q) => acesas.set(k(a, b), Math.max(acesas.get(k(a, b)) || 0, q)));
      if (acesas.size) for (const [x, y] of olhos) muro.clarear([x, y], 24, (a, b) => { const q = acesas.get(k(a, b)); if (q) por(a, b, q); });
      const L = Math.ceil(muro.c) + 1, A = Math.ceil(muro.c * this.prop) + 1, t = Object.assign(document.createElement("canvas"), { width: L, height: A }), n = t.getContext("2d"), i = n.createImageData(L, A);
      for (let y = 0; y < A; y++) for (let x = 0; x < L; x++) i.data.set([5, 3, 14, Math.round(190 * (1 - (claro.get(k(x, y)) || 0)))], (y * L + x) * 4);
      n.putImageData(i, 0, 0);
      this.breu = { t, c: muro.c, x: muro.x, y: muro.y, L, A };
    }
    const b = this.breu, e = larg / b.c;
    c.save();
    c.beginPath(); c.rect(x0, y0, larg, alt); c.clip();
    c.imageSmoothingEnabled = true;
    c.drawImage(b.t, x0 + b.x * e, y0 + b.y * e, b.L * e, b.A * e);
    c.restore();
  }
  /** Só o mestre vê onde as luzes do mapa estão. */
  luz(c, l, P, casa) {
    const [x, y] = P([l.x, l.y]);
    c.strokeStyle = "#f3c35866"; c.lineWidth = 1; c.setLineDash([4, 5]); c.beginPath(); c.arc(x, y, l.casas * casa, 0, 7); c.stroke(); c.setLineDash([]);
    c.fillStyle = "#f3c358"; c.strokeStyle = "#07050d"; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); c.stroke();
  }
  pintarNevoaDoMestre(c, x0, y0, larg, alt) {
    if (this.nevoaVelha || !this.nevoa) {
      this.nevoa ??= document.createElement("canvas");
      [this.nevoa.width, this.nevoa.height] = [1200, Math.max(1, Math.round(1200 * this.prop))];
      pintarNevoa(this.nevoa.getContext("2d"), this.dados.desenho, 1200, 1200 * this.prop);
      this.nevoaVelha = false;
    }
    c.globalAlpha = 0.62; c.drawImage(this.nevoa, x0, y0, larg, alt); c.globalAlpha = 1;
  }
  linha(c, v, cor, w = 2, fecha = false) { c.strokeStyle = cor; c.lineWidth = w; c.beginPath(); v.forEach((p) => c.lineTo(...p)); if (fecha) c.closePath(); c.stroke(); }
  rotulo(c, texto, x, y, cor = "#ebe5f7") {
    if (!texto) return;
    c.font = "600 12px Inter, system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    const l = c.measureText(texto).width + 12;
    c.fillStyle = "#07050dd0"; c.beginPath(); c.roundRect(x - l / 2, y - 10, l, 20, 6); c.fill();
    c.fillStyle = cor; c.fillText(texto, x, y + 0.5);
  }
  marcador(c, m, [x, y]) {
    c.fillStyle = m.revelado === false ? "#74688e" : "#d4a857"; c.strokeStyle = "#07050d"; c.lineWidth = 2;
    c.beginPath(); c.arc(x, y - 9, 7, Math.PI * 0.85, Math.PI * 0.15); c.lineTo(x, y + 4); c.closePath(); c.fill(); c.stroke();
    this.rotulo(c, m.nome, x, y + 16);
  }
  /** O que dá para abrir brilha; o que já foi aberto escurece. O desenho em si já está no mapa, menos no posto à mão. */
  bau(c, b, P, casa) {
    const [x, y] = P(this.gesto?.tipo === "bau" && this.gesto.bau.id === b.id ? this.gesto.ate : [b.x, b.y]), l = (b.larg || 1) * casa, a = (b.alt || 1) * casa, sobre = this.sobre === b.id;
    c.save(); c.translate(x, y);
    if (b.oculto) c.globalAlpha = 0.5;
    if (ePorta(b)) this.porta(c, b, casa);
    const o = b.solto && !ePorta(b) && desenhoDoObjeto(b.tipo, () => this.desenhar());
    if (o) { c.save(); c.scale(casa, casa); if (o.w !== b.larg) c.rotate(Math.PI / 2); c.sombra = () => {}; o.des(c, () => 0.5); c.restore(); }
    c.beginPath(); c.roundRect(-l / 2, -a / 2, l, a, Math.min(6, casa * 0.18));
    if (b.aberto && ePorta(b)) {
      if (sobre) { c.strokeStyle = "#f3d58a"; c.lineWidth = 2; c.stroke(); }
    } else if (b.aberto) {
      const r = Math.min(9, casa * 0.28);
      c.fillStyle = "#07050d80"; c.fill();
      c.strokeStyle = "#cfc6e0"; c.lineWidth = Math.max(1.5, r * 0.28); c.lineCap = "round"; c.beginPath(); c.moveTo(-r * 0.6, 0); c.lineTo(-r * 0.1, r * 0.5); c.lineTo(r * 0.7, -r * 0.5); c.stroke();
    } else {
      if (sobre) { c.fillStyle = "#f3d58a40"; c.fill(); }
      c.shadowColor = "#f3d58a"; c.shadowBlur = sobre ? 16 : 9; c.strokeStyle = "#f3d58a"; c.lineWidth = sobre ? 2.5 : 1.5;
      if (b.oculto) c.setLineDash([5, 4]);
      c.stroke(); c.setLineDash([]); c.shadowBlur = 0;
      if (b.trancado) { // o jogador só recebe isto depois de tentar abrir
        const r = Math.max(4, Math.min(8, casa * 0.2));
        c.translate(l / 2 - r * 0.6, -a / 2 + r * 0.6); c.fillStyle = c.strokeStyle = "#f87171"; c.lineWidth = r * 0.3;
        c.beginPath(); c.arc(0, -r * 0.2, r * 0.5, Math.PI, 0); c.stroke(); c.fillRect(-r * 0.75, -r * 0.2, r * 1.5, r * 1.1);
      }
    }
    c.restore();
  }
  /** A imagem do gerador já traz a porta fechada: aberta, a passagem é pintada por cima e a folha vira. */
  porta(c, b, casa) {
    if (!b.solto && !b.aberto) return;
    c.save(); c.scale(casa, casa);
    if (b.larg > b.alt) c.rotate(Math.PI / 2);
    c.fillStyle = "#1b1622"; c.beginPath(); c.roundRect(-0.17, -0.4, 0.34, 0.8, 0.03); c.fill();
    if (b.solto) { c.fillStyle = "#6b6474"; for (const y of [-0.53, 0.37]) { c.beginPath(); c.roundRect(-0.2, y, 0.4, 0.16, 0.03); c.fill(); } }
    if (b.tipo === "grade") {
      // Aberta, a grade subiu: só ficam as pontas.
      c.fillStyle = "#98a2ac";
      for (let y = -0.32; y < 0.34; y += 0.16) { c.beginPath(); c.arc(0, y, b.aberto ? 0.03 : 0.055, 0, 7); c.fill(); }
    } else {
      if (b.aberto) { c.translate(0.08, -0.38); c.rotate(-Math.PI / 2 + (b.arrombado ? 0.5 : 0.12)); c.translate(0, 0.38); }
      c.fillStyle = "#875326"; c.strokeStyle = "#2c1809"; c.lineWidth = 0.04;
      c.beginPath(); c.roundRect(-0.1, -0.38, 0.2, 0.76, 0.03); c.fill(); c.stroke();
      c.fillStyle = "#4b4e54"; for (const y of [-0.27, 0.19]) c.fillRect(-0.1, y, 0.2, 0.07);
    }
    c.restore();
  }
  area(c, a, P, casa) {
    const [x, y] = P([a.x, a.y]), r = (a.metros / CASA_M) * casa, g = ((a.angulo || 0) * Math.PI) / 180;
    c.save(); c.translate(x, y); c.rotate(g);
    c.beginPath();
    if (a.forma === "cone") { c.moveTo(0, 0); c.lineTo(r, -r / 2); c.lineTo(r, r / 2); c.closePath(); }
    else if (a.forma === "linha") c.rect(0, -casa / 2, r, casa);
    else if (a.forma === "cubo") c.rect(0, -r / 2, r, r);
    else c.arc(0, 0, r, 0, 7);
    c.fillStyle = "#f8717138"; c.strokeStyle = "#f87171"; c.lineWidth = 2;
    if (a.revelada === false) c.setLineDash([6, 5]);
    c.fill(); c.stroke(); c.restore();
  }
  /** Até onde a peça da vez ainda chega. Com grade a diagonal vale uma casa, então a área é quadrada. */
  alcance(c, p, P, casa, de) {
    const n = this.sobra / CASA_M, [x, y] = P(de);
    const [x0, y0] = P([0, 0]), [x1, y1] = P([1, 1]);
    c.save(); c.beginPath(); c.rect(x0, y0, x1 - x0, y1 - y0); c.clip(); c.fillStyle = "#f3d58a1f"; c.strokeStyle = "#f3d58a80"; c.lineWidth = 1.5;
    c.beginPath();
    if (this.grade?.ligada) { const l = (Math.floor(n + 0.01) + (p.casas || 1) / 2) * casa; c.rect(x - l, y - l, l * 2, l * 2); } else c.arc(x, y, n * casa, 0, 7);
    c.fill(); c.stroke(); c.restore();
  }
  peca(c, p, P, casa) {
    const g = this.gesto?.tipo === "peca" && this.gesto.peca.id === p.id ? this.gesto : null;
    const alvo = g ? g.ate : [p.x, p.y];
    let a = this.animadas.get(p.id), anima = false;
    if (!a || g) this.animadas.set(p.id, (a = { x: alvo[0], y: alvo[1] }));
    else if (Math.hypot(a.x - alvo[0], a.y - alvo[1]) > 0.0005) { a.x += (alvo[0] - a.x) * 0.2; a.y += (alvo[1] - a.y) * 0.2; anima = true; }
    else [a.x, a.y] = alvo;
    const lugar = this.arranjo.get(p.id), [px, py] = P([a.x, a.y]), [x, y] = [px + (lugar?.dx || 0), py + (lugar?.dy || 0)], r = lugar?.r ?? Math.max(9, ((p.casas || 1) * casa) / 2 - 1);
    const cor = p.cor || (p.lado === "Inimigo" ? "#f87171" : p.lado === "Aliado" ? "#4ade80" : p.lado === "personagem" ? corDe(p.nome) : "#a99cc4");
    c.save();
    if (p.caido) c.globalAlpha = 0.45;
    else if (p.revelada === false || p.oculto) c.globalAlpha = 0.55;
    if (p.ativo) { c.shadowColor = "#f3d58a"; c.shadowBlur = 18; }
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = "#1f1432"; c.fill(); c.shadowBlur = 0;
    const img = imagemPronta(p.mini, () => this.desenhar());
    c.save(); c.clip();
    if (img) c.drawImage(img, x - r, y - r, r * 2, r * 2);
    else { c.fillStyle = cor; c.font = `700 ${r}px Cinzel, serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText([...(p.nome || "?")][0], x, y + r * 0.06); }
    if (p.ferido) { c.fillStyle = "#b91c1c55"; c.fillRect(x - r, y - r, r * 2, r * 2); }
    c.restore();
    c.lineWidth = Math.max(2, r * 0.12); c.strokeStyle = p.ativo ? "#f3d58a" : cor;
    if (p.revelada === false || p.oculto) c.setLineDash([5, 4]);
    c.stroke(); c.setLineDash([]);
    if (this.selecionada === p.id) { c.lineWidth = 1.5; c.strokeStyle = "#fff"; c.beginPath(); c.arc(x, y, r + 4, 0, 7); c.stroke(); }
    if (p.caido) { c.strokeStyle = "#f87171"; c.lineWidth = 3; c.beginPath(); c.moveTo(x - r * 0.6, y - r * 0.6); c.lineTo(x + r * 0.6, y + r * 0.6); c.moveTo(x + r * 0.6, y - r * 0.6); c.lineTo(x - r * 0.6, y + r * 0.6); c.stroke(); }
    c.restore();
    const pede = this.selecionada === p.id || this.nomeDe === p.id;
    this.nomes.push({ nome: (casa > 28 || pede) && p.nome, x, y, r, cor: p.minha ? "#f3d58a" : undefined, vale: pede ? 3 : p.ativo ? 2 : p.minha ? 1 : 0 });
    if (g?.moveu) {
      const r = this.caminho(g), cheia = this.cheia(g), n = Math.max(metros(g.de, g.ate, this.grade, this.prop), r?.passos > r?.direto ? r.passos * CASA_M : 0), limita = p.ativo && this.sobra != null, tom = r?.barrado || cheia || (limita && n > this.sobra + 0.01) ? "#f87171" : "#f3d58a";
      c.setLineDash([6, 5]); this.linha(c, r?.pontos ? [...r.pontos.slice(0, -1).map(P), [x, y]] : [P(g.de), [x, y]], tom); c.setLineDash([]);
      this.rotulo(c, r?.barrado ? "Não há passagem" : cheia ? "Casa ocupada" : emMetros(n) + (limita ? ` de ${emMetros(this.sobra)}` : ""), x, y - r - 14, tom);
    }
    return anima;
  }
  /** Os nomes vão por último: embaixo da peça ou, se cobriria outra, em cima. Sem lugar, só o de quem importa. */
  porNomes(c) {
    const postos = [], todas = this.nomes;
    c.font = "600 12px Inter, system-ui, sans-serif";
    for (const n of todas.filter((x) => x.nome).sort((a, b) => b.vale - a.vale)) {
      const meia = c.measureText(n.nome).width / 2 + 6;
      const serve = (y) => postos.every((q) => Math.abs(q.x - n.x) >= q.meia + meia || Math.abs(q.y - y) >= 20)
        && todas.every((q) => q === n || Math.hypot(Math.max(0, Math.abs(q.x - n.x) - meia), Math.max(0, Math.abs(q.y - y) - 10)) >= q.r - 2);
      const y = [n.y + n.r + 12, n.y - n.r - 12].find(serve) ?? (n.vale > 2 ? n.y + n.r + 12 : null);
      if (y == null) continue;
      postos.push({ x: n.x, y, meia });
      this.rotulo(c, n.nome, n.x, y, n.cor);
    }
  }
  pintarGesto(c, P, casa, larg) {
    const g = this.gesto;
    if (this.poligono?.length) {
      const v = this.poligono.map(P);
      this.linha(c, [...v, ...(this.cursor ? [P(this.cursor)] : [])], "#f3d58a");
      for (const [x, y] of v) { c.fillStyle = "#f3d58a"; c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); }
    }
    if (["abrir", "cobrir"].includes(this.ferramenta) && this.cursor) {
      const [x, y] = P(this.cursor);
      c.strokeStyle = this.ferramenta === "abrir" ? "#f3d58a" : "#c4b5fd"; c.lineWidth = 2; c.beginPath(); c.arc(x, y, this.raio * larg, 0, 7); c.stroke();
    }
    if (this.ferramenta === "parede") {
      const q = this.gradeDasParedes, em = (x, y) => P([(x + (q.x || 0)) / q.casas, (y + (q.y || 0)) / q.casas / this.prop]);
      const riscar = (linhas, cor, esp) => { c.beginPath(); for (const t of linhas) { const [x, y] = t.slice(1).split(",").map(Number); c.moveTo(...em(x, y)); c.lineTo(...(t[0] === "v" ? em(x, y + 1) : em(x + 1, y))); } c.lineCap = "round"; c.lineWidth = esp; c.strokeStyle = cor; c.stroke(); };
      riscar(lerLinhas(this.dados?.desenho?.paredes?.linhas), "#f87171", 3);
      if (g?.tipo === "parede" && g.moveu) riscar(this.traco(g), "#f3d58a", 5);
    }
    if (!g) return false;
    if (g.tipo === "laco") this.linha(c, g.pontos.map(P), "#f3d58a");
    if (g.tipo === "pincel") {
      c.lineCap = c.lineJoin = "round"; c.globalAlpha = 0.35;
      this.linha(c, g.pontos.length > 1 ? g.pontos.map(P) : [P(g.pontos[0]), P(g.pontos[0]).map((n) => n + 0.1)], g.abre ? "#f3d58a" : "#0b0714", this.raio * 2 * larg);
      c.globalAlpha = 1;
    }
    if (g.tipo === "regua") {
      const [a, b] = [P(g.de), P(g.ate)];
      this.linha(c, [a, b], "#f3d58a", 3);
      this.rotulo(c, emMetros(metros(g.de, g.ate, this.grade, this.prop)), b[0], b[1] - 18, "#f3d58a");
    }
    if (g.tipo === "area") this.area(c, { forma: this.forma, x: g.de[0], y: g.de[1], metros: this.tamanho, angulo: this.angulo(g) }, P, casa);
    if (g.tipo === "moverArea") this.area(c, { ...g.area, x: g.ate[0], y: g.ate[1] }, P, casa);
    if (g.tipo === "grade") {
      const [a, b] = [P(g.de), P(g.ate)], n = Math.max(1, Math.round(this.casasDoGesto || 5)), l = (b[0] - a[0]) / n;
      c.strokeStyle = "#f3d58a"; c.lineWidth = 1.5; c.beginPath();
      for (let i = 0; i <= n; i++) { c.moveTo(a[0] + l * i, a[1]); c.lineTo(a[0] + l * i, a[1] + Math.abs(l)); }
      c.moveTo(a[0], a[1]); c.lineTo(b[0], a[1]); c.stroke();
      this.rotulo(c, `${n} casas`, b[0], a[1] - 16, "#f3d58a");
    }
    return false;
  }
}
