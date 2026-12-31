/* Armas, armaduras e o que se compra no começo, com as contas de CA e de ataque (regras de 2024, SRD 5.2.1).
   Só conta, sem tela, para poder ser testado fora do navegador. ferramentas/montar-itens.mjs confere os números. */

/** Preços em peças de cobre: 1 PO = 10 PP = 100 PC. */
export const PO = 100;
export const dinheiro = (cobre) => {
  const [po, pp, pc] = [Math.floor(cobre / 100), Math.floor((cobre % 100) / 10), cobre % 10];
  return [po && `${po.toLocaleString("pt-BR")} PO`, pp && `${pp} PP`, pc && `${pc} PC`].filter(Boolean).join(", ") || "0 PO";
};

/* nome, dano, tipo, propriedades, maestria, preço em PC. As propriedades: acuidade, leve, pesada, "duas" mãos, alcance,
   recarga, arremesso:perto/longe, tiro:perto/longe e versatil:dado. */
const C = "contundente", K = "cortante", P = "perfurante";
const simples = {
  dagger: ["Adaga", "1d4", P, "acuidade leve arremesso:6/18", "Talho", 200], club: ["Clava", "1d4", C, "leve", "Lentidão", 10], greatclub: ["Clava grande", "1d8", C, "duas", "Empurrar", 20], sickle: ["Foice", "1d4", K, "leve", "Talho", 100],
  spear: ["Lança", "1d6", P, "arremesso:6/18 versatil:1d8", "Drenar", 100], mace: ["Maça", "1d6", C, "", "Drenar", 500], handaxe: ["Machadinha", "1d6", K, "leve arremesso:6/18", "Afligir", 500], "light-hammer": ["Martelo leve", "1d4", C, "leve arremesso:6/18", "Talho", 200],
  quarterstaff: ["Bordão", "1d6", C, "versatil:1d8", "Derrubar", 20], javelin: ["Azagaia", "1d6", P, "arremesso:9/36", "Lentidão", 50],
  shortbow: ["Arco curto", "1d6", P, "tiro:24/96 duas", "Afligir", 2500], "light-crossbow": ["Besta leve", "1d8", P, "tiro:24/96 duas recarga", "Lentidão", 2500], dart: ["Dardo", "1d4", P, "acuidade tiro:6/18", "Afligir", 5], sling: ["Funda", "1d4", C, "tiro:9/36", "Lentidão", 10],
};
const marciais = {
  halberd: ["Alabarda", "1d10", K, "pesada alcance duas", "Trespassar", 2000], scimitar: ["Cimitarra", "1d6", K, "acuidade leve", "Talho", 2500], whip: ["Chicote", "1d4", K, "acuidade alcance", "Lentidão", 200], shortsword: ["Espada curta", "1d6", P, "acuidade leve", "Afligir", 1000],
  greatsword: ["Espada grande", "2d6", K, "pesada duas", "Raspão", 5000], longsword: ["Espada longa", "1d8", K, "versatil:1d10", "Drenar", 1500], glaive: ["Glaive", "1d10", K, "pesada alcance duas", "Raspão", 2000], lance: ["Lança de montaria", "1d10", P, "pesada alcance duas", "Derrubar", 1000],
  pike: ["Lança longa", "1d10", P, "pesada alcance duas", "Empurrar", 500], morningstar: ["Maça-estrela", "1d8", P, "", "Drenar", 1500], battleaxe: ["Machado de batalha", "1d8", K, "versatil:1d10", "Derrubar", 1000], greataxe: ["Machado grande", "1d12", K, "pesada duas", "Trespassar", 3000],
  maul: ["Malho", "2d6", C, "pesada duas", "Derrubar", 1000], flail: ["Mangual", "1d8", C, "", "Drenar", 1000], warhammer: ["Martelo de guerra", "1d8", C, "versatil:1d10", "Empurrar", 1500], "war-pick": ["Picareta de guerra", "1d8", P, "versatil:1d10", "Drenar", 500],
  rapier: ["Rapieira", "1d8", P, "acuidade", "Afligir", 2500], trident: ["Tridente", "1d8", P, "arremesso:6/18 versatil:1d10", "Derrubar", 500],
  longbow: ["Arco longo", "1d8", P, "tiro:45/180 pesada duas", "Lentidão", 5000], "hand-crossbow": ["Besta de mão", "1d6", P, "tiro:9/36 leve recarga", "Afligir", 7500], "heavy-crossbow": ["Besta pesada", "1d10", P, "tiro:30/120 pesada duas recarga", "Empurrar", 5000],
  blowgun: ["Zarabatana", "1", P, "tiro:7,5/30 recarga", "Afligir", 1000], musket: ["Mosquete", "1d12", P, "tiro:12/36 duas recarga", "Lentidão", 50000], pistol: ["Pistola", "1d10", P, "tiro:9/27 recarga", "Afligir", 25000],
};
const lerArma = (categoria) => ([id, [nome, dado, tipo, props, maestria, preco]]) => {
  const p = Object.fromEntries(props.split(" ").filter(Boolean).map((x) => { const [k, v] = x.split(":"); return [k, v ?? true]; }));
  return [id, { id, nome, dado, tipo, categoria, maestria, preco, ...p }];
};
export const ARMAS = Object.fromEntries([...Object.entries(simples).map(lerArma("simples")), ...Object.entries(marciais).map(lerArma("marcial"))]);

