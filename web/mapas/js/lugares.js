/* O que há em cada sala: nome, objetos, água e buracos. Cada lugar é [nome, casas que pede, como arrumar]. */

import { OBJETOS } from "./objetos.js";
import { par } from "./construcoes.js";

const VIZ = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** As mãos que arrumam uma sala. Nada fica na frente de uma passagem. */
function arrumador(m, r, s, n) {
  const { L } = m, eh = (x, y) => x >= 0 && y >= 0 && x < m.L && y < m.A && m.regiao[y * L + x] === n, livre = new Set(s.casas);
  const passa = (c) => VIZ.some(([a, b]) => { const q = c + a + b * L, o = m.regiao[q]; return o >= 0 && o !== n && (!m.vaos || m.vaos.has(par(c, q))); });
  const trilha = new Set(m.pisadas && s.casas.filter((c) => m.pisadas.has(c) && !m.molhadas.has(c)));
  for (const c of [...livre]) if (m.pisadas?.has(c) || m.molhadas?.has(c)) livre.delete(c);
  for (const c of s.casas) if (passa(c)) { trilha.delete(c); livre.delete(c); if (m.tipo === "M") for (const [a, b] of VIZ) { const x = c % L, y = Math.floor(c / L), o = m.regiao[(y + b) * L + x + a]; if (o >= 0 && o !== n) livre.delete((y - b) * L + x - a); } }
  const nucleo = m.tipo !== "M" && livre.size ? [...livre] : s.casas, cx = nucleo.reduce((t, c) => t + (c % L), 0) / nucleo.length + 0.5, cy = nucleo.reduce((t, c) => t + Math.floor(c / L), 0) / nucleo.length + 0.5;
  const por = (tipo, x, y, giro = 0, naTrilha = false) => {
    const { w, h } = OBJETOS[tipo], [a, b] = giro % 2 ? [h, w] : [w, h], casas = [];
    for (let q = 0; q < b; q++) for (let p = 0; p < a; p++) { if (x + p < 0 || x + p >= L) return false; casas.push((y + q) * L + x + p); }
    if (!casas.every((c) => livre.has(c) || (naTrilha && trilha.has(c)))) return false;
    casas.forEach((c) => { livre.delete(c); trilha.delete(c); });
    m.objetos.push({ tipo, x, y, r: giro });
    return true;
  };
  const S = {
    por,
    meio: (tipo, giro = 0) => {
      const { w, h } = OBJETOS[tipo], [a, b] = giro % 2 ? [h, w] : [w, h];
      if (m.fora) return [...livre].map((c) => [c % L, Math.floor(c / L)]).sort((p, q) => Math.hypot(p[0] + a / 2 - cx, p[1] + b / 2 - cy) - Math.hypot(q[0] + a / 2 - cx, q[1] + b / 2 - cy)).some(([p, q]) => por(tipo, p, q, giro));
      const x = Math.round(cx - a / 2), y = Math.round(cy - b / 2);
      return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]].some(([p, q]) => por(tipo, x + p, y + q, giro));
    },
    /** Encostado na parede, de frente para a sala. */
    parede: (tipo, quantos = 1) => {
      const { w, h } = OBJETOS[tipo];
      let postos = 0;
      for (const c of r.embaralhar(s.casas)) {
        if (postos >= quantos) break;
        const x = c % L, y = Math.floor(c / L);
        for (const g of r.embaralhar([0, 1, 2, 3])) { // 0: costas para cima; 1: direita; 2: baixo; 3: esquerda
          const [a, b] = g % 2 ? [h, w] : [w, h], [vx, vy] = VIZ[g];
          let encosta = true;
          for (let k = 0; k < w && encosta; k++) { const px = g % 2 ? (g === 1 ? x + a - 1 : x) : x + k, py = g % 2 ? y + k : g === 0 ? y : y + b - 1; encosta = !eh(px + vx, py + vy); }
          if (encosta && por(tipo, x, y, g)) { postos++; break; }
        }
      }
      return postos;
    },
    espalhar: (tipo, quantos = 1) => { let q = quantos; for (const c of r.embaralhar([...livre])) { if (q <= 0) break; if (por(tipo, c % L, Math.floor(c / L), r.entre(0, 3))) q--; } },
    /** Bem no meio da trilha, atrapalhando a passagem. */
    naTrilha: (tipo, giro) => { for (const c of r.embaralhar([...trilha])) if (por(tipo, c % L, Math.floor(c / L), giro ?? r.entre(0, 3), true)) return true; return false; },
    /** No centro exato, mesmo com a trilha passando ali. */
    centro: (tipo) => { const { w, h } = OBJETOS[tipo], q = m.terra[0]; return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => por(tipo, Math.round(q.x - w / 2) + a, Math.round(q.y - h / 2) + b, 0, true)); },
    /** Em roda, de frente para o centro. */
    roda: (tipo, raio, quantos, fase = 0) => {
      const { w, h } = OBJETOS[tipo], q = m.terra[0];
      let postos = 0;
      for (let k = 0; k < quantos; k++) for (const [t, e] of [[0, 1], [0.2, 1], [-0.2, 1], [0, 1.18], [0.3, 1.18], [-0.3, 1.18], [0, 0.86], [0.38, 0.92], [-0.38, 0.92]]) {
        const g = ((k + t) / quantos) * 6.283 + fase, dx = Math.cos(g) * 1.12, dy = Math.sin(g), giro = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0, [a, b] = giro % 2 ? [h, w] : [w, h];
        if (por(tipo, Math.round(q.x + dx * raio * e - a / 2), Math.round(q.y + dy * raio * e - b / 2), giro)) { postos++; break; }
      }
      return postos;
    },
    /** O mato que sobra em volta: árvores soltas, arbustos e pedras. */
    mato: (cheio = 1) => {
      const n = (por1) => Math.round((s.casas.length / por1) * cheio * (0.7 + r() * 0.6));
      S.espalhar("arvore", n(38));
      if (m.tema === "S") S.espalhar("seca", n(70));
      S.espalhar("arbusto", n(26));
      S.espalhar("pedra", n(50));
      S.espalhar("toco", n(110));
      S.espalhar(m.tema === "S" ? "cogumelos" : m.tema === "N" ? "pedra" : "flores", n(60));
    },
    raio: m.terra?.[0]?.raio,
    /** Duas filas certinhas, deixando o meio livre. */
    filas: (tipo, passo = 2) => {
      if (s.w < 5 || s.h < 5) return S.cantos(tipo);
      const deitado = s.w >= s.h;
      for (let k = 1; k < (deitado ? s.w : s.h) - 1; k += passo) for (const f of [1, (deitado ? s.h : s.w) - 2]) por(tipo, s.x + (deitado ? k : f), s.y + (deitado ? f : k));
    },
    cantos: (tipo) => { for (const x of [s.x, s.x + s.w - 1]) for (const y of [s.y, s.y + s.h - 1]) por(tipo, x, y); },
    poca: (tipo, tamanho = 0.3) => {
      const raio = Math.max(1.1, Math.sqrt(s.casas.length) * tamanho), g = r() * 6;
      const casas = s.casas.filter((c) => { const x = (c % L) + 0.5 - cx, y = Math.floor(c / L) + 0.5 - cy, a = Math.atan2(y, x); return livre.has(c) && Math.hypot(x, y) < raio * (1 + 0.2 * Math.sin(2 * a + g) + 0.1 * Math.sin(3 * a)); });
      if (casas.length < 2) return;
      casas.forEach((c) => livre.delete(c));
      m.pocas.push({ tipo, casas });
    },
    talvez: (p, f) => r() < p && f(),
    grande: s.casas.length >= 36,
  };
  return S;
}

