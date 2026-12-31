/* O sorteio de tesouros: quanto ouro, que joias e que itens mágicos combinam com o nível do grupo.
   As medidas são nossas: as tabelas do Livro do Mestre não fazem parte do material livre.
   Só conta, sem tela, para poder ser testado fora do navegador. */

import { coisa } from "./equipamento.js";

export const TAMANHOS = [["Nos bolsos", "O que um inimigo comum carregava."], ["Um baú", "O achado de uma sala ou de uma luta boa."], ["Do chefe", "O prêmio do fim de uma masmorra."]];
/** Parte do ouro de um baú; mágicos de usar uma vez; mágicos que ficam: [certos, chance de mais um]. */
const MEDIDAS = [{ ouro: 0.12, gasta: [0, 0.2], fica: [0, 0.03] }, { ouro: 1, gasta: [1, 0.4], fica: [0, 0.5] }, { ouro: 3, gasta: [1, 0.8], fica: [1, 0.6] }];
/** Quanto cada um leva num baú, em PO: 15 no nível 1, 250 no 5, 1.000 no 10, 4.000 no 20. */
export const ouroPorPessoa = (nivel) => Math.max(15, 10 * nivel * nivel);
/** Peso de cada raridade conforme o nível médio. */
const RARIDADES = ["comum", "incomum", "raro", "muito raro", "lendário"];
const PESOS = [[4, [45, 52, 3, 0, 0]], [10, [15, 55, 28, 2, 0]], [16, [5, 25, 48, 20, 2]], [20, [0, 10, 35, 40, 15]]];
export const pesosDe = (nivel) => PESOS.find(([ate]) => nivel <= ate)?.[1] || PESOS.at(-1)[1];
/** Preço de referência do SRD, em PO. O que se gasta ao usar vale metade. */
export const VALOR = { comum: 100, incomum: 400, raro: 4000, "muito raro": 40000, "lendário": 200000 };
export const seGasta = (x) => x.grupo === "Poções" || x.grupo === "Pergaminhos" || /^ammunition/.test(x.id);

/* nome no singular, nome no plural, valor de cada uma em PO */
const JOIAS = [["quartzo rosado", "quartzos rosados", 10], ["olho de tigre", "olhos de tigre", 10], ["pedra de lua", "pedras de lua", 25], ["ágata listrada", "ágatas listradas", 25], ["conta de âmbar", "contas de âmbar", 50], ["granada", "granadas", 50], ["pérola", "pérolas", 100], ["ametista", "ametistas", 100], ["topázio", "topázios", 250], ["água-marinha", "águas-marinhas", 250], ["opala", "opalas", 500], ["safira", "safiras", 1000], ["esmeralda", "esmeraldas", 1000], ["rubi", "rubis", 2500], ["diamante", "diamantes", 5000]];
const ARTE = [["par de dados de osso entalhado", 10], ["pente de prata", 15], ["caneca de estanho com brasão", 15], ["lenço de seda bordado", 25], ["broche de cobre em forma de folha", 25], ["estatueta de lobo em marfim", 40], ["castiçal de prata", 50], ["máscara de festa com penas", 60], ["caixinha de música", 75], ["cálice de prata com inscrições", 100], ["tapeçaria com uma caçada", 120], ["adaga cerimonial sem fio", 150], ["colar de prata e turquesa", 200], ["espelho com moldura de ouro", 250], ["harpa pequena de madeira nobre", 300], ["bracelete de ouro trançado", 400], ["ídolo de jade", 500], ["tiara com pérolas", 750], ["relicário de ouro", 1000], ["jogo de taças de cristal", 1200], ["máscara funerária dourada", 1800], ["coroa de um reino esquecido", 2500], ["cetro cravejado", 4000], ["trono em miniatura, de ouro maciço", 7500]];
const CURIOSIDADES = ["uma chave sem dono", "uma carta de amor sem assinatura", "um mapa rasgado ao meio", "um dente grande demais", "um diário com páginas arrancadas", "um anel com um nome gravado", "um retrato de alguém conhecido", "uma lista de dívidas", "um frasco vazio que ainda cheira a rosas", "um brinquedo de madeira gasto", "um selo de cera quebrado", "uma moeda de um reino que não existe mais", "um apito que não faz som", "uma pena que nunca suja", "um bilhete: “não confie no guia”", "meia dúzia de botões iguais", "um cachimbo ainda morno", "uma pedra que parece um rosto"];

export const sortes = (acaso) => {
  const tirar = (n) => Math.floor(acaso() * n);
  return { tirar, um: (l) => l[tirar(l.length)], entre: (a, b) => a + acaso() * (b - a), chance: (p) => acaso() < p,
    peso: (pares) => { let r = acaso() * pares.reduce((s, [, p]) => s + p, 0); return pares.find(([, p]) => (r -= p) < 0)?.[0] ?? pares.at(-1)[0]; } };
};