/* nome, tipo, base, preço, Força pedida, atrapalha a furtividade */
export const ARMADURAS = Object.fromEntries(Object.entries({
  "padded-armor": ["Armadura acolchoada", "leve", 11, 500, 0, true], "leather-armor": ["Armadura de couro", "leve", 11, 1000], "studded-leather-armor": ["Armadura de couro batido", "leve", 12, 4500],
  "hide-armor": ["Gibão de peles", "média", 12, 1000], "chain-shirt": ["Camisão de malha", "média", 13, 5000], "scale-mail": ["Brunea", "média", 14, 5000, 0, true], breastplate: ["Peitoral", "média", 14, 40000], "half-plate-armor": ["Meia-armadura", "média", 15, 75000, 0, true],
  "ring-mail": ["Cota de anéis", "pesada", 14, 3000, 0, true], "chain-mail": ["Cota de malha", "pesada", 16, 7500, 13, true], "splint-armor": ["Cota de talas", "pesada", 17, 20000, 15, true], "plate-armor": ["Armadura de placas", "pesada", 18, 150000, 15, true],
  shield: ["Escudo", "escudo", 2, 1000],
}).map(([id, [nome, tipo, base, preco, forca = 0, barulho = false]]) => [id, { id, nome, tipo, base, preco, forca, barulho }]));

/* O resto que se compra no começo. O número depois do preço é quantos vêm juntos. */
export const COISAS = Object.fromEntries(Object.entries({
  "explorers-pack": ["Pacote de explorador", 1000], "dungeoneer-pack": ["Pacote de masmorra", 1200], "burglars-pack": ["Pacote de assaltante", 1600], "priests-pack": ["Pacote de sacerdote", 3300], "scholars-pack": ["Pacote de estudioso", 4000], "entertainers-pack": ["Pacote de artista", 4000], "diplomat-pack": ["Pacote de diplomata", 3900],
  arrows: ["Flecha", 100, 20], bolts: ["Virote", 100, 20], "bullets-sling": ["Bala de funda", 4, 20], quiver: ["Aljava", 100],
  crystal: ["Cristal arcano", 1000], orb: ["Orbe arcano", 2000], wand: ["Varinha arcana", 1000], "component-pouch": ["Bolsa de componentes", 2500], amulet: ["Símbolo sagrado", 500], "sprig-of-mistletoe": ["Ramo de visco", 100], spellbook: ["Grimório", 5000], book: ["Livro", 2500], robe: ["Manto", 100],
  "thieves-tools": ["Ferramentas de ladrão", 2500], "herbalism-kit": ["Kit de herbalismo", 500], "healers-kit": ["Kit de curandeiro", 500], "climbers-kit": ["Kit de escalada", 2500], "disguise-kit": ["Kit de disfarce", 2500], "calligraphers-supplies": ["Material de caligrafia", 1000], dice: ["Jogo de dados", 10], lute: ["Alaúde", 3500], flute: ["Flauta", 200], drum: ["Tambor", 600],
  "potion-of-healing": ["Poção de cura", 5000], "holy-water": ["Água benta", 2500], "alchemists-fire": ["Fogo alquímico", 5000], acid: ["Frasco de ácido", 2500], antitoxin: ["Antitoxina", 5000], oil: ["Frasco de óleo", 10],
  rope: ["Corda", 100], "grappling-hook": ["Arpéu", 200], crowbar: ["Pé de cabra", 200], caltrops: ["Saco de estrepes", 100], "ball-bearings": ["Saco de esferas", 100], "hunting-trap": ["Armadilha de caça", 500], net: ["Rede", 100], manacles: ["Par de grilhões", 200], torch: ["Tocha", 1], "lantern-hooded": ["Lanterna coberta", 500], bedroll: ["Saco de dormir", 100], tent: ["Tenda", 200], mirror: ["Espelho", 500],
  pouch: ["Algibeira", 50], parchment: ["Folha de pergaminho", 10], "clothes-travelers": ["Roupa de viagem", 200], "clothes-fine": ["Roupa fina", 1500],
}).map(([id, [nome, preco, junto = 1]]) => [id, { id, nome, preco, junto }]));

