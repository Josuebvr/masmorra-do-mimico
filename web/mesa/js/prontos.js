/* O bestiário pronto: 329 criaturas do SRD 5.2.1, com ficha inteira, e os temas do encontro rápido.
   O arquivo é grande, então só vem quando o mestre abre a lista. Ele sai de ferramentas/montar-bestiario.mjs. */

import { avisar, normal } from "./base.js";

export const CREDITO = "Criaturas, classes e magias prontas usam material do System Reference Document 5.2.1, da Wizards of the Coast LLC, disponível em dndbeyond.com/srd sob a licença Creative Commons Atribuição 4.0 (CC BY 4.0), com adaptações nossas. A tradução do bestiário parte do projeto 5e-bits (licença MIT).";

let pedido;
/** { criaturas, temas, porId, porNome }, ou nada se a internet falhou: a próxima chamada tenta de novo. */
export function bestiario() {
  pedido ??= fetch("bestiario.json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(({ criaturas, temas }) => {
    for (const c of criaturas) c.busca = normal(`${c.nome} ${c.en} ${c.grupo}`);
    return { criaturas, temas, porId: new Map(criaturas.map((c) => [c.id, c])), porNome: new Map(criaturas.map((c) => [c.nome, c])) };
  });
  return pedido.catch(() => { pedido = undefined; avisar("O bestiário não abriu. Confira a internet e tente de novo."); return null; });
}
