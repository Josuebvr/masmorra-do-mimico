/* Onde mora gente: taverna e casa vistas por dentro, e a cidade vista de cima.
   Nas duas primeiras os cômodos encostam um no outro: a parede é uma linha (`divisorias`) e só se passa pelas portas (`vaos`).
   Na cidade o chão são as ruas e a praça; casa sem região é prédio. */

const VIZ = [[0, -1], [1, 0], [0, 1], [-1, 0]];
/** O nome do vão entre duas casas vizinhas. */
export const par = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
/** Largura e altura do mapa de cada tamanho, e a parte que é prédio. */
export const MEDIDAS = {
  T: { P: [18, 17, 11, 9], M: [24, 20, 17, 12], G: [31, 25, 24, 17] },
  H: { P: [15, 15, 8, 7], M: [19, 17, 12, 9], G: [25, 21, 18, 13] },
};

/** Divide um comprimento em pedaços entre `menor` e `maior`. */
function pedacos(r, total, menor, maior) {
  const v = [];
  while (total > maior) { const n = r.entre(menor, Math.min(maior, total - menor)); v.push(n); total -= n; }
  return [...v, total];
}
const casasDe = (L, x, y, w, h) => Array.from({ length: w * h }, (_, i) => (y + Math.floor(i / w)) * L + x + (i % w));

/** A frente fica sempre embaixo: o salão dá para a rua, com um renque de cômodos no fundo e, às vezes, outro de lado. */
export function casa(m, r) {
  const { L, A } = m, [, , maxW, maxH] = MEDIDAS[m.tipo][m.tamanho], w = maxW - r.entre(0, 1), h = maxH, x0 = Math.floor((L - w) / 2), y0 = 3, rua = y0 + h;
  const fundo = r.entre(3, h > 10 ? 5 : h > 8 ? 4 : 3), lado = m.tamanho === "G" || (m.tamanho === "M" && r() < 0.5) ? r.entre(4, m.tamanho === "G" ? 5 : 4) : 0, esquerda = r() < 0.5;
  const comodos = [{ x: x0 + (esquerda ? lado : 0), y: y0 + fundo, w: w - lado, h: h - fundo, marca: "salao" }];
  let x = x0, y = y0 + fundo;
  for (const n of pedacos(r, w, 3, 5)) { comodos.push({ x, y: y0, w: n, h: fundo }); x += n; }
  if (lado) for (const n of pedacos(r, h - fundo, 3, 5)) { comodos.push({ x: esquerda ? x0 : x0 + w - lado, y, w: lado, h: n }); y += n; }

  const regiao = new Int16Array(L * A).fill(1), salas = [{ x: 0, y: rua, w: L, h: A - rua, aberto: true, marca: "rua" }, { x: 0, y: 0, w: L, h: rua, aberto: true, marca: "quintal" }, ...comodos];
  salas.forEach((s, n) => { if (n !== 1) casasDe(L, s.x, s.y, s.w, s.h).forEach((c) => (regiao[c] = n)); });
  salas.forEach((s, n) => { s.corredor = false; s.casas = []; regiao.forEach((v, c) => v === n && s.casas.push(c)); });

  // Uma porta para cada cômodo, a partir do salão; depois a da frente, a dos fundos e uma ou outra a mais.
  const beiras = (a, b) => { const v = []; for (const c of salas[a].casas) VIZ.forEach(([p, q], g) => { const px = c % L, py = (c - px) / L; if (px + p >= 0 && px + p < L && regiao[(py + q) * L + px + p] === b) v.push([c, c + p + q * L, g === 1 ? { x: px + 1, y: py, em: "v" } : g === 3 ? { x: px, y: py, em: "v" } : g === 2 ? { x: px, y: py + 1, em: "h" } : { x: px, y: py, em: "h" }]); }); return v; };
  const portas = [], vaos = new Set(), por = (a, b, tipo) => {
    const v = beiras(a, b), miolo = v.length > 2 ? v.slice(1, -1) : v;
    if (!v.length) return false;
    const [c, d, onde] = r.um(miolo);
    portas.push({ ...onde, tipo });
    vaos.add(par(c, d));
    return true;
  };
  const dentro = new Set([2]), faltam = new Set(salas.keys());
  [0, 1, 2].forEach((n) => faltam.delete(n));
  while (faltam.size) {
    const antes = faltam.size;
    for (const n of faltam) { const vizinho = [...dentro].find((d) => beiras(d, n).length); if (vizinho != null && por(vizinho, n, "porta")) { dentro.add(n); faltam.delete(n); } }
    if (faltam.size === antes) return null;
  }
  por(0, 2, "porta");
  por(1, 3 + r.entre(0, 1), "porta");
  if (m.tamanho !== "P" && r() < 0.5) for (let n = 3; n + 1 < salas.length; n++) if (beiras(n, n + 1).length > 2 && r() < 0.4) { por(n, n + 1, "secreta"); break; }
  beiras(0, 1).forEach(([a, b]) => vaos.add(par(a, b)));
  return { salas, regiao, portas, vaos, entrada: 0, dentro: true };
}