export const coisa = (id) => ARMAS[id] || ARMADURAS[id] || COISAS[id];

/** "Adaga" vira "adagas"; "Poção de cura", "poções de cura"; "Espada longa", "espadas longas". */
export const plural = (nome) => {
  const uma = (p) => (/ão$/.test(p) ? p.replace(/ão$/, "ões") : /m$/.test(p) ? p.replace(/m$/, "ns") : /al$/.test(p) ? p.replace(/l$/, "is") : /[rz]$/.test(p) ? p + "es" : /s$/.test(p) ? p : p + "s");
  const p = nome.toLowerCase().split(" "), ate = p.findIndex((x) => /^(d[eoa]s?|para|com)$/.test(x));
  return p.map((x, i) => (ate < 0 || i < ate ? x.replace(/^[^-]+/, uma) : x)).join(" ");
};
export const comQuantos = (id, n) => { const c = coisa(id), total = n * (c.junto || 1); return total === 1 ? c.nome : `${total} ${plural(c.nome)}`; };

/* ---------- O que cada classe sabe usar ---------- */

const TUDO = ["leve", "média", "pesada", "escudo"];
export const TREINO = {
  Bárbaro: [["leve", "média", "escudo"], () => true], Bardo: [["leve"]], Bruxo: [["leve"]], Clérigo: [["leve", "média", "escudo"]], Druida: [["leve", "escudo"]], Feiticeiro: [[]], Guerreiro: [TUDO, () => true],
  Ladino: [["leve"], (a) => a.acuidade || a.leve], Mago: [[]], Monge: [[], (a) => a.leve && !a.tiro], Paladino: [TUDO, () => true], Patrulheiro: [["leve", "média", "escudo"], () => true],
};
/** Classe que a mesa não conhece: ninguém é barrado. `treino` é o que uma escolha acrescentou, como a Ordem Divina. */
export const usaArma = (classe, arma, treino) => arma.categoria === "simples" || !!treino?.includes("marcial") || !TREINO[classe] || !!TREINO[classe][1]?.(arma);
export const usaArmadura = (classe, armadura, treino) => !TREINO[classe] || !!treino?.includes(armadura.tipo) || TREINO[classe][0].includes(armadura.tipo);

/* ---------- Contas ---------- */

