/* Comida, bebida e o descanso longo: quem come o quê, de quem é a bolsa e quanto custa a estalagem.
   Um dia pede uma comida e uma bebida, como no SRD 5.2. Só conta, sem tela, para poder ser testado fora do navegador. */

import { dinheiro, dinheiroDe, plural } from "./equipamento.js";

/* nome, preço em cobre, o que é. Cada um vale um dia. */
const lista = (tipo, itens) => itens.map(([nome, preco, texto]) => ({ nome, plural: plural(nome), preco, tipo, texto }));
export const COMIDAS = lista("comida", [
  ["Filão de pão", 2, "Um pão grande, de casca dura."], ["Peça de queijo", 10, "Forte no cheiro e no gosto."], ["Saco de maçãs", 3, "Pequenas, azedas e firmes."],
  ["Tira de carne seca", 10, "Dura de mastigar, boa de guardar."], ["Peixe defumado", 6, "Embrulhado em folhas."], ["Linguiça curada", 8, "Com alho. Muito alho."],
  ["Torta de carne", 12, "Ninguém pergunta qual carne."], ["Pote de mel com nozes", 25, "Doce e pesado: sustenta o dia."], ["Cesto de cogumelos", 4, "Quem colheu garante que são dos bons."],
]);
export const BEBIDAS = lista("bebida", [
  ["Cantil de água", 1, "Água limpa para um dia."], ["Garrafa de cerveja", 4, "Escura e encorpada."], ["Garrafa de sidra", 5, "De maçã, um pouco azeda."],
  ["Garrafa de vinho", 20, "Vinho comum, de mesa."], ["Garrafa de hidromel", 40, "Mel, água e paciência."], ["Garrafa de vinho fino", 1000, "Rótulo antigo, rolha selada."],
]);
const RACAO = { nome: "Ração para um dia", plural: "rações para um dia", tipo: "comida" }, ODRE = { nome: "Odre", plural: "odres", tipo: "bebida" }, VAZIO = { nome: "Odre vazio", plural: "odres vazios" };
export const RACAO_NOME = RACAO.nome;
/** Entram no catálogo ao lado dos itens do SRD. */
export const PARA_O_CATALOGO = [...COMIDAS, ...BEBIDAS].map((x) => ({ id: `nosso-${x.nome}`, nosso: true, nome: x.nome, en: "", grupo: "Comida e bebida", preco: x.preco, texto: [`${x.texto} ${x.tipo === "comida" ? "Alimenta" : "Mata a sede de"} uma pessoa por um dia.`] }))
  .concat({ id: "nosso-odre-vazio", nosso: true, nome: VAZIO.nome, en: "", grupo: "Comida e bebida", preco: 20, texto: ["Enche de novo no próximo descanso longo perto de água."] });

const chaveDe = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
/* A ordem em que se gasta: o que estraga primeiro, a ração por último; o odre antes das garrafas, porque enche de novo. */
const ORDEM = [...COMIDAS, RACAO, ODRE, ...BEBIDAS], NOMES = new Map();
for (const x of [...ORDEM, VAZIO]) for (const t of [x.nome, x.plural]) NOMES.set(chaveDe(t), x);
for (const t of ["ração", "rações", "ração de viagem", "rações de viagem", "rações paras uns dias", "dias de rações", "dias de ração"]) NOMES.set(chaveDe(t), RACAO);
for (const t of ["cantil", "cantis", "cantil cheio"]) NOMES.set(chaveDe(t), ODRE);

/** { n, x } de uma linha da bolsa que se come ou bebe, ou nada. */
export function ler(texto) {
  const [, n, resto] = texto.match(/^(\d{1,4}) +(.+)$/) || [null, 1, texto], x = NOMES.get(chaveDe(resto));
  return x ? { n: +n, x } : null;
}
const escrever = (x, n) => (n === 1 ? x.nome : `${n} ${x.plural}`);
/** Soma na linha que já existe, como o servidor faz. */
function somar(bolsa, x, n) {
  const i = bolsa.findIndex((t) => ler(t)?.x === x);
  if (i < 0) bolsa.push(escrever(x, n)); else bolsa[i] = escrever(x, ler(bolsa[i]).n + n);
}
function tirarUm(bolsa, i) {
  const { n, x } = ler(bolsa[i]);
  if (n > 1) bolsa[i] = escrever(x, n - 1); else bolsa.splice(i, 1);
  if (x === ODRE) somar(bolsa, VAZIO, 1);
  return x;
}

/** O que vem dentro dos pacotes prontos, segundo o SRD. */
const PACOTES = {
  "pacote de explorador": ["Mochila", "Saco de dormir", "2 frascos de óleo", "10 rações para um dia", "Corda", "Caixa de fogo", "10 tochas", "Odre"],
  "pacote de masmorra": ["Mochila", "Saco de estrepes", "Pé de cabra", "2 frascos de óleo", "10 rações para um dia", "Corda", "Caixa de fogo", "10 tochas", "Odre"],
  "pacote de assaltante": ["Mochila", "Saco de esferas", "Sino", "10 velas", "Pé de cabra", "Lanterna coberta", "7 frascos de óleo", "5 rações para um dia", "Corda", "Caixa de fogo", "Odre"],
  "pacote de sacerdote": ["Mochila", "Cobertor", "Água benta", "Lâmpada", "7 rações para um dia", "Manto", "Caixa de fogo"],
  "pacote de artista": ["Mochila", "Saco de dormir", "Sino", "Lanterna furta-fogo", "3 fantasias", "Espelho", "8 frascos de óleo", "9 rações para um dia", "Caixa de fogo", "Odre"],
};
export const dentroDoPacote = (texto) => PACOTES[chaveDe(texto)] || null;
const abrirPacote = (bolsa) => {
  const i = bolsa.findIndex(dentroDoPacote);
  if (i < 0) return false;
  const [pacote] = bolsa.splice(i, 1);
  for (const t of dentroDoPacote(pacote)) { const l = ler(t); if (l) somar(bolsa, l.x, l.n); else bolsa.push(t); }
  return true;
};

