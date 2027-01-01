/* Desenha o mapa numa tela, visto de cima. Tudo é feito por código, sem imagem de ninguém.
   As medidas são em casas; a tela é ampliada para cada casa ter `P` pontos. */

import { contornos, medida, sorte } from "./gerar.js";
import { COPAS, OBJETOS, arvore } from "./objetos.js";
import { divisorias } from "./construcoes.js";

/* [matiz, saturação, luz] */
const CORES = {
  P: { rocha: [262, 18, 11], traco: [262, 14, 24], parede: [30, 9, 38], chao: [34, 14, 56], junta: [30, 14, 30], musgo: [95, 26, 34], agua: [198, 48, 36], brilho: "255 190 110" },
  C: { rocha: [222, 18, 10], traco: [220, 14, 23], parede: [215, 8, 35], chao: [150, 5, 47], junta: [190, 10, 23], musgo: [150, 22, 28], agua: [178, 40, 28], brilho: "255 205 130" },
  E: { rocha: [130, 16, 9], traco: [120, 12, 21], parede: [70, 13, 32], chao: [72, 14, 45], junta: [85, 18, 21], musgo: [90, 40, 28], agua: [84, 34, 19], brilho: "230 220 120" },
  G: { rocha: [215, 32, 15], traco: [208, 30, 31], parede: [203, 28, 68], chao: [202, 32, 78], junta: [208, 26, 56], musgo: [195, 50, 88], agua: [200, 62, 46], brilho: "255 200 130" },
};
/* Ao ar livre: mata é o chão debaixo das árvores fechadas; margem é a beira do rio. */
Object.assign(CORES, {
  V: { chao: [90, 30, 34], mata: [120, 32, 11], capim: [86, 38, 42], terra: [32, 28, 42], margem: [40, 24, 38], agua: [200, 42, 38], parede: [35, 6, 46], junta: [30, 18, 22], brilho: "255 205 130" },
  O: { chao: [52, 32, 35], mata: [28, 32, 12], capim: [44, 48, 44], terra: [28, 30, 37], margem: [32, 24, 34], agua: [198, 34, 35], parede: [30, 6, 46], junta: [26, 20, 20], brilho: "255 195 120" },
  N: { chao: [208, 26, 84], mata: [212, 24, 32], capim: [200, 14, 62], terra: [28, 14, 62], margem: [208, 24, 72], agua: [202, 50, 58], parede: [208, 8, 58], junta: [212, 18, 46], brilho: "255 190 110", gelo: true },
  S: { chao: [140, 13, 27], mata: [165, 22, 7], capim: [130, 14, 30], terra: [32, 15, 26], margem: [80, 14, 20], agua: [112, 24, 17], parede: [160, 5, 34], junta: [150, 14, 12], brilho: "255 185 100", noite: true },
});
/* Dentro de casa: chão é a tábua; laje, o piso da cozinha; capim e terra, o lado de fora. */
Object.assign(CORES, {
  R: { chao: [29, 38, 40], laje: [32, 8, 50], parede: [30, 16, 34], junta: [26, 40, 17], capim: [88, 32, 33], terra: [32, 26, 42], brilho: "255 200 120" },
  L: { chao: [17, 44, 31], laje: [215, 12, 66], parede: [36, 20, 52], junta: [16, 45, 13], capim: [98, 32, 31], terra: [38, 10, 58], brilho: "255 210 140" },
  B: { chao: [32, 15, 31], laje: [60, 6, 36], parede: [40, 7, 28], junta: [30, 18, 11], capim: [72, 18, 27], terra: [34, 14, 31], brilho: "215 215 150" },
});
/** O calçamento da cidade em cada estação. */
const RUA = { V: [36, 9, 55], O: [30, 12, 49], N: [210, 14, 78], S: [225, 8, 33] };
const TELHAS = [[12, 46, 40], [20, 34, 34], [215, 16, 38], [36, 36, 43], [355, 30, 34]];
const cor = ([a, s, l], dl = 0, op = 1) => `hsl(${a} ${s}% ${Math.min(97, Math.max(2, l + dl))}% / ${op})`;

/** A largura da imagem fica até 2400 pontos, com um número inteiro de pontos por casa: a grade da mesa cai certinha. */
export const pontosPorCasa = (m) => Math.min(96, Math.floor(2400 / m.L));
const tela = (l, a) => Object.assign(document.createElement("canvas"), { width: l, height: a });