/** Armas de fogo e de sopro existem no catálogo, mas não caem no sorteio. */
export const RARAS = new Set(["musket", "pistol", "blowgun", "lance"]);
/** Cada item mágico vira { id, nome, raridade, base }, já com o tipo escolhido: "Espada longa +1", "Pergaminho de magia: Sono (1º círculo)". */
export function concreto(x, { magias = [], raridade = x.raridade } = {}, acaso = Math.random) {
  const { um } = sortes(acaso), de = x.base ? um(x.base.filter((id) => !RARAS.has(id))) : undefined, base = de && coisa(de).nome;
  // Quem escolheu a magia na lista já sabe qual é.
  if (x.magia) return { id: x.id, nome: x.nome, raridade: x.raridade };
  if (x.id === "spell-scroll") {
    const circulos = { comum: [0, 1], incomum: [2, 3], raro: [4, 5], "muito raro": [6, 7, 8], "lendário": [9] }[raridade] || [0, 1], c = um(circulos), [magia] = um(magias.filter(([, n]) => n === c));
    return { id: x.id, nome: `${x.nome}: ${magia} (${c ? `${c}º círculo` : "truque"})`, raridade: RARIDADES.includes(raridade) ? raridade : "comum" };
  }
  const versoes = x.versoes?.filter(([, r]) => x.raridade !== "varia" || raridade === "varia" || r === raridade), [nome, r] = versoes?.length ? um(versoes) : [x.nome, x.raridade];
  const generico = x.id.match(/^(weapon|armor|ammunition)-(\d)$/);
  if (generico?.[1] === "ammunition") return { id: x.id, nome: `10 ${um(["flechas", "virotes", "balas de funda"])} +${generico[2]}`, raridade: r };
  if (generico) return { id: x.id, nome: `${base} +${generico[2]}`, raridade: r, base: de };
  if (x.id === "ammunition-of-slaying") return { id: x.id, nome: `${nome} (${um(["flecha", "virote"])})`, raridade: r };
  return { id: x.id, nome: x.base?.length > 1 ? `${nome} (${base.toLowerCase()})` : nome, raridade: r, base: de };
}

/** Um item mágico que o grupo pode achar. `classes` do grupo: o que só outra classe usa fica de fora. */
export function sortearItem({ itens, magias }, { nivel, classes = [], gasta, raridade, fora = new Set() }, acaso = Math.random) {
  const { peso, um } = sortes(acaso), serve = (x) => !fora.has(x.id) && (!x.classes || !classes.length || x.classes.some((c) => classes.includes(c)));
  const tem = (r) => itens.filter((x) => x.raridade && x.raridade !== "artefato" && seGasta(x) === gasta && serve(x) && (x.raridade === r || (x.raridade === "varia" && (x.id === "spell-scroll" || x.versoes.some(([, v]) => v === r)))));
  let r = raridade || peso(pesosDe(nivel).map((p, i) => [RARIDADES[i], p]));
  // Quase não há item comum que fique: quem tiraria um leva um incomum.
  if (!gasta && r === "comum") r = "incomum";
  const lista = tem(r);
  return lista.length ? concreto(um(lista), { magias, raridade: r }, acaso) : null;
}

const pausado = (valor) => { const passo = valor >= 1000 ? 50 : valor >= 200 ? 10 : valor >= 50 ? 5 : 1; return Math.max(1, Math.round(valor / passo) * passo); };
/** `medida` troca a do tamanho. { cobre, valiosos: [{ nome, valor }], itens: [{ id, nome, raridade }], curiosidade, total }. Os valores dos objetos são em PO. */
export function sortearTesouro(catalogo, { niveis, tamanho = 1, magia = true, medida }, acaso = Math.random) {
  const { tirar, um, entre, chance } = sortes(acaso), nivel = Math.round(niveis.reduce((s, n) => s + n, 0) / niveis.length), m = medida || MEDIDAS[tamanho];
  const total = ouroPorPessoa(nivel) * niveis.length * m.ouro * entre(0.75, 1.25), valiosos = [];
  // Parte vem em moedas e parte em objetos, que o grupo guarda, vende ou descobre de quem eram.
  let resta = tamanho === 0 ? (chance(0.3) ? total * 0.5 : 0) : total * entre(0.25, 0.6);
  for (let vez = 0; vez < (tamanho === 2 ? 4 : 2); vez++) {
    if (chance(0.55)) {
      const cabem = JOIAS.filter(([, , v]) => v <= resta && v >= resta / 25);
      if (!cabem.length) continue;
      const [uma, varias, v] = um(cabem), n = Math.min(Math.floor(resta / v), 1 + tirar(6));
      if (valiosos.some((x) => x.nome.endsWith(uma) || x.nome.endsWith(varias))) continue;
      valiosos.push({ nome: n === 1 ? uma[0].toUpperCase() + uma.slice(1) : `${n} ${varias}`, valor: v * n });
      resta -= v * n;
    } else {
      const cabem = ARTE.filter(([n, v]) => v <= resta && v >= resta / 12 && !valiosos.some((x) => x.nome.toLowerCase() === n));
      if (!cabem.length) continue;
      const [nome, v] = um(cabem);
      valiosos.push({ nome: nome[0].toUpperCase() + nome.slice(1), valor: v });
      resta -= v;
    }
  }
  const emMoedas = total - valiosos.reduce((s, x) => s + x.valor, 0), itens = [], fora = new Set();
  if (magia) for (const [gasta, [certos, mais]] of [[false, m.fica], [true, m.gasta]]) {
    for (let i = certos + (chance(mais) ? 1 : 0); i > 0; i--) {
      const x = sortearItem(catalogo, { nivel, classes: catalogo.classes, gasta, fora }, acaso);
      if (x) { itens.push(x); fora.add(x.id); }
    }
  }
  const po = pausado(emMoedas), trocados = nivel <= 4 ? tirar(10) * 10 : 0;
  return { cobre: po * 100 + trocados, valiosos, itens, curiosidade: tamanho < 2 && chance(tamanho ? 0.35 : 0.5) ? um(CURIOSIDADES) : null };
}
/** Reparte as moedas: todos levam o mesmo, e as de cobre que sobram ficam com os primeiros. */
export const repartir = (cobre, quantos) => Array.from({ length: quantos }, (_, i) => Math.floor(cobre / quantos) + (i < cobre % quantos ? 1 : 0));
