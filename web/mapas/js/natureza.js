/* Os traçados sem parede reta: caverna, floresta, estrada e acampamento.
   Cada função devolve { salas, regiao, portas } como a masmorra, e mais o que é só daqui:
   trilhas [{pontos, largura, rodas}], rio {pontos, largura}, pontes [{x, y, giro, comp, larg, tipo}] e terra [{x, y, raio}].
   Ao ar livre, casa sem região é mata fechada. */

const VIZ = [[0, -1], [1, 0], [0, 1], [-1, 0]], VOLTA = Math.PI * 2;

/** Uma linha que serpenteia de um ponto a outro, com um ponto a cada quarto de casa. */
function serpente(r, a, b, ginga = 1) {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, curva = (r() - 0.5) * Math.min(6, d * 0.5) * ginga, fase = r() * 6, v = [];
  for (let t = 0; t < 1; t += 0.25 / d) {
    const jeito = Math.sin(t * Math.PI) * (curva + Math.sin(t * 9 + fase) * 0.8 * ginga);
    v.push([a.x + (b.x - a.x) * t - ((b.y - a.y) / d) * jeito, a.y + (b.y - a.y) * t + ((b.x - a.x) / d) * jeito]);
  }
  return [...v, [b.x, b.y]];
}
const perto = (pontos, x, y) => { let n = Infinity; for (const p of pontos) { const d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < n) n = d; } return Math.sqrt(n); };
/** As casas cujo meio fica a menos de `raio` da linha. */
function casasPerto({ L, A }, pontos, raio, f) {
  for (const [x, y] of pontos) for (let b = Math.floor(y - raio); b <= y + raio; b++) for (let a = Math.floor(x - raio); a <= x + raio; a++) if (a >= 0 && b >= 0 && a < L && b < A && Math.hypot(a + 0.5 - x, b + 0.5 - y) < raio) f(b * L + a);
}

/* ---------- Clareiras e salões ---------- */

