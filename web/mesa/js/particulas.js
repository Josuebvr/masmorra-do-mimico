/* Neve, brasas e névoa por cima da cena. Parado quando não se usa, e para quem prefere menos movimento. */

const TIPOS = {
  neve: { n: 90, cor: "#ffffff", r: [1, 3], vx: 0.25, vy: 0.9 },
  brasas: { n: 60, cor: "#ff9a4d", r: [0.8, 2.4], vx: 0.3, vy: -1 },
  nevoa: { n: 14, cor: "#b9b2cc", r: [90, 190], vx: 0.35, vy: 0 },
};
export class Particulas {
  constructor() {
    this.el = Object.assign(document.createElement("canvas"), { className: "particulas", _fixo: true });
    this.el.dataset.k = "particulas";
    this.el.setAttribute("aria-hidden", "true");
    this.tipo = "nenhuma";
  }
  usar(tipo) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !TIPOS[tipo]) tipo = "nenhuma";
    if (tipo === this.tipo) return;
    this.tipo = tipo;
    this.pontos = null;
    cancelAnimationFrame(this.q);
    this.el.hidden = tipo === "nenhuma";
    if (tipo !== "nenhuma") this.q = requestAnimationFrame(() => this.quadro());
  }
  quadro() {
    const t = TIPOS[this.tipo], c = this.el.getContext("2d"), L = this.el.clientWidth, A = this.el.clientHeight;
    if (!t) return;
    this.q = requestAnimationFrame(() => this.quadro());
    if (!L) return;
    if (this.el.width !== L || this.el.height !== A) [this.el.width, this.el.height] = [L, A];
    const novo = () => ({ x: Math.random() * L, y: Math.random() * A, r: t.r[0] + Math.random() * (t.r[1] - t.r[0]), f: Math.random() * 6.3, v: 0.5 + Math.random() });
    this.pontos ??= Array.from({ length: t.n }, novo);
    c.clearRect(0, 0, L, A);
    for (const p of this.pontos) {
      p.f += 0.015;
      p.x += (t.vx + Math.sin(p.f) * 0.4) * p.v;
      p.y += t.vy * p.v;
      const b = p.r;
      if (p.x > L + b) p.x = -b;
      if (p.y > A + b) p.y = -b;
      if (p.y < -b) p.y = A + b;
      if (this.tipo === "nevoa") {
        const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        g.addColorStop(0, "#b9b2cc1c"); g.addColorStop(1, "#b9b2cc00");
        c.fillStyle = g;
      } else { c.fillStyle = t.cor; c.globalAlpha = 0.45 + 0.4 * Math.sin(p.f * 2) ** 2; }
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill();
      c.globalAlpha = 1;
    }
  }
}