/** As paredes finas da casa: toda linha entre dois cômodos que não tem porta. */
export function* divisorias(m) {
  if (!m.dentro) return;
  const com = new Set(m.portas.filter((p) => p.tipo).map((p) => `${p.em}${p.x},${p.y}`));
  for (let y = 0; y < m.A; y++) for (let x = 0; x < m.L; x++) {
    const a = m.regiao[y * m.L + x];
    for (const [em, b] of [["v", x ? m.regiao[y * m.L + x - 1] : a], ["h", y ? m.regiao[(y - 1) * m.L + x] : a]])
      if (a !== b && !(m.salas[a].aberto && m.salas[b].aberto) && !com.has(`${em}${x},${y}`)) yield { em, x, y, fora: !!(m.salas[a].aberto || m.salas[b].aberto) };
  }
}

/* ---------- Cidade ---------- */

export function cidade(m, r) {
  const { L, A } = m, ruas = [], quarteiroes = [];
  // Corta o mapa com ruas, cada vez mais estreitas, até sobrarem quarteirões.
  (function cortar(x, y, w, h, vez) {
    const larga = vez ? r.entre(2, 3) : 4, cabe = (n) => n >= 10 + larga, emPe = cabe(w) && (!cabe(h) || w * (0.8 + r() * 0.4) > h);
    if ((!cabe(w) && !cabe(h)) || (vez > 1 && w < 14 && h < 14 && r() < 0.35)) return quarteiroes.push({ x, y, w, h });
    const n = emPe ? w : h, meio = (n - larga) / 2, k = Math.max(5, Math.min(n - larga - 5, Math.round(meio + (r() - 0.5) * meio * 0.7)));
    if (emPe) { ruas.push({ x: x + k, y, w: larga, h }); cortar(x, y, k, h, vez + 1); cortar(x + k + larga, y, w - k - larga, h, vez + 1); }
    else { ruas.push({ x, y: y + k, w, h: larga }); cortar(x, y, w, k, vez + 1); cortar(x, y + k + larga, w, h - k - larga, vez + 1); }
  })(0, 0, L, A, 0);
  if (quarteiroes.length < 4) return null;
  const longe = (q) => Math.hypot(q.x + q.w / 2 - L / 2, q.y + q.h / 2 - A / 2), praca = quarteiroes.reduce((a, b) => (longe(b) < longe(a) ? b : a));
  const salas = [...ruas.map((s) => ({ ...s, marca: "rua" })), { ...praca, marca: "praca" }], regiao = new Int16Array(L * A).fill(-1), predios = [], quintais = [];
  salas.forEach((s, n) => { Object.assign(s, { corredor: false, casas: casasDe(L, s.x, s.y, s.w, s.h) }); s.casas.forEach((c) => (regiao[c] = n)); });
  for (const q of quarteiroes) if (q !== praca) (function lotear(x, y, w, h) {
    const emPe = w >= h, n = emPe ? w : h;
    if (n > 7 || (n > 5 && r() < 0.4)) { const k = r.entre(3, n - 3); return emPe ? (lotear(x, y, k, h), lotear(x + k, y, w - k, h)) : (lotear(x, y, w, k), lotear(x, y + k, w, h - k)); }
    (r() < 0.14 ? quintais : predios).push({ x, y, w, h, cor: r.entre(0, 4), deitado: w === h ? r() < 0.5 : w > h, chamine: r() < 0.6 });
  })(q.x, q.y, q.w, q.h);
  // A porta de cada prédio dá para a rua mais perto.
  const chao = (x, y) => x >= 0 && y >= 0 && x < L && y < A && regiao[y * L + x] >= 0;
  for (const p of predios) {
    const v = [];
    for (let k = 1; k < p.w - 1; k++) { if (chao(p.x + k, p.y + p.h)) v.push([p.x + k + 0.5, p.y + p.h, 0]); if (chao(p.x + k, p.y - 1)) v.push([p.x + k + 0.5, p.y, 2]); }
    for (let k = 1; k < p.h - 1; k++) { if (chao(p.x + p.w, p.y + k)) v.push([p.x + p.w, p.y + k + 0.5, 3]); if (chao(p.x - 1, p.y + k)) v.push([p.x, p.y + k + 0.5, 1]); }
    if (v.length) p.porta = r.um(v);
  }
  return { salas, regiao, portas: [], predios, quintais, entrada: 0 };
}