/** Abre as bolhas e os caminhos entre elas. `beira`: quantas casas ficam fechadas na borda do mapa. */
function abrir(m, r, bolhas, caminhos, beira) {
  const { L, A } = m, i = (x, y) => y * L + x, regiao = new Int16Array(L * A).fill(-1), pode = (x, y) => x >= beira && y >= beira && x < L - beira && y < A - beira;
  bolhas.forEach((b, n) => {
    const ondas = [r() * 7, r() * 7, r() * 7];
    for (let y = 0; y < A; y++) for (let x = 0; x < L; x++) {
      const dx = (x + 0.5 - b.x) / b.achata, dy = (y + 0.5 - b.y) * b.achata, g = Math.atan2(dy, dx);
      const borda = b.raio * (1 + 0.16 * Math.sin(2 * g + ondas[0]) + 0.12 * Math.sin(3 * g + ondas[1]) + 0.07 * Math.sin(5 * g + ondas[2]));
      if (pode(x, y) && regiao[i(x, y)] < 0 && Math.hypot(dx, dy) < borda) regiao[i(x, y)] = n;
    }
  });
  const passagem = new Set();
  for (const { pontos, vao } of caminhos) { const f = r() * 6; pontos.forEach((p, k) => casasPerto(m, [p], vao * (1 + 0.22 * Math.sin(k * 0.2 + f)), (c) => { if (regiao[c] < 0 && pode(c % L, Math.floor(c / L))) passagem.add(c); })); }
  tapar(m, regiao, passagem, Math.max(1, beira));
  return repartir(m, regiao, passagem, bolhas.length);
}
/** Tapa os dentes: casa fechada com quase tudo aberto em volta abre também. */
function tapar({ L, A }, regiao, passagem, beira) {
  const aberto = (x, y) => regiao[y * L + x] >= 0 || passagem.has(y * L + x);
  for (let vez = 0; vez < 2; vez++) {
    const novas = [];
    for (let y = beira; y < A - beira; y++) for (let x = beira; x < L - beira; x++) if (!aberto(x, y)) { let n = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) n += aberto(x + a, y + b); if (n >= 5) novas.push(y * L + x); }
    novas.forEach((c) => passagem.add(c));
  }
}
/** Cada casa de caminho fica com o lugar mais perto de caminhar. */
function repartir({ L, A }, regiao, passagem, quantas) {
  const fila = [];
  for (let c = 0; c < L * A; c++) if (regiao[c] >= 0) fila.push(c);
  for (const c of fila) { const x = c % L, y = (c - x) / L; for (const [a, b] of VIZ) { const q = (y + b) * L + x + a; if (x + a >= 0 && y + b >= 0 && x + a < L && y + b < A && passagem.has(q) && regiao[q] < 0) { regiao[q] = regiao[c]; fila.push(q); } } }
  const salas = Array.from({ length: quantas }, (_, n) => {
    const casas = [];
    regiao.forEach((v, c) => v === n && casas.push(c));
    const xs = casas.map((c) => c % L), ys = casas.map((c) => Math.floor(c / L)), x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x + 1, h: Math.max(...ys) - y + 1, casas, corredor: false, suave: true };
  });
  return salas.some((s) => s.casas.length < 10) ? null : { salas, regiao, portas: [] };
}
/** Solta bolhas sem encostar uma na outra. */
function soltar({ L, A }, r, quantas, { menor, maior, aperto, beira, vao }) {
  const v = [];
  for (let t = 0; t < 900 && v.length < quantas; t++) {
    const raio = t > 450 ? menor + r() * 0.4 : menor + r() * (t > 200 ? aperto : maior) , b = { raio, x: beira + raio + r() * (L - 2 * beira - 2 * raio), y: beira + raio + r() * (A - 2 * beira - 2 * raio), achata: 0.8 + r() * 0.45 };
    if (v.every((o) => Math.hypot(o.x - b.x, o.y - b.y) > (o.raio + b.raio) * 1.1 + vao)) v.push(b);
  }
  return v;
}
/** O mínimo para ligar todas, mais umas voltas. */
function pares(r, bolhas, longe) {
  const todos = bolhas.flatMap((a, n) => bolhas.slice(n + 1).map((b, k) => [n, n + 1 + k, Math.hypot(a.x - b.x, a.y - b.y)])).sort((p, q) => p[2] - q[2]), grupo = bolhas.map((_, n) => n), v = [], sobras = [];
  for (const [a, b, d] of todos) if (grupo[a] !== grupo[b]) { const g = grupo[b]; grupo.forEach((x, n) => x === g && (grupo[n] = grupo[a])); v.push([a, b]); } else if (d < longe) sobras.push([a, b]);
  return [...v, ...r.embaralhar(sobras).slice(0, Math.max(1, Math.round(bolhas.length * 0.25)))];
}
/** O ponto fora do mapa mais perto de um lugar, e a distância até ele. */
const saida = ({ L, A }, b) => [[-1.5, b.y, b.x], [L + 1.5, b.y, L - b.x], [b.x, -1.5, b.y], [b.x, A + 1.5, A - b.y]].map(([x, y, d]) => ({ x, y, d })).reduce((p, q) => (q.d < p.d ? q : p));

/* ---------- Rio e pontes ---------- */

/** Sorteia alguns rios e fica com o que menos corre por cima dos caminhos. */
function correr(m, r, caminhos, { largura, deitado, tipos, chao }) {
  const { L, A } = m;
  let melhor = null, menor = Infinity;
  for (let k = 0; k < 14; k++) {
    const d = deitado ?? r() < 0.4, a = 0.15 + r() * 0.7, b = Math.min(0.9, Math.max(0.1, a + (r() - 0.5) * 0.7));
    const pontos = d ? serpente(r, { x: -1.5, y: A * a }, { x: L + 1.5, y: A * b }, 1.5) : serpente(r, { x: L * a, y: -1.5 }, { x: L * b, y: A + 1.5 }, 1.5), pontes = [];
    let custo = 0;
    for (const c of caminhos) c.pontos.forEach(([x, y], n) => {
      const q = perto(pontos, x, y);
      if (q < largura) custo++;
      if (q > 0.2 || pontes.some((p) => Math.hypot(p.x - x, p.y - y) < 3.2)) return;
      const [e, f] = [c.pontos[Math.max(0, n - 3)], c.pontos[Math.min(c.pontos.length - 1, n + 3)]], j = pontos.findIndex((p) => Math.hypot(p[0] - x, p[1] - y) <= q + 1e-9), [g, h] = [pontos[Math.max(0, j - 3)], pontos[Math.min(pontos.length - 1, j + 3)]];
      const giro = Math.atan2(f[1] - e[1], f[0] - e[0]), corre = Math.atan2(h[1] - g[1], h[0] - g[0]);
      pontes.push({ x, y, giro, comp: largura / Math.max(0.6, Math.abs(Math.sin(giro - corre))) + 1.3, larg: c.largura + 0.5 });
    });
    custo += pontes.length ? pontes.length * 4 : 60;
    // Debaixo da terra, só vale o rio que aparece nos salões.
    if (chao) custo -= pontos.filter(([x, y]) => chao[Math.floor(y) * L + Math.floor(x)] >= 0 && x > 0 && y > 0 && x < L && y < A).length * 0.7;
    if (custo < menor) { menor = custo; melhor = { rio: { pontos, largura }, pontes }; }
  }
  melhor.pontes.forEach((p) => (p.tipo = r.um(tipos)));
  return melhor;
}
/** Guarda o que é molhado e o que é pisado, para nenhum objeto cair ali. */
function completar(m, feito, extras) {
  const molhadas = new Set(), pisadas = new Set();
  Object.assign(feito, { trilhas: [], pontes: [], terra: [], rio: null }, extras);
  if (feito.rio) casasPerto(m, feito.rio.pontos, feito.rio.largura / 2 + 0.6, (c) => molhadas.add(c));
  for (const p of feito.pontes) for (let t = -p.comp / 2; t <= p.comp / 2; t += 0.4) casasPerto(m, [[p.x + Math.cos(p.giro) * t, p.y + Math.sin(p.giro) * t]], p.larg / 2 + 0.6, (c) => molhadas.add(c));
  for (const t of feito.trilhas) casasPerto(m, t.pontos, t.largura / 2 + 0.35, (c) => pisadas.add(c));
  return Object.assign(feito, { molhadas, pisadas });
}