const deposito = (S) => { S.parede("caixa", 3); S.parede("barril", 3); S.espalhar("caixa", 1); };
const ruina = (S) => { S.espalhar("entulho", 4); S.espalhar("ossos", 1); };
const LUGARES = {
  MP: [
    ["Salão das colunas", 30, (S) => { S.filas("coluna"); S.meio("tapete"); }], ["Arsenal", 16, (S) => { S.parede("armas", 3); S.parede("caixa", 2); }],
    ["Alojamento", 16, (S) => { S.parede("cama", S.grande ? 5 : 3); S.parede("bau", 1); }], ["Depósito", 12, deposito],
    ["Biblioteca", 18, (S) => { S.parede("estante", S.grande ? 5 : 3); S.meio("mesa"); }], ["Refeitório", 24, (S) => { S.meio("mesa"); S.parede("barril", 2); S.parede("braseiro", 2); }],
    ["Prisão", 20, (S) => { S.parede("jaula", 3); S.espalhar("ossos", 1); }], ["Santuário", 20, (S) => { S.meio("altar"); S.parede("velas", 3); S.parede("estatua", 1); }],
    ["Sala do poço", 16, (S) => { S.meio("poco"); S.espalhar("entulho", 1); }], ["Laboratório", 16, (S) => { S.meio("caldeirao"); S.parede("estante", 2); S.parede("mesa", 1); }],
    ["Galeria das estátuas", 20, (S) => S.parede("estatua", 4)], ["Sala desabada", 12, ruina], ["Posto da guarda", 12, (S) => { S.meio("mesa"); S.parede("armas", 1); S.parede("braseiro", 1); }],
  ],
  MC: [
    ["Câmara dos sarcófagos", 24, (S) => { S.parede("sarcofago", 4); S.parede("velas", 2); }], ["Ossuário", 12, (S) => { S.espalhar("ossos", 5); S.parede("velas", 1); }],
    ["Capela", 24, (S) => { S.meio("altar"); S.parede("estatua", 2); S.parede("velas", 3); }], ["Salão das colunas", 30, (S) => { S.filas("coluna"); S.espalhar("ossos", 1); }],
    ["Sala de embalsamar", 16, (S) => { S.meio("mesa"); S.parede("estante", 2); S.parede("caldeirao", 1); }], ["Túmulo saqueado", 16, (S) => { S.meio("sarcofago"); S.espalhar("entulho", 2); S.parede("bau", 1); }],
    ["Galeria dos ancestrais", 20, (S) => { S.parede("estatua", 4); S.talvez(0.5, () => S.meio("tapete")); }], ["Cova aberta", 20, (S) => { S.poca("abismo", 0.28); S.espalhar("ossos", 2); }],
    ["Sala desabada", 12, ruina], ["Câmara do vigia", 12, (S) => { S.parede("braseiro", 2); S.parede("armas", 1); }], ["Depósito de oferendas", 12, (S) => { S.parede("bau", 2); S.parede("velas", 2); S.parede("barril", 1); }],
  ],
  ME: [
    ["Cisterna", 24, (S) => { S.poca("agua", 0.38); S.cantos("coluna"); }], ["Tanque", 16, (S) => { S.poca("agua", 0.36); S.parede("barril", 1); }], ["Depósito de contrabando", 12, deposito],
    ["Esconderijo", 16, (S) => { S.parede("cama", 2); S.meio("mesa"); S.parede("bau", 1); }], ["Ninho de ratos", 12, (S) => { S.espalhar("ossos", 3); S.espalhar("entulho", 2); }],
    ["Casa das comportas", 16, (S) => { S.poca("agua", 0.25); S.parede("jaula", 1); S.parede("caixa", 1); }], ["Jardim de fungos", 16, (S) => { S.espalhar("cogumelos", 5); S.talvez(0.5, () => S.poca("agua", 0.2)); }],
    ["Oficina abandonada", 16, (S) => { S.parede("mesa", 1); S.parede("estante", 2); S.espalhar("entulho", 2); }], ["Fosso", 16, (S) => { S.poca("abismo", 0.3); }],
    ["Sala desabada", 12, ruina], ["Laboratório escondido", 16, (S) => { S.meio("caldeirao"); S.parede("estante", 2); S.parede("jaula", 1); }],
  ],
  MG: [
    ["Salão congelado", 30, (S) => { S.filas("coluna"); S.poca("gelo", 0.2); }], ["Lago gelado", 20, (S) => { S.poca("gelo", 0.38); S.parede("cristais", 2); }], ["Câmara dos cristais", 12, (S) => S.parede("cristais", 5)],
    ["Alojamento abandonado", 16, (S) => { S.parede("cama", 3); S.espalhar("cristais", 1); }], ["Despensa fria", 12, deposito], ["Galeria das estátuas de gelo", 20, (S) => { S.parede("estatua", 4); S.parede("cristais", 1); }],
    ["Santuário do inverno", 20, (S) => { S.meio("altar"); S.parede("cristais", 3); }], ["Fenda", 16, (S) => S.poca("abismo", 0.3)], ["Sala do fogo", 12, (S) => { S.meio("fogueira"); S.parede("caixa", 2); }],
    ["Arsenal", 16, (S) => { S.parede("armas", 3); S.parede("bau", 1); }], ["Sala desabada", 12, ruina],
  ],
  C: [
    ["Lago subterrâneo", 24, (S) => { S.poca("agua", 0.36); S.parede("estalagmite", 3); }], ["Gruta dos cristais", 14, (S) => { S.parede("cristais", 6); S.espalhar("estalagmite", 1); }], ["Jardim de cogumelos", 14, (S) => S.espalhar("cogumelos", 7)],
    ["Acampamento", 14, (S) => { S.meio("fogueira"); S.parede("cama", 2); S.parede("caixa", 2); }], ["Ninho", 14, (S) => { S.espalhar("ossos", 4); S.espalhar("entulho", 2); }], ["Abismo", 20, (S) => { S.poca("abismo", 0.34); S.parede("estalagmite", 2); }],
    ["Floresta de pedra", 14, (S) => S.espalhar("estalagmite", 8)], ["Esconderijo", 14, (S) => { S.parede("caixa", 2); S.parede("barril", 2); S.parede("bau", 1); }], ["Nascente", 14, (S) => { S.poca("agua", 0.24); S.parede("cogumelos", 3); }],
    ["Pedras caídas", 12, (S) => { S.espalhar("entulho", 6); }], ["Altar esquecido", 16, (S) => { S.meio("altar"); S.parede("velas", 2); S.espalhar("ossos", 1); }], ["Câmara vazia", 10, (S) => { S.parede("estalagmite", 3); S.espalhar("entulho", 1); }],
  ],
};
Object.assign(LUGARES, {
  F: [
    ["Clareira das pedras", 14, (S) => { S.espalhar("menir", 5); S.espalhar("pedra", 2); }], ["Árvore antiga", 14, (S) => { S.meio("anciao"); S.espalhar("flores", 3); }], ["Ruínas na mata", 14, (S) => { S.espalhar("muro", 4); S.espalhar("entulho", 2); S.talvez(0.5, () => S.meio("estatua")); }],
    ["Clareira das flores", 12, (S) => { S.espalhar("flores", 7); }], ["Acampamento abandonado", 14, (S) => { S.meio("fogueira"); S.espalhar("barraca", 1); S.espalhar("lenha", 1); S.espalhar("caixa", 1); }], ["Círculo de cogumelos", 12, (S) => S.espalhar("cogumelos", 7)],
    ["Lagoa", 20, (S) => { S.poca("agua", 0.3); S.espalhar("pedra", 3); }], ["Árvores caídas", 14, (S) => { S.espalhar("tronco", 3); S.espalhar("toco", 3); }], ["Santuário esquecido", 14, (S) => { S.meio("altar"); S.espalhar("menir", 2); S.espalhar("velas", 1); }],
    ["Rochedos", 16, (S) => { S.espalhar("rochedo", 3); S.espalhar("pedra", 4); }], ["Clareira do lenhador", 14, (S) => { S.espalhar("lenha", 3); S.espalhar("toco", 4); S.espalhar("tronco", 1); }], ["Toca", 12, (S) => { S.espalhar("ossos", 3); S.espalhar("rochedo", 1); S.espalhar("arbusto", 3); }],
  ],
  E: [
    ["Carroça tombada", 20, (S) => { S.naTrilha("carroca", 1); S.espalhar("caixa", 3); S.espalhar("barril", 2); }], ["Emboscada", 20, (S) => { S.naTrilha("tronco", 1); S.espalhar("rochedo", 2); S.espalhar("arbusto", 5); }], ["Pouso de viajantes", 20, (S) => { S.meio("fogueira"); S.espalhar("dormir", 3); S.espalhar("tronco", 1); S.espalhar("carroca", 1); }],
    ["Marcos de pedra", 16, (S) => { S.espalhar("menir", 4); }], ["Ruínas à beira da estrada", 20, (S) => { S.espalhar("muro", 5); S.espalhar("entulho", 3); }], ["Posto abandonado", 20, (S) => { S.espalhar("barraca", 1); S.espalhar("cerca", 3); S.espalhar("barril", 2); S.espalhar("armas", 1); }],
    ["Santuário do viajante", 16, (S) => { S.meio("estatua"); S.espalhar("velas", 2); S.espalhar("flores", 3); }], ["Pedras caídas", 16, (S) => { S.naTrilha("pedra"); S.naTrilha("pedra"); S.espalhar("rochedo", 3); S.espalhar("pedra", 4); }], ["Campo cercado", 20, (S) => { S.espalhar("cerca", 5); S.espalhar("flores", 4); }],
  ],
  A: [
    ["Barracas", 14, (S) => { S.parede("barraca", 3); S.espalhar("lenha", 1); }], ["Depósito", 12, (S) => { S.parede("caixa", 3); S.parede("barril", 3); S.espalhar("caixa", 1); }], ["Posto de vigia", 12, (S) => { S.meio("fogueira"); S.parede("armas", 1); S.parede("estacas", 2); }],
    ["Carroças", 16, (S) => { S.espalhar("carroca", 2); S.parede("cerca", 2); S.espalhar("caixa", 2); }], ["Cozinha", 14, (S) => { S.meio("caldeirao"); S.parede("mesa", 1); S.parede("barril", 2); S.espalhar("lenha", 1); }], ["Prisioneiros", 14, (S) => { S.meio("jaula"); S.parede("estacas", 2); }],
    ["Campo de treino", 14, (S) => { S.parede("alvo", 3); S.parede("armas", 1); }], ["Dormitório", 12, (S) => { S.meio("fogueira"); S.espalhar("dormir", 4); }], ["Lugar de culto", 14, (S) => { S.meio("altar"); S.espalhar("menir", 3); S.espalhar("velas", 2); }], ["Lenha cortada", 12, (S) => { S.espalhar("lenha", 3); S.espalhar("toco", 4); }],
  ],
});
/** O pátio do acampamento, em volta do fogo. */
const PATIOS = [
  ["Fogueira central", (S) => { S.centro("fogueira"); S.roda("barraca", S.raio * 1.2, 8); S.roda("tronco", S.raio * 0.62, 4, 0.8); S.espalhar("lenha", 1); S.espalhar("caixa", 2); }],
  ["Pátio do bando", (S) => { S.centro("fogueira"); S.roda("barraca", S.raio * 1.12, 6, 0.4); S.roda("dormir", S.raio * 0.62, 4); S.parede("estacas", 7); S.espalhar("bau", 1); S.espalhar("barril", 2); }],
  ["Praça de armas", (S) => { S.centro("fogueira"); S.roda("tenda", S.raio * 1.1, 4, 0.78); S.parede("armas", 2); S.parede("estacas", 5); S.espalhar("mesa", 1); S.espalhar("caixa", 2); }],
];
const ULTIMO = {
  F: ["Coração da floresta", (S) => { S.meio("anciao"); S.espalhar("menir", 4); S.espalhar("bau", 1); S.espalhar("ossos", 2); }], A: ["Tenda do chefe", (S) => { S.meio("tenda"); S.espalhar("bau", 2); S.parede("braseiro", 2); S.parede("armas", 1); }],
  MP: ["Sala do trono", (S) => { S.parede("trono", 1); S.filas("coluna", 3); S.parede("bau", 2); S.parede("braseiro", 2); }], MC: ["Tumba do rei", (S) => { S.meio("sarcofago"); S.parede("estatua", 2); S.parede("bau", 2); S.parede("velas", 3); }],
  ME: ["Covil do chefe", (S) => { S.parede("trono", 1); S.parede("bau", 2); S.parede("caixa", 2); S.poca("agua", 0.18); }], MG: ["Trono de gelo", (S) => { S.parede("trono", 1); S.parede("cristais", 4); S.parede("bau", 2); }],
  C: ["Covil", (S) => { S.parede("bau", 2); S.espalhar("ossos", 4); S.parede("estalagmite", 3); S.espalhar("entulho", 1); }],
};