const comSinal = (n) => (n >= 0 ? `+${n}` : String(n));
/** O que a arma tem de especial, em poucas palavras. */
export function notaDaArma(a) {
  const partes = [a.arremesso && `arremesso, ${a.arremesso} m`, a.tiro && `${a.tiro} m`, a.alcance && "alcance 3 m", a.duas && "duas mãos", a.versatil && `com duas mãos, ${a.versatil}`, a.recarga && "um tiro por ação"].filter(Boolean).join(", ");
  return partes && partes[0].toUpperCase() + partes.slice(1);
}
/** A linha de ataque da ficha: [nome, "+5", "1d8+3 cortante", nota]. `x` são os modificadores; `monge`, o dado de Artes Marciais; `regras`, o que as escolhas mudam (escolhas.js). */
export function ataqueDe(a, { x, prof, treinado = true, magico = 0, monge = null, regras, nome = a.nome }) {
  const deMonge = monge && !a.tiro && (a.categoria === "simples" || a.leve);
  const m = a.acuidade || deMonge ? Math.max(x.FOR, x.DES) : a.tiro ? x.DES : x.FOR;
  const dado = deMonge && +monge.split("d")[1] > +a.dado.split("d")[1] ? monge : a.dado;
  // O dado da zarabatana é um número: soma direto.
  const dano = /d/.test(dado) ? dado + (m + magico ? comSinal(m + magico) : "") : String(Math.max(0, +dado + m + magico));
  return [nome, comSinal(m + magico + (treinado ? prof : 0) + (regras?.arquearia && a.tiro ? 2 : 0)), `${dano} ${a.tipo}`, notaDaArma(a)];
}
/** A CA vestindo uma armadura, ou sem nenhuma: { ca, nota }. A armadura é { id, magico }; o escudo, { magico }. */
export function caCom({ classe, x, armadura = null, escudo = null, regras }) {
  const com = (m) => (m ? ` +${m}` : ""), a = armadura && ARMADURAS[armadura.id];
  const corpo = a ? a.base + (armadura.magico || 0) + (a.tipo === "leve" ? x.DES : a.tipo === "média" ? Math.min(2, x.DES) : 0) + (regras?.defesa ? 1 : 0)
    : 10 + x.DES + (regras?.ca ? x[regras.ca] : classe === "Bárbaro" ? x.CON : classe === "Monge" && !escudo ? x.SAB : 0);
  return { ca: corpo + (escudo ? 2 + (escudo.magico || 0) : 0), nota: (a ? a.nome + com(armadura.magico) : "Sem armadura") + (escudo ? ` e escudo${com(escudo.magico)}` : "") };
}

/* ---------- Kits de cada classe ----------
   O primeiro é o do livro, com o dinheiro que sobra dele. Os outros são ideias nossas, compradas com o ouro que a regra
   dá a quem prefere escolher (OURO): o que sobra vai para a bolsa. */

