/* O que se acha em baús, caixotes, barris e afins, na medida do grupo.
   Só conta, sem tela, para poder ser testado fora do navegador. */

import { ARMAS, plural } from "./equipamento.js";
import { RARAS, sortearItem, sortearTesouro, sortes } from "./tesouros.js";
import { BEBIDAS, COMIDAS, RACAO_NOME } from "./comida.js";

/** tipo do objeto → nome e tamanho em casas. As chaves são as do gerador de mapas. */
export const RECIPIENTES = {
  bau: { nome: "Baú", w: 1, h: 1, dica: "Moedas, joias e, com sorte, magia." }, caixa: { nome: "Caixote", w: 1, h: 1, dica: "Comida, bebida e coisas de viagem." }, barril: { nome: "Barril", w: 1, h: 1, dica: "Bebida, peixe, maçãs ou óleo." },
  sarcofago: { nome: "Sarcófago", w: 1, h: 2, dica: "O que enterraram junto. Nem sempre há algo." }, estante: { nome: "Estante", w: 2, h: 1, dica: "Livros, tinta e pergaminhos." }, armas: { nome: "Suporte de armas", w: 2, h: 1, dica: "Armas comuns e munição." }, carroca: { nome: "Carroça", w: 3, h: 2, dica: "Mercadoria: muita comida e bebida." },
};
const UTEIS = [["Tocha", 5], ["Corda", 1], ["Frasco de óleo", 2], ["Vela", 5], ["Caixa de fogo", 1], ["Cobertor", 1], ["Saco de dormir", 1], ["Pé de cabra", 1], ["Pá", 1], ["Balde", 1], ["Cravos de ferro", 1], ["Arpéu", 1], ["Rede", 1], ["Lâmpada", 1], ["Odre", 1], ["Saco de estrepes", 1], ["Sino", 1], ["Roupa de viagem", 1], ["Kit de curandeiro", 1]];
const PAPEIS = [["Folha de pergaminho", 4], ["Tinta", 1], ["Caneta tinteiro", 1], ["Livro", 1], ["Mapa", 1], ["Estojo para mapas", 1], ["Lente de aumento", 1]];
const coisa = (nome, n = 1) => ({ nome, plural: plural(nome), n });

/** { cobre, itens: [{ nome, plural?, n }] }. `irmaos`: quantos baús iguais o mapa tem, para o ouro não multiplicar.
    `catalogo`: { itens, magias, classes }; sem ele, nada mágico aparece. */
export function sortearAchado(tipo, { nivel = 1, grupo = 4, irmaos = 1, catalogo = null, magia = true } = {}, acaso = Math.random) {
  const { tirar, um, chance, peso } = sortes(acaso), itens = [];
  let cobre = 0;
  const por = (x) => { const ja = itens.find((y) => y.nome === x.nome); if (ja && x.plural) ja.n += x.n; else itens.push(x); };
  const comida = () => { const r = peso([["racao", 3], ["outra", 7]]); por(r === "racao" ? coisa(RACAO_NOME, 1 + tirar(grupo)) : coisa(um(COMIDAS).nome, 1 + tirar(3))); };
  // O vinho fino vale mais que um caixote inteiro: só aparece de vez em quando.
  const bebida = () => por(coisa(chance(0.04) ? BEBIDAS.at(-1).nome : um(BEBIDAS.slice(0, -1)).nome, 1 + tirar(3)));
  const util = () => { const [nome, ate] = um(UTEIS); por(coisa(nome, 1 + tirar(ate))); };
  const trocados = (vezes) => { cobre += (3 + tirar(12)) * nivel * vezes; };
  const tesouro = (medida) => {
    const t = sortearTesouro(catalogo || { itens: [], magias: [] }, { niveis: Array(grupo).fill(nivel), tamanho: 1, magia: magia && !!catalogo, medida }, acaso);
    cobre += t.cobre;
    for (const x of t.valiosos) por({ nome: `${x.nome} (${x.valor.toLocaleString("pt-BR")} PO)`, n: 1 });
    // Poções somam na bolsa; o resto que é mágico fica cada um na sua linha.
    for (const x of t.itens) por(/^Poção/.test(x.nome) ? coisa(x.nome) : { nome: x.nome, n: 1 });
    if (t.curiosidade) por({ nome: t.curiosidade[0].toUpperCase() + t.curiosidade.slice(1), n: 1 });
  };
  const dividido = Math.max(1, irmaos);
  if (tipo === "bau") tesouro({ ouro: 1.5 / Math.max(1.5, dividido), gasta: [0, 0.55], fica: [0, 0.12] });
  else if (tipo === "sarcofago") { if (chance(0.65)) tesouro({ ouro: 0.3 / dividido, gasta: [0, 0.12], fica: [0, 0.08] }); }
  else if (tipo === "caixa") {
    if (chance(0.88)) for (let i = 1 + tirar(3); i > 0; i--) peso([[comida, 50], [bebida, 25], [util, 30]])();
    if (chance(0.3)) trocados(1);
  } else if (tipo === "barril") {
    if (chance(0.88)) peso([[bebida, 50], [() => por(coisa(um(["Saco de maçãs", "Peixe defumado", "Linguiça curada"]), 1 + tirar(3))), 35], [() => por(coisa("Frasco de óleo", 1 + tirar(3))), 15]])();
  } else if (tipo === "estante") {
    if (chance(0.7)) { const [nome, ate] = um(PAPEIS); por(coisa(nome, 1 + tirar(ate))); }
    if (magia && catalogo && chance(0.18)) { const x = sortearItem({ ...catalogo, itens: catalogo.itens.filter((y) => y.id === "spell-scroll") }, { nivel, gasta: true }, acaso); if (x) por({ nome: x.nome, n: 1 }); }
  } else if (tipo === "armas") {
    if (chance(0.85)) {
      const comum = Object.values(ARMAS).filter((a) => !RARAS.has(a.id)), a = um(comum), magica = nivel >= 5 && magia && chance(0.08);
      por(magica ? { nome: `${a.nome} +1`, n: 1 } : coisa(a.nome));
      if (chance(0.4)) por(coisa(um(["Flecha", "Virote"]), 5 + tirar(16)));
    }
  } else if (tipo === "carroca") {
    for (let i = 0; i < 2; i++) comida();
    bebida();
    for (let i = 1 + tirar(2); i > 0; i--) util();
    if (chance(0.6)) trocados(3);
  }
  return { cobre, itens };
}
