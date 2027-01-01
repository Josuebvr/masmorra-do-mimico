/* O gerador: decide onde ficam salas, corredores, portas e objetos. Não desenha nada (isso é desenhar.js).
   Tudo sai do código do mapa, então o mesmo código dá sempre o mesmo mapa.
   Medidas em casas: x para a direita, y para baixo. Uma casa vale 1,5 m, como na mesa. */

import { escreverLinhas } from "../../mesa/js/paredes.js";
import { OBJETOS } from "./objetos.js";
import { mobiliar } from "./lugares.js";
import { acampamento, caverna, estrada, floresta } from "./natureza.js";
import { MEDIDAS, casa, cidade, divisorias, par } from "./construcoes.js";

export const TIPOS = { M: "Masmorra", C: "Caverna", F: "Floresta", E: "Estrada", A: "Acampamento", T: "Taverna", H: "Casa", U: "Cidade" };
/** Ao ar livre não há porta: o que fecha o caminho é a mata ou, na cidade, as casas. */
export const aoArLivre = (tipo) => "FEAU".includes(tipo);
export const TAMANHOS = { P: ["Pequeno", 24, 18, 5], M: ["Médio", 36, 26, 9], G: ["Grande", 48, 36, 16] };
const DENTRO = { P: "Pedra", C: "Cripta", E: "Esgoto", G: "Gelo" }, FORA = { V: "Verde", O: "Outono", N: "Neve", S: "Sombria" }, LAR = { R: "Simples", L: "Rica", B: "Abandonada" };
export const temasDe = (tipo) => (MEDIDAS[tipo] ? LAR : aoArLivre(tipo) ? FORA : DENTRO);
export const PORTAS = { porta: "Porta", grade: "Grade de ferro", secreta: "Porta secreta" };

/* ---------- Sorte com memória ---------- */

const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function novoCodigo({ tipo = "M", tamanho = "M", tema = "P" } = {}) {
  if (!temasDe(tipo)[tema]) tema = Object.keys(temasDe(tipo))[0];
  const v = crypto.getRandomValues(new Uint8Array(5));
  return `${tipo}${tamanho}${tema}-${[...v].map((n) => LETRAS[n % 32]).join("")}`;
}
/** Lê um código escrito por alguém. Devolve as partes, ou nada se não for um. */
export function lerCodigo(texto = "") {
  const p = texto.toUpperCase().replace(/[^A-Z0-9]/g, "").match(/^([MCFEATHU])([PMG])([PCEGVONSRLB])([A-Z0-9]{5})$/);
  return p && temasDe(p[1])[p[3]] && { tipo: p[1], tamanho: p[2], tema: p[3], codigo: `${p[1]}${p[2]}${p[3]}-${p[4]}` };
}
export function sorte(texto) {
  let n = 1779033703;
  for (const c of texto) n = Math.imul(n ^ c.charCodeAt(0), 3432918353), n = (n << 13) | (n >>> 19);
  const f = () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.entre = (a, b) => a + Math.floor(f() * (b - a + 1));
  f.um = (v) => v[Math.floor(f() * v.length)];
  f.embaralhar = (v) => { v = [...v]; for (let i = v.length - 1; i > 0; i--) { const j = f.entre(0, i); [v[i], v[j]] = [v[j], v[i]]; } return v; };
  return f;
}

/* ---------- Contornos ---------- */