/* ---------- Os quatro lugares ---------- */

export function caverna(m, r, quantas) {
  const pequeno = m.tamanho === "P", bolhas = soltar(m, r, Math.round(quantas * 0.75) + 1, { menor: 2.2, maior: pequeno ? 1.3 : 2.4, aperto: 1.3, beira: 3, vao: 1.6 });
  if (bolhas.length < 3) return null;
  const caminhos = pares(r, bolhas, 15).map(([a, b]) => ({ pontos: serpente(r, bolhas[a], bolhas[b]), vao: 1.05, largura: 0.9 })), feito = abrir(m, r, bolhas, caminhos, 2);
  return feito && completar(m, feito, r() < (pequeno ? 0.25 : 0.45) ? correr(m, r, caminhos, { largura: 1.5 + r() * 0.6, tipos: ["madeira", "madeira", "pedras"], chao: feito.regiao }) : {});
}

export function floresta(m, r, quantas) {
  const bolhas = soltar(m, r, Math.round(quantas * 0.6) + 1, { menor: 2.7, maior: m.tamanho === "P" ? 1 : 2.2, aperto: 1, beira: 0.8, vao: 0.6 });
  if (bolhas.length < 3) return null;
  const caminhos = pares(r, bolhas, 16).map(([a, b]) => ({ pontos: serpente(r, bolhas[a], bolhas[b]), vao: 1.5, largura: 0.8 }));
  // A trilha chega por uma borda e sai por outra, o mais longe que der.
  const portas = bolhas.map((b, n) => ({ n, s: saida(m, b) })), chegada = [...portas].sort((a, b) => a.s.d - b.s.d)[0], fim = portas.filter((p) => p.n !== chegada.n && p.s.d < 9).sort((a, b) => Math.hypot(b.s.x - chegada.s.x, b.s.y - chegada.s.y) - Math.hypot(a.s.x - chegada.s.x, a.s.y - chegada.s.y))[0];
  for (const p of [chegada, fim]) if (p) caminhos.push({ pontos: serpente(r, bolhas[p.n], p.s, 0.6), vao: 1.5, largura: 0.8 });
  const feito = abrir(m, r, bolhas, caminhos, 0);
  return feito && completar(m, feito, { entrada: chegada.n, trilhas: caminhos, ...(r() < 0.6 ? correr(m, r, caminhos, { largura: 1.5 + r() * 0.8, tipos: ["madeira", "madeira", "pedras"] }) : {}) });
}

