/* As regras da torre de dados, sem tela. Quem desenha é dados.js. */

import { Mundo, alto, corpo, parar, soltar } from "./fisica.js";
import { FACES, FORMAS } from "./formas.js";

export const MESA = 3.1, CHANCES = 3;
const FUNDO = 6; // daqui para baixo da mesa o dado já caiu
const SUMIU = 13; // ou, na torre alta, quando já despencou para fora da tela
const CONJUNTO = Object.keys(FACES).length;
const VIVOS = 16; // o que está mais fundo que isto na torre fica firme, e a torre pode crescer sem fim

const sorteio = (n) => Math.floor(Math.random() * n);
export class Torre {
  constructor() {
    this.mundo = new Mundo();
    this.mundo.por(corpo([[-MESA, 0], [MESA, 0], [MESA, 0.6], [-MESA, 0.6]], 0, 0.3, { fixo: true }));
    Object.assign(this, { dados: [], saco: [], jogo: -1, chances: CHANCES, melhor: 0, conjunto: CONJUNTO, topo: 0, tempo: 0, fase: sorteio(628) / 100, espera: 0, fim: false, avisos: [] });
    this.proximo = this.sortear(); this.armar();
  }
  /** Um conjunto inteiro por vez, embaralhado e de uma cor só, como sai da caixinha. */
  sortear() {
    if (!this.saco.length) { this.jogo++; this.saco = Object.keys(FACES); for (let i = this.saco.length - 1; i > 0; i--) { const j = sorteio(i + 1); [this.saco[i], this.saco[j]] = [this.saco[j], this.saco[i]]; } }
    const tipo = this.saco.pop(), n = sorteio(FACES[tipo]) + 1;
    return { tipo, jogo: this.jogo, numero: tipo === "d%" ? `${n % 10}0` : tipo === "d10" ? String(n % 10) : String(n), critico: tipo === "d20" && n === 20 };
  }
  armar() { this.mao = this.proximo; this.proximo = this.sortear(); this.trocou = false; }
  /** Uma troca por dado: o da mão pelo próximo. */
  trocar() { if (this.mao && !this.trocou && !this.fim) { [this.mao, this.proximo] = [this.proximo, this.mao]; this.trocou = true; } }
  /** Onde o dado balança. Quanto mais alta a torre, mais depressa e mais longe. */
  get braco() { const n = this.dados.length; return { x: Math.sin(this.fase) * Math.min(4.2, 3.2 + n * 0.05), y: this.topo - 3.2 }; }
  largar() {
    if (!this.mao || this.fim) return false;
    const { x, y } = this.braco, d = corpo(FORMAS[this.mao.tipo].cantos, x, y);
    this.dados.push(this.mundo.por(Object.assign(d, this.mao, { vy: 2, nasceu: this.tempo })));
    this.mao = null; this.espera = 0.55;
    return true;
  }
  /** Um d20 gigante atravessa a torre. */
  derrubar() {
    if (this.fim) return;
    this.acabar();
    this.dados.forEach(soltar);
    const lado = sorteio(2) ? 1 : -1, bola = corpo(FORMAS.d20.cantos.map(([x, y]) => [x * 2, y * 2]), -9 * lado, Math.min(-5, this.topo + 4), { peso: 3 });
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
      if (d.vy > 6) d.firme = false;
      if (d.y > FUNDO || (!this.fim && d.vy > 6 && d.y > this.topo + SUMIU)) {
        this.mundo.tirar(d); this.dados.splice(this.dados.indexOf(d), 1);
        if (!this.fim) { this.chances--; this.avisos.push("caiu"); if (!this.chances) { this.dados.forEach(soltar); this.acabar(); } }
        continue;
      }
      const calmo = d.tocou && Math.hypot(d.vx, d.vy) < 0.8;
      if (calmo || d.firme) topo = Math.min(topo, alto(d));
      if (!d.firme && calmo && d.y < 0.5 && this.tempo - d.nasceu > 0.7) {
        d.firme = true;
        if (d.critico && !d.premiado && !this.fim && this.chances < CHANCES) { d.premiado = true; this.chances++; this.avisos.push("critico"); }
      }
    }
    if (!this.fim) {
      this.melhor = Math.max(this.melhor, this.empilhados);
      // A cada conjunto inteiro a mais na torre, volta uma chance.
      if (this.melhor >= this.conjunto) { this.conjunto += CONJUNTO; if (this.chances < CHANCES) { this.chances++; this.avisos.push("conjunto"); } }
      for (const d of this.dados) if (d.im && d.quieto > 0.5 && d.y > topo + VIVOS) parar(d);
    }
    this.topo += (topo - this.topo) * Math.min(1, s * 4);
    if (!this.mao && !this.fim && (this.espera -= s) <= 0) this.armar();
  }
}