export const OURO = { Bárbaro: 75, Bardo: 90, Bruxo: 100, Clérigo: 110, Druida: 50, Feiticeiro: 50, Guerreiro: 155, Ladino: 100, Mago: 55, Monge: 50, Paladino: 150, Patrulheiro: 150 };
const kit = (nome, resumo, itens, po) => ({ nome, resumo, itens: itens.split(" ").map((t) => { const [, n, id] = t.match(/^(?:(\d+)x)?(.+)$/); return [id, +(n || 1)]; }), po });
export const KITS = {
  Bárbaro: [kit("Machado grande", "O golpe mais forte, com as duas mãos.", "greataxe 4xhandaxe explorers-pack", 15), kit("Machado e escudo", "Apanha menos e ainda bate bem.", "battleaxe shield 4xjavelin explorers-pack"), kit("Lança longa", "Acerta de longe, a 3 m.", "pike 2xhandaxe 4xjavelin explorers-pack")],
  Bardo: [kit("Artista de estrada", "Leve, com duas adagas e um instrumento.", "leather-armor 2xdagger lute entertainers-pack", 19), kit("Besta e flauta", "Fica longe e atira quando não está tocando.", "leather-armor light-crossbow bolts dagger flute explorers-pack")],
  Bruxo: [kit("Estudioso do oculto", "Foice, adagas e um livro proibido.", "leather-armor sickle 2xdagger orb book scholars-pack", 15), kit("Andarilho", "Bordão, adagas e coisas de viagem.", "leather-armor quarterstaff 2xdagger orb explorers-pack")],
  Clérigo: [kit("Maça e escudo", "O clássico, bem protegido.", "chain-shirt shield mace amulet priests-pack", 7), kit("Muralha", "Mais proteção, mas faz barulho ao andar.", "scale-mail shield mace amulet explorers-pack"), kit("À distância", "Uma besta para ficar atrás do grupo.", "leather-armor shield light-crossbow bolts mace amulet explorers-pack")],
  Druida: [kit("Guardião da mata", "Bordão, foice e escudo.", "leather-armor shield sickle quarterstaff herbalism-kit explorers-pack", 9), kit("Caçador", "Lança e funda, para bater de longe.", "leather-armor shield spear sling bullets-sling sprig-of-mistletoe explorers-pack")],
  Feiticeiro: [kit("Lança e cristal", "Uma lança para quando a magia não basta.", "spear 2xdagger crystal dungeoneer-pack", 28), kit("De longe", "Uma besta leve para poupar magia.", "light-crossbow bolts dagger crystal explorers-pack")],
  Guerreiro: [kit("Espada grande", "Armadura pesada e o golpe mais forte.", "chain-mail greatsword flail 8xjavelin dungeoneer-pack", 4), kit("Arqueiro", "Leve e silencioso, com arco longo e duas lâminas.", "studded-leather-armor scimitar shortsword longbow arrows quiver dungeoneer-pack", 11), kit("Espada e escudo", "A maior proteção do começo.", "chain-mail shield longsword 4xjavelin dungeoneer-pack"), kit("Alabarda", "Armadura pesada e alcance de 3 m.", "chain-mail halberd 2xhandaxe dungeoneer-pack")],
  Ladino: [kit("Espada e arco", "Pronto para perto e para longe.", "leather-armor 2xdagger shortsword shortbow arrows quiver thieves-tools burglars-pack", 8), kit("Duelista", "Rapieira, o golpe mais forte do ladino.", "leather-armor rapier 2xdagger thieves-tools burglars-pack"), kit("Duas lâminas", "Dois ataques por turno.", "leather-armor 2xshortsword 2xdagger thieves-tools burglars-pack")],
  Mago: [kit("Estudioso", "Bordão, adagas e o grimório.", "2xdagger quarterstaff robe spellbook scholars-pack", 5), kit("Viajante", "O grimório e um bordão. O resto fica para depois.", "quarterstaff spellbook robe")],
  Monge: [kit("Lança e adagas", "Alcance no arremesso.", "spear 5xdagger flute explorers-pack", 11), kit("Bordão", "Derruba com o bordão e termina com os punhos.", "quarterstaff 5xdart healers-kit explorers-pack")],
  Paladino: [kit("Espada e escudo", "O cavaleiro mais bem protegido.", "chain-mail shield longsword 6xjavelin amulet priests-pack", 9), kit("Espada grande", "Troca o escudo por mais dano.", "chain-mail greatsword 2xjavelin amulet explorers-pack"), kit("Martelo e escudo", "Empurra o inimigo a cada golpe.", "chain-mail shield warhammer 4xjavelin amulet explorers-pack")],
  Patrulheiro: [kit("Arco e duas lâminas", "Arco longo para longe, lâminas para perto.", "studded-leather-armor scimitar shortsword longbow arrows quiver sprig-of-mistletoe explorers-pack", 7), kit("Espada e escudo", "Para ficar na linha de frente.", "scale-mail shield longsword 4xjavelin sprig-of-mistletoe explorers-pack"), kit("Besta pesada", "O tiro mais forte.", "studded-leather-armor heavy-crossbow bolts shortsword sprig-of-mistletoe explorers-pack")],
};
/** O que o antecedente traz, além do kit da classe. */
export const DO_ANTECEDENTE = {
  Acólito: kit("", "", "calligraphers-supplies book amulet 10xparchment robe", 8), Criminoso: kit("", "", "2xdagger thieves-tools crowbar 2xpouch clothes-travelers", 16),
  Sábio: kit("", "", "quarterstaff calligraphers-supplies book 8xparchment robe", 8), Soldado: kit("", "", "spear shortbow arrows dice healers-kit quiver clothes-travelers", 14),
};
export const precoDe = (itens) => itens.reduce((s, [id, n]) => s + coisa(id).preco * n, 0);
/** Quanto sobra na bolsa, em PC. */
export const trocoDoKit = (classe, k) => (k.po != null ? k.po * PO : OURO[classe] * PO - precoDe(k.itens));

