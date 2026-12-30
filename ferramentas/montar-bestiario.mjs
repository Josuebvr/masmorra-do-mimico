/* Monta web/mesa/bestiario.json a partir da base aberta do SRD 5.2.1 (regras de 2024).
   Números do original em inglês, textos da tradução em português. A iniciativa vem do Open5e.

     node ferramentas/montar-bestiario.mjs            baixa as três fontes e escreve o arquivo
     node ferramentas/montar-bestiario.mjs <pasta>    usa en24.json, pt24.json e o5.json já baixados */

import { readFileSync, writeFileSync } from "node:fs";

const BASE = "https://raw.githubusercontent.com/5e-bits/5e-srd-api/main/packages/5e-database/src/2024";
const FONTES = { en24: `${BASE}/en/5e-SRD-Monsters.json`, pt24: `${BASE}/pt-BR/5e-SRD-Monsters.json`, o5: "https://api.open5e.com/v2/creatures/?document__key=srd-2024&limit=500&format=json" };
const pasta = process.argv[2];
const ler = async (n) => (pasta ? JSON.parse(readFileSync(`${pasta}/${n}.json`, "utf8")) : (await fetch(FONTES[n])).json());
const [ingles, portugues, aberto] = await Promise.all(["en24", "pt24", "o5"].map(ler));
const PT = new Map(portugues.map((x) => [x.index, x])), EN = new Map(ingles.map((x) => [x.index, x]));
const INI = new Map(aberto.results.map((x) => [x.name.replace("’", "'").toLowerCase(), x.initiative_bonus]));

/* ---------- Nomes, grupos e notas escolhidos à mão ---------- */