Object.assign(LUGARES, {
  T: [
    ["Cozinha", 9, (S) => { S.parede("fogao", 1); S.parede("mesa", 1); S.parede("barril", 1); S.parede("caixa", 1); }], ["Quarto de hóspedes", 9, (S) => { S.parede("cama", 2); S.parede("bau", 1); }], ["Adega", 9, (S) => { S.parede("barril", 5); S.parede("caixa", 1); }],
    ["Quarto de hóspedes", 9, (S) => { S.parede("cama", 1); S.parede("bau", 1); S.parede("mesinha", 1); }], ["Despensa", 9, (S) => { S.parede("caixa", 3); S.parede("barril", 2); }], ["Quarto do dono", 9, (S) => { S.parede("cama", 1); S.parede("estante", 1); S.parede("bau", 1); S.talvez(0.6, () => S.meio("tapete")); }],
    ["Sala reservada", 9, (S) => { S.meio("mesinha"); S.parede("velas", 1); S.parede("vaso", 1); }], ["Dormitório", 12, (S) => { S.parede("cama", 3); S.parede("bau", 1); }],
  ],
  H: [
    ["Cozinha", 9, (S) => { S.parede("fogao", 1); S.parede("mesa", 1); S.parede("barril", 1); }], ["Quarto", 9, (S) => { S.parede("cama", 1); S.parede("bau", 1); S.parede("vaso", 1); }], ["Despensa", 9, (S) => { S.parede("caixa", 2); S.parede("barril", 2); }],
    ["Escritório", 9, (S) => { S.parede("estante", 2); S.parede("mesinha", 1); S.parede("velas", 1); }], ["Quarto", 9, (S) => { S.parede("cama", 2); S.parede("estante", 1); }], ["Oficina", 9, (S) => { S.parede("mesa", 1); S.parede("armas", 1); S.parede("caixa", 1); }],
    ["Biblioteca", 12, (S) => { S.parede("estante", 3); S.meio("mesinha"); }], ["Lavanderia", 9, (S) => { S.parede("caldeirao", 1); S.parede("barril", 2); }], ["Capela da família", 9, (S) => { S.parede("altar", 1); S.parede("velas", 2); }],
  ],
});
/** Cômodos com lugar marcado: o salão, a rua da frente e o que há em volta. */
const frente = (...v) => (S) => { S.espalhar("lampiao", 1); v.forEach(([t, n]) => S.espalhar(t, n)); };
const quintal = (S) => { S.espalhar("arvore", 3); S.espalhar("arbusto", 4); S.espalhar("flores", 3); S.espalhar("lenha", 1); };
const CASA = {
  T: {
    rua: [["Frente da taverna", frente(["barril", 2], ["placa", 1], ["carroca", 1])], ["Frente da taverna", frente(["barril", 1], ["placa", 1], ["cerca", 2])]],
    quintal: [["Quintal", (S) => { quintal(S); S.espalhar("caixa", 2); }]],
    salao: [["Salão da taverna", (S) => { S.parede("balcao", 1); S.parede("lareira", 1); S.parede("barril", 2); S.talvez(0.6, () => S.parede("escada", 1)); S.espalhar("mesinha", S.grande ? 8 : 4); S.espalhar("mesa", S.grande ? 4 : 2); }]],
  },
  H: {
    rua: [["Frente da casa", frente(["flores", 2], ["cerca", 2])]],
    quintal: [["Quintal", quintal]],
    salao: [["Sala", (S) => { S.meio("tapete"); S.parede("lareira", 1); S.parede("mesa", 1); S.parede("estante", 1); S.parede("vaso", 2); S.grande && S.parede("escada", 1); }]],
  },
  U: {
    praca: [["Praça do mercado", (S) => { S.meio("poco"); S.espalhar("banca", S.grande ? 6 : 3); S.espalhar("lampiao", 2); S.espalhar("caixa", 2); S.espalhar("barril", 1); }],
      ["Praça da estátua", (S) => { S.meio("estatua"); S.espalhar("lampiao", 3); S.espalhar("flores", 5); S.espalhar("arvore", 2); S.espalhar("banca", 1); }],
      ["Praça da forca", (S) => { S.meio("jaula"); S.espalhar("lampiao", 2); S.espalhar("banca", 2); S.espalhar("carroca", 1); S.espalhar("entulho", 1); }]],
  },
};
const RUAS = [
  ["Rua do Ferreiro", (S) => { S.parede("lampiao", 2); S.parede("armas", 2); S.parede("barril", 2); }], ["Rua dos Padeiros", (S) => { S.parede("lampiao", 2); S.espalhar("banca", 1); S.parede("caixa", 2); }], ["Beco do Corvo", (S) => { S.parede("caixa", 2); S.parede("entulho", 2); S.espalhar("ossos", 1); }],
  ["Ladeira do Poço", (S) => { S.parede("lampiao", 2); S.parede("barril", 2); }], ["Rua das Lanternas", (S) => S.parede("lampiao", 5)], ["Travessa do Sapateiro", (S) => { S.parede("lampiao", 1); S.espalhar("banca", 1); S.parede("caixa", 1); }],
  ["Rua do Templo", (S) => { S.parede("lampiao", 2); S.parede("estatua", 2); S.parede("velas", 1); }], ["Viela dos Gatos", (S) => { S.parede("barril", 2); S.parede("caixa", 2); }], ["Rua dos Carroceiros", (S) => { S.espalhar("carroca", 1); S.parede("lampiao", 2); S.parede("lenha", 1); }],
  ["Rua Velha", (S) => { S.parede("lampiao", 1); S.parede("entulho", 1); S.parede("barril", 1); }], ["Rua da Feira", (S) => { S.espalhar("banca", 2); S.parede("lampiao", 1); S.parede("caixa", 2); }],
];

