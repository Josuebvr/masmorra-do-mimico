/* As palavras da mesa, iguais nas criaturas e nos itens. */

/** Os termos da mesa: salvaguarda, contundente, PV e metros abreviados. */
const TROCAS = [
  [/Testes? de Resistência de/g, "Salvaguarda de"], [/\b([Nn])o próximo teste de resistência/g, "$1a próxima salvaguarda"], [/\b([Oo])s testes de resistência/g, (_, o) => (o === "O" ? "As" : "as") + " salvaguardas"],
  [/\b([Uu])m teste de resistência/g, "$1ma salvaguarda"], [/\b([Oo]) teste de resistência/g, (_, o) => (o === "O" ? "A" : "a") + " salvaguarda"], [/\b([DdNn])os? testes? de resistência/g, "$1a salvaguarda"], [/\bao teste de resistência/g, "à salvaguarda"],
  [/\bseus testes de resistência/g, "suas salvaguardas"], [/\bseu teste de resistência/g, "sua salvaguarda"], [/\besse teste de resistência/g, "essa salvaguarda"], [/\beste teste de resistência/g, "esta salvaguarda"], [/\bquaisquer testes de resistência/g, "quaisquer salvaguardas"],
  [/\btestes de resistência/gi, "salvaguardas"], [/\bteste de resistência/gi, "salvaguarda"], [/\bCD de resistência de magia/g, "CD de magia"],
  [/dano de concussão/g, "dano contundente"], [/[Cc]oncussão/g, "contundente"], [/(\d) metros?\b/g, "$1 m"], [/(\d) quilômetros?\b/g, "$1 km"], [/\bPontos? de Vida\b/g, "PV"], [/\bImpedid([oa]s?)\b/g, "Contid$1"], [/\bO arcano\b/g, "O mago"], [/\bimparcial\b/g, "sem alinhamento"], [/ para atingir/g, ""],
  [/Montante/g, "Espada Grande"], [/Clava de Árvore/g, "Tronco"], [/Arremesso de Lixo/g, "Arremessar Entulho"], [/Explosão Arcana/g, "Rajada Arcana"], [/\s+/g, " "],
];
export const limpar = (t = "") => TROCAS.reduce((s, [de, para]) => s.replace(de, para), t.replace(/[−–](?= \d)/g, "-")).trim();
export const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const conta = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l.at(-1)}`);
export const frase = (t) => maiuscula(t.toLowerCase());
