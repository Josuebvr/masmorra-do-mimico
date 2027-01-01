/* As regras da torre de dados, sem tela. Quem desenha é dados.js. */

import { Mundo, alto, corpo, parar, soltar } from "./fisica.js";

const roda = (n, r, giro) => Array.from({ length: n }, (_, i) => { const a = giro + (i * 2 * Math.PI) / n; return [r * Math.cos(a), r * Math.sin(a)]; });
/** O contorno de cada dado visto de lado, apoiado numa face, na ordem dos ponteiros do relógio. */
export const DADOS = {
  d4: { faces: 4, cantos: [[-0.3, -0.85], [0.3, -0.85], [1.15, 0.75], [-1.15, 0.75]] },
  d6: { faces: 6, cantos: [[-0.85, -0.85], [0.85, -0.85], [0.85, 0.85], [-0.85, 0.85]] },
  d8: { faces: 8, cantos: [[-0.45, -0.8], [0.95, -0.8], [0.45, 0.8], [-0.95, 0.8]] },
  d10: { faces: 10, cantos: [[-0.5, -0.85], [0.5, -0.85], [1.1, 0.2], [0.6, 0.8], [-0.6, 0.8], [-1.1, 0.2]] },
  "d%": { faces: 10, cantos: [[-0.5, -0.85], [0.5, -0.85], [1.1, 0.2], [0.6, 0.8], [-0.6, 0.8], [-1.1, 0.2]] },
  d12: { faces: 12, cantos: roda(10, 1.05, Math.PI / 2 + Math.PI / 10) },
  d20: { faces: 20, cantos: roda(6, 1.12, Math.PI / 3) },
};
export const MESA = 2.7, CHANCES = 3;
const FUNDO = 6; // daqui para baixo da mesa o dado já caiu
const VIVOS = 16; // o que está mais fundo que isto na torre fica firme, e a torre pode crescer sem fim

const sorteio = (n) => Math.floor(Math.random() * n);
export class Torre {
  constructor() {
    this.mundo = new Mundo();
    this.mundo.por(corpo([[-MESA, 0], [MESA, 0], [MESA, 0.6], [-MESA, 0.6]], 0, 0.3, { fixo: true }));
    Object.assign(this, { dados: [], saco: [], jogo: -1, chances: CHANCES, melhor: 0, topo: 0, tempo: 0, fase: sorteio(628) / 100, espera: 0, fim: false, avisos: [] });
    this.proximo = this.sortear(); this.armar();
  }
  /** Um conjunto inteiro por vez, embaralhado e de uma cor só, como sai da caixinha. */
  sortear() {
    if (!this.saco.length) { this.jogo++; this.saco = Object.keys(DADOS); for (let i = this.saco.length - 1; i > 0; i--) { const j = sorteio(i + 1); [this.saco[i], this.saco[j]] = [this.saco[j], this.saco[i]]; } }
    const tipo = this.saco.pop(), n = sorteio(DADOS[tipo].faces) + 1;
    return { tipo, jogo: this.jogo, numero: tipo === "d%" ? `${n % 10}0` : tipo === "d10" ? String(n % 10) : String(n), critico: tipo === "d20" && n === 20 };
  }
  armar() { this.mao = this.proximo; this.proximo = this.sortear(); this.trocou = false; }
  /** Uma troca por dado: o da mão pelo próximo. */
  trocar() { if (this.mao && !this.trocou && !this.fim) { [this.mao, this.proximo] = [this.proximo, this.mao]; this.trocou = true; } }
  /** Onde o dado balança. Quanto mais alta a torre, mais depressa e mais longe. */
  get braco() { const n = this.dados.length; return { x: Math.sin(this.fase) * Math.min(4.6, 3 + n * 0.05), y: this.topo - 3.6 }; }
  largar() {
    if (!this.mao || this.fim) return false;
    const { x, y } = this.braco, d = corpo(DADOS[this.mao.tipo].cantos, x, y);
    this.dados.push(this.mundo.por(Object.assign(d, this.mao, { vy: 2, nasceu: this.tempo })));
    this.mao = null; this.espera = 0.55;
    return true;
  }
  /** Um d20 gigante atravessa a torre. */
  derrubar() {
    if (this.fim) return;
    this.acabar();
    this.dados.forEach(soltar);
    const lado = sorteio(2) ? 1 : -1, bola = corpo(DADOS.d20.cantos.map(([x, y]) => [x * 2, y * 2]), -9 * lado, Math.min(-5, this.topo + 4), { peso: 3 });
    this.mundo.por(Object.assign(bola, { tipo: "d20", numero: "20", critico: true, bola: true, vx: 21 * lado, vy: -3, w: 5 * lado, nasceu: this.tempo }));
    this.dados.push(bola);
  }
  acabar() { this.fim = true; this.mao = null; this.avisos.push("fim"); }
  get empilhados() { return this.dados.filter((d) => d.firme && !d.bola).length; }
  andar(s) {
    s = Math.min(s, 0.05);
    this.tempo += s; this.fase += s * (1.35 + Math.min(1.5, this.dados.length * 0.03));
    this.mundo.andar(s);
    let topo = 0;
    for (const d of [...this.dados]) {
      if (d.y > FUNDO) {
        this.mundo.tirar(d); this.dados.splice(this.dados.indexOf(d), 1);
        if (!this.fim) { this.chances--; this.avisos.push("caiu"); if (!this.chances) { this.dados.forEach(soltar); this.acabar(); } }
        continue;
      }
      const calmo = d.tocou && Math.hypot(d.vx, d.vy) < 0.8;
      if (calmo) topo = Math.min(topo, alto(d));
      if (!d.firme && calmo && d.y < 0.5 && this.tempo - d.nasceu > 0.7) {
        d.firme = true;
        if (d.critico && !this.fim && this.chances < CHANCES) { this.chances++; this.avisos.push("critico"); }
      }
    }
    if (!this.fim) {
      this.melhor = Math.max(this.melhor, this.empilhados);
      for (const d of this.dados) if (d.im && d.quieto > 0.5 && d.y > topo + VIVOS) parar(d);
    }
    this.topo += (topo - this.topo) * Math.min(1, s * 4);
    if (!this.mao && !this.fim && (this.espera -= s) <= 0) this.armar();
  }
}