/** Para quantos dias a bolsa dá, contando os pacotes ainda fechados. */
export function mantimentos(equipamento = []) {
  const soma = { comida: 0, bebida: 0 };
  for (const t of equipamento.flatMap((x) => dentroDoPacote(x) || [x])) { const l = ler(t); if (l?.x.tipo) soma[l.x.tipo] += l.n; }
  return soma;
}

/* ---------- Descanso longo ---------- */

/** Diária e refeição do SRD somadas, em cobre. */
export const ESTALAGENS = [["Miserável", 8], ["Pobre", 12], ["Modesta", 60], ["Confortável", 100], ["Rica", 230], ["Aristocrática", 460]];
const FOME = 5;

/** O melhor pedaço de um tipo numa bolsa, abrindo um pacote se for preciso. */
function achar(bolsa, tipo) {
  const melhor = () => bolsa.map((t, i) => ({ i, l: ler(t) })).filter(({ l }) => l?.x.tipo === tipo).sort((a, b) => ORDEM.indexOf(a.l.x) - ORDEM.indexOf(b.l.x))[0]?.i ?? -1;
  const i = melhor();
  return i >= 0 || !abrirPacote(bolsa) ? i : melhor();
}
/** Quem paga e quem come. `modos`: Map id → "bolsa" | "ouro" | "sem" | "nao". Quem tem de sobra divide com quem não tem.
    Devolve, para cada um que descansa: { p, tirar, por, custo, comeu, bebeu, conta, vira }. */
export function planejar(gente, modos, { agua = true, diaria = 0 } = {}) {
  const fichas = gente.map((p) => ({ p, modo: modos.get(p.id) || "bolsa", antes: [...(p.ficha?.equipamento || [])], bolsa: [...(p.ficha?.equipamento || [])], tem: dinheiroDe(p), custo: 0, comeu: false, bebeu: false, conta: [] }));
  const vao = fichas.filter((f) => f.modo !== "nao");
  for (const f of vao.filter((x) => x.modo === "ouro")) {
    const paga = f.tem - f.custo >= diaria ? f : [...vao].sort((a, b) => b.tem - b.custo - (a.tem - a.custo)).find((x) => x.tem - x.custo >= diaria);
    if (!paga) { f.modo = "bolsa"; f.semOuro = true; continue; }
    paga.custo += diaria;
    f.comeu = f.bebeu = true;
    f.conta.push(paga === f ? `paga ${dinheiro(diaria)}` : `${paga.p.nome} paga ${dinheiro(diaria)}`);
  }
  // Primeiro cada um com o que é seu; só depois se pede ao grupo.
  const comem = vao.filter((x) => x.modo === "bolsa");
  for (const deQuem of ["seu", "grupo"]) for (const f of comem) for (const [tipo, foi] of [["comida", "comeu"], ["bebida", "bebeu"]]) {
    if (f[foi]) continue;
    if (tipo === "bebida" && agua) { f.bebeu = true; continue; }
    for (const g of deQuem === "seu" ? [f] : [...vao].filter((x) => x !== f).sort((a, b) => mantimentos(b.bolsa)[tipo] - mantimentos(a.bolsa)[tipo])) {
      const i = achar(g.bolsa, tipo);
      if (i < 0) continue;
      const x = tirarUm(g.bolsa, i);
      f[foi] = true;
      f.conta.push((x === ODRE ? "água do odre" : x === RACAO ? "ração" : x.nome.toLowerCase()) + (g === f ? "" : ` de ${g.p.nome}`));
      break;
    }
  }
  // Perto de água, ou na estalagem, os odres enchem de novo.
  for (const f of vao) if (agua || f.modo === "ouro") { const i = f.bolsa.findIndex((t) => ler(t)?.x === VAZIO); if (i >= 0) { const { n } = ler(f.bolsa[i]); f.bolsa.splice(i, 1); somar(f.bolsa, ODRE, n); } }
  return fichas.map((f) => {
    const sobra = [...f.antes], por = [];
    for (const t of f.bolsa) { const i = sobra.indexOf(t); if (i >= 0) sobra.splice(i, 1); else por.push(t); }
    return { p: f.p, modo: f.modo, semOuro: !!f.semOuro, tirar: sobra, por, custo: f.custo, comeu: f.comeu, bebeu: f.bebeu, conta: f.conta.join(" e "), vira: f.modo === "nao" ? "" : consequencia(f.p, f) };
  });
}
/** O que acontece com quem ficou sem, em palavras. */
function consequencia(p, { comeu, bebeu }) {
  const fome = (p.fome || 0) + 1, exausta = +!bebeu + +(!comeu && fome >= FOME), nivel = Math.min(6, (p.exaustao || 0) + exausta);
  if (comeu && bebeu) return p.exaustao > 0 ? `exaustão cai para ${p.exaustao - 1}` : "";
  const faltou = [!comeu && `sem comer há ${fome} ${fome === 1 ? "dia" : "dias"}`, !bebeu && "sem beber"].filter(Boolean).join(" e ");
  return `${faltou}: ${nivel >= 6 ? "morre de exaustão" : exausta ? `exaustão sobe para ${nivel}` : `aguenta até o ${FOME}º dia`}`;
}
