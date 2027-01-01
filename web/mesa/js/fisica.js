/* Física em duas dimensões, só o que uma torre de dados precisa: polígonos convexos que caem, se apoiam, escorregam e tombam.
   A unidade é mais ou menos meio dado. O y cresce para baixo. Não toca na tela: dá para testar sozinha. */

const GRAVIDADE = 26, ATRITO = 0.62, PASSO = 1 / 120, VOLTAS = 14, FOLGA = 0.012;

/** Corpo a partir dos cantos, em ordem horária na tela. Sem massa (`fixo`), nada o move. */
export function corpo(cantos, x, y, { a = 0, fixo = false, peso = 1 } = {}) {
  let area = 0, cx = 0, cy = 0, giro = 0;
  const n = cantos.length, lados = (f) => { for (let i = 0; i < n; i++) { const [p, q] = [cantos[i], cantos[(i + 1) % n]]; f(p, q, p[0] * q[1] - p[1] * q[0]); } };
  lados((p, q, k) => { area += k / 2; cx += (p[0] + q[0]) * k / 6; cy += (p[1] + q[1]) * k / 6; });
  cx /= area; cy /= area;
  const pts = cantos.map(([u, v]) => [u - cx, v - cy]);
  for (let i = 0; i < n; i++) { const [p, q] = [pts[i], pts[(i + 1) % n]]; giro += (p[0] * q[1] - p[1] * q[0]) * (p[0] * p[0] + p[0] * q[0] + q[0] * q[0] + p[1] * p[1] + p[1] * q[1] + q[1] * q[1]) / 12; }
  const c = { pts, x, y, a, vx: 0, vy: 0, w: 0, im: 1 / (area * peso), ii: 1 / (giro * peso), raio: Math.max(...pts.map((p) => Math.hypot(...p))), tocou: false, v: [], n: [] };
  c.solto = [c.im, c.ii];
  if (fixo) parar(c);
  situar(c);
  return c;
}
export function parar(c) { c.im = c.ii = c.vx = c.vy = c.w = 0; }
export function soltar(c) { [c.im, c.ii] = c.solto; }

/** Cantos e lados no mundo. */
function situar(c) {
  const s = Math.sin(c.a), k = Math.cos(c.a), n = c.pts.length;
  for (let i = 0; i < n; i++) c.v[i] = [c.x + c.pts[i][0] * k - c.pts[i][1] * s, c.y + c.pts[i][0] * s + c.pts[i][1] * k];
  for (let i = 0; i < n; i++) { const p = c.v[i], q = c.v[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); c.n[i] = [(q[1] - p[1]) / l, (p[0] - q[0]) / l]; }
}
export const alto = (c) => Math.min(...c.v.map((p) => p[1]));

/** O lado de `a` que mais separa os dois. Positivo: não se tocam. */
function separar(a, b) {
  let melhor = -Infinity, lado = 0;
  for (let i = 0; i < a.n.length; i++) {
    const [nx, ny] = a.n[i], [px, py] = a.v[i];
    let d = Infinity;
    for (const [x, y] of b.v) d = Math.min(d, (x - px) * nx + (y - py) * ny);
    if (d > melhor) { melhor = d; lado = i; }
  }
  return [melhor, lado];
}
/** Até dois pontos de contato, cada um com um nome que se repete no passo seguinte. */
function tocar(a, b) {
  const [da, la] = separar(a, b); if (da > 0) return null;
  const [db, lb] = separar(b, a); if (db > 0) return null;
  // Na dúvida fica com o primeiro: trocar de lado a cada passo faz a pilha tremer.
  const troca = db > da + 0.02, [r, o, l] = troca ? [b, a, lb] : [a, b, la], [nx, ny] = r.n[l];
  let menor = Infinity, m = 0;
  o.n.forEach(([x, y], i) => { const d = x * nx + y * ny; if (d < menor - 1e-6) { menor = d; m = i; } });
  let p = [[...o.v[m], m], [...o.v[(m + 1) % o.v.length], (m + 1) % o.v.length]];
  const p1 = r.v[l], p2 = r.v[(l + 1) % r.v.length], tx = -ny, ty = nx;
  const cortar = (sx, sy, limite, nome) => {
    const d = p.map(([x, y]) => x * sx + y * sy - limite), fica = [];
    if (d[0] <= 0) fica.push(p[0]);
    if (d[1] <= 0) fica.push(p[1]);
    if (d[0] * d[1] < 0) { const t = d[0] / (d[0] - d[1]); fica.push([p[0][0] + t * (p[1][0] - p[0][0]), p[0][1] + t * (p[1][1] - p[0][1]), nome]); }
    p = fica;
  };
  cortar(-tx, -ty, -(p1[0] * tx + p1[1] * ty), 90); if (p.length < 2) return null;
  cortar(tx, ty, p2[0] * tx + p2[1] * ty, 91); if (p.length < 2) return null;
  const pontos = [];
  for (const [x, y, nome] of p) { const d = (x - p1[0]) * nx + (y - p1[1]) * ny; if (d <= 0) pontos.push({ x, y, d, nome: (troca ? 1000 : 0) + l * 100 + nome, pn: 0, pt: 0 }); }
  return pontos.length ? { nx: troca ? -nx : nx, ny: troca ? -ny : ny, pontos } : null;
}