/** Os nomes das criaturas que a mesa já tinha não podem mudar: as campanhas as reconhecem por eles. */
const NOMES = {
  "goblin-warrior": "Goblin", "goblin-boss": "Chefe goblin", "goblin-minion": "Lacaio goblin", "kobold-warrior": "Kobold", "bandit-captain": "Capitão dos bandidos", tough: "Capanga", "tough-boss": "Chefe dos capangas",
  "cultist-fanatic": "Cultista fanático", "warrior-veteran": "Guerreiro veterano", "warrior-infantry": "Soldado", mage: "Mago", "hobgoblin-warrior": "Hobgoblin", "bugbear-warrior": "Bugbear", "gnoll-warrior": "Gnoll",
  "sahuagin-warrior": "Sahuagin", "brown-bear": "Urso-pardo", "black-bear": "Urso-negro", "polar-bear": "Urso-polar", "minotaur-of-baphomet": "Minotauro", manticore: "Mantícora", "werewolf-hybrid": "Lobisomem", "werebear-hybrid": "Homem-urso",
  "wereboar-hybrid": "Homem-javali", "wererat-hybrid": "Homem-rato", "weretiger-hybrid": "Homem-tigre", "vampire-vampire": "Vampiro", "priest-acolyte": "Acólito", doppelganger: "Doppelganger", "killer-whale": "Orca",
  "merfolk-skirmisher": "Tritão guerreiro", "centaur-trooper": "Centauro", "azer-sentinel": "Azer", "animated-flying-sword": "Espada voadora", "animated-rug-of-smothering": "Tapete sufocante", "phase-spider": "Aranha interplanar",
  "pit-fiend": "Diabo das profundezas", "bone-devil": "Diabo de ossos", "shield-guardian": "Guardião de escudo", "vampire-familiar": "Servo de vampiro", "vampire-spawn": "Cria de vampiro", ghast: "Carniçal pútrido", roc: "Roca",
  "tyrannosaurus-rex": "Tiranossauro rex", "swarm-of-crawling-claws": "Enxame de mãos rastejantes", "axe-beak": "Bico-de-machado", "saber-toothed-tiger": "Tigre-dentes-de-sabre", "will-o-wisp": "Fogo-fátuo", mastiff: "Mastim",
  "giant-seahorse": "Cavalo-marinho gigante", seahorse: "Cavalo-marinho", "blink-dog": "Cão teleportador", "chain-devil": "Diabo das correntes", berserker: "Berserker", "green-hag": "Bruxa verde", weasel: "Doninha", "giant-weasel": "Doninha gigante",
};
/** Quando o nome mudou, o texto da ficha acompanha. */
const NO_TEXTO = {
  "warrior-infantry": [/guerreiro/g, "soldado"], "merfolk-skirmisher": [/escaramuçador|povo do mar/g, "tritão"], "priest-acolyte": [/sacerdote/g, "acólito"], tough: [/rufião/g, "capanga"], "tough-boss": [/rufião/g, "chefe"], berserker: [/furioso/g, "berserker"],
  "vampire-familiar": [/familiar/g, "servo"], "killer-whale": [/baleia/g, "orca"], ghast: [/lívido/g, "carniçal"], doppelganger: [/duplo/g, "doppelganger"], "pit-fiend": [/senhor/g, "diabo"], weasel: [/arminho/g, "doninha"], "giant-weasel": [/arminho/g, "doninha"],
};
const NOTAS = {
  "goblin-warrior": "Ação bônus: desengaja ou se esconde. Com vantagem no ataque, soma 1d4 de dano.",
  "goblin-boss": "Ataca duas vezes. Ação bônus: desengaja ou se esconde. Reação: troca de lugar com um goblin ao lado, que recebe o golpe.",
  "kobold-warrior": "Tem vantagem se um aliado estiver a 1,5 m do alvo. No sol, tem desvantagem.",
  "bandit-captain": "Ataca duas vezes. Reação: +2 na CA contra um golpe corpo a corpo.",
  scout: "Ataca duas vezes.",
  spy: "Ação bônus: corre, desengaja ou se esconde.",
  tough: "Tem vantagem se um aliado estiver a 1,5 m do alvo.",
  "cultist-fanatic": "Conjura magias.",
  priest: "Ataca duas vezes. Conjura magias e cura aliados.",
  knight: "Ataca duas vezes. Reação: +2 na CA contra um golpe.",
  "warrior-veteran": "Ataca duas vezes. Reação: +2 na CA contra um golpe.",
  mage: "Ataca três vezes. Conjura magias. Ação bônus: teleporta 9 m.",
  assassin: "Ataca três vezes. Ação bônus: corre, desengaja ou se esconde.",
  "hobgoblin-warrior": "Tem vantagem se um aliado estiver a 1,5 m do alvo.",
  "bugbear-warrior": "O agarrão prende o alvo e alcança 3 m.",
  "gnoll-warrior": "Ação bônus, uma vez por dia: ao ferir alguém já machucado, anda e ataca de novo.",
  wolf: "Tem vantagem se um aliado estiver a 1,5 m do alvo. A mordida derruba.",
  "dire-wolf": "Tem vantagem se um aliado estiver a 1,5 m do alvo. A mordida derruba.",
  "giant-rat": "Tem vantagem se um aliado estiver a 1,5 m do alvo.",
  "swarm-of-rats": "Com metade dos PV ou menos, causa metade do dano. Ocupa o espaço de outra criatura.",
  "giant-spider": "Anda pelas paredes. Lança teia que prende o alvo (salvaguarda de Destreza).",
  boar: "Se correr 6 m em linha reta antes, causa mais dano e derruba.",
  "brown-bear": "Ataca duas vezes: mordida e garra. A garra derruba.",
  zombie: "Ao cair a 0 PV, faz salvaguarda de Constituição (CD 5 + dano) para ficar com 1 PV. Não vale contra dano radiante ou crítico.",
  "ogre-zombie": "Ao cair a 0 PV, faz salvaguarda de Constituição (CD 5 + dano) para ficar com 1 PV. Não vale contra dano radiante ou crítico.",
  ghoul: "Ataca com duas mordidas. A garra pode paralisar.",
  shadow: "O toque reduz a Força do alvo em 1d4. Esconde-se na penumbra.",
  specter: "Atravessa paredes. O dano reduz os PV máximos até o próximo descanso longo.",
  ghost: "Ataca duas vezes. Atravessa paredes, assusta quem o vê e pode possuir alguém.",
  wight: "Ataca duas vezes. Pode drenar a vida do alvo.",
  mummy: "Ataca duas vezes. O punho amaldiçoa: o alvo não recupera PV. O olhar assusta.",
  troll: "Ataca três vezes. Recupera 15 PV por turno, a não ser que tenha sofrido fogo ou ácido.",
  ettin: "Ataca duas vezes: machado e maça.",
  "hill-giant": "Ataca duas vezes.",
  mimic: "Finge ser um objeto. Quem o toca fica grudado.",
  owlbear: "Ataca duas vezes.",
  "gelatinous-cube": "Transparente. Engole quem estiver no caminho (salvaguarda de Destreza).",
  harpy: "O canto enfeitiça quem ouve e atrai até ela.",
  stirge: "Gruda no alvo e suga sangue todo turno.",
  "animated-armor": "Ataca duas vezes. Parada, parece uma armadura comum.",
  gargoyle: "Ataca duas vezes. Parada, parece uma estátua.",
  "minotaur-of-baphomet": "Se correr 3 m antes da chifrada, causa mais dano e derruba.",
  basilisk: "O olhar petrifica (salvaguarda de Constituição).",
  manticore: "Ataca três vezes.",
  medusa: "Ataca três vezes. O olhar petrifica (salvaguarda de Constituição).",
  "werewolf-hybrid": "Ataca duas vezes. A mordida pode passar a maldição.",
  griffon: "Ataca duas vezes e pode agarrar.",
  wyvern: "Ataca duas vezes: mordida e ferrão.",
  imp: "Fica invisível e muda de forma.",
  "fire-elemental": "Ataca duas vezes e incendeia o que toca.",
};
/** Quem muda de forma vem partido em várias fichas no original; aqui é uma só. */
const FORMAS = { "werewolf-hybrid": ["werewolf-human", "werewolf-wolf"], "werebear-hybrid": ["werebear-human", "werebear-bear"], "wereboar-hybrid": ["wereboar-human", "wereboar-boar"], "wererat-hybrid": ["wererat-human", "wererat-rat"], "weretiger-hybrid": ["weretiger-human", "weretiger-tiger"], "vampire-vampire": ["vampire-bat", "vampire-mist"] };
const JUNTAS = new Set(Object.values(FORMAS).flat());
/** O tipo oficial de alguns povos mudou em 2024; na lista, ficam onde o mestre procura. */
const HUMANOIDES = /goblin|bugbear|kobold|gnoll|sahuagin|merfolk/;
const GRUPOS = { humanoide: "Humanoides", besta: "Feras", "morto-vivo": "Mortos-vivos", gigante: "Gigantes", monstruosidade: "Monstros", "dragão": "Dragões", limo: "Limos e plantas", planta: "Limos e plantas", elemental: "Elementais", constructo: "Construtos", fada: "Fadas", "aberração": "Aberrações", corruptor: "Demônios e diabos", celestial: "Celestiais" };
const ORDEM = ["Humanoides", "Feras", "Mortos-vivos", "Gigantes", "Monstros", "Dragões", "Fadas", "Limos e plantas", "Elementais", "Construtos", "Aberrações", "Demônios e diabos", "Celestiais"];