/** Um número fixo para cada lugar do mapa, para mexer numa porta não mudar o resto do desenho. */
function acaso(semente) {
  const s0 = Math.floor(sorte(semente)() * 1e9);
  return (x, y, k = 0) => { let n = Math.imul(x * 73856093 ^ y * 19349663 ^ k * 83492791 ^ s0, 1540483477); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
}
/** Manchas suaves, em preto ou branco transparente. */
function manchas(L, A, ac, k, forca) {
  const n = 5, t = tela(L * n, A * n), c = t.getContext("2d"), im = c.createImageData(t.width, t.height), curva = (v) => v * v * (3 - 2 * v);
  const ruido = (x, y, q) => { const a = Math.floor(x), b = Math.floor(y), u = curva(x - a), v = curva(y - b); return (ac(a, b, q) * (1 - u) + ac(a + 1, b, q) * u) * (1 - v) + (ac(a, b + 1, q) * (1 - u) + ac(a + 1, b + 1, q) * u) * v; };
  for (let y = 0, i = 0; y < t.height; y++) for (let x = 0; x < t.width; x++, i += 4) {
    const p = x / n, q = y / n, v = ruido(p / 5, q / 5, k) * 0.5 + ruido(p / 2, q / 2, k + 1) * 0.3 + ruido(p * 1.4, q * 1.4, k + 2) * 0.2 - 0.5;
    im.data[i] = im.data[i + 1] = im.data[i + 2] = v > 0 ? 255 : 0;
    im.data[i + 3] = Math.min(255, Math.abs(v) * 510 * forca);
  }
  c.putImageData(im, 0, 0);
  return t;
}

/* ---------- Contornos bonitos ---------- */

/** Corta os cantos marcados. Os de sala quadrada ficam retos. */
function arredondar(v, vezes) {
  for (let k = 0; k < vezes; k++) v = v.flatMap((p, i) => {
    if (!p[2]) return [p];
    // Perto de um canto reto o corte é curto, para não entortar a parede do corredor.
    const a = v[(i || v.length) - 1], b = v[(i + 1) % v.length], parte = (o) => (o[2] ? 0.25 : Math.min(0.5, 0.6 / (Math.hypot(o[0] - p[0], o[1] - p[1]) || 1))), q = parte(a), w = parte(b);
    return [[p[0] + (a[0] - p[0]) * q, p[1] + (a[1] - p[1]) * q, 1], [p[0] + (b[0] - p[0]) * w, p[1] + (b[1] - p[1]) * w, 1]];
  });
  return v;
}
function voltasDoChao(m, ac) {
  const voltas = contornos((x, y) => m.regiao[y * m.L + x] >= 0, m.L, m.A);
  if (m.tipo === "C") return voltas.map((v) => arredondar(v.map(([x, y]) => [x + (ac(x, y, 60) - 0.5) * 0.55, y + (ac(x, y, 61) - 0.5) * 0.55, 1]), 3));
  // Só arredonda onde todas as casas em volta do canto são de sala redonda.
  const macio = (x, y) => [[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]].every(([a, b]) => { const n = m.regiao[b * m.L + a]; return !(n >= 0) || m.salas[n].suave; });
  // A boca de um corredor também conta como canto, para a curva da sala parar ali.
  const boca = (x, y) => new Set([[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]].map(([a, b]) => m.regiao[b * m.L + a]).filter((n) => n >= 0)).size > 1;
  const reto = (v, i) => { const p = v[i], a = v[(i || v.length) - 1], b = v[(i + 1) % v.length]; return (p[0] - a[0]) * (b[1] - p[1]) === (p[1] - a[1]) * (b[0] - p[0]); };
  // Os cantos para dentro de uma sala redonda somem: os degraus viram uma linha só.
  const paraDentro = (v, i) => { const p = v[i], a = v[(i || v.length) - 1], b = v[(i + 1) % v.length]; return (p[0] - a[0]) * (b[1] - p[1]) < (p[1] - a[1]) * (b[0] - p[0]); };
  return voltas.map((v) => arredondar(v.filter(([x, y], i) => !reto(v, i) || boca(x, y)).map(([x, y], i, q) => [x, y, macio(x, y) ? 1 : 0, paraDentro(q, i)]).filter((p) => !(p[2] && p[3])), 2));
}
const caminho = (voltas) => { const p = new Path2D(); for (const v of voltas) { v.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); } return p; };
/** Anda pela volta em passos iguais: devolve [x, y, direção]. */
function* andar(v, passo) {
  let resto = passo / 2;
  for (let i = 0; i < v.length; i++) {
    const a = v[i], b = v[(i + 1) % v.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]), g = Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (; resto <= d; resto += passo) yield [a[0] + ((b[0] - a[0]) * resto) / d, a[1] + ((b[1] - a[1]) * resto) / d, g];
    resto -= d;
  }
}

/* ---------- O fundo: rocha, paredes e chão ---------- */