export class Mundo {
  constructor() { this.corpos = []; this.toques = new Map(); this.numero = 0; this.sobra = 0; }
  por(c) { c.id = ++this.numero; this.corpos.push(c); return c; }
  tirar(c) { this.corpos.splice(this.corpos.indexOf(c), 1); for (const [k, t] of this.toques) if (t.a === c || t.b === c) this.toques.delete(k); }
  /** Anda o tempo pedido em passos sempre iguais. Uma aba que dormiu não recebe tudo de uma vez. */
  andar(s) { this.sobra = Math.min(this.sobra + s, 0.05); while (this.sobra >= PASSO) { this.sobra -= PASSO; this.passo(); } }
  passo() {
    const cs = this.corpos, novos = new Map();
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i], b = cs[j];
      if (!a.im && !b.im) continue;
      const dx = a.x - b.x, dy = a.y - b.y, r = a.raio + b.raio;
      if (dx * dx + dy * dy > r * r) continue;
      const t = tocar(a, b);
      if (!t) continue;
      a.tocou = b.tocou = true;
      const k = a.id * 1e6 + b.id, velho = this.toques.get(k);
      if (velho) for (const p of t.pontos) { const q = velho.pontos.find((x) => x.nome === p.nome); if (q) { p.pn = q.pn; p.pt = q.pt; } }
      novos.set(k, Object.assign(t, { a, b }));
    }
    this.toques = novos;
    for (const c of cs) if (c.im) { c.vy += GRAVIDADE * PASSO; c.vx *= 0.9995; c.w *= 0.998; }
    const empurrar = (a, b, p, x, y) => {
      a.vx -= x * a.im; a.vy -= y * a.im; a.w -= (p.ax * y - p.ay * x) * a.ii;
      b.vx += x * b.im; b.vy += y * b.im; b.w += (p.bx * y - p.by * x) * b.ii;
    };
    for (const { a, b, nx, ny, pontos } of novos.values()) for (const p of pontos) {
      p.ax = p.x - a.x; p.ay = p.y - a.y; p.bx = p.x - b.x; p.by = p.y - b.y;
      const massa = (x, y) => 1 / (a.im + b.im + (p.ax * y - p.ay * x) ** 2 * a.ii + (p.bx * y - p.by * x) ** 2 * b.ii);
      p.mn = massa(nx, ny); p.mt = massa(-ny, nx);
      p.volta = 0.15 / PASSO * Math.max(0, -p.d - FOLGA);
      empurrar(a, b, p, nx * p.pn - ny * p.pt, ny * p.pn + nx * p.pt);
    }
    for (let v = 0; v < VOLTAS; v++) for (const { a, b, nx, ny, pontos } of novos.values()) for (const p of pontos) {
      let ux = b.vx - b.w * p.by - a.vx + a.w * p.ay, uy = b.vy + b.w * p.bx - a.vy - a.w * p.ax;
      const n = Math.max(p.pn + p.mn * (p.volta - (ux * nx + uy * ny)), 0), dn = n - p.pn;
      p.pn = n; empurrar(a, b, p, nx * dn, ny * dn);
      ux = b.vx - b.w * p.by - a.vx + a.w * p.ay; uy = b.vy + b.w * p.bx - a.vy - a.w * p.ax;
      const lim = ATRITO * p.pn, t = Math.max(-lim, Math.min(lim, p.pt + p.mt * (ux * ny - uy * nx))), dt = t - p.pt;
      p.pt = t; empurrar(a, b, p, -ny * dt, nx * dt);
    }
    for (const c of cs) if (c.im) {
      // Quase parado é parado: sem isto a torre anda sozinha, um fio de cabelo por vez.
      const quieto = c.tocou && Math.abs(c.vx) + Math.abs(c.vy) < 0.05 && Math.abs(c.w) < 0.03;
      c.quieto = quieto ? (c.quieto || 0) + PASSO : 0;
      if (c.quieto > 0.25) { c.vx *= 0.8; c.w *= 0.8; }
      c.x += c.vx * PASSO; c.y += c.vy * PASSO; c.a += c.w * PASSO;
      situar(c);
    }
  }
}