/* ---------- Encontros: quem costuma andar junto, e onde ---------- */

const dragao = (cor) => ["kobold-warrior", "half-dragon", `${cor}-dragon-wyrmling`, `young-${cor}-dragon`, `adult-${cor}-dragon`, `ancient-${cor}-dragon`];
const TEMAS = [
  ["Bandidos", "Estrada Cidade Floresta Caverna", "bandit bandit-captain scout tough tough-boss spy berserker warrior-veteran gladiator mage assassin"],
  ["Goblins e hobgoblins", "Floresta Caverna Estrada Montanha", "goblin-minion goblin-warrior goblin-boss hobgoblin-warrior hobgoblin-captain bugbear-warrior bugbear-stalker wolf worg"],
  ["Gnolls e hienas", "Deserto Estrada", "hyena giant-hyena gnoll-warrior"],
  ["Guardas e soldados", "Cidade Estrada", "guard guard-captain mastiff warrior-infantry warrior-veteran knight priest gladiator"],
  ["Culto proibido", "Cidade Cripta Caverna", "cultist cultist-fanatic priest-acolyte imp quasit dretch hell-hound barbed-devil vrock mage glabrezu"],
  ["Mortos que andam", "Cripta Caverna Cidade", "skeleton zombie ghoul ghast shadow specter wight ogre-zombie warhorse-skeleton minotaur-skeleton mummy wraith ghost mummy-lord lich"],
  ["Vampiro e seus servos", "Cripta Cidade", "swarm-of-bats giant-bat swarm-of-rats wolf vampire-familiar vampire-spawn vampire-vampire"],
  ["Matilha", "Floresta Estrada Montanha", "wolf dire-wolf worg werewolf-hybrid"],
  ["Feras da mata", "Floresta", "boar giant-boar black-bear brown-bear panther ape giant-badger giant-elk giant-wolf-spider owlbear giant-ape"],
  ["Ninho de aranhas", "Floresta Caverna", "swarm-of-insects giant-wolf-spider giant-spider ettercap phase-spider drider"],
  ["Pragas do subterrâneo", "Caverna Cripta", "giant-rat swarm-of-rats swarm-of-insects giant-centipede giant-fire-beetle stirge rust-monster ankheg purple-worm"],
  ["Armadilhas vivas", "Caverna Cripta", "mimic gelatinous-cube gray-ooze ochre-jelly black-pudding violet-fungus darkmantle gargoyle grick gibbering-mouther cloaker roper"],
  ["Esgoto", "Cidade", "giant-rat swarm-of-rats wererat-hybrid crocodile gray-ooze otyugh"],
  ["Ogros e trolls", "Montanha Floresta Pântano Caverna Estrada", "goblin-warrior ogre minotaur-of-baphomet ettin troll hill-giant oni"],
  ["Gigantes", "Montanha", "ogre dire-wolf hill-giant stone-giant fire-giant cloud-giant storm-giant hell-hound"],
  ["Garras e asas", "Montanha", "blood-hawk stirge harpy hippogriff griffon manticore wyvern chimera roc"],
  ["Olhar de pedra", "Montanha Caverna Deserto", "cockatrice basilisk medusa gorgon"],
  ["Terror gelado", "Gelo", "ice-mephit wolf winter-wolf polar-bear saber-toothed-tiger mammoth frost-giant remorhaz white-dragon-wyrmling young-white-dragon ice-devil"],
  ["Areias famintas", "Deserto", "jackal giant-scorpion giant-vulture giant-lizard lion dust-mephit mummy lamia giant-venomous-snake"],
  ["Serpentes", "Deserto Pântano Cripta", "venomous-snake flying-snake constrictor-snake giant-venomous-snake giant-constrictor-snake swarm-of-venomous-snakes spirit-naga"],
  ["Brejo traiçoeiro", "Pântano", "giant-frog giant-toad crocodile stirge swarm-of-insects will-o-wisp shambling-mound green-hag giant-crocodile hydra"],
  ["Das profundezas", "Mar", "merfolk-skirmisher sahuagin-warrior reef-shark giant-crab giant-octopus merrow sea-hag hunter-shark giant-shark chuul water-elemental dragon-turtle aboleth kraken"],
  ["Piratas", "Mar Cidade", "pirate pirate-captain bandit tough spy berserker"],
  ["Fadas e árvores", "Floresta", "sprite satyr dryad blink-dog awakened-shrub awakened-tree centaur-trooper green-hag treant"],
  ["Mundo perdido", "Floresta Pântano", "giant-lizard pteranodon allosaurus ankylosaurus triceratops tyrannosaurus-rex"],
  ["Oficina do mago", "Cidade Cripta Caverna", "animated-flying-sword animated-armor animated-rug-of-smothering homunculus flesh-golem clay-golem stone-golem iron-golem shield-guardian mage archmage"],
  ["Forças da natureza", "Montanha Outros planos", "dust-mephit magma-mephit steam-mephit magmin azer-sentinel air-elemental earth-elemental fire-elemental xorn salamander invisible-stalker efreeti"],
  ["Demônios", "Outros planos", "dretch quasit shadow vrock hezrou glabrezu nalfeshnee marilith balor"],
  ["Diabos", "Outros planos", "lemure imp hell-hound bearded-devil barbed-devil chain-devil bone-devil erinyes horned-devil ice-devil pit-fiend"],
  ["Dragão vermelho", "Montanha Caverna", ...[dragao("red")]],
  ["Dragão verde", "Floresta", ...[dragao("green")]],
  ["Dragão negro", "Pântano", ...[dragao("black")]],
  ["Dragão azul", "Deserto", ...[dragao("blue")]],
  ["Dragão branco", "Gelo", ...[dragao("white")]],
];