function pintarFundo(m, P) {
  const { L, A } = m, t = tela(L * P, A * P), c = t.getContext("2d"), T = CORES[m.tema], ac = acaso(m.codigo), voltas = voltasDoChao(m, ac), chao = caminho(voltas), cav = m.tipo === "C";
  const riscar = (cor, l, f) => { c.strokeStyle = cor; c.lineWidth = l; c.beginPath(); f(); c.stroke(); };
  const chaoEm = (x, y) => x >= 0 && y >= 0 && x < L && y < A && m.regiao[Math.floor(y) * L + Math.floor(x)] >= 0;
  c.scale(P, P);
  c.lineCap = c.lineJoin = "round";
  c.fillStyle = cor(T.rocha);
  c.fillRect(0, 0, L, A);
  c.drawImage(manchas(L, A, ac, 10, 0.07), 0, 0, L, A);

  // Hachuras na rocha em volta das paredes, como num mapa feito à pena.
  for (let y = 0; y < A * 2; y++) for (let x = 0; x < L * 2; x++) {
    const px = x / 2 + 0.25, py = y / 2 + 0.25;
    if (chaoEm(px, py)) continue;
    let perto = 9;
    for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) if (chaoEm(px + a * 0.5, py + b * 0.5)) perto = Math.min(perto, Math.hypot(a, b) / 2);
    if (perto > 1.1 || ac(x, y, 1) < (perto - 0.6) * 0.8) continue;
    const g = ac(x, y, 2) * 3.14, cx = px + (ac(x, y, 3) - 0.5) * 0.3, cy = py + (ac(x, y, 4) - 0.5) * 0.3, [dx, dy] = [Math.cos(g), Math.sin(g)];
    riscar(cor(T.traco, 0, 0.75), 0.035, () => { for (let k = -1; k < 2; k++) { const q = 0.3 * (0.8 + ac(x, y, 5 + k) * 0.4); c.moveTo(cx - dy * k * 0.14 - dx * q, cy + dx * k * 0.14 - dy * q); c.lineTo(cx - dy * k * 0.14 + dx * q, cy + dx * k * 0.14 + dy * q); } });
  }

  // A parede: uma faixa em volta do chão, feita de blocos na masmorra e de rocha bruta na caverna.
  c.strokeStyle = cor(T.rocha, -7);
  c.lineWidth = cav ? 0.95 : 0.78;
  c.stroke(chao);
  c.strokeStyle = cor(T.parede, cav ? -16 : -14);
  c.lineWidth = cav ? 0.78 : 0.66;
  c.stroke(chao);
  voltas.forEach((v, n) => {
    let k = 0;
    if (cav) for (const [x, y, g] of andar(v, 0.3)) {
      k++;
      const fora = 0.1 + ac(k, n, 20) * 0.17, px = x + Math.sin(g) * fora, py = y - Math.cos(g) * fora, raio = 0.13 + ac(k, n, 21) * 0.12;
      c.beginPath();
      for (let q = 0; q < 6; q++) { const a = q * 1.047 + ac(k, n, 22), d = raio * (0.75 + ac(k, q, 23) * 0.45); c.lineTo(px + Math.cos(a) * d, py + Math.sin(a) * d); }
      c.closePath();
      c.fillStyle = cor(T.parede, ac(k, n, 24) * 14 - 9);
      c.fill();
    } else for (const [x, y, g] of andar(v, 0.46)) {
      k++;
      c.save();
      c.translate(x, y);
      c.rotate(g);
      c.beginPath();
      c.roundRect(-0.21, -0.31, 0.42, 0.33, 0.04);
      c.fillStyle = cor(T.parede, ac(k, n, 24) * 12 - 4);
      c.fill();
      riscar(cor(T.parede, 20, 0.5), 0.03, () => { c.moveTo(-0.17, -0.285); c.lineTo(0.17, -0.285); });
      c.restore();
    }
  });

  // Tudo daqui para baixo fica dentro do chão.
  c.save();
  c.clip(chao);
  c.fillStyle = cor(cav ? T.chao : T.junta, cav ? -12 : 0);
  c.fillRect(0, 0, L, A);
  for (let y = 0; y < A; y++) for (let x = 0; x < L; x++) {
    // A borda das salas redondas passa um pouco da casa: as vizinhas também ganham piso.
    if (![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => chaoEm(x + a, y + b))) continue;
    if (cav) {
      for (let k = 0; k < 4; k++) if (ac(x, y, 30 + k) < 0.45) { c.beginPath(); c.ellipse(x + ac(x, y, 34 + k), y + ac(x, y, 38 + k), 0.04 + ac(x, y, 42 + k) * 0.09, 0.03 + ac(x, y, 46 + k) * 0.06, ac(x, y, 50 + k) * 3, 0, 7); c.fillStyle = cor(T.chao, ac(x, y, 54 + k) * 22 - 20, 0.8); c.fill(); }
    } else {
      const corredor = chaoEm(x, y) && m.salas[m.regiao[y * L + x]].corredor, s = ac(x, y, 30);
      const lajes = s < (corredor ? 0.1 : 0.45) ? [[0, 0, 1, 1]] : s < (corredor ? 0.3 : 0.64) ? [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]] : s < (corredor ? 0.5 : 0.83) ? [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]] : [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]];
      lajes.forEach(([a, b, w, h], k) => {
        const px = x + a + 0.025, py = y + b + 0.025, pw = w - 0.05, ph = h - 0.05;
        c.beginPath();
        c.roundRect(px, py, pw, ph, 0.05);
        c.fillStyle = cor(T.chao, ac(x, y, 31 + k) * 9 - (corredor ? 9 : 4.5));
        c.fill();
        riscar("rgb(255 255 255 / .16)", 0.03, () => { c.moveTo(px + 0.03, py + ph - 0.05); c.lineTo(px + 0.03, py + 0.03); c.lineTo(px + pw - 0.05, py + 0.03); });
        riscar("rgb(0 0 0 / .2)", 0.03, () => { c.moveTo(px + pw - 0.02, py + 0.05); c.lineTo(px + pw - 0.02, py + ph - 0.02); c.lineTo(px + 0.05, py + ph - 0.02); });
      });
    }
    if (ac(x, y, 70) < 0.1) riscar(cor(T.junta, cav ? 4 : 0, 0.75), 0.03, () => { let px = x + ac(x, y, 71), py = y + ac(x, y, 72), g = ac(x, y, 73) * 6; c.moveTo(px, py); for (let k = 0; k < 4; k++) { g += (ac(x, y, 74 + k) - 0.5) * 1.6; c.lineTo((px += Math.cos(g) * 0.2), (py += Math.sin(g) * 0.2)); } });
    if (ac(x, y, 80) < 0.13) for (let k = 0; k < 9; k++) { c.beginPath(); c.arc(x + 0.5 + (ac(x, y, 81 + k) - 0.5) * 1.1, y + 0.5 + (ac(x, y, 91 + k) - 0.5) * 1.1, 0.05 + ac(x, y, 101 + k) * 0.1, 0, 7); c.fillStyle = cor(T.musgo, ac(x, y, 111 + k) * 10 - 5, 0.32); c.fill(); }
  }
  c.drawImage(manchas(L, A, ac, 200, cav ? 0.3 : 0.2), 0, 0, L, A);

  // Esgoto: um canal no meio dos corredores.
  if (!cav && m.tema === "E") for (const [l, k] of [[0.52, cor(T.junta, -10)], [0.4, cor(T.agua)], [0.1, cor(T.agua, 14, 0.5)]]) riscar(k, l, () => {
    for (let y = 0; y < A; y++) for (let x = 0; x < L; x++) if (chaoEm(x, y) && m.salas[m.regiao[y * L + x]].corredor) for (const [a, b] of [[1, 0], [0, 1]]) if (chaoEm(x + a, y + b) && m.salas[m.regiao[(y + b) * L + x + a]].corredor) { c.moveTo(x + 0.5, y + 0.5); c.lineTo(x + a + 0.5, y + b + 0.5); }
  });

  if (m.rio) pintarRio(c, m, T, ac, m.tema === "G");
  pintarPocas(c, m, T, ac);
  for (const p of m.pontes || []) pintarPonte(c, p, T, ac);

  // A sombra que a parede joga no chão, vinda de cima e da esquerda.
  const fora = new Path2D();
  fora.rect(-2, -2, L + 4, A + 4);
  fora.addPath(chao);
  for (const [dx, dy, b, o] of [[0.13, 0.17, 0.3, 0.6], [0, 0, 0.7, 0.55]]) {
    Object.assign(c, { shadowColor: `rgb(8 4 14 / ${o})`, shadowBlur: b * P, shadowOffsetX: dx * P, shadowOffsetY: dy * P, fillStyle: "#000" });
    c.fill(fora, "evenodd");
  }
  c.restore();
  c.strokeStyle = cor(T.junta, m.tema === "G" ? -26 : -16);
  c.lineWidth = 0.07;
  c.stroke(chao);
  return { fundo: t, chao };
}

/* ---------- Água, pontes e trilhas ---------- */