export function estrada(m, r) {
  const { L, A } = m, n = { P: 3, M: 4, G: 6 }[m.tamanho], f = Array.from({ length: 7 }, () => r() * 6), meia = Math.min(7.6, A * 0.26), pontos = [];
  for (let x = -1.5; x <= L + 1.5; x += 0.25) pontos.push([x, A / 2 + A * 0.11 * Math.sin((x / L) * 3.8 + f[0]) + A * 0.05 * Math.sin((x / L) * 8 + f[1])]);
  const caminhos = [{ pontos, largura: 2.3, rodas: true }], cruza = m.tamanho !== "P" && r() < 0.6 ? pontos[Math.floor(pontos.length * (0.3 + r() * 0.4))] : null;
  if (cruza) caminhos.push({ pontos: serpente(r, { x: cruza[0], y: cruza[1] }, { x: cruza[0] + (r() - 0.5) * 9, y: r() < 0.5 ? -1.5 : A + 1.5 }, 0.7), largura: 1.5, rodas: true });
  const regiao = new Int16Array(L * A).fill(-1), trecho = (x, y) => Math.max(0, Math.min(n - 1, Math.floor(((x + 1.3 * Math.sin(y * 0.7 + f[2])) / L) * n)));
  for (let y = 0; y < A; y++) for (let x = 0; x < L; x++) {
    const a = x + 0.5, b = y + 0.5, d = perto(pontos, a, b), cima = b < pontos[Math.round((a + 1.5) * 4)][1];
    if (d < meia * (0.86 + 0.24 * Math.sin(a * 0.33 + f[cima ? 3 : 4]) + 0.12 * Math.sin(a * 0.9 + f[cima ? 5 : 6]))) regiao[y * L + x] = trecho(x, y);
    else if (cruza && perto(caminhos[1].pontos, a, b) < 2.6 + 0.4 * Math.sin(b + f[2])) regiao[y * L + x] = n;
  }
  const passagem = new Set();
  tapar(m, regiao, passagem, 1);
  const feito = repartir(m, regiao, passagem, n + (cruza ? 1 : 0));
  if (!feito) return null;
  const agua = r() < 0.5 ? correr(m, r, caminhos, { largura: 1.9 + r(), deitado: false, tipos: ["madeira", "pedra"] }) : {}, onde = ([x, y]) => feito.salas[regiao[Math.floor(y) * L + Math.floor(x)]];
  if (cruza) { onde(cruza).marca = "cruza"; feito.salas[n].marca = "ramal"; }
  for (const p of agua.pontes || []) { const s = p.x > 0 && p.y > 0 && p.x < L && p.y < A && onde([p.x, p.y]); if (s && s.marca !== "ramal") s.marca = "ponte"; }
  return completar(m, feito, { entrada: 0, trilhas: caminhos, ...agua });
}

export function acampamento(m, r) {
  const { L, A } = m, quantas = { P: 3, M: 5, G: 8 }[m.tamanho], raio = A * 0.235, meio = { x: L / 2 + (r() - 0.5) * L * 0.1, y: A / 2 + (r() - 0.5) * 2, raio, achata: 1.14 }, bolhas = [meio], menor = A * 0.09 + 0.9;
  for (let t = 0; t < 700 && bolhas.length <= quantas; t++) {
    const q = menor + r() * (t > 350 ? 0.3 : 1.1), g = r() * VOLTA, b = { raio: q, x: L / 2 + Math.cos(g) * (L / 2 - q - 1) * (0.75 + r() * 0.25), y: A / 2 + Math.sin(g) * (A / 2 - q - 1), achata: 0.9 + r() * 0.25 };
    if (Math.hypot((b.x - meio.x) / 1.14, (b.y - meio.y) * 1.14) > raio + q * 0.85 && bolhas.slice(1).every((o) => Math.hypot(o.x - b.x, o.y - b.y) > (o.raio + q) * 1.08 + 0.5)) bolhas.push(b);
  }
  if (bolhas.length < quantas) return null;
  const caminhos = bolhas.slice(1).map((b) => ({ pontos: serpente(r, meio, b, 0.6), vao: 1.8, largura: 0.9 })), ordem = bolhas.map((b, n) => ({ n, s: saida(m, b) })).slice(1).sort((a, b) => a.s.d - b.s.d);
  for (const p of ordem.slice(0, m.tamanho === "P" || r() < 0.4 ? 1 : 2)) caminhos.push({ pontos: serpente(r, bolhas[p.n], p.s, 0.5), vao: 1.6, largura: 0.9 });
  const feito = abrir(m, r, bolhas, caminhos, 0);
  if (!feito) return null;
  feito.salas[0].marca = "centro";
  return completar(m, feito, { entrada: ordem[0].n, trilhas: caminhos, terra: [{ x: meio.x, y: meio.y, raio: raio * 0.62 }], ...(r() < 0.4 ? correr(m, r, caminhos, { largura: 1.4 + r() * 0.6, tipos: ["madeira", "pedras"] }) : {}) });
}