export function mobiliar(m, r) {
  const chave = m.tipo === "M" ? "M" + m.tema : m.tipo, salas = m.salas.filter((s) => !s.corredor), usados = new Map(), frio = m.tipo === "C" && m.tema === "G", morto = m.tipo === "C" && m.tema === "C";
  const ruas = m.predios ? r.embaralhar(RUAS) : [];
  let baralho = [];
  salas.forEach((s, n) => {
    const S = arrumador(m, r, s, m.salas.indexOf(s));
    let nome, arrumar;
    if (CASA[m.tipo]?.[s.marca]) [nome, arrumar] = r.um(CASA[m.tipo][s.marca]);
    else if (s.marca === "rua") [nome, arrumar] = n === 0 ? ["Rua principal", (Q) => { Q.parede("lampiao", 4); Q.parede("caixa", 1); Q.parede("barril", 1); Q.espalhar("carroca", 1); }] : ruas.pop() || ["Beco", (Q) => { Q.parede("caixa", 2); Q.parede("entulho", 1); }];
    else if (s.marca === "centro") [nome, arrumar] = r.um(PATIOS);
    else if (s.marca === "ponte") [nome, arrumar] = ["A ponte", () => { S.espalhar("pedra", 4); S.espalhar("placa", 1); }];
    else if (s.marca === "cruza") [nome, arrumar] = ["Encruzilhada", () => { S.meio("placa"); S.espalhar("menir", 1); S.espalhar("tronco", 1); }];
    else if (s.marca === "ramal") [nome, arrumar] = ["Desvio", () => S.talvez(0.5, () => S.naTrilha("tronco"))];
    else if (n === 0 && m.fora) [nome, arrumar] = [m.tipo === "E" ? "Começo da estrada" : "Chegada", () => { S.espalhar("placa", 1); S.espalhar("tronco", 1); }];
    else if (n === 0) [nome, arrumar] = ["Entrada", () => { S.parede("escada", 1) || S.meio("escada") || S.espalhar("escada", 1); S.parede(m.tipo === "C" ? "estalagmite" : "braseiro", 2); }];
    else if (n === salas.length - 1 && ULTIMO[chave]) [nome, arrumar] = ULTIMO[chave];
    else {
      if (!baralho.some((l) => l[1] <= s.casas.length)) baralho = [...baralho, ...(m.dentro && !baralho.length ? [LUGARES[chave][0], ...r.embaralhar(LUGARES[chave].slice(1))] : r.embaralhar(LUGARES[chave]))];
      const k = baralho.findIndex((l) => l[1] <= s.casas.length);
      [nome, , arrumar] = k < 0 ? ["Cela", 0, (Q) => Q.espalhar("entulho", 1)] : baralho.splice(k, 1)[0];
    }
    const antes = m.pocas.length;
    arrumar(S);
    if (frio) { m.pocas.slice(antes).forEach((p) => p.tipo === "agua" && (p.tipo = "gelo")); S.parede("cristais", 1); }
    if (morto) S.espalhar("ossos", 2);
    if (m.dentro) { s.pedra = /Cozinha|Adega|Despensa|Porão|Lavanderia/.test(nome); if (m.tema === "B" && !s.aberto) { S.espalhar("entulho", 1); S.talvez(0.4, () => S.espalhar("ossos", 1)); } }
    else if (m.fora && !m.predios) { S.mato(s.marca === "centro" ? 0.25 : m.tipo === "A" ? 0.5 : 1); if (m.tema === "N") m.pocas.slice(antes).forEach((p) => (p.tipo = "gelo")); }
    const vez = (usados.get(nome) || 0) + 1;
    usados.set(nome, vez);
    s.nome = vez > 1 ? `${nome} ${vez}` : nome;
  });
}
