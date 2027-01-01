/* Os sete dados, feitos dos sólidos de verdade. Cada um é apoiado numa face e visto de lado, como numa mesa:
   o contorno serve para a física, e as faces que aparecem, para o desenho. */

import { corpo } from "./fisica.js";

const menos = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const um = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
const meio = (ps) => ps[0].map((_, i) => ps.reduce((s, p) => s + p[i], 0) / ps.length);
const sinais = (...v) => v.reduce((l, x) => l.flatMap((p) => (x ? [[...p, x], [...p, -x]] : [[...p, 0]])), [[]]);
const girar = (l) => l.flatMap(([a, b, c]) => [[a, b, c], [b, c, a], [c, a, b]]);

/** As faces de um sólido convexo, achadas pelos cantos: [normal, cantos em volta dela]. */
function facesDe(V) {
  const faces = [];
  for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) for (let k = j + 1; k < V.length; k++) {
    let n = cruz(menos(V[j], V[i]), menos(V[k], V[i])); if (Math.hypot(...n) < 1e-6) continue;
    n = um(n); if (dot(n, V[i]) < 0) n = n.map((v) => -v);
    const d = dot(n, V[i]);
    if (V.some((v) => dot(n, v) > d + 1e-6) || faces.some(([m]) => dot(m, n) > 0.9999)) continue;
    const ps = V.filter((v) => dot(n, v) > d - 1e-6), c = meio(ps), u = um(menos(ps[0], c)), w = cruz(n, u), ang = (p) => Math.atan2(dot(menos(p, c), w), dot(menos(p, c), u));
    faces.push([n, ps.sort((p, q) => ang(p) - ang(q))]);
  }
  return faces;
}
/** O contorno, na ordem dos ponteiros do relógio na tela. Ponta muito aguda é aparada, como nos dados de verdade. */
function contorno(ps) {
  const l = [...ps].sort((a, b) => a[0] - b[0] || a[1] - b[1]), meia = (q) => { const r = []; for (const p of q) { while (r.length > 1 && (r.at(-1)[0] - r.at(-2)[0]) * (p[1] - r.at(-2)[1]) - (r.at(-1)[1] - r.at(-2)[1]) * (p[0] - r.at(-2)[0]) < 1e-3) r.pop(); r.push(p); } return r.slice(0, -1); };
  const c = [...meia(l), ...meia(l.reverse())];
  return c.flatMap((p, i) => {
    const [a, b] = [c.at(i - 1), c[(i + 1) % c.length]].map((q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / d, (q[1] - p[1]) / d]; });
    return a[0] * b[0] + a[1] * b[1] > 0.17 ? [a, b].map((s) => [p[0] + s[0] * 0.12, p[1] + s[1] * 0.12]) : [p];
  });
}

