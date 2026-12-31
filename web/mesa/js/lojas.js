/* O estoque de um mercador: o que vende conforme o tipo, o tamanho, o nível do grupo e quanta magia existe por ali.
   Só conta, sem tela, para poder ser testado fora do navegador. */

import { ARMADURAS, plural } from "./equipamento.js";
import { RARAS, VALOR, seGasta, sortearItem } from "./tesouros.js";

/** Tamanhos: nome, dica, quantos itens comuns e quantos mágicos. */
export const PORTES = [["Barraca", "Pouca coisa, numa mesa ou carroça.", 6, 1], ["Loja", "Uma porta aberta na rua.", 12, 3], ["Grande casa", "O melhor lugar da cidade.", 20, 6]];
export const PRECOS = [[0.8, "Com desconto (−20%)"], [1, "Normais"], [1.25, "Caros (+25%)"], [1.5, "Abusivos (+50%)"], [2, "Dobrados"]];
export const COMPRA = [[0, "Não compra nada"], [0.25, "Um quarto do valor"], [0.5, "Metade do valor"], [0.75, "Três quartos do valor"]];
export const MAGIA = [[0, "Nenhum"], [1, "Alguns"], [2, "Muitos"]];

const so = (...ids) => { const s = new Set(ids); return (x) => s.has(x.id); }, grupo = (...g) => (x) => g.includes(x.grupo);
/** `comum` e `magico` dizem o que ele vende; `sempre` nunca falta; `magia` multiplica os mágicos; `gasta` é a chance de um mágico ser de usar uma vez. */
export const TIPOS_LOJA = {
  geral: { nome: "Armazém", resumo: "Mochila, corda, tochas, ferramentas e uma ou outra poção.", comum: (x) => (x.grupo === "Aventura" && !/^(poison|rod|orb|crystal|wand|yew|bullets-firearm|needles)/.test(x.id)) || x.grupo === "Ferramentas" || (x.grupo === "Comida e bebida" && x.preco < 1000), sempre: ["backpack", "rope", "torch", "rations"], magico: grupo("Poções", "Itens maravilhosos"), magia: 0.34, gasta: 0.8,
    casa: ["Armazém", "Empório", "Venda"], fala: ["“Se não está aqui, é porque ninguém precisa.”", "“Leve duas cordas. Sempre falta uma.”", "“Tocha boa não se empresta.”"] },
  ferreiro: { nome: "Ferreiro", resumo: "Armas, armaduras e escudos. Às vezes, uma peça mágica.", comum: grupo("Armas", "Armaduras"), sempre: ["shield"], extra: ["arrows", "bolts"], magico: grupo("Armas", "Armaduras"), magia: 0.7, gasta: 0.2,
    casa: ["Forja", "Bigorna", "Arsenal"], fala: ["“Pegue pelo cabo. O outro lado é para os outros.”", "“Aço bom canta quando bate.”", "“Amassado eu conserto. Morto, não.”"] },
  boticario: { nome: "Boticário", resumo: "Poções, antídotos, ácido e fogo engarrafado.", comum: so("acid", "alchemists-fire", "antitoxin", "herbalism-kit", "vial", "oil", "perfume", "alchemists-supplies", "poison-basic", "flask", "bottle-glass"), sempre: ["potion-of-healing", "healers-kit", "antitoxin"], magico: grupo("Poções"), magia: 1.5, gasta: 1,
    casa: ["Botica", "Alambique", "Casa de Ervas"], fala: ["“O gosto é ruim. O efeito compensa.”", "“Não cheire esse. Nem aquele.”", "“Um gole basta. Dois é por sua conta.”"] },
  arcano: { nome: "Loja de magia", resumo: "Varinhas, anéis, pergaminhos e coisas que brilham.", comum: so("rod", "orb", "crystal", "staff", "wand", "component-pouch", "spellbook", "ink", "ink-pen", "parchment", "book", "magnifying-glass", "case-map-or-scroll", "candle"), sempre: ["component-pouch"], magico: grupo("Pergaminhos", "Varinhas e cajados", "Anéis", "Itens maravilhosos", "Poções"), magia: 2, gasta: 0.45,
    casa: ["Torre", "Gabinete", "Vitrine"], fala: ["“Olhar é de graça. Tocar, depende.”", "“Este aqui escolheu você. Ou está só com fome.”", "“Devoluções, só antes da explosão.”"] },
  templo: { nome: "Templo", resumo: "Cura, água benta e símbolos sagrados.", comum: so("holy-water", "amulet", "emblem", "reliquary", "candle", "robe", "priests-pack", "bell", "book", "lamp", "oil"), sempre: ["potion-of-healing", "healers-kit", "holy-water"], magico: (x) => (x.grupo === "Poções" && !/philter|poison/.test(x.id)) || x.grupo === "Pergaminhos", magia: 0.7, gasta: 1,
    casa: ["Capela", "Santuário", "Altar"], fala: ["“A oferta é voluntária. O valor está na placa.”", "“Que a luz acompanhe vocês. E o troco também.”", "“Curamos primeiro, perguntamos depois.”"] },
  negro: { nome: "Mercado negro", resumo: "Venenos, gazuas e itens raros que ninguém explica.", comum: so("poison-basic", "poisoners-kit", "thieves-tools", "disguise-kit", "forgery-kit", "crowbar", "lock", "manacles", "caltrops", "ball-bearings", "spyglass", "dagger", "hand-crossbow", "needles", "lantern-bullseye", "grappling-hook", "costume"), venenos: true, sempre: ["thieves-tools", "poison-basic"], magico: (x) => !!x.raridade, magia: 1.3, gasta: 0.4, acima: 2,
    casa: ["Porão", "Beco", "Porta dos Fundos"], fala: ["“Você não me viu, e eu nunca vi isto.”", "“Não pergunte de quem era.”", "“Preço de amigo. Não temos amigos.”"] },
  taverna: { nome: "Taverna", resumo: "Comida e bebida para a viagem e para o descanso longo.", comum: grupo("Comida e bebida"), sempre: ["rations", "waterskin", "nosso-Filão de pão", "nosso-Cantil de água"], magico: grupo("Poções"), magia: 0.15, gasta: 1,
    casa: ["Taverna", "Caneca", "Cozinha"], fala: ["“O ensopado é de hoje. A panela, não.”", "“Cama lá em cima, briga lá fora.”", "“Paga antes, que eu conheço aventureiro.”"] },
  viajante: { nome: "Mascate de estrada", resumo: "Um pouco de tudo, do que coube na carroça.", comum: (x) => x.preco <= 7500 && !["Montarias e veículos", "Venenos"].includes(x.grupo), sempre: ["rations"], magico: (x) => !!x.raridade, magia: 1, gasta: 0.6,
    casa: ["Carroça", "Caravana", "Tenda"], fala: ["“Direto do outro lado do mundo. Ou da vila vizinha.”", "“Hoje aqui, amanhã em outra estrada.”", "“O burro não está à venda.”"] },
  estabulo: { nome: "Estábulo", resumo: "Cavalos, mulas, selas, carroças e bardas.", comum: (x) => x.grupo === "Montarias e veículos" && !x.agua, sempre: ["mount-riding-horse", "mount-mule", "tack-riding-saddle", "tack-feed"], magico: so("horseshoes-of-speed", "horseshoes-of-a-zephyr"), magia: 0.1, gasta: 0,
    casa: ["Estábulo", "Cocheira", "Haras"], fala: ["“Este não morde. Quase nunca.”", "“Dente bom, casco bom, gênio ruim.”", "“O burro aqui está à venda.”"] },
};
const GENTE = ["Nira", "Orlan", "Tessa", "Baltor", "Ilva", "Corvim", "Madalo", "Sunna", "Perrin", "Zoraide", "Hadrik", "Lume", "Iberê", "Quitéria", "Tovar", "Mirna"];