/** As voltas em torno de uma mancha de casas, com o lado de dentro sempre à direita. Buracos giram ao contrário. */
export function contornos(cheia, L, A) {
  const tem = (x, y) => x >= 0 && y >= 0 && x < L && y < A && cheia(x, y), saem = new Map();
  const lado = (ax, ay, bx, by) => { const k = ay * (L + 1) + ax; if (!saem.has(k)) saem.set(k, []); saem.get(k).push([bx, by]); };
  for (let y = 0; y < A; y++) for (let x = 0; x < L; x++) if (tem(x, y)) {
    if (!tem(x, y - 1)) lado(x, y, x + 1, y);
    if (!tem(x + 1, y)) lado(x + 1, y, x + 1, y + 1);
    if (!tem(x, y + 1)) lado(x + 1, y + 1, x, y + 1);
    if (!tem(x - 1, y)) lado(x, y + 1, x, y);
  }
  const voltas = [];
  for (const k0 of saem.keys()) while (saem.get(k0).length) {
    const volta = [], inicio = [k0 % (L + 1), Math.floor(k0 / (L + 1))];
    let p = inicio, d = null;
    do {
      const v = saem.get(p[1] * (L + 1) + p[0]);
      // Num canto em cruz, vira à direita: as duas casas continuam separadas.
      const i = v.length > 1 && d ? Math.max(0, v.findIndex((q) => q[0] - p[0] === -d[1] && q[1] - p[1] === d[0])) : 0, q = v.splice(i, 1)[0];
      volta.push(p);
      d = [q[0] - p[0], q[1] - p[1]];
      p = q;
    } while (p[0] !== inicio[0] || p[1] !== inicio[1]);
    voltas.push(volta);
  }
  return voltas;
}
/** Tira os pontos no meio de uma reta. */
export const soCantos = (v) => v.filter((p, i) => { const a = v[(i || v.length) - 1], b = v[(i + 1) % v.length]; return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0]); });
const areaDe = (v) => v.reduce((s, p, i) => { const q = v[(i + 1) % v.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

/* ---------- Masmorra ---------- */

const VIZINHOS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

function formaDaSala(r, maior) {
  const jeito = r();
  if (jeito < 0.14) { // redonda
    const n = r.um([5, 7, 7, 9].filter((x) => x <= maior)), c = (n - 1) / 2;
    return { w: n, h: n, suave: true, casa: (x, y) => Math.hypot(x - c, y - c) <= n / 2 + 0.05 };
  }
  const w = r.entre(4, maior), h = r.entre(4, maior - 1);
  if (jeito < 0.28 && w > 5 && h > 5) { // em L
    const lw = r.entre(2, w - 4), lh = r.entre(2, h - 4), dir = r() < 0.5, baixo = r() < 0.5;
    return { w, h, casa: (x, y) => !((dir ? x >= w - lw : x < lw) && (baixo ? y >= h - lh : y < lh)) };
  }
  if (jeito < 0.4 && w > 5 && h > 4) return { w, h, suave: true, casa: (x, y) => !((x === 0 || x === w - 1) && (y === 0 || y === h - 1)) }; // cantos cortados
  return { w, h, casa: () => true };
}

function masmorra(m, r) {
  const { L, A } = m, quantas = TAMANHOS[m.tamanho][3], i = (x, y) => y * L + x;
  const salas = [];
  for (let t = 0; t < 900 && salas.length < quantas; t++) {
    const f = formaDaSala(r, t > 500 ? 5 : t > 200 || m.tamanho === "P" ? 7 : 9), x = r.entre(2, L - f.w - 2), y = r.entre(2, A - f.h - 2);
    if (salas.some((s) => x < s.x + s.w + 3 && s.x < x + f.w + 3 && y < s.y + s.h + 3 && s.y < y + f.h + 3)) continue;
    const casas = [];
    for (let b = 0; b < f.h; b++) for (let a = 0; a < f.w; a++) if (f.casa(a, b)) casas.push(i(x + a, y + b));
    salas.push({ x, y, w: f.w, h: f.h, suave: !!f.suave, casas, corredor: false });
  }
  if (salas.length < Math.min(4, quantas - 1)) return null;
  const regiao = new Int16Array(L * A).fill(-1), encosta = new Map();
  salas.forEach((s, n) => s.casas.forEach((c) => (regiao[c] = n)));
  for (let y = 1; y < A - 1; y++) for (let x = 1; x < L - 1; x++) if (regiao[i(x, y)] < 0) {
    const v = VIZINHOS.map(([a, b]) => regiao[i(x + a, y + b)]).filter((n) => n >= 0);
    if (v.length) encosta.set(i(x, y), v);
  }
  const corredor = new Set(), passagens = new Map(), pedacos = [];

  /** O caminho mais barato entre duas salas: gosta de reta e de aproveitar corredor, e nunca raspa em outra sala. */
  function ligar(a, b, extra) {
    const custo = new Float64Array(L * A * 4).fill(Infinity), de = new Int32Array(L * A * 4).fill(-1), fila = [];
    const por = (n, k) => { let j = fila.length; fila.push([n, k]); while (j) { const p = (j - 1) >> 1; if (fila[p][0] <= n) break; fila[j] = fila[p]; fila[p] = [n, k]; j = p; } };
    const tirar = () => { const t = fila[0], u = fila.pop(); if (fila.length) { let j = 0; for (;;) { let f = 2 * j + 1; if (f >= fila.length) break; if (fila[f + 1]?.[0] < fila[f][0]) f++; if (fila[f][0] >= u[0]) break; fila[j] = fila[f]; j = f; } fila[j] = u; } return t; };
    const porta = (c, s) => encosta.get(c)?.length === 1 && encosta.get(c)[0] === s;
    const peso = (c) => { if (corredor.has(c)) return extra ? 1.2 : 0.6; const x = c % L, y = (c - x) / L; return 1 + 2 * VIZINHOS.filter(([p, q]) => corredor.has(i(x + p, y + q))).length; };
    for (const c of encosta.keys()) if (porta(c, a)) { const x = c % L, y = (c - x) / L, d = VIZINHOS.findIndex(([p, q]) => regiao[i(x - p, y - q)] === a); custo[c * 4 + d] = peso(c); por(peso(c), c * 4 + d); }
    while (fila.length) {
      const [n, k] = tirar(), c = k >> 2, d = k & 3;
      if (n > custo[k]) continue;
      if (porta(c, b)) { const v = []; for (let q = k; q >= 0; q = de[q]) v.unshift(q >> 2); return v; }
      const x = c % L, y = (c - x) / L;
      for (let e = 0; e < 4; e++) {
        if ((e + 2) % 4 === d) continue;
        const nx = x + VIZINHOS[e][0], ny = y + VIZINHOS[e][1], q = i(nx, ny);
        if (nx < 1 || ny < 1 || nx >= L - 1 || ny >= A - 1 || regiao[q] >= 0 && !corredor.has(q)) continue;
        if (!corredor.has(q) && encosta.has(q) && !porta(q, b)) continue;
        const t = n + peso(q) + (e !== d ? 2.5 : 0);
        if (t < custo[q * 4 + e]) { custo[q * 4 + e] = t; de[q * 4 + e] = k; por(t, q * 4 + e); }
      }
    }
    return null;
  }
  const abrir = (c, s, extra) => {
    const x = c % L, y = (c - x) / L, [a, b] = VIZINHOS.find(([p, q]) => regiao[i(x + p, y + q)] === s);
    const lado = a ? { x: a > 0 ? x + 1 : x, y, em: "v" } : { x, y: b > 0 ? y + 1 : y, em: "h" }, k = `${lado.x},${lado.y},${lado.em}`;
    if (!passagens.has(k)) passagens.set(k, { ...lado, extra });
  };

  // Primeiro o mínimo para chegar a todas; depois umas voltas a mais, para dar escolha a quem joga.
  const meio = (s) => [s.x + s.w / 2, s.y + s.h / 2], dist = (a, b) => Math.hypot(meio(a)[0] - meio(b)[0], meio(a)[1] - meio(b)[1]);
  const pares = salas.flatMap((a, n) => salas.slice(n + 1).map((b, k) => [n, n + 1 + k, dist(a, b)])).sort((p, q) => p[2] - q[2]), grupo = salas.map((_, n) => n), ligadas = [], sobras = [];
  for (const [a, b, d] of pares) if (grupo[a] !== grupo[b]) { const g = grupo[b]; grupo.forEach((x, n) => x === g && (grupo[n] = grupo[a])); ligadas.push([a, b, false]); } else if (d < 16) sobras.push([a, b, true]);
  ligadas.push(...r.embaralhar(sobras).slice(0, Math.max(1, Math.round(salas.length * 0.25))));
  for (const [a, b, extra] of ligadas) {
    const v = ligar(a, b, extra);
    if (!v) { if (extra) continue; return null; }
    abrir(v[0], a, extra);
    abrir(v.at(-1), b, extra);
    let trecho = null;
    for (const c of v) { if (corredor.has(c)) { trecho = null; continue; } if (!trecho) pedacos.push((trecho = [])); trecho.push(c); corredor.add(c); }
  }
  for (const v of pedacos) { // um trecho de uma casa só vira parte do corredor vizinho
    const c = v[0], x = c % L, y = (c - x) / L, perto = v.length === 1 && VIZINHOS.map(([a, b]) => regiao[i(x + a, y + b)]).find((n) => n >= 0 && salas[n].corredor);
    if (perto) { regiao[c] = perto; salas[perto].casas.push(c); } else { v.forEach((k) => (regiao[k] = salas.length)); salas.push({ casas: v, corredor: true, suave: false }); }
  }
  const portas = [...passagens.values()].map(({ x, y, em, extra }) => {
    const s = r(), tipo = extra && s < 0.3 ? "secreta" : s < (m.tema === "E" ? 0.4 : 0.12) ? "grade" : s < 0.8 ? "porta" : null;
    return { x, y, em, tipo };
  });
  return { salas, regiao, portas };
}

/* ---------- O mapa inteiro ---------- */

/** Quem encosta em quem, e a quantas salas de distância fica cada uma da primeira. */
function distancias(m, de) {
  const viz = m.salas.map(() => new Set());
  m.regiao.forEach((n, c) => { if (n >= 0) for (const q of [c + 1, c + m.L]) { const o = m.regiao[q]; if (o >= 0 && o !== n && (!m.vaos || m.vaos.has(par(c, q)))) { viz[n].add(o); viz[o].add(n); } } });
  const d = m.salas.map(() => Infinity), fila = [de];
  d[de] = 0;
  for (const n of fila) for (const o of viz[n]) if (d[o] === Infinity) { d[o] = d[n] + 1; fila.push(o); }
  return { d, viz };
}

export function gerar(codigo) {
  const p = lerCodigo(codigo);
  if (!p) throw new Error("Este código não é de um mapa.");
  const [L, A] = MEDIDAS[p.tipo]?.[p.tamanho] || TAMANHOS[p.tamanho].slice(1), quantas = TAMANHOS[p.tamanho][3], fazer = { M: masmorra, C: caverna, F: floresta, E: estrada, A: acampamento, T: casa, H: casa, U: cidade }[p.tipo];
  for (let vez = 0; vez < 60; vez++) {
    const r = sorte(p.codigo + "/" + vez), m = { ...p, L, A, fora: aoArLivre(p.tipo) }, feito = fazer(m, r, quantas);
    if (!feito) continue;
    Object.assign(m, feito);
    const { d, viz } = distancias(m, 0);
    if (d.includes(Infinity)) continue;
    // A entrada é uma sala de canto com poucas portas; as outras são contadas a partir dela.
    const comuns = m.salas.map((_, n) => n).filter((n) => !m.salas[n].corredor), beira = (n) => { const s = m.salas[n]; return Math.min(s.x, s.y, L - s.x - s.w, A - s.y - s.h) + viz[n].size * 2; };
    const entrada = feito.entrada ?? comuns.reduce((a, b) => (beira(b) < beira(a) ? b : a)), longe = distancias(m, entrada).d;
    const ordem = m.salas.map((_, n) => n).sort((a, b) => m.salas[a].corredor - m.salas[b].corredor || longe[a] - longe[b]), novo = [];
    ordem.forEach((n, k) => (novo[n] = k));
    m.salas = ordem.map((n) => m.salas[n]);
    m.regiao = m.regiao.map((n) => (n < 0 ? n : novo[n]));
    let c = 0;
    m.salas.forEach((s, n) => { s.id = n + 1; s.nome = s.corredor ? `Corredor ${++c}` : ""; });
    m.objetos = [];
    m.pocas = [];
    mobiliar(m, r);
    if (!m.fora && !m.dentro && vez < 50 && !m.objetos.some((o) => o.tipo === "escada")) continue;
    return m;
  }
  throw new Error("Não saiu um mapa bom com este código. Tente outro.");
}

/* ---------- Ajustes de quem usa ---------- */

export const regiaoEm = (m, x, y) => (x < 0 || y < 0 || x >= m.L || y >= m.A ? -1 : m.regiao[y * m.L + x]);
/** As duas regiões dos lados de uma linha entre casas. */
const lados = (m, { x, y, em }) => [regiaoEm(m, em === "v" ? x - 1 : x, em === "h" ? y - 1 : y), regiaoEm(m, x, y)];
/** A passagem mais perto do ponto: uma linha com regiões diferentes dos dois lados. */
export function passagemPerto(m, x, y) {
  let melhor = null, menor = 0.8;
  for (let b = Math.floor(y) - 1; b <= y + 1; b++) for (let a = Math.floor(x) - 1; a <= x + 1; a++) for (const em of ["v", "h"]) {
    const l = { x: a, y: b, em }, [p, q] = lados(m, l), d = em === "v" ? Math.hypot(x - a, y - b - 0.5) : Math.hypot(x - a - 0.5, y - b);
    if (p >= 0 && q >= 0 && p !== q && d < menor) { menor = d; melhor = l; }
  }
  return melhor;
}
export const medida = (o) => { const { w, h } = OBJETOS[o.tipo]; return o.r % 2 ? [h, w] : [w, h]; };
export const objetoEm = (m, x, y) => m.objetos.findLast((o) => { const [w, h] = medida(o); return x >= o.x && y >= o.y && x < o.x + w && y < o.y + h; });
/** Todas as casas do objeto precisam ser chão, sem outro objeto em cima. */
export function cabe(m, o, menos = null) {
  const [w, h] = medida(o);
  for (let y = o.y; y < o.y + h; y++) for (let x = o.x; x < o.x + w; x++) { const q = regiaoEm(m, x, y) >= 0 && objetoEm(m, x, y); if (q === false || (q && q !== menos)) return false; }
  return true;
}

/* ---------- Para a mesa ---------- */

/** O contorno de cada sala para a névoa: a sala, meia casa da parede em volta (ou uma casa inteira de mata) e a porta. Atrás de uma porta secreta, nada. */
export function contornoDaSala(m, n) {
  const L = m.L * 2, A = m.A * 2, dentro = new Uint8Array(L * A), reg = (x, y) => regiaoEm(m, x >> 1, y >> 1), cheia = new Uint8Array(L * A), v = m.fora ? 2 : 1;
  for (const c of m.salas[n].casas) { const x = (c % m.L) * 2, y = Math.floor(c / m.L) * 2; for (const k of [0, 1, L, L + 1]) dentro[y * L + x + k] = cheia[y * L + x + k] = 1; }
  for (let y = 0; y < A; y++) for (let x = 0; x < L; x++) if (!dentro[y * L + x] && reg(x, y) < 0)
    for (let b = -v; b <= v; b++) for (let a = -v; a <= v; a++) if (x + a >= 0 && y + b >= 0 && x + a < L && y + b < A && dentro[(y + b) * L + x + a]) cheia[y * L + x] = 1;
  for (const p of m.portas) if (p.tipo && p.tipo !== "secreta") {
    const [a, b] = lados(m, p);
    if (a === b || (a !== n && b !== n)) continue;
    const x = p.x * 2 - (p.em === "v" && b === n ? 1 : 0), y = p.y * 2 - (p.em === "h" && b === n ? 1 : 0);
    cheia[y * L + x] = cheia[p.em === "v" ? (y + 1) * L + x : y * L + x + 1] = 1;
  }
  const voltas = contornos((x, y) => cheia[y * L + x], L, A).map(soCantos).sort((a, b) => Math.abs(areaDe(b)) - Math.abs(areaDe(a))), saida = [...voltas.shift()];
  // Um buraco no meio entra na mesma linha, por uma ponte sem largura. Pedaço solto também.
  for (const v of voltas) saida.push(saida[0], ...v, v[0]);
  return saida.map(([x, y]) => [x / L, y / A]);
}
/** O campo `desenho` da imagem na mesa: grade certa, salas prontas e, com névoa, só a entrada aberta. */
/** As paredes: toda linha entre o chão e a rocha. Entre dois lugares com chão, quem segura é a porta; dentro de casa, a parede fina. Na mata não há. */
export function paredesDe(m) {
  const s = new Set(), chao = (x, y) => regiaoEm(m, x, y) >= 0;
  if (!aoArLivre(m.tipo) || m.predios) for (let y = 0; y <= m.A; y++) for (let x = 0; x <= m.L; x++) {
    if (chao(x, y) !== chao(x - 1, y)) s.add(`v${x},${y}`);
    if (chao(x, y) !== chao(x, y - 1)) s.add(`h${x},${y}`);
  }
  for (const d of divisorias(m)) s.add(`${d.em}${d.x},${d.y}`);
  return { casas: m.L, x: 0, y: 0, linhas: escreverLinhas(s) };
}
/** O que brilha no mapa. Fogo ilumina como uma tocha; vela, cristal e cogumelo, só o que está do lado. */
export const luzesDe = (m) => m.objetos.filter((o) => OBJETOS[o.tipo].luz).map((o) => { const [w, h] = medida(o); return { x: +((o.x + w / 2) / m.L).toFixed(4), y: +((o.y + h / 2) / m.A).toFixed(4), casas: OBJETOS[o.tipo].luz > 3 ? 8 : 2 }; });
export function paraMesa(m, nevoa, escuro = false) {
  const n4 = (n) => +n.toFixed(5);
  return {
    nevoa, grade: { ligada: true, casas: m.L, x: 0, y: 0 },
    salas: m.salas.map((s, n) => ({ id: s.id, nome: s.nome, pontos: contornoDaSala(m, n).map((p) => p.map(n4).join(",")).join(" ") })),
    passos: nevoa ? [{ sala: m.salas[0].id, abre: true }] : [],
    paredes: paredesDe(m), ...(escuro && { escuro: true }), luzes: luzesDe(m),
  };
}
