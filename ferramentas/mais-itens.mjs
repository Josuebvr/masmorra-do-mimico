/* O que a base do 5e-bits ainda não traz: montarias, veículos e venenos do SRD 5.2.1 e as miudezas que só existem no 5.1.
   Números do livro aberto, com os pesos em quilos; os textos são nossos. Quem junta tudo é montar-itens.mjs. */

import { ARMADURAS } from "../web/mesa/js/equipamento.js";

const PO = 100, MONTARIAS = "Montarias e veículos";
const kg = (n) => `${n.toLocaleString("pt-BR")} kg`;

/* id, nome, inglês, quanto carrega em quilos, preço em PO, para que serve */
const montarias = [
  ["camel", "Camelo", "Camel", 225, 50, "Aguenta calor e sede melhor do que qualquer cavalo."], ["elephant", "Elefante", "Elephant", 660, 200, "Leva o grupo inteiro nas costas, se deixarem entrar na cidade."],
  ["draft-horse", "Cavalo de tração", "Draft Horse", 270, 50, "Puxa carroça o dia todo."], ["riding-horse", "Cavalo de montaria", "Riding Horse", 240, 75, "Rápido na estrada."],
  ["mastiff", "Mastim", "Mastiff", 97.5, 25, "Fareja, late e serve de montaria para gente pequena."], ["mule", "Mula", "Mule", 210, 8, "Teimosa, barata e firme na montanha."],
  ["pony", "Pônei", "Pony", 112.5, 30, "Montaria para gente pequena."], ["warhorse", "Cavalo de guerra", "Warhorse", 270, 400, "Treinado para não fugir da luta."],
].map(([id, nome, en, carga, po, t]) => ({ id: `mount-${id}`, nome, en, grupo: MONTARIAS, preco: po * PO, texto: [`${t} Carrega até ${kg(carga)}. A ficha dele está no bestiário.`] }));

const arreios = [
  ["carriage", "Carruagem", "Carriage", 100 * PO, "Fechada, com quatro rodas. Pesa 300 kg."], ["cart", "Carreta", "Cart", 15 * PO, "Duas rodas e um animal. Pesa 100 kg."], ["chariot", "Biga", "Chariot", 250 * PO, "Leve e rápida, feita para a guerra. Pesa 50 kg."],
  ["wagon", "Carroça", "Wagon", 35 * PO, "Quatro rodas e muita carga. Pesa 200 kg."], ["sled", "Trenó", "Sled", 20 * PO, "Para neve e gelo. Pesa 150 kg."],
  ["feed", "Ração para montaria", "Feed", 5, "Alimenta um animal por um dia."], ["stabling", "Diária de estábulo", "Stabling", 50, "Um dia de abrigo e trato para um animal."],
  ["riding-saddle", "Sela de montaria", "Saddle, Riding", 10 * PO, "Já vem com freio, rédeas e o resto."], ["military-saddle", "Sela militar", "Saddle, Military", 20 * PO, "Dá vantagem nos testes para continuar montado. Já vem com freio e rédeas."],
  ["exotic-saddle", "Sela exótica", "Saddle, Exotic", 60 * PO, "Precisa dela quem monta um animal que nada ou voa. Já vem com freio e rédeas."],
  ["pack-saddle", "Sela de carga", "Saddle, Pack", 5 * PO, "Para prender bagagem no animal, não gente."], ["saddlebags", "Alforje", "Saddlebags", 4 * PO, "Bolsas que vão dos dois lados da sela."],
].map(([id, nome, en, preco, t]) => ({ id: `tack-${id}`, nome, en, grupo: MONTARIAS, preco, texto: [t] }));

const bardas = Object.values(ARMADURAS).filter((a) => a.id !== "shield").map((a) => ({ id: `barding-${a.id}`, nome: `Barda: ${a.nome.toLowerCase()}`, en: `Barding ${a.id.replaceAll("-", " ")}`, grupo: MONTARIAS, preco: a.preco * 4,
  texto: [`Armadura para montaria, do tipo ${a.nome.toLowerCase()}. Protege como a de gente (CA ${a.base}${a.tipo === "leve" ? " + Destreza" : a.tipo === "média" ? " + Destreza, até 2" : ""}), custa quatro vezes mais e pesa o dobro.`] }));