/** O que faz sentido para a classe comprar além de armas e armaduras: o foco dela primeiro. */
const FOCOS = { Bardo: "lute flute drum", Bruxo: "orb crystal wand component-pouch book", Clérigo: "amulet holy-water", Druida: "sprig-of-mistletoe herbalism-kit", Feiticeiro: "crystal orb wand component-pouch", Ladino: "thieves-tools disguise-kit", Mago: "spellbook crystal orb wand component-pouch", Monge: "flute", Paladino: "amulet holy-water", Patrulheiro: "sprig-of-mistletoe hunting-trap" };
const PARA_TODOS = "explorers-pack dungeoneer-pack burglars-pack priests-pack scholars-pack entertainers-pack potion-of-healing healers-kit arrows bolts bullets-sling quiver rope grappling-hook crowbar torch lantern-hooded oil caltrops ball-bearings net manacles climbers-kit alchemists-fire acid antitoxin bedroll tent mirror";
/** { Armas, Armaduras, "Para um bardo", Geral }: só o que a classe sabe usar e o ouro dela paga. */
export function lojaDe(classe, treino) {
  const paga = (i) => i.preco <= OURO[classe] * PO, foco = (FOCOS[classe] || "").split(" ").filter(Boolean);
  return [["Armas", Object.values(ARMAS).filter((a) => usaArma(classe, a, treino) && paga(a))], ["Armaduras", Object.values(ARMADURAS).filter((a) => usaArmadura(classe, a, treino) && paga(a))],
    [`Coisas de ${classe.toLowerCase()}`, foco.map(coisa).filter(paga)], ["Aventura", PARA_TODOS.split(" ").filter((id) => !foco.includes(id)).map(coisa).filter(paga)]].filter(([, l]) => l.length);
}

/** A média de um dano como "2d6+3 cortante". */
const media = (t) => { const [, n, d, m] = t.match(/^(\d+)(?:d(\d+))?([+-]\d+)?/) || []; return d ? n * (+d + 1) / 2 + +(m || 0) : +(n || 0); };
/** Para pôr na frente o golpe que rende mais: acerto e dano juntos. */
export const forcaDoGolpe = ([, b, d]) => media(d) + parseInt(b, 10);
/** Tudo que a escolha de equipamento muda na ficha. `equipo` é { kit: 0 } ou { itens: { id: quantos } }. */
export function equipar({ classe, antecedente, equipo = { kit: 0 }, x, prof, monge = null, regras }) {
  const k = KITS[classe][equipo.kit ?? 0], daClasse = equipo.itens ? Object.entries(equipo.itens).filter(([, n]) => n > 0) : k.itens, deAntes = DO_ANTECEDENTE[antecedente];
  const quantos = new Map();
  for (const [id, n] of [...daClasse, ...deAntes.itens]) quantos.set(id, (quantos.get(id) || 0) + n);
  const cobre = (equipo.itens ? OURO[classe] * PO - precoDe(daClasse) : trocoDoKit(classe, k)) + deAntes.po * PO;
  const ids = [...quantos.keys()], pode = (id) => usaArmadura(classe, ARMADURAS[id], regras?.treino);
  // Veste o que der a melhor CA, que pode ser não vestir nada.
  const escudo = quantos.has("shield") && pode("shield") ? {} : null, vestir = [null, ...ids.filter((id) => ARMADURAS[id] && id !== "shield" && pode(id)).map((id) => ({ id }))];
  const ca = vestir.map((armadura) => caCom({ classe, x, armadura, escudo, regras })).reduce((s, o) => (o.ca >= s.ca ? o : s));
  const armas = ids.filter((id) => ARMAS[id]).map((id) => ataqueDe(ARMAS[id], { x, prof, treinado: usaArma(classe, ARMAS[id], regras?.treino), monge, regras }));
  return { ca: ca.ca, caNota: ca.nota, ataques: armas.sort((a, b) => forcaDoGolpe(b) - forcaDoGolpe(a)), equipamento: [...[...quantos].map(([id, n]) => comQuantos(id, n)), dinheiro(Math.max(0, cobre))] };
}

/* ---------- Ler o que está escrito na bolsa ---------- */