const um = (l, acaso) => l[Math.floor(acaso() * l.length)];
export const batizar = (tipo, acaso = Math.random) => ({ nome: `${um(TIPOS_LOJA[tipo].casa, acaso)} de ${um(GENTE, acaso)}`, fala: um(TIPOS_LOJA[tipo].fala, acaso) });

/** Preço de placa: sem quebrados que ninguém cobraria. Em peças de cobre. */
export function redondo(cobre) {
  const passo = cobre >= 100000 ? 5000 : cobre >= 10000 ? 500 : cobre >= 1000 ? 100 : cobre >= 100 ? 10 : 1;
  return Math.max(1, Math.round(cobre / passo) * passo);
}
export const comPreco = (valor, precos) => (precos === 1 ? valor : redondo(valor * precos));
/** Quanto vale um item do catálogo, em cobre, ou nada se não tem preço, como um artefato. */
export const valorDe = (x, raridade = x.raridade) => x.preco ?? (VALOR[raridade] ? (VALOR[raridade] * 100) / (seGasta(x) ? 2 : 1) : null);
/** Uma linha da loja. `nome` já vem com a versão escolhida, no caso dos mágicos. */
export function linhaDaLoja(x, { nome = x.nome, raridade = x.raridade || "", valor = valorDe(x, raridade) ?? 0, qtd = 1, precos = 1, k, fixo }) {
  // Só soma na mesma linha da bolsa o que é igual e se conta: poções, flechas, tochas.
  const conta = !x.meu && (!x.raridade || x.grupo === "Poções");
  return { k, id: x.id, nome, ...(conta && { plural: plural(nome) }), ...(x.junto && { lote: x.junto }), valor, preco: comPreco(valor, precos), qtd, raridade, ...(fixo && { fixo }) };
}

