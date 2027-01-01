/* Peças que não ficam uma por cima da outra: onde entra quem chega, e como desenhar quem divide a casa. */

const SOBRA = 0.05; // em casas: a folga da conta com vírgula

/** Duas peças ocupam alguma casa em comum? `a` e `b`: { x, y, casas }, em frações do mapa. */
export function encostam(a, b, casas, prop, ligada = true) {
  const meias = ((a.casas || 1) + (b.casas || 1)) / 2, dx = Math.abs(a.x - b.x) * casas, dy = Math.abs(a.y - b.y) * prop * casas;
  // Sem a grade não há casas: só não pode ficar por cima.
  return ligada ? dx < meias - SOBRA && dy < meias - SOBRA : Math.hypot(dx, dy) < meias / 2;
}

/** Um lugar livre para cada peça nova, do mais perto de `centro` para o mais longe, encaixado na grade. */
export function vagas(novas, centro, ocupadas, { casas = 30, x: ox = 0, y: oy = 0 } = {}, prop = 1) {
  const cheias = [...ocupadas], voltas = [];
  for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) voltas.push([i, j]);
  voltas.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  return novas.map((n) => {
    const em = (v, o) => (n % 2 ? Math.floor(v - o) + 0.5 : Math.round(v - o)) + o;
    const [cx, cy] = [em(centro[0] * casas, ox), em(centro[1] * prop * casas, oy)], m = n / 2;
    for (const [i, j] of voltas) {
      const [u, v] = [cx + i, cy + j];
      if (u < m || v < m || u > casas - m || v > casas * prop - m) continue;
      const nova = { x: u / casas, y: v / casas / prop, casas: n };
      if (cheias.some((o) => encostam(nova, o, casas, prop))) continue;
      cheias.push(nova);
      return [nova.x, nova.y];
    }
    return centro;
  });
}

/** Como desenhar: Map de id para { x, y, dx, dy, r }, em pontos da tela. Quem divide a casa aparece lado a lado, menor;
    com o mapa pequeno, vizinhas encolhem até não se cobrirem. `P`: da fração do mapa para a tela. */
export function arranjar(pecas, casa, P) {
  const v = pecas.map((p) => { const [x, y] = P([p.x, p.y]), meia = ((p.casas || 1) * casa) / 2; return { id: p.id, x, y, meia, dx: 0, dy: 0, r: Math.max(9, meia - 1) }; });
  const grupo = v.map((_, i) => i), raiz = (i) => (grupo[i] === i ? i : (grupo[i] = raiz(grupo[i])));
  const longe = (a, b) => Math.hypot(a.x + a.dx - b.x - b.dx, a.y + a.dy - b.y - b.dy);
  const pares = (f) => { for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) f(v[i], v[j], i, j); };
  pares((a, b, i, j) => { if (longe(a, b) < (a.meia + b.meia) / 2) grupo[raiz(j)] = raiz(i); });
  const juntas = new Map();
  v.forEach((p, i) => { const k = raiz(i); juntas.set(k, [...(juntas.get(k) || []), p]); });
  for (const g of juntas.values()) {
    if (g.length < 2) continue;
    const cx = g.reduce((s, p) => s + p.x, 0) / g.length, cy = g.reduce((s, p) => s + p.y, 0) / g.length;
    const R = Math.max(9, ...g.map((p) => p.meia)), s = Math.sin(Math.PI / g.length), r = (R * s) / (1 + s);
    g.forEach((p, i) => {
      const a = Math.PI + (i * 2 * Math.PI) / g.length;
      Object.assign(p, { r: r - 0.5, dx: cx + Math.cos(a) * (R - r) - p.x, dy: cy + Math.sin(a) * (R - r) - p.y });
    });
  }
  const cheio = v.map((p) => p.r);
  pares((a, b, i, j) => {
    const d = longe(a, b) - 1, soma = cheio[i] + cheio[j];
    if (d >= soma) return;
    a.r = Math.max(3, Math.min(a.r, (cheio[i] * d) / soma));
    b.r = Math.max(3, Math.min(b.r, (cheio[j] * d) / soma));
  });
  return new Map(v.map((p) => [p.id, p]));
}