/* id, nome, inglês, km por hora, tripulação, passageiros, carga em toneladas, CA, PV, dano que ignora, preço em PO */
const barcos = [
  ["airship", "Navio voador", "Airship", 13, 10, 20, 1, 13, 300, 0, 40000], ["galley", "Galé", "Galley", 6.5, 80, 0, 150, 15, 500, 20, 30000], ["keelboat", "Barco de quilha", "Keelboat", 1.5, 1, 6, 0.5, 15, 100, 10, 3000],
  ["longship", "Dracar", "Longship", 5, 40, 150, 10, 15, 300, 15, 10000], ["rowboat", "Barco a remo", "Rowboat", 2.5, 1, 3, 0, 11, 50, 0, 50], ["sailing-ship", "Veleiro", "Sailing Ship", 3, 20, 20, 100, 15, 300, 15, 10000], ["warship", "Navio de guerra", "Warship", 4, 60, 60, 200, 15, 500, 20, 25000],
].map(([id, nome, en, vel, gente, leva, carga, ca, pv, limiar, po]) => ({ id: `ship-${id}`, nome, en, grupo: MONTARIAS, agua: true, preco: po * PO,
  texto: [`Faz ${vel.toLocaleString("pt-BR")} km por hora, com ${gente === 1 ? "1 pessoa" : `${gente} pessoas`} para conduzir${leva ? ` e lugar para ${leva} passageiros` : ""}${carga ? `. Leva ${carga === 0.5 ? "meia tonelada" : carga === 1 ? "1 tonelada" : `${carga} toneladas`} de carga` : ""}.`, `CA ${ca}, ${pv} PV${limiar ? `. Um golpe que cause menos de ${limiar} de dano não faz nada` : ""}.`] }));

const COMO = { ingerido: "Faz efeito em quem engole a dose inteira.", inalado: "Um pó ou gás: enche um cubo de 1,5 m, e pega em quem estiver ali.", contato: "Faz efeito quando toca a pele. Pode ser passado num objeto.", ferimento: "Vai numa arma ou munição e faz efeito em quem ela ferir." };
const venenos = [
  ["assassins-blood", "Sangue de assassino", "Assassin's Blood", "ingerido", 150, 10, "Quem falha sofre 1d12 de veneno e fica envenenado por 24 horas. Quem passa sofre só metade do dano."],
  ["burnt-othur-fumes", "Fumaça de othur queimado", "Burnt Othur Fumes", "inalado", 500, 13, "Quem falha sofre 3d6 de veneno e repete a salvaguarda no começo de cada turno: a cada falha, mais 1d6. Passar três vezes encerra."],
  ["crawler-mucus", "Muco de rastejador", "Crawler Mucus", "contato", 200, 13, "Quem falha fica envenenado e paralisado por 1 minuto. Repete a salvaguarda no fim de cada turno."],
  ["essence-of-ether", "Essência de éter", "Essence of Ether", "inalado", 300, 15, "Quem falha fica envenenado e inconsciente por 8 horas. Acorda se sofrer dano ou se alguém o sacudir."],
  ["malice", "Malícia", "Malice", "inalado", 250, 15, "Quem falha fica envenenado e cego por 1 hora."],
  ["midnight-tears", "Lágrimas da meia-noite", "Midnight Tears", "ingerido", 1500, 17, "Nada acontece até a meia-noite. Se ninguém curar antes, quem falha sofre 9d6 de veneno, metade se passar."],
  ["oil-of-taggit", "Óleo de taggit", "Oil of Taggit", "contato", 400, 13, "Quem falha fica envenenado e inconsciente por 24 horas. Acorda se sofrer dano."],
  ["pale-tincture", "Tintura pálida", "Pale Tincture", "ingerido", 250, 16, "Quem falha sofre 1d6 de veneno e fica envenenado. Repete a cada 24 horas, com mais 1d6 a cada falha, e esse dano não se cura até passar sete vezes."],
  ["purple-worm-poison", "Veneno de verme púrpura", "Purple Worm Poison", "ferimento", 2000, 21, "Quem falha sofre 10d6 de veneno, metade se passar."],
  ["serpent-venom", "Peçonha de serpente", "Serpent Venom", "ferimento", 200, 11, "Quem falha sofre 3d6 de veneno, metade se passar."],
  ["spiders-sting", "Ferrão de aranha", "Spider's Sting", "ferimento", 200, 13, "Quem falha fica envenenado por 1 hora. Se falhar por 5 ou mais, também fica inconsciente até sofrer dano ou ser sacudido."],
  ["torpor", "Torpor", "Torpor", "ingerido", 600, 15, "Quem falha fica envenenado por 4d6 horas, com o deslocamento pela metade."],
  ["truth-serum", "Soro da verdade", "Truth Serum", "ingerido", 150, 11, "Quem falha fica envenenado por 1 hora e não consegue mentir de propósito."],
  ["wyvern-poison", "Veneno de serpe", "Wyvern Poison", "ferimento", 1200, 14, "Quem falha sofre 7d6 de veneno, metade se passar."],
].map(([id, nome, en, tipo, po, cd, t]) => ({ id: `poison-${id}`, nome, en, grupo: "Venenos", preco: po * PO, texto: [`Veneno de ${tipo === "ingerido" ? "ingestão" : tipo === "inalado" ? "inalação" : tipo}. ${COMO[tipo]}`, `**Salvaguarda de Constituição, CD ${cd}.** ${t}`] }));

