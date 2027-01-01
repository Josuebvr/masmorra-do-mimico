/* As paredes do mapa: linhas entre casas. As mesmas contas do servidor (src/mesa/parede.rs), para a tela
   mostrar o caminho antes de soltar a peça. Quem decide é o servidor, que também sabe o que está na névoa.
   Guardado: { casas, x, y, linhas: "v3,4,6 h2,1,9", soltas }. A letra diz se a linha está em pé; depois vêm onde começa e quantas casas tem. */

/* Tortos de propósito: a linha nunca passa bem em cima de uma quina. */
const PONTOS = [[0.51, 0.47], [0.2, 0.23], [0.8, 0.17], [0.17, 0.8], [0.83, 0.77]];
const VIZINHAS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function lerLinhas(texto = "") {
  const s = new Set();
  for (const t of texto.split(/\s+/)) {
    const [, em, x, y, n] = /^([vh])(-?\d+),(-?\d+),(\d+)$/.exec(t) || [];
    for (let i = 0; i < Math.min(600, n || 0); i++) s.add(em === "v" ? `v${x},${+y + i}` : `h${+x + i},${y}`);
  }
  return s;
}
export function escreverLinhas(s) {
  const v = [...s].map((t) => [t[0], ...t.slice(1).split(",").map(Number)]).sort((a, b) => (a[0] !== b[0] ? (a[0] === "v" ? -1 : 1) : a[0] === "v" ? a[1] - b[1] || a[2] - b[2] : a[2] - b[2] || a[1] - b[1])), t = [];
  for (const [em, x, y] of v) {
    const u = t.at(-1);
    if (u && u[0] === em && (em === "v" ? u[1] === x && u[2] + u[3] === y : u[2] === y && u[1] + u[3] === x)) u[3]++; else t.push([em, x, y, 1]);
  }
  return t.map(([em, x, y, n]) => `${em}${x},${y},${n}`).join(" ");
}
/** As linhas entre dois cantos: um traço reto ou, na diagonal, o contorno da sala. */
export function entreCantos([a, b], [c, d]) {
  const [x0, x1] = [Math.min(a, c), Math.max(a, c)], [y0, y1] = [Math.min(b, d), Math.max(b, d)], v = [];
  for (const x of new Set([x0, x1])) for (let y = y0; y < y1; y++) v.push(`v${x},${y}`);
  for (const y of new Set([y0, y1])) for (let x = x0; x < x1; x++) v.push(`h${x},${y}`);
  return v;
}
/** Põe o traço; se ele já estava todo lá, tira. */
export function alternarLinhas(texto, novas) {
  const s = lerLinhas(texto), tira = novas.every((l) => s.has(l));
  for (const l of novas) tira ? s.delete(l) : s.add(l);
  return escreverLinhas(s);
}