/** Do nível 5 em diante aparece de tudo; antes, nada que o grupo só veria de longe. */
const teto = (nivel) => (nivel <= 2 ? 20000 : nivel <= 4 ? 75000 : Infinity);
/** Os itens de uma loja nova. `ficam`: os que o mestre pôs à mão e continuam. */
export function montarEstoque({ itens, magias }, { tipo, porte = 1, nivel = 1, precos = 1, magia = 1, classes = [], ficam = [] }, acaso = Math.random) {
  const t = TIPOS_LOJA[tipo], [, , nComuns, nMagicos] = PORTES[porte], entre = (a, b) => a + Math.floor(acaso() * (b - a + 1)), porId = new Map(itens.map((x) => [x.id, x]));
  const fora = new Set(ficam.map((x) => x.id)), lista = [...ficam];
  let k = Math.max(0, ...ficam.map((x) => x.k)) + 1;
  const por = (x, extra) => { fora.add(x.id); lista.push(linhaDaLoja(x, { precos, k: k++, ...extra })); };
  const quantos = (x) => (/^potion/.test(x.id) ? entre(2, 4) + porte + Math.floor(nivel / 4) : x.preco <= 500 ? null : x.preco <= 5000 ? entre(2, 5) : entre(1, 2));
  const cabe = (x) => x.preco != null && !fora.has(x.id) && !RARAS.has(x.id) && x.preco <= teto(nivel);
  for (const id of [...t.sempre, ...(t.extra || [])]) if (porId.has(id) && !fora.has(id)) por(porId.get(id), { qtd: quantos(porId.get(id)) });
  const comuns = itens.filter((x) => !x.raridade && (t.comum(x) || (t.venenos && x.grupo === "Venenos") || x.sorteia) && (tipo !== "negro" || !RARAS.has(x.id)));
  for (let falta = nComuns - (lista.length - ficam.length); falta > 0; falta--) {
    let cabem = comuns.filter(cabe);
    if (!cabem.length) break;
    // No ferreiro, uma armadura a cada três peças: são poucas e sumiriam no meio das armas.
    if (tipo === "ferreiro") { const quer = falta % 3 === 0, assim = cabem.filter((x) => !!ARMADURAS[x.id] === quer); if (assim.length) cabem = assim; }
    const x = um(cabem, acaso);
    por(x, { qtd: quantos(x) });
  }
  if (magia > 0) {
    const catalogo = { itens: itens.filter((x) => x.raridade && x.id !== "potion-of-healing" && t.magico(x)), magias }, desejo = nMagicos * t.magia * magia * (nivel <= 2 ? 0.6 : nivel >= 11 ? 1.3 : 1);
    for (let n = Math.floor(desejo) + (acaso() < desejo % 1 ? 1 : 0), vez = 0; n > 0 && vez < 60; vez++) {
      const y = sortearItem(catalogo, { nivel: Math.min(20, nivel + (t.acima || 0)), classes, gasta: acaso() < t.gasta, fora }, acaso), x = y && porId.get(y.id);
      if (!x || lista.some((l) => l.nome === y.nome)) continue;
      // Uma arma ou armadura mágica custa a magia mais a peça.
      const valor = x.preco ?? redondo(valorDe(x, y.raridade) * (0.85 + acaso() * 0.3) + (porId.get(y.base)?.preco || 0));
      por(x, { nome: y.nome, raridade: y.raridade, valor, qtd: x.grupo === "Poções" ? entre(1, 3) : 1 });
      // Um pergaminho não impede outro, com outra magia.
      if (x.id === "spell-scroll") fora.delete(x.id);
      n--;
    }
  }
  return lista;
}