const miudezas = [
  ["abacus", "Ábaco", "Abacus", 200, "Para contas longas e mercadores desconfiados."], ["chalk", "Giz", "Chalk", 1, "Marca o caminho de volta."], ["clothes-common", "Roupa comum", "Clothes, Common", 50, "O que quase todo mundo veste."],
  ["fishing-tackle", "Equipamento de pesca", "Fishing Tackle", 100, "Vara, linha, anzóis, chumbadas e uma rede pequena."], ["tankard", "Caneca", "Tankard", 2, "De madeira ou de estanho."], ["hammer-tool", "Martelo comum", "Hammer", 100, "Ferramenta, não arma."],
  ["sledgehammer", "Marreta", "Sledgehammer", 200, "Para pedra e parede."], ["hourglass", "Ampulheta", "Hourglass", 2500, "Mede uma hora."], ["mess-kit", "Marmita", "Mess Kit", 20, "Caixa de estanho com copo e talheres. Um lado vira frigideira, o outro, prato."],
  ["miners-pick", "Picareta de mineração", "Miner's Pick", 200, "Abre rocha, com tempo e braço."], ["piton", "Pitão de escalada", "Piton", 5, "Prende a corda na rocha."], ["merchants-scale", "Balança de mercador", "Merchant's Scale", 500, "Com pesos de até 1 kg, mostra o peso exato de coisas pequenas, como metais e gemas."],
  ["sealing-wax", "Cera de lacre", "Sealing Wax", 50, "Fecha uma carta para ninguém ler no caminho."], ["signet-ring", "Anel de sinete", "Signet Ring", 500, "Marca o lacre com o seu brasão."], ["soap", "Sabão", "Soap", 2, "Os outros agradecem."], ["whetstone", "Pedra de amolar", "Whetstone", 1, "Mantém o fio da lâmina."],
].map(([id, nome, en, preco, t]) => ({ id: `gear-${id}`, nome, en, grupo: "Aventura", preco, texto: [t] }));

const unguento = { id: "restorative-ointment", nome: "Unguento restaurador", en: "Restorative Ointment", grupo: "Itens maravilhosos", raridade: "incomum", texto: ["Um pote de vidro com 1d4 + 1 doses de uma pasta com cheiro de babosa.", "Com uma ação, uma dose é engolida ou passada na pele. Quem a recebe recupera 2d8 + 2 PV, deixa de estar envenenado e se cura de qualquer doença."] };

export const MAIS = [...montarias, ...arreios, ...bardas, ...barcos, ...venenos, ...miudezas, unguento];