export class Muro {
  /** `portas`: as fechadas, { x, y, larg, alt } em frações do mapa. */
  constructor(paredes, prop, portas = []) {
    Object.assign(this, { c: paredes.casas, x: paredes.x || 0, y: paredes.y || 0, prop, linhas: lerLinhas(paredes.linhas) });
    for (const { x, y, larg = 1, alt = 1 } of portas) {
      const [a, b] = this.emCasas([x, y]), n = Math.min(20, Math.max(1, Math.round(Math.max(larg, alt))));
      for (let i = 0; i < n; i++) this.linhas.add(larg <= alt ? `v${Math.round(a)},${Math.round(b - n / 2) + i}` : `h${Math.round(a - n / 2) + i},${Math.round(b)}`);
    }
  }
  emCasas([x, y]) { return [x * this.c - this.x, y * this.prop * this.c - this.y]; }
  casa(p) { return this.emCasas(p).map((v) => Math.floor(v + 1e-6)); }
  meio([x, y]) { return [(x + 0.5 + this.x) / this.c, (y + 0.5 + this.y) / this.c / this.prop]; }
  passa(x, y, dx, dy) {
    const lado = (b) => !this.linhas.has(`v${x + (dx > 0)},${b}`), altura = (a) => !this.linhas.has(`h${a},${y + (dy > 0)}`);
    return (!dx || (lado(y) && (!dy || lado(y + dy)))) && (!dy || (altura(x) && (!dx || altura(x + dx))));
  }
  /** Nenhuma parede corta a linha reta entre os dois pontos, em casas. */
  livre(a, b) {
    for (const i of [0, 1]) for (let n = Math.floor(Math.min(a[i], b[i])) + 1; n < Math.max(a[i], b[i]); n++) {
      const o = Math.floor(a[1 - i] + ((b[1 - i] - a[1 - i]) * (n - a[i])) / (b[i] - a[i]));
      if (this.linhas.has(i ? `h${o},${n}` : `v${n},${o}`)) return false;
    }
    return true;
  }
  /** Até onde a luz de um ponto vai, com as paredes tapando: chama `viu(x, y, quanto)`, de 0 a 1, em cada casa. */
  clarear(de, raio, viu) {
    const o = this.emCasas(de), [cx, cy] = this.casa(de), n = Math.ceil(raio) + 1;
    for (let y = cy - n; y <= cy + n; y++) for (let x = cx - n; x <= cx + n; x++) {
      const d = Math.hypot(x + 0.5 - o[0], y + 0.5 - o[1]);
      if (d <= raio + 0.5 && PONTOS.some(([i, j]) => this.livre(o, [x + i, y + j]))) viu(x, y, Math.min(1, (raio + 1 - d) / Math.max(1, raio * 0.4)));
    }
  }
  /** As casas livres mais perto de um ponto, sem atravessar nada: onde cabe quem chega. */
  perto(de, quantas, ocupadas = []) {
    const inicio = this.casa(de), cheias = new Set(ocupadas.map((p) => String(this.casa(p)))), vistas = new Set([String(inicio)]), fila = [inicio], livres = [];
    for (let i = 0; i < fila.length && livres.length < quantas; i++) {
      const [x, y] = fila[i];
      if (!cheias.has(String([x, y]))) livres.push(this.meio([x, y]));
      for (const [dx, dy] of VIZINHAS) {
        const v = [x + dx, y + dy];
        if (vistas.has(String(v)) || !this.passa(x, y, dx, dy) || this.meio(v).some((n) => n < 0 || n > 1)) continue;
        vistas.add(String(v));
        fila.push(v);
      }
    }
    return livres;
  }
  /** { passos, direto, pontos } do caminho a pé, ou nada se não há. */
  rota(de, ate) {
    const a = this.casa(de), z = this.casa(ate), k = (x, y) => x * 4096 + y, longe = new Map([[k(...z), 0]]), fila = [z];
    const direto = Math.max(Math.abs(a[0] - z[0]), Math.abs(a[1] - z[1]));
    for (let i = 0; i < fila.length && !longe.has(k(...a)); i++) {
      const [x, y] = fila[i], n = longe.get(k(x, y)) + 1;
      for (const [dx, dy] of VIZINHAS) {
        if (longe.has(k(x + dx, y + dy)) || !this.passa(x, y, dx, dy) || this.meio([x + dx, y + dy]).some((v) => v < 0 || v > 1)) continue;
        longe.set(k(x + dx, y + dy), n);
        fila.push([x + dx, y + dy]);
      }
    }
    const passos = longe.get(k(...a));
    if (passos == null) return null;
    const desvio = ([dx, dy]) => Math.abs((x + dx - a[0]) * (z[1] - a[1]) - (y + dy - a[1]) * (z[0] - a[0])), pontos = [de];
    let [x, y] = a, rumo = null;
    for (let falta = passos - 1; falta >= 0; falta--) {
      const d = VIZINHAS.filter(([dx, dy]) => longe.get(k(x + dx, y + dy)) === falta && this.passa(x, y, dx, dy)).reduce((p, q) => (desvio(q) < desvio(p) ? q : p));
      if (rumo && rumo !== d) pontos.push(this.meio([x, y]));
      rumo = d;
      x += d[0]; y += d[1];
    }
    return { passos, direto, pontos: [...pontos, ate] };
  }
}