const F = (1 + Math.sqrt(5)) / 2;
const trapezoedro = () => { const h = 1.08, c = h * (1 - Math.cos(Math.PI / 5)) / (1 + Math.cos(Math.PI / 5)); return [[0, 0, h], [0, 0, -h], ...Array.from({ length: 10 }, (_, i) => [Math.cos(i * Math.PI / 5), Math.sin(i * Math.PI / 5), i % 2 ? c : -c])]; };
/** [cantos do sólido, tamanho, giro em pé (graus), altura da letra] */
const SOLIDOS = {
  d4: [[[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], 0.84, 86, 0.5],
  d6: [girar(sinais(1, 0.86, 0.86)), 0.86, 50, 1.05],
  d8: [girar(sinais(1, 0, 0)), 1.32, 18, 0.74],
  d10: [trapezoedro(), 1.2, 102, 0.66],
  "d%": [trapezoedro(), 1.2, 102, 0.56],
  d12: [[...sinais(1, 1, 1), ...girar(sinais(0, 1 / F, F))], 0.66, 36, 0.64],
  d20: [girar(sinais(0, 1, F)), 0.62, 24, 0.5],
};
export const FACES = { d4: 4, d6: 6, d8: 8, d10: 10, "d%": 10, d12: 12, d20: 20 };

function montarForma(tipo, [V, tam, giro, letra]) {
  const faces = facesDe(V), base = faces.reduce((m, f) => (f[1].length > m[1].length || (tipo === "d6" && dot(f[0], f[0].map(Math.abs)) > 0.99 && m[0].every((v) => Math.abs(v) < 0.99)) ? f : m));
  const g = giro * Math.PI / 180, cima = base[0].map((v) => -v), a = um(menos(base[1][0], meio(base[1]))), b = cruz(cima, a);
  // Na tela: x para a direita, y para baixo e z para quem olha.
  const ver = (p) => { const x = dot(p, a), y = dot(p, b); return [x * Math.cos(g) + y * Math.sin(g), -dot(p, cima), x * Math.sin(g) - y * Math.cos(g)]; };
  const cantos = contorno(V.map((v) => ver(v).slice(0, 2).map((x) => x * tam))), c0 = corpo(cantos, 0, 0), sx = c0.pts[0][0] - cantos[0][0], sy = c0.pts[0][1] - cantos[0][1];
  const vistas = faces.map(([n, ps]) => ({ n: ver(n), ps: ps.map((p) => { const [x, y, z] = ver(p); return [x * tam + sx, y * tam + sy, z * tam]; }) })).filter((f) => f.n[2] > 0.02)
    // A primeira leva o número que saiu: a mais de frente e, no empate, a que pega mais luz.
    .sort((p, q) => q.n[2] - q.n[1] * 0.1 - p.n[2] + p.n[1] * 0.1);
  for (const f of vistas) {
    if (tipo === "d6" && f !== vistas[0]) continue; // as outras são só quinas
    f.meio = meio(f.ps);
    const alvo = tipo === "d6" ? meio([...f.ps].sort((p, q) => p[1] - q[1]).slice(0, 2)) : f.ps.reduce((m, p) => (p[1] < m[1] - 1e-3 ? p : m));
    f.sobe = um(menos(alvo, f.meio)); f.lado = cruz(f.n, f.sobe);
  }
  return { cantos, pts: c0.pts, faces: vistas, letra };
}
export const FORMAS = Object.fromEntries(Object.entries(SOLIDOS).map(([t, s]) => [t, montarForma(t, s)]));

/* ---------- desenho ---------- */
/** Cada conjunto de sete tem a sua cor: [resina, tinta dos números]. */
const CORES = [["#6d3fd4", "#ffe2a0"], ["#c22f3a", "#fff0d6"], ["#1f8f5f", "#fff6cf"], ["#2b6cc4", "#ffffff"], ["#e6d9bd", "#4a2c12"], ["#3a3547", "#f3d58a"], ["#d9742a", "#fff5e2"]].map(([c, t]) => [[1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), t]);
const OURO = [[226, 170, 52], "#3a1d00"], LUZ = um([-0.45, -0.75, 0.62]);

/** Pinta um dado no canvas. A luz vem sempre do alto, mesmo com o dado virado. */
export function pintarDado(c, d, x, y, a = 0, k = 1) {
  const { pts, faces, letra } = FORMAS[d.tipo], [cor, tinta] = d.critico ? OURO : CORES[d.jogo % CORES.length], s = Math.sin(a), q = Math.cos(a);
  const tom = (l) => `rgb(${cor.map((v) => Math.round(l < 1 ? v * l : v + (255 - v) * Math.min(1, l - 1))).join()})`;
  c.save(); c.translate(x, y); c.rotate(a); c.scale(k, k); c.lineJoin = "round";
  // Um contorno de quinas arredondadas recorta tudo o que vem depois.
  c.beginPath(); const n = pts.length, m = [(pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2]; c.moveTo(...m);
  for (let i = 0; i < n; i++) c.arcTo(...pts[i], ...pts[(i + 1) % n], 0.1);
  c.closePath(); c.strokeStyle = tom(0.3); c.lineWidth = 0.1; c.stroke(); c.clip();
  for (const f of faces) {
    const l = Math.max(0, (f.n[0] * q - f.n[1] * s) * LUZ[0] + (f.n[0] * s + f.n[1] * q) * LUZ[1] + f.n[2] * LUZ[2]);
    c.beginPath(); for (const p of f.ps) c.lineTo(p[0], p[1]); c.closePath();
    c.fillStyle = tom(0.48 + l * 0.78); c.fill(); c.strokeStyle = tom(0.75 + l * 0.72); c.lineWidth = 0.045; c.stroke();
  }
  c.fillStyle = tinta; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `700 ${letra}px Cinzel, Georgia, serif`;
  const total = FACES[d.tipo], nome = (v) => (d.tipo === "d%" ? `${v % 10}0` : d.tipo === "d10" ? `${v % 10}` : `${v}`);
  faces.forEach((f, i) => {
    if (!f.meio || f.n[2] < 0.3) return;
    const dizer = (t, ox, oy, g = 0) => {
      c.save(); c.transform(f.lado[0], f.lado[1], -f.sobe[0], -f.sobe[1], f.meio[0], f.meio[1]); c.rotate(g); c.translate(ox, oy); c.fillText(t, 0, 0);
      // 6 e 9 levam um risco embaixo, como nos dados de verdade.
      if ((t === "6" || t === "9") && total > 6) c.fillRect(-letra * 0.24, letra * 0.36, letra * 0.48, letra * 0.08);
      c.restore();
    };
    c.globalAlpha = i && d.tipo !== "d4" ? 0.5 : 1;
    const v = (Number(d.numero) + i * (total === 20 ? 7 : 3) - 1) % total + 1;
    // O d4 tem um número em cada ponta, e vale o de cima.
    if (d.tipo === "d4") for (let j = 0; j < 3; j++) dizer(nome((Number(d.numero) + (j ? j + i - 1 : -1)) % 4 + 1), 0, -0.52, j * 2 * Math.PI / 3);
    else dizer(i ? nome(v) : d.numero, 0, letra * 0.06);
  });
  c.globalAlpha = 1; c.restore();
}