/* ---------- Textos ---------- */

const TIPOS_DE_DANO = { Acid: "ácido", Bludgeoning: "contundente", Cold: "frio", Fire: "fogo", Force: "energia", Lightning: "elétrico", Necrotic: "necrótico", Piercing: "perfurante", Poison: "veneno", Psychic: "psíquico", Radiant: "radiante", Slashing: "cortante", Thunder: "trovejante" };
const SIGLAS = { Strength: "FOR", Dexterity: "DES", Constitution: "CON", Intelligence: "INT", Wisdom: "SAB", Charisma: "CAR" };
/** Os termos da mesa: salvaguarda, contundente, PV e metros abreviados. */
const TROCAS = [
  [/Testes? de Resistência de/g, "Salvaguarda de"], [/\b([Nn])o próximo teste de resistência/g, "$1a próxima salvaguarda"], [/\b([Oo])s testes de resistência/g, (_, o) => (o === "O" ? "As" : "as") + " salvaguardas"],
  [/\b([Uu])m teste de resistência/g, "$1ma salvaguarda"], [/\b([Oo]) teste de resistência/g, (_, o) => (o === "O" ? "A" : "a") + " salvaguarda"], [/\b([DdNn])os? testes? de resistência/g, "$1a salvaguarda"], [/\bao teste de resistência/g, "à salvaguarda"],
  [/\bseus testes de resistência/g, "suas salvaguardas"], [/\bseu teste de resistência/g, "sua salvaguarda"], [/\besse teste de resistência/g, "essa salvaguarda"], [/\beste teste de resistência/g, "esta salvaguarda"], [/\bquaisquer testes de resistência/g, "quaisquer salvaguardas"],
  [/\btestes de resistência/gi, "salvaguardas"], [/\bteste de resistência/gi, "salvaguarda"], [/\bCD de resistência de magia/g, "CD de magia"],
  [/dano de concussão/g, "dano contundente"], [/[Cc]oncussão/g, "contundente"], [/(\d) metros?\b/g, "$1 m"], [/(\d) quilômetros?\b/g, "$1 km"], [/\bPontos? de Vida\b/g, "PV"], [/\bImpedid([oa]s?)\b/g, "Contid$1"], [/\bO arcano\b/g, "O mago"], [/\bimparcial\b/g, "sem alinhamento"], [/ para atingir/g, ""],
  [/Montante/g, "Espada Grande"], [/Clava de Árvore/g, "Tronco"], [/Arremesso de Lixo/g, "Arremessar Entulho"], [/Explosão Arcana/g, "Rajada Arcana"], [/\s+/g, " "],
];
const limpar = (t = "") => TROCAS.reduce((s, [de, para]) => s.replace(de, para), t.replace(/[−–](?= \d)/g, "-")).trim();
const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
/** "Besta média", mas "Dragão médio". */
const tamanho = (t, tipo) => (/^(besta|planta|fada|monstruosidade|aberração)/.test(tipo) ? t.replace(/Médio/g, "Média").replace(/Pequeno/g, "Pequena").replace("Miúdo", "Miúda").replace("Imenso", "Imensa") : t).toLowerCase();
const conta = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l.at(-1)}`);
const frase = (t) => maiuscula(t.toLowerCase());
const nomeDe = (id, bruto) => {
  if (NOMES[id]) return NOMES[id];
  const filhote = bruto.match(/^Dragão (.+) Filhote$/);
  return filhote ? `Filhote de dragão ${filhote[1].toLowerCase()}` : frase(bruto);
};
const vezes = ({ usage: u } = {}) => (!u ? "" : u.type === "recharge on roll" ? `recarga ${u.min_value < 6 ? `${u.min_value}–6` : "6"}` : u.type === "per day" ? `${u.times} por dia` : u.type === "at will" ? "" : "recarrega no descanso");

function magias(s) {
  if (!s?.spells?.length) return "";
  const grupos = Map.groupBy(s.spells, (m) => (m.usage?.type === "per day" ? `${m.usage.times} por dia` : "À vontade"));
  return " " + [...grupos].map(([q, l]) => `${q}: ${l.map((m) => m.name).join(", ")}.`).join(" ");
}
let trocaDoNome;
const bloco = (lista = []) => lista.map((a) => { const v = vezes(a); return [maiuscula(limpar(a.name)) + (v ? ` (${v})` : ""), noTexto(limpar(a.desc)) + (a.name === "Conjuração" ? magias(a.spellcasting) : "")]; });
const noTexto = (t) => (trocaDoNome ? t.replace(...trocaDoNome) : t);

/* ---------- Golpes ---------- */

/** "13 (1d10 + 8) Slashing damage plus 5 (2d4) Fire damage." vira "1d10+8+2d4 cortante e fogo". O que depende de um "se" fica de fora. */
function dano(t) {
  const dados = [], fixos = [], tipos = [];
  t = t.replace(/[−–](?= \d)/g, "-");
  for (let resto = t, primeiro = true; ; primeiro = false) {
    const m = resto.match(primeiro ? /^(\d+)(?: \((\d+d\d+(?: [+-] \d+)?)\))? (?:(\w+) )?damage/ : /^,? plus (\d+)(?: \((\d+d\d+(?: [+-] \d+)?)\))? (?:(\w+) )?damage(?! if)/);
    if (!m) break;
    (m[2] ? dados : fixos).push(m[2] ? m[2].replaceAll(" ", "") : m[1]);
    if (TIPOS_DE_DANO[m[3]] && !tipos.includes(TIPOS_DE_DANO[m[3]])) tipos.push(TIPOS_DE_DANO[m[3]]);
    resto = resto.slice(m[0].length);
  }
  return [...dados, ...fixos].join("+") + (tipos.length ? ` ${conta(tipos)}` : "");
}
function golpe(en, pt) {
  const nome = frase(limpar(pt.name)), texto = noTexto(limpar(pt.desc)), v = vezes(en);
  if (en.attack_bonus != null) {
    const alcance = texto.match(/(?:alcance|distância) [\d,/]+ m(?: ou (?:alcance|distância) [\d,/]+ m)?/)?.[0];
    let d = dano(en.desc.match(/Hit: (.*)/s)?.[1] || "");
    if (en.name === "Pseudopod" || en.name === "Bite") { const m = en.desc.match(/Hit: \d+ \((.+?)\) (\w+) damage—or .+?—plus \d+ \((.+?)\) (\w+) damage/); if (m) d = `${m[1].replaceAll(" ", "")}+${m[3]} ${TIPOS_DE_DANO[m[2]]} e ${TIPOS_DE_DANO[m[4]]}`; }
    return { nome, bonus: en.attack_bonus, dano: d, nota: [alcance, v].filter(Boolean).join(", ") };
  }
  const s = en.desc.match(/(\w+) Saving Throw: DC (\d+).*?Failure: (\d+ \(\d+d\d+.*)/s);
  if (!s || !SIGLAS[s[1]]) return null;
  const quem = texto.match(/CD \d+, (.+?)\.(?: |$)/)?.[1] || "";
  return { nome: `${nome} (${SIGLAS[s[1]]} CD ${s[2]})`, bonus: null, dano: dano(s[3]), nota: [quem.length < 90 && maiuscula(quem || " ").trim(), /Success: Half/.test(en.desc) && "metade se passar", v].filter(Boolean).join("; ") };
}

/* ---------- Criaturas ---------- */

const casasDe = (t) => (/Grande/.test(t) ? 2 : /Enorme/.test(t) ? 3 : /Imenso/.test(t) ? 4 : 1);
const mod = (n) => Math.floor((n - 10) / 2);
const ndDe = (n) => ({ 0.125: "1/8", 0.25: "1/4", 0.5: "1/2" })[n] || String(n);
const ATRIBUTOS = ["strength", "dexterity", "constitution", "intelligence", "wisdom", "charisma"], CURTOS = ["str", "dex", "con", "int", "wis", "cha"];
const NADA = { damage_vulnerabilities: "Vulnerável a", damage_resistances: "Resistente a", damage_immunities: "Imune a" };
const andar = (s) => [["walk", ""], ["burrow", "escavação "], ["climb", "escalada "], ["fly", "voo "], ["swim", "natação "]].filter(([k]) => s[k] && !(k === "walk" && /^0 /.test(s[k]) && Object.keys(s).length > 1)).map(([k, n]) => n + limpar(s[k])).join(", ");
const SENTIDOS = { darkvision: "visão no escuro", blindsight: "percepção às cegas", tremorsense: "sentido sísmico", truesight: "visão verdadeira" };

function criatura(en) {
  trocaDoNome = NO_TEXTO[en.index];
  const id = en.index, pt = PT.get(id), formas = (FORMAS[id] || []).map((f) => [EN.get(f), PT.get(f)]);
  // As fichas de cada forma têm os mesmos números; só muda o que cada uma pode fazer.
  const juntar = (k) => {
    const pares = (en[k] || []).map((a, i) => [a, pt[k][i]]);
    for (const [e, p] of formas) (e[k] || []).forEach((a, i) => { if (!pares.some(([x]) => x.name === a.name)) pares.push([a, p[k][i]]); });
    return pares;
  };
  const acoes = juntar("actions"), bonus = juntar("bonus_actions"), tracos = juntar("special_abilities");
  const nomeIngles = en.name.replace(/, .*$/, "").replace(/^Vampire Form$/, "Vampire");
  const ini = INI.get(nomeIngles.replace("’", "'").toLowerCase());
  if (ini == null) throw new Error(`sem iniciativa: ${id}`);
  const salva = Object.fromEntries((en.proficiencies || []).filter((p) => p.proficiency.index.startsWith("saving-throw-")).map((p) => [p.proficiency.index.slice(13), p.value]));
  const pericias = (pt.proficiencies || []).filter((p) => p.proficiency.index.startsWith("skill-")).map((p) => `${p.proficiency.name.replace("Perícia: ", "")} ${p.value >= 0 ? "+" : ""}${p.value}`);
  const defesas = Object.entries(NADA).map(([k, r]) => pt[k]?.length && `${r} ${conta(pt[k].map((x) => limpar(x).toLowerCase()))}.`).filter(Boolean);
  const multi = acoes.find(([a]) => a.name === "Multiattack")?.[1];
  const base = NOTAS[id] ?? (multi ? noTexto(limpar(multi.desc)) : "");
  const tipo = pt.type.replace(/^enxame de (.+?) Mi.*$/, (_, t) => (/besta/.test(t) ? "besta" : "morto-vivo"));
  const grupo = HUMANOIDES.test(id) ? "Humanoides" : GRUPOS[tipo];
  if (!grupo) throw new Error(`sem grupo: ${id} ${pt.type}`);
  const lendarias = bloco(pt.legendary_actions), resistencia = tracos.find(([a]) => a.name.startsWith("Legendary Resistance"))?.[0];
  const outras = formas.map(([e, p]) => [p.name.split(", ")[1], andar(p.speed), andar(e.speed)]).filter(([, a]) => a !== andar(pt.speed));
  return {
    id, nome: nomeDe(id, pt.name), en: nomeIngles, grupo, nd: ndDe(en.challenge_rating), pv: en.hit_points, ca: en.armor_class[0].value, iniciativa: ini, con: salva.con ?? mod(en.constitution), desl: andar(pt.speed), casas: casasDe(pt.size),
    lendarias: lendarias.length ? 3 : 0, resistencias: resistencia?.usage?.times || 0,
    ataques: [...acoes, ...bonus].map(([a, b]) => golpe(a, b)).filter(Boolean),
    notas: [base, ...defesas].filter(Boolean).join(" "),
    ficha: {
      tipo: `${maiuscula(limpar(pt.type))} ${tamanho(pt.size, pt.type)}, ${limpar(pt.alignment)}`, dv: en.hit_points_roll.replaceAll(" ", ""),
      atributos: ATRIBUTOS.map((a, i) => (salva[CURTOS[i]] == null ? [en[a]] : [en[a], salva[CURTOS[i]]])),
      linhas: [["Perícias", pericias.join(", ")], ["Defesas", defesas.join(" ")], ["Não sofre", conta((pt.condition_immunities || []).map((c) => c.name))],
        ["Sentidos", [...Object.entries(pt.senses || {}).filter(([k]) => SENTIDOS[k]).map(([k, v]) => `${SENTIDOS[k]} ${limpar(String(v))}`), `Percepção passiva ${en.senses.passive_perception}`].join(", ")],
        ["Idiomas", limpar(pt.languages || "")], ["Equipamento", pt.gear || ""], ["Outras formas", outras.map(([n, d]) => `${n.toLowerCase()}, ${d}`).join("; ")]].filter(([, t]) => t && t !== "-"),
      partes: [["Traços", bloco(tracos.map(([a, b]) => ({ ...b, usage: a.usage })))], ["Ações", bloco(acoes.map(([a, b]) => ({ ...b, usage: a.usage })))], ["Ações bônus", bloco(bonus.map(([a, b]) => ({ ...b, usage: a.usage })))], ["Reações", bloco(pt.reactions)], ["Ações lendárias", lendarias]].filter(([, l]) => l.length),
    },
  };
}

const valor = (nd) => (nd.includes("/") ? 1 / +nd.split("/")[1] : +nd);
const criaturas = ingles.filter((x) => !JUNTAS.has(x.index)).map(criatura).sort((a, b) => ORDEM.indexOf(a.grupo) - ORDEM.indexOf(b.grupo) || valor(a.nd) - valor(b.nd) || a.nome.localeCompare(b.nome, "pt"));
const ids = new Set(criaturas.map((c) => c.id)), nomes = new Set(criaturas.map((c) => c.nome));
if (nomes.size !== criaturas.length) throw new Error("nome repetido: " + criaturas.filter((c, i) => criaturas.findIndex((x) => x.nome === c.nome) !== i).map((c) => c.nome));
const temas = TEMAS.map(([nome, lugares, quem]) => ({ nome, lugares: lugares === "Montanha Outros planos" ? ["Montanha", "Outros planos"] : lugares === "Outros planos" ? [lugares] : lugares.split(" "), quem: Array.isArray(quem) ? quem : quem.split(" ") }));
for (const t of temas) for (const q of t.quem) if (!ids.has(q)) throw new Error(`${t.nome}: não existe ${q}`);

const linhas = (l) => `[\n${l.map((x) => JSON.stringify(x)).join(",\n")}\n]`;
writeFileSync(new URL("../web/mesa/bestiario.json", import.meta.url), `{"temas":${linhas(temas)},\n"criaturas":${linhas(criaturas)}}\n`);
console.log(`${criaturas.length} criaturas e ${temas.length} temas`);