const riscar = (c, cor, l, f) => { c.strokeStyle = cor; c.lineWidth = l; c.beginPath(); f(); c.stroke(); };
function pintarPocas(c, m, T, ac) {
  const { L, A } = m;
  for (const p of m.pocas) {
    const tem = new Set(p.casas), v = contornos((x, y) => tem.has(y * L + x), L, A).map((q) => arredondar(q.map(([x, y]) => [x + (ac(x, y, 62) - 0.5) * 0.4, y + (ac(x, y, 63) - 0.5) * 0.4, 1]), 3)), q = caminho(v), gelo = p.tipo === "gelo", fundo = p.tipo === "abismo";
    c.strokeStyle = m.fora ? cor(T.margem) : cor(gelo ? T.chao : T.junta, gelo ? 10 : -6);
    c.lineWidth = 0.26;
    c.stroke(q);
    c.save();
    c.clip(q);
    c.fillStyle = fundo ? "#050308" : gelo ? "hsl(196 62% 78%)" : cor(T.agua, 6);
    c.fillRect(0, 0, L, A);
    // Cada faixa para dentro é mais funda.
    if (!gelo) for (const [l, o] of [[1.9, 0.22], [1.2, 0.22], [0.6, 0.3]]) { c.strokeStyle = fundo ? cor(T.parede, -8, o) : cor(T.agua, 16, o); c.lineWidth = l; c.stroke(q); }
    if (!fundo) for (const k of p.casas) { const x = k % L, y = Math.floor(k / L); if (ac(x, y, 120) < 0.6) { const a = x + ac(x, y, 121) * 0.5, b = y + 0.2 + ac(x, y, 122) * 0.6; riscar(c, gelo ? "rgb(255 255 255 / .75)" : cor(T.agua, 32, 0.55), 0.035, () => { c.moveTo(a, b); if (gelo) { c.lineTo(a + 0.45, b - 0.3); c.moveTo(a + 0.2, b + 0.1); c.lineTo(a + 0.42, b - 0.05); } else c.quadraticCurveTo(a + 0.22, b - 0.12, a + 0.45, b); }); } }
    c.restore();
  }
}

