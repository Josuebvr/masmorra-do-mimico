/* Toca o que o mestre escolheu, no mesmo ponto para todos. Cada um regula o próprio volume. */

import { agora, doc, emitir, mesa, ouvir } from "./conexao.js";
import { url } from "./arquivos.js";

const guardado = parseFloat(localStorage.getItem("mdm-som"));
export const som = { volume: Number.isFinite(guardado) ? guardado : 0.6, bloqueado: false };
let musica = null; // { arquivo, inicio, audio, alvo }
const ambientes = new Map();
const saindo = new Set();

export function regular(v) {
  som.volume = v;
  localStorage.setItem("mdm-som", v);
  if (musica) musica.audio.volume = musica.alvo * v;
  for (const a of ambientes.values()) a.audio.volume = a.alvo * v;
}

/** Sobe ou desce o volume aos poucos: corte seco quebra a cena. */
function deslizar(faixa, ate, ms, fim) {
  clearInterval(faixa.t);
  const de = faixa.audio.volume, inicio = Date.now();
  faixa.t = setInterval(() => {
    const k = Math.min(1, (Date.now() - inicio) / ms);
    faixa.audio.volume = Math.max(0, Math.min(1, de + (ate - de) * k));
    if (k === 1) { clearInterval(faixa.t); fim?.(); }
  }, 50);
}
function largar(faixa) {
  saindo.add(faixa);
  deslizar(faixa, 0, 1800, () => { faixa.audio.pause(); faixa.audio.src = ""; saindo.delete(faixa); });
}
function comecar(f, guardar) {
  const faixa = { arquivo: f.arquivo, inicio: f.inicio, alvo: Math.min(1, f.volume ?? 1), audio: new Audio() };
  // Com várias faixas no clima, é a tela do mestre que passa para a próxima.
  faixa.audio.loop = !(mesa.mestre && f.varias);
  faixa.audio.onended = () => faixa === musica && emitir("faixa_acabou");
  faixa.audio.volume = 0;
  guardar(faixa); // antes de baixar: se trocarem no meio, esta não chega a tocar
  url(f.arquivo).then((u) => {
    if (faixa !== musica && ![...ambientes.values()].includes(faixa)) return; // já trocou
    faixa.audio.src = u;
    faixa.audio.onloadedmetadata = () => {
      const d = faixa.audio.duration;
      if (Number.isFinite(d) && f.inicio) faixa.audio.currentTime = Math.max(0, (agora() - f.inicio) / 1000) % d;
    };
    tocar(faixa.audio);
    deslizar(faixa, faixa.alvo * som.volume, 1800);
  }).catch(() => {});
}
function tocar(audio) {
  audio.play().then(() => (som.bloqueado = false)).catch(() => (som.bloqueado = true));
}
// O navegador só libera som depois do primeiro toque na página.
for (const ev of ["pointerdown", "keydown"]) {
  addEventListener(ev, () => {
    if (!som.bloqueado) return;
    for (const f of [musica, ...ambientes.values()]) if (f?.audio.src && f.audio.paused) tocar(f.audio);
  });
}

function acertar() {
  const s = (mesa.mestre ? doc("som", 0) : mesa.visao.som) || {};
  const m = s.musica?.arquivo != null ? s.musica : null;
  if (musica && (!m || m.arquivo !== musica.arquivo || m.inicio !== musica.inicio)) { largar(musica); musica = null; }
  if (m && !musica) comecar(m, (f) => (musica = f));
  else if (m && (m.volume ?? 1) !== musica.alvo) { musica.alvo = Math.min(1, m.volume ?? 1); deslizar(musica, musica.alvo * som.volume, 400); }
  const quer = new Map((s.ambientes || []).filter((a) => a.arquivo != null).map((a) => [a.arquivo, a]));
  for (const [id, f] of ambientes) if (!quer.has(id)) { largar(f); ambientes.delete(id); }
  for (const [id, a] of quer) {
    const f = ambientes.get(id);
    if (!f) comecar(a, (x) => ambientes.set(id, x));
    else if ((a.volume ?? 1) !== f.alvo) { f.alvo = Math.min(1, a.volume ?? 1); deslizar(f, f.alvo * som.volume, 400); }
  }
}

ouvir("pronto", acertar);
ouvir("docs", (t) => t.has("som") && acertar());
ouvir("visao", (t) => t.has("som") && acertar());
ouvir("efeito", async (ev) => {
  const audio = new Audio(await url(ev.arquivo).catch(() => ""));
  audio.volume = Math.min(1, (ev.volume ?? 1) * som.volume);
  if (ev.inicio) audio.currentTime = ev.inicio;
  if (ev.fim > (ev.inicio || 0)) audio.ontimeupdate = () => audio.currentTime >= ev.fim && audio.pause();
  tocar(audio);
});
export function calar() {
  if (musica) largar(musica);
  musica = null;
  ambientes.forEach(largar);
  ambientes.clear();
}