const semAcento = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
/** "55 PO, 8 PP" em peças de cobre, ou nada. A mesma leitura do servidor (bolsa.rs). */
export function lerMoedas(t) {
  let soma = 0;
  for (const parte of String(t).split(", ")) {
    const m = parte.trim().match(/^([\d.]+) (PO|PP|PC)$/);
    if (!m) return null;
    soma += +m[1].replaceAll(".", "") * { PO: 100, PP: 10, PC: 1 }[m[2]];
  }
  return soma;
}
export const dinheiroDe = (p) => p.dinheiro ?? (p.ficha?.equipamento || []).reduce((s, t) => s + (lerMoedas(t) || 0), 0);
/** Nome, plural e versões de cada item, para achar o que a pessoa escreveu. */
export function indice(itens) {
  const m = new Map();
  for (const x of itens) for (const nome of [x.nome, plural(x.nome), ...(x.versoes || []).map(([v]) => v)]) if (!m.has(semAcento(nome))) m.set(semAcento(nome), x);
  return m;
}
/** { n, nome, item, base, magico }. `base` é o id da arma ou armadura; `item`, a ficha do catálogo; os dois podem faltar. */
export function reconhecer(texto, mapa) {
  const [, qtd, resto] = texto.match(/^(\d{1,4}) +(.+)$/) || [null, 1, texto], n = +qtd || 1, bonus = resto.match(/ \+([1-3])(?= |$)/)?.[1], entre = resto.match(/ \(([^()]+)\)$/)?.[1];
  const achar = (t) => mapa.get(semAcento(t)), base = (t) => { const x = achar(t); return x && (ARMAS[x.id] || ARMADURAS[x.id]) ? x.id : null; };
  const limpo = resto.replace(/ \([^()]*\)$/, "");
  let item = achar(resto) || achar(limpo), id = (item && base(item.nome)) || (entre && base(entre)) || (item?.base?.length === 1 ? item.base[0] : null);
  let magico = item?.bonus || 0;
  if (!item && bonus) {
    const comum = limpo.replace(/ \+[1-3]$/, ""), b = base(comum);
    magico = +bonus;
    if (b) { id = b; item = mapa.get(`${b === "shield" ? "escudo" : ARMAS[b] ? "arma" : "armadura"} +${bonus}`); } else if (/^(flechas?|virotes?|balas?)/i.test(comum)) item = mapa.get(`municao +${bonus}`);
  }
  // "Arco curto e 20 flechas", "Pergaminho de magia: Sono (1º círculo)": vale o nome mais longo que abre o texto.
  if (!item) {
    const t = semAcento(resto);
    let maior = "";
    for (const k of mapa.keys()) if (k.length > maior.length && t.startsWith(k) && !/[\p{L}\d]/u.test(t[k.length] || " ")) maior = k;
    item = mapa.get(maior);
    if (item && !id) id = base(item.nome);
  }
  return { n, nome: n > 1 && item && semAcento(plural(item.nome)) === semAcento(resto) ? item.nome : resto, item, base: id, magico };
}
/** O texto com um a menos, ou nada quando era o último. */
export function menosUm(texto, { n, nome, item } = {}) {
  if (!(n > 1)) return null;
  if (n === 2) return nome;
  return texto.replace(/^\d+/, String(n - 1));
}

/* ---------- Trocar de armadura na ficha ---------- */

export const classeDe = (f) => String(f?.linha?.[0] || "").replace(/ \d+$/, "");
export const modsDe = (f) => Object.fromEntries(["FOR", "DES", "CON", "INT", "SAB", "CAR"].map((a) => [a, Math.floor(((f?.atributos?.[a] ?? 10) - 10) / 2)]));
/** O que o personagem veste, pela nota da CA; sem nota, pelo que tem na bolsa. */
export function vestido(f, mapa) {
  const nota = f.caNota || "", escudo = nota.match(/escudo(?: \+(\d))?/i), corpo = nota.replace(/ e escudo.*$/, "");
  if (nota) { const r = reconhecer(corpo, mapa); if (/^Sem armadura/.test(corpo) || ARMADURAS[r.base]) return { armadura: ARMADURAS[r.base] && r.base !== "shield" ? { id: r.base, magico: r.magico } : null, escudo: escudo ? { magico: +(escudo[1] || 0) } : null }; }
  const tem = (f.equipamento || []).map((t) => reconhecer(t, mapa)).filter((r) => ARMADURAS[r.base]), a = tem.find((r) => r.base !== "shield"), e = tem.find((r) => r.base === "shield");
  return { armadura: a ? { id: a.base, magico: a.magico } : null, escudo: e ? { magico: e.magico } : null };
}
/** A CA depois de trocar. O que a pessoa somou à mão, como o estilo Defesa, continua valendo. */
export function caVestindo(f, antes, depois) {
  const conta = (v) => caCom({ classe: classeDe(f), x: modsDe(f), regras: f.regras, ...v }), extra = (f.ca ?? 0) - conta(antes).ca, novo = conta(depois);
  return { ca: novo.ca + (extra > 0 && extra <= 5 ? extra : 0), caNota: novo.nota };
}