/** Uma faixa de beira irregular ao longo de uma linha. */
function faixa(pontos, raio, ac, k) {
  const p = new Path2D();
  pontos.forEach(([x, y], i) => { if (i % 2) return; const q = raio * (0.86 + ac(i, k, 140) * 0.3); p.moveTo(x + q, y); p.arc(x, y, q, 0, 7); });
  return p;
}
const linha = (c, v, lado = 0) => v.forEach(([x, y], i) => { const a = v[Math.max(0, i - 2)], b = v[Math.min(v.length - 1, i + 2)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; c.lineTo(x - ((b[1] - a[1]) / d) * lado, y + ((b[0] - a[0]) / d) * lado); });
function pintarRio(c, m, T, ac, gelo) {
  const { pontos: v, largura } = m.rio, raio = largura / 2;
  c.fillStyle = m.fora ? cor(T.margem) : cor(T.junta, -6);
  c.fill(faixa(v, raio + 0.28, ac, 1));
  c.fillStyle = gelo ? "hsl(200 52% 72%)" : cor(T.agua, 8);
  c.fill(faixa(v, raio, ac, 2));
  c.lineCap = "round";
  for (const [l, o] of [[1.35, 0.35], [0.7, 0.4]]) riscar(c, gelo ? `hsl(202 56% 62% / ${o})` : cor(T.agua, -5, o), largura * l * 0.6, () => linha(c, v));
  // A correnteza, ou as rachaduras do gelo.
  for (let i = 4; i < v.length - 5; i += 2) {
    if (ac(i, 3, 141) > 0.55) continue;
    const [x, y] = v[i], [p, q] = v[i + 4], d = Math.hypot(p - x, q - y) || 1, lado = (ac(i, 4, 142) - 0.5) * largura * 0.8, nx = (-(q - y) / d) * lado, ny = ((p - x) / d) * lado;
    if (gelo) riscar(c, "rgb(255 255 255 / .7)", 0.035, () => { c.moveTo(x + nx, y + ny); c.lineTo(x + nx + (ac(i, 5, 143) - 0.5) * 0.9, y + ny + (ac(i, 6, 144) - 0.5) * 0.9); });
    else riscar(c, cor(T.agua, 30, 0.5), 0.035, () => { c.moveTo(x + nx, y + ny); c.quadraticCurveTo((x + p) / 2 + nx * 1.12, (y + q) / 2 + ny * 1.12, p + nx, q + ny); });
  }
  for (let i = 0; i < v.length; i += 3) for (const lado of [-1, 1]) if (ac(i, lado + 7, 145) < 0.3) {
    const [x, y] = v[i], [p, q] = v[Math.min(v.length - 1, i + 1)], d = Math.hypot(p - x, q - y) || 1, k = (raio + 0.12) * lado, t = 0.07 + ac(i, lado, 146) * 0.11, a = x - ((q - y) / d) * k, b = y + ((p - x) / d) * k;
    c.beginPath(); c.ellipse(a + 0.03, b + 0.05, t, t * 0.8, 0, 0, 7); c.fillStyle = "rgb(0 0 0 / .35)"; c.fill();
    c.beginPath(); c.ellipse(a, b, t, t * 0.8, ac(i, 1, 147) * 3, 0, 7); c.fillStyle = cor(T.parede, ac(i, lado, 148) * 14 - 4); c.fill();
  }
}
/** A ponte segue a trilha: x é o sentido de quem passa. */
function pintarPonte(c, p, T, ac) {
  const k = Math.floor(p.x * 9), n = Math.floor(p.y * 9), [a, b] = [p.comp / 2, p.larg / 2];
  c.save();
  c.translate(p.x, p.y);
  c.rotate(p.giro);
  if (p.tipo === "pedras") {
    const q = Math.max(3, Math.round(p.comp / 0.62));
    for (let i = 0; i < q; i++) { const x = -a + 0.3 + (i * (p.comp - 0.6)) / (q - 1), y = (ac(k, i, 150) - 0.5) * 0.34, t = 0.22 + ac(k, i, 151) * 0.06; for (const [d, tom] of [[0.05, "rgb(0 0 0 / .45)"], [0, cor(T.parede, 2)], [-0.03, cor(T.parede, 14)]]) { c.beginPath(); c.ellipse(x + d, y + d * 1.4, t * (d < 0 ? 0.72 : 1), t * (d < 0 ? 0.6 : 0.84), ac(k, i, 152), 0, 7); c.fillStyle = tom; c.fill(); } }
    return c.restore();
  }
  c.fillStyle = "rgb(0 0 0 / .4)";
  c.fillRect(-a + 0.08, -b + 0.14, p.comp, p.larg);
  const pedra = p.tipo === "pedra", tabua = pedra ? 0.46 : 0.21;
  c.fillStyle = pedra ? cor(T.parede, -18) : "#2f1d0e";
  c.fillRect(-a, -b, p.comp, p.larg);
  for (let x = -a, i = 0; x < a - 0.05; x += tabua, i++) {
    const l = Math.min(tabua, a - x) - 0.035;
    if (pedra) for (let y = -b, j = 0; y < b - 0.05; y += 0.4, j++) { c.fillStyle = cor(T.parede, ac(i + k, j + n, 153) * 12 - 2); c.beginPath(); c.roundRect(x, y, l, Math.min(0.4, b - y) - 0.035, 0.04); c.fill(); }
    else { const s = (ac(i, k, 154) - 0.5) * 0.14; c.fillStyle = `hsl(28 36% ${30 + ac(i, n, 155) * 11}%)`; c.fillRect(x, -b + s, l, p.larg); riscar(c, "rgb(255 220 170 / .16)", 0.02, () => { c.moveTo(x + 0.03, -b + s); c.lineTo(x + 0.03, b + s); }); }
  }
  for (const y of [-b, b]) { c.fillStyle = pedra ? cor(T.parede, 10) : "#6d4a28"; c.beginPath(); c.roundRect(-a - 0.06, y - 0.08, p.comp + 0.12, 0.16, 0.05); c.fill(); riscar(c, "rgb(0 0 0 / .5)", 0.03, () => c.roundRect(-a - 0.06, y - 0.08, p.comp + 0.12, 0.16, 0.05)); }
  c.restore();
}

/* ---------- O fundo ao ar livre: capim, trilhas, rio e a mata em volta ---------- */

/** Devolve o chão e, à parte, as copas da mata fechada: elas ficam por cima dos objetos. */
function pintarAr(m, P) {
  const { L, A } = m, t = tela(L * P, A * P), c = t.getContext("2d"), T = CORES[m.tema], ac = acaso(m.codigo);
  const fechada = (x, y) => m.regiao[Math.min(A - 1, Math.max(0, y)) * L + Math.min(L - 1, Math.max(0, x))] < 0;
  c.scale(P, P);
  c.lineCap = c.lineJoin = "round";
  c.fillStyle = cor(T.chao);
  c.fillRect(0, 0, L, A);
  c.drawImage(manchas(L, A, ac, 10, m.tema === "N" ? 0.12 : 0.24), 0, 0, L, A);
  // A beira da mata: na borda do mapa a linha sai para fora, para não aparecer.
  const fora = (n, max) => (n <= 0 ? -3 : n >= max ? max + 3 : n), voltas = contornos((x, y) => m.regiao[y * L + x] >= 0, L, A).map((v) => arredondar(v.map(([x, y]) => [fora(x, L) + (ac(x, y, 60) - 0.5) * 0.6, fora(y, A) + (ac(x, y, 61) - 0.5) * 0.6, 1]), 3)), chao = caminho(voltas), mata = new Path2D(chao);
  mata.rect(-6, -6, L + 12, A + 12);
  for (const [b, o] of [[1.3, 0.55], [0.5, 0.9]]) { Object.assign(c, { fillStyle: cor(T.mata), shadowColor: cor(T.mata, 0, o), shadowBlur: b * P }); c.fill(mata, "evenodd"); }
  c.shadowColor = "transparent";
  // Tufos de capim, folhas secas e pedrinhas.
  for (let y = 0; y < A; y++) for (let x = 0; x < L; x++) {
    if (fechada(x, y)) continue;
    for (let k = 0; k < 6; k++) if (ac(x, y, 160 + k) < 0.42) {
      const a = x + ac(x, y, 170 + k), b = y + ac(x, y, 180 + k), h = 0.1 + ac(x, y, 190 + k) * 0.12;
      riscar(c, cor(T.capim, ac(x, y, 200 + k) * 16 - 7, 0.6), 0.028, () => { for (const d of [-0.07, 0, 0.07]) { c.moveTo(a + d * 0.4, b); c.lineTo(a + d, b - h * (d ? 0.75 : 1)); } });
    }
    const s = m.tema === "O" ? 5 : m.tema === "V" ? 1 : 0;
    for (let k = 0; k < s; k++) if (ac(x, y, 210 + k) < 0.5) { c.beginPath(); c.ellipse(x + ac(x, y, 220 + k), y + ac(x, y, 230 + k), 0.055, 0.03, ac(x, y, 240 + k) * 6, 0, 7); c.fillStyle = m.tema === "O" ? cor(COPAS.O[k % 3][1], 6 + ac(x, y, 250 + k) * 10, 0.85) : "rgb(240 235 200 / .5)"; c.fill(); }
  }
  // Trilhas e terra batida.
  const trilhas = m.trilhas || [];
  for (const [mais, dl, op] of [[0.24, 3, 0.4], [0, 0, 0.95]]) {
    const p = new Path2D();
    for (const q of trilhas) p.addPath(faixa(q.pontos, q.largura / 2 + mais, ac, 5));
    for (const q of m.terra || []) for (let k = 0; k < 40; k++) { const g = k * 2.4, d = Math.sqrt(k / 40) * q.raio, x = q.x + Math.cos(g) * d * 1.12, y = q.y + Math.sin(g) * d, w = q.raio * (0.24 + ac(k, 1, 156) * 0.12) + mais; p.moveTo(x + w, y); p.arc(x, y, w, 0, 7); }
    c.fillStyle = cor(T.terra, dl, op);
    c.fill(p);
    if (!mais) { c.save(); c.clip(p); c.drawImage(manchas(L, A, ac, 300, 0.42), 0, 0, L, A); c.restore(); }
  }
  for (const q of trilhas) {
    if (q.rodas) for (const lado of [-1, 1]) for (const [l, o] of [[0.24, 0.35], [0.1, 0.45]]) riscar(c, cor(T.terra, -13, o), l, () => linha(c, q.pontos, lado * q.largura * 0.24));
    q.pontos.forEach(([x, y], i) => { if (ac(i, 9, 157) < 0.3) { const g = ac(i, 10, 158) * 6.3, d = (q.largura / 2) * (0.5 + ac(i, 11, 159) * 0.6); c.beginPath(); c.ellipse(x + Math.cos(g) * d, y + Math.sin(g) * d, 0.05 + ac(i, 12, 159) * 0.04, 0.045, g, 0, 7); c.fillStyle = cor(T.parede, ac(i, 13, 159) * 16 - 4); c.fill(); } });
  }
  if (m.rio) pintarRio(c, m, T, ac, T.gelo);
  pintarPocas(c, m, T, ac);
  for (const p of m.pontes || []) pintarPonte(c, p, T, ac);

  // As copas. Cada uma cresce só até encostar no chão livre, para não tapar as casas de jogo.
  const copas = tela(t.width, t.height), k = copas.getContext("2d"), lista = [], modelos = COPAS[m.tema].flatMap((q, n) => [0, 1, 2, 3].map((v) => {
    const s = tela(Math.ceil(2.6 * P), Math.ceil(2.6 * P)), d = s.getContext("2d");
    d.scale(P, P);
    d.lineCap = d.lineJoin = "round";
    arvore(d, 1.3, 1.3, 1, q[0], q[1], sorte(`copa${m.tema}${n}${v}`), m.tema);
    return s;
  }));
  k.scale(P, P);
  for (let y = -1; y <= A; y++) for (let x = -1; x <= L; x++) if (fechada(x, y)) {
    const a = x + 0.5 + (ac(x, y, 62) - 0.5) * 0.7, b = y + 0.5 + (ac(x, y, 63) - 0.5) * 0.7;
    let livre = 9;
    for (let q = y - 2; q <= y + 2; q++) for (let p = x - 2; p <= x + 2; p++) if (!fechada(p, q)) livre = Math.min(livre, Math.hypot(Math.max(p - a, 0, a - p - 1), Math.max(q - b, 0, b - q - 1)));
    if (m.rio) for (const [p, q] of m.rio.pontos) livre = Math.min(livre, Math.hypot(p - a, q - b) - m.rio.largura / 2 - 0.1);
    const raio = Math.min(0.8 + ac(x, y, 64) * 0.55, livre + 0.36);
    if (raio > 0.4) lista.push([ac(x, y, 65), a, b, raio, modelos[Math.floor(ac(x, y, 66) * modelos.length)]]);
  }
  for (const [, a, b, raio, s] of lista.sort((p, q) => p[0] - q[0])) k.drawImage(s, a - 1.3 * raio, b - 1.3 * raio, 2.6 * raio, 2.6 * raio);
  return { fundo: t, copas };
}

/* ---------- Casa e cidade ---------- */

function capim(c, m, T, ac, aqui) {
  c.fillStyle = cor(T.capim, -4);
  c.fillRect(0, 0, m.L, m.A);
  c.drawImage(manchas(m.L, m.A, ac, 10, 0.24), 0, 0, m.L, m.A);
  for (let y = 0; y < m.A; y++) for (let x = 0; x < m.L; x++) if (aqui(x, y)) for (let k = 0; k < 6; k++) if (ac(x, y, 160 + k) < 0.42) {
    const a = x + ac(x, y, 170 + k), b = y + ac(x, y, 180 + k), h = 0.1 + ac(x, y, 190 + k) * 0.12;
    riscar(c, cor(T.capim, ac(x, y, 200 + k) * 16 - 3, 0.6), 0.028, () => { for (const d of [-0.07, 0, 0.07]) { c.moveTo(a + d * 0.4, b); c.lineTo(a + d, b - h * (d ? 0.75 : 1)); } });
  }
}
/** Pedras de calçamento, `n` por lado de casa. */
function calcar(c, x, y, n, tom, ac, k) {
  for (let q = 0; q < n * n; q++) { const t = 1 / n, j = ac(x * n + (q % n), y * n + Math.floor(q / n), k); c.beginPath(); c.roundRect(x + (q % n) * t + 0.02, y + Math.floor(q / n) * t + 0.02, t - 0.04, t - 0.04, 0.3 * t); c.fillStyle = cor(tom, j * 11 - 5); c.fill(); }
}
function pintarCasa(m, P) {
  const { L, A } = m, t = tela(L * P, A * P), c = t.getContext("2d"), T = CORES[m.tema], ac = acaso(m.codigo), sala = (x, y) => m.salas[m.regiao[y * L + x]], frente = m.salas[0].y;
  c.scale(P, P);
  c.lineCap = c.lineJoin = "round";
  capim(c, m, T, ac, (x, y) => sala(x, y).aberto);
  // A rua da frente e o caminho até a porta.
  const batido = new Path2D(), porta = m.portas.find((p) => p.em === "h" && p.y === frente), anda = Array.from({ length: L * 2 + 4 }, (_, i) => [i / 2 - 1, A - 1.1 + Math.sin(i * 0.21) * 0.18]);
  batido.addPath(faixa(anda, 0.95, ac, 5));
  if (porta) batido.addPath(faixa(Array.from({ length: 12 }, (_, i) => [porta.x + 0.5, frente + (i * (A - frente - 1)) / 11]), 0.55, ac, 6));
  c.fillStyle = cor(T.terra);
  c.fill(batido);
  c.save(); c.clip(batido); c.drawImage(manchas(L, A, ac, 300, 0.42), 0, 0, L, A); c.restore();
  for (const s of m.salas) if (!s.aberto) {
    c.save();
    c.beginPath(); c.rect(s.x, s.y, s.w, s.h); c.clip();
    c.fillStyle = cor(s.pedra ? T.laje : T.junta, s.pedra ? -22 : 0);
    c.fillRect(s.x, s.y, s.w, s.h);
    if (s.pedra) for (const k of s.casas) calcar(c, k % L, Math.floor(k / L), 2, T.laje, ac, 30);
    else for (let j = 0; j < s.h * 4; j++) for (let x = s.x - ac(s.x, s.y * 4 + j, 31) * 2, i = 0; x < s.x + s.w; i++) {
      const n = 1.2 + ac(i, s.y * 4 + j, 32 + s.x) * 1.6, y = s.y + j / 4, falta = m.tema === "B" && ac(i, s.y * 4 + j, 36 + s.x) < 0.05;
      if (!falta) { c.fillStyle = cor(T.chao, ac(i, s.y * 4 + j, 33 + s.x) * 10 - 5); c.fillRect(x + 0.015, y + 0.012, n - 0.03, 0.226); riscar(c, "rgb(0 0 0 / .13)", 0.014, () => { c.moveTo(x + 0.1, y + 0.08); c.lineTo(x + n - 0.15, y + 0.09); c.moveTo(x + 0.2, y + 0.16); c.lineTo(x + n - 0.1, y + 0.155); }); }
      x += n;
    }
    c.drawImage(manchas(L, A, ac, 200, m.tema === "B" ? 0.4 : 0.16), 0, 0, L, A);
    c.restore();
  }
  return { fundo: t };
}
/** As paredes de dentro de casa. Ficam fora do fundo guardado: pôr uma porta abre a parede ali. */
function pintarParedes(c, m, T, ac) {
  const v = [...divisorias(m)], traco = (dx) => { for (const d of v) { c.moveTo(d.x + dx, d.y + dx); c.lineTo(d.x + (d.em === "h" ? 1 : 0) + dx, d.y + (d.em === "v" ? 1 : 0) + dx); } };
  c.lineCap = "square";
  for (const [k, l, dx] of [["rgb(0 0 0 / .32)", 0.34, 0.09], [cor(T.junta, -4), 0.32, 0], [cor(T.parede), 0.23, 0], [cor(T.parede, 11), 0.07, -0.04]]) riscar(c, k, l, () => traco(dx));
  // Janelas com a cortina fechada, só para quem olha de cima.
  for (const d of v) if (d.fora && (d.x + d.y * 2) % 4 === 1 && ac(d.x, d.y, 91) < 0.75) {
    const [a, b] = d.em === "h" ? [1, 0] : [0, 1];
    for (const [k, l] of [["#2a1a0e", 0.3], [m.tema === "B" ? "#4b5152" : "#9fc4d6", 0.16]]) riscar(c, k, l, () => { c.lineCap = "butt"; c.moveTo(d.x + a * 0.22, d.y + b * 0.22); c.lineTo(d.x + a * 0.78, d.y + b * 0.78); });
  }
  c.lineCap = "round";
}
/** As ruas embaixo e, à parte, os telhados: eles cobrem o que passar por trás. */
function pintarCidade(m, P) {
  const { L, A } = m, t = tela(L * P, A * P), c = t.getContext("2d"), T = CORES[m.tema], ac = acaso(m.codigo), rua = RUA[m.tema];
  c.scale(P, P);
  c.lineCap = c.lineJoin = "round";
  capim(c, m, T, ac, (x, y) => m.regiao[y * L + x] < 0);
  for (const s of m.salas) {
    c.fillStyle = cor(rua, -20);
    c.fillRect(s.x, s.y, s.w, s.h);
    for (const k of s.casas) calcar(c, k % L, Math.floor(k / L), s.marca === "praca" ? 2 : 3, s.marca === "praca" ? [rua[0], rua[1] + 3, rua[2] + 6] : rua, ac, 30);
  }
  c.drawImage(manchas(L, A, ac, 200, 0.26), 0, 0, L, A);
  const cima = tela(t.width, t.height), k = cima.getContext("2d");
  k.scale(P, P);
  k.lineCap = k.lineJoin = "round";
  for (const q of m.quintais) {
    riscar(c, "#4a3018", 0.1, () => c.rect(q.x + 0.15, q.y + 0.15, q.w - 0.3, q.h - 0.3));
    for (let y = q.y; y + 1.9 < q.y + q.h; y += 2) for (let x = q.x; x + 1.9 < q.x + q.w; x += 2) { const [jeito, tom] = COPAS[m.tema][Math.floor(ac(x, y, 92) * COPAS[m.tema].length)]; arvore(k, x + 1 + (ac(x, y, 93) - 0.5) * 0.3, y + 1, 0.72 + ac(x, y, 94) * 0.2, jeito, tom, sorte(`q${m.codigo}${x},${y}`), m.tema); }
  }
  for (const p of m.predios) {
    const neve = m.tema === "N", tom = TELHAS[p.cor], b = 0.1, x = p.x + b, y = p.y + b, w = p.w - 2 * b, h = p.h - 2 * b, e = Math.min(w, h) / 2;
    Object.assign(k, { shadowColor: "rgb(0 0 0 / .6)", shadowBlur: 0.35 * P, shadowOffsetX: 0.14 * P, shadowOffsetY: 0.2 * P, fillStyle: cor(tom, -16) });
    k.fillRect(x, y, w, h);
    k.shadowColor = "transparent";
    // Quatro águas: a cumeeira corre pelo lado maior, e a luz vem de cima e da esquerda.
    const [m1, m2] = p.deitado ? [[x + e, y + h / 2], [x + w - e, y + h / 2]] : [[x + w / 2, y + e], [x + w / 2, y + h - e]], [q1, q2, q3, q4] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    const aguas = p.deitado ? [[[q1, q2, m2, m1], 7, 0], [[q2, q3, m2], -5, 1], [[q3, q4, m1, m2], -9, 0], [[q4, q1, m1], 3, 1]] : [[[q1, q2, m1], 7, 0], [[q2, q3, m2, m1], -6, 1], [[q3, q4, m2], -9, 0], [[q4, q1, m1, m2], 3, 1]];
    for (const [v, dl, emPe] of aguas) {
      const f = new Path2D(); v.forEach(([a, d], i) => (i ? f.lineTo(a, d) : f.moveTo(a, d))); f.closePath();
      k.fillStyle = cor(tom, dl); k.fill(f);
      k.save(); k.clip(f);
      for (let i = 0; i < (emPe ? w : h) * 4; i++) { riscar(k, cor(tom, dl - 9, 0.7), 0.035, () => { if (emPe) { k.moveTo(x + i / 4, y); k.lineTo(x + i / 4, y + h); } else { k.moveTo(x, y + i / 4); k.lineTo(x + w, y + i / 4); } }); for (let j = 0; j < (emPe ? h : w) * 3; j++) if (ac(p.x * 50 + i, p.y * 50 + j, 95) < 0.35) { k.fillStyle = cor(tom, dl + ac(i, j, 96) * 12 - 6, 0.6); emPe ? k.fillRect(x + i / 4, y + j / 3, 0.25, 0.32) : k.fillRect(x + j / 3, y + i / 4, 0.32, 0.25); } }
      if (neve) { k.fillStyle = `rgb(240 246 252 / ${0.62 + dl * 0.02})`; k.fill(f); }
      k.restore();
    }
    riscar(k, cor(tom, neve ? 30 : 14), 0.09, () => { k.moveTo(...m1); k.lineTo(...m2); });
    riscar(k, cor(tom, -8, 0.8), 0.05, () => { for (const [a, d] of p.deitado ? [[q1, m1], [q4, m1], [q2, m2], [q3, m2]] : [[q1, m1], [q2, m1], [q3, m2], [q4, m2]]) { k.moveTo(...a); k.lineTo(...d); } k.rect(x, y, w, h); });
    if (p.chamine) { const a = x + w * (0.3 + ac(p.x, p.y, 97) * 0.4) - 0.2, d = y + h * 0.3; k.fillStyle = "rgb(0 0 0 / .4)"; k.fillRect(a + 0.08, d + 0.1, 0.42, 0.42); k.fillStyle = "#7b6a60"; k.fillRect(a, d, 0.42, 0.42); k.fillStyle = "#1d1614"; k.fillRect(a + 0.1, d + 0.1, 0.22, 0.22); }
    if (p.porta) { k.save(); k.translate(p.porta[0], p.porta[1]); k.rotate((p.porta[2] * Math.PI) / 2); k.fillStyle = "#3a2412"; k.fillRect(-0.34, -0.16, 0.68, 0.26); k.fillStyle = "#a06a36"; k.fillRect(-0.28, -0.1, 0.56, 0.15); k.restore(); }
  }
  return { fundo: t, copas: cima };
}

/* ---------- O que fica por cima ---------- */

function pintarPorta(c, p, T, ac) {
  c.save();
  c.translate(p.x + (p.em === "v" ? 0 : 0.5), p.y + (p.em === "v" ? 0.5 : 0));
  if (p.em === "h") c.rotate(Math.PI / 2);
  if (p.tipo === "secreta") { // para quem não sabe, é só parede
    c.sombra(true);
    c.fillStyle = cor(T.parede, -14);
    c.fillRect(-0.33, -0.56, 0.66, 1.12);
    c.sombra(false);
    for (let k = 0; k < 6; k++) { c.beginPath(); c.roundRect(k % 2 ? 0.02 : -0.31, -0.51 + Math.floor(k / 2) * 0.35, 0.29, 0.31, 0.04); c.fillStyle = cor(T.parede, ac(p.x, p.y, 130 + k) * 12 - 4); c.fill(); }
    return c.restore();
  }
  c.sombra(true);
  c.fillStyle = cor(T.parede, 6);
  for (const y of [-0.53, 0.37]) { c.beginPath(); c.roundRect(-0.2, y, 0.4, 0.16, 0.03); c.fill(); }
  if (p.tipo === "porta") {
    c.beginPath();
    c.roundRect(-0.1, -0.38, 0.2, 0.76, 0.03);
    c.fillStyle = "#875326";
    c.fill();
    c.sombra(false);
    c.strokeStyle = "#2c1809";
    c.lineWidth = 0.04;
    c.stroke();
    c.fillStyle = "#4b4e54";
    for (const y of [-0.27, 0.19]) c.fillRect(-0.1, y, 0.2, 0.07);
    c.fillStyle = "#e6c469";
    c.beginPath(); c.arc(0, 0.06, 0.045, 0, 7); c.fill();
  } else {
    c.strokeStyle = "#30343a";
    c.lineWidth = 0.07;
    c.beginPath(); c.moveTo(0, -0.38); c.lineTo(0, 0.38); c.stroke();
    c.sombra(false);
    c.fillStyle = "#98a2ac";
    for (let y = -0.32; y < 0.34; y += 0.16) { c.beginPath(); c.arc(0, y, 0.055, 0, 7); c.fill(); }
  }
  c.sombra(false);
  c.restore();
}

/** A imagem inteira. O fundo é guardado: mudar uma porta não o refaz. */
let guardado = {};
export function desenhar(m) {
  const P = pontosPorCasa(m), T = CORES[m.tema];
  if (guardado.regiao !== m.regiao) guardado = { regiao: m.regiao, ...(m.predios ? pintarCidade : m.dentro ? pintarCasa : m.fora ? pintarAr : pintarFundo)(m, P) };
  const t = tela(m.L * P, m.A * P), c = t.getContext("2d"), ac = acaso(m.codigo);
  c.drawImage(guardado.fundo, 0, 0);
  c.scale(P, P);
  c.lineCap = c.lineJoin = "round";
  c.sombra = (sim) => Object.assign(c, sim ? { shadowColor: "rgb(0 0 0 / .6)", shadowBlur: 0.14 * P, shadowOffsetX: 0.05 * P, shadowOffsetY: 0.08 * P } : { shadowColor: "transparent", shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0 });
  // O tapete vai embaixo de tudo; as copas, por cima.
  const altura = (o) => (o.tipo === "tapete" ? 0 : OBJETOS[o.tipo].alto ? 2 : 1), emOrdem = [...m.objetos].sort((a, b) => altura(a) - altura(b)), meio = (o) => { const [w, h] = medida(o); return [o.x + w / 2, o.y + h / 2]; };
  for (const o of emOrdem) {
    c.save();
    c.translate(...meio(o));
    c.rotate((o.r * Math.PI) / 2);
    OBJETOS[o.tipo].des(c, sorte(`${m.codigo}${o.tipo}${o.x},${o.y}`), m.tema);
    c.restore();
  }
  if (m.dentro) pintarParedes(c, m, T, ac);
  for (const p of m.portas) if (p.tipo) pintarPorta(c, p, T, ac);
  if (guardado.copas) c.drawImage(guardado.copas, 0, 0, m.L, m.A);
  if (T.noite) { c.globalCompositeOperation = "multiply"; c.fillStyle = "hsl(215 38% 82%)"; c.fillRect(0, 0, m.L, m.A); c.globalCompositeOperation = "source-over"; }
  // A luz é somada à parte e recortada no chão e nas paredes: a rocha continua escura. Ao ar livre ela corre solta.
  const luzes = tela(m.L * 16, m.A * 16), l = luzes.getContext("2d");
  l.scale(16, 16);
  for (const o of m.objetos) {
    const { luz, fria } = OBJETOS[o.tipo];
    if (!luz) continue;
    const [x, y] = meio(o), g = l.createRadialGradient(x, y, 0, x, y, luz), q = fria ? "150 225 255" : T.brilho;
    g.addColorStop(0, `rgb(${q} / .85)`);
    g.addColorStop(1, `rgb(${q} / 0)`);
    l.fillStyle = g;
    l.fillRect(x - luz, y - luz, luz * 2, luz * 2);
  }
  // Um traço e o miolo juntos: por isso a forma vai pronta de outra tela.
  if (guardado.chao) {
    const forma = tela(luzes.width, luzes.height), f = forma.getContext("2d");
    f.scale(16, 16);
    f.lineJoin = "round";
    f.lineWidth = 0.66;
    f.fill(guardado.chao);
    f.stroke(guardado.chao);
    l.globalCompositeOperation = "destination-in";
    l.drawImage(forma, 0, 0, m.L, m.A);
  }
  c.globalCompositeOperation = "soft-light";
  c.drawImage(luzes, 0, 0, m.L, m.A);
  c.globalCompositeOperation = "source-over";
  return t;
}
