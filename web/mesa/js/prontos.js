/* O material pronto do SRD 5.2.1: 329 criaturas com ficha inteira e 453 itens com texto.
   Os arquivos são grandes, então só vêm quando alguém abre a lista. Eles saem de ferramentas/montar-bestiario.mjs
   e ferramentas/montar-itens.mjs. */

import { avisar, normal } from "./base.js";
import { doc, mesa, todos } from "./conexao.js";
import { indice } from "./equipamento.js";
import { PARA_O_CATALOGO } from "./comida.js";

export const CREDITO = "Criaturas, itens, classes e magias prontas usam material do System Reference Document 5.2.1 e do 5.1, da Wizards of the Coast LLC, disponíveis em dndbeyond.com/srd sob a licença Creative Commons Atribuição 4.0 (CC BY 4.0), com adaptações nossas. A tradução das criaturas e dos itens parte do projeto 5e-bits (licença MIT).";

/** Baixa uma vez só. Se a internet falhou, a próxima chamada tenta de novo. */
const guardar = (arquivo, nome, preparar) => {
  let pedido;
  return () => {
    pedido ??= fetch(arquivo).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(preparar);
    return pedido.catch(() => { pedido = undefined; avisar(`${nome} não abriu. Confira a internet e tente de novo.`); return null; });
  };
};
/** { criaturas, temas, porId, porNome }, ou nada se a internet falhou. */
export const bestiario = guardar("bestiario.json", "O bestiário", ({ criaturas, temas }) => {
  for (const c of criaturas) c.busca = normal(`${c.nome} ${c.en} ${c.grupo}`);
  return { criaturas, temas, porId: new Map(criaturas.map((c) => [c.id, c])), porNome: new Map(criaturas.map((c) => [c.nome, c])) };
});
const buscavel = (x) => normal(`${x.nome} ${x.en} ${x.grupo} ${x.raridade || ""}`);
let livre = null, junto = null, chave = "";
const abrir = guardar("itens.json", "O catálogo de itens", (c) => { c.itens.push(...PARA_O_CATALOGO); for (const x of c.itens) x.busca = buscavel(x); return (livre = c); });
/** Um item criado pelo mestre, com a mesma cara dos do catálogo. */
const doMestre = (x) => ({ id: `meu-${x.id}`, meu: x.id, nome: x.nome || "Item sem nome", en: "", grupo: x.grupo || "Itens maravilhosos", raridade: x.raridade || undefined, preco: x.preco ?? undefined, sintonia: !!x.sintonia,
  base: x.base ? [x.base] : undefined, bonus: x.bonus || 0, texto: x.texto ? [x.texto] : [], arte: x.arte ?? (x.retrato != null ? doc("imagem", x.retrato)?.arquivo : null), sorteia: !!x.sorteia });
/** O catálogo se já foi baixado, com os itens da campanha na frente. O jogador só recebe os que já conhece. */
export function itensJa() {
  if (!livre) return null;
  const meus = (mesa.mestre ? todos("item") : mesa.visao.itens || []).map(doMestre), agora = JSON.stringify(meus);
  if (!junto || agora !== chave) {
    for (const x of meus) x.busca = buscavel(x);
    const itens = [...meus, ...livre.itens];
    [chave, junto] = [agora, { ...livre, itens, porId: new Map(itens.map((x) => [x.id, x])), mapa: indice(itens) }];
  }
  return junto;
}
/** { itens, magias, maestrias, porId, mapa }. `mapa` acha o item pelo nome escrito na bolsa. */
export const itens = async () => ((await abrir()) ? itensJa() : null);
/** O que pode cair num sorteio: os da campanha só entram se o mestre quis. */
export const paraSortear = (c) => ({ ...c, itens: c.itens.filter((x) => !x.meu || x.sorteia) });
