/* Monta web/mesa/itens.json a partir da base aberta do SRD 5.2.1 (regras de 2024).
   Números do original em inglês, textos da tradução em português. Armas, armaduras e preços do começo ficam em
   web/mesa/js/equipamento.js, e aqui são conferidos com o original.

     node ferramentas/montar-itens.mjs            baixa as fontes e escreve o arquivo
     node ferramentas/montar-itens.mjs <pasta>    usa en-Equipment.json, pt-Equipment.json e os outros já baixados */

import { readFileSync, writeFileSync } from "node:fs";
import { conta, frase, limpar, maiuscula } from "./termos.mjs";
import { ARMADURAS, ARMAS, COISAS, coisa } from "../web/mesa/js/equipamento.js";
import { MAIS } from "./mais-itens.mjs";

const BASE = "https://raw.githubusercontent.com/5e-bits/5e-srd-api/main/packages/5e-database/src/2024";
const pasta = process.argv[2];
const ler = async (lingua, nome) => (pasta ? JSON.parse(readFileSync(`${pasta}/${lingua}-${nome}.json`, "utf8")) : (await fetch(`${BASE}/${lingua === "pt" ? "pt-BR" : lingua}/5e-SRD-${nome}.json`)).json());
const [comuns, comunsPt, magicos, magicosPt, magias, magiasPt, maestrias] = await Promise.all([["en", "Equipment"], ["pt", "Equipment"], ["en", "Magic-Items"], ["pt", "Magic-Items"], ["en", "Spells"], ["pt", "Spells"], ["pt", "Weapon-Mastery-Properties"]].map((x) => ler(...x)));
const porId = (l) => new Map(l.map((x) => [x.index, x]));
const PT = porId(comunsPt), MPT = porId(magicosPt), SPT = porId(magiasPt);
const exigir = (certo, texto) => { if (!certo) throw new Error(texto); };

/* ---------- Conferência das tabelas escritas à mão ---------- */

const PC = { cp: 1, sp: 10, gp: 100 }, pes = (n) => String(n * 0.3).replace(/(\.\d)\d*$/, "$1").replace(".", ",");
const DANO = { bludgeoning: "contundente", slashing: "cortante", piercing: "perfurante" };
const precoDe = (x) => x.cost.quantity * PC[x.cost.unit];
const MAESTRIA = Object.fromEntries(maestrias.map((m) => [m.index, m.name]));
for (const x of comuns) {
  const c = coisa(x.index), a = ARMAS[x.index], v = ARMADURAS[x.index], tem = (p) => x.properties.some((y) => y.index === p);
  if (c) exigir(c.preco === precoDe(x) && (c.junto || 1) === (x.quantity || 1), `preço: ${x.index}`);
  exigir(!x.damage || a, `falta a arma ${x.index}`);
  exigir(!x.armor_class || v, `falta a armadura ${x.index}`);
  if (a) {
    const longe = (r) => `${pes(r.normal)}/${pes(r.long)}`;
    const certo = { dado: x.damage.damage_dice, tipo: DANO[x.damage.damage_type.index], maestria: MAESTRIA[x.mastery.index], categoria: x.equipment_categories.some((k) => k.index === "simple-weapons") ? "simples" : "marcial",
      acuidade: tem("finesse"), leve: tem("light"), pesada: tem("heavy"), duas: tem("two-handed"), alcance: tem("reach"), recarga: tem("loading"), versatil: x.two_handed_damage?.damage_dice || false,
      tiro: x.range.long ? longe(x.range) : false, arremesso: x.throw_range && !x.range.long ? longe(x.throw_range) : false };
    for (const [k, valor] of Object.entries(certo)) exigir((a[k] || false) === valor, `${x.index}: ${k} é ${valor}, está ${a[k]}`);
  }
  // O gibão de peles está como armadura leve na base; no SRD é média.
  if (v) exigir(v.base === x.armor_class.base && v.forca === x.str_minimum && v.barulho === x.stealth_disadvantage && (v.tipo === "escudo" || x.index === "hide-armor" || x.equipment_categories.some((k) => k.index === { leve: "light-armor", média: "medium-armor", pesada: "heavy-armor" }[v.tipo])), `armadura: ${x.index}`);
}

/* ---------- Nomes ---------- */

const NOMES = {
  "bottle-glass": "Garrafa de vidro", "case-crossbow-bolt": "Estojo para virotes", "case-map-or-scroll": "Estojo para mapas", "pot-iron": "Panela de ferro", "ram-portable": "Aríete portátil", "poison-basic": "Veneno básico", "spikes-iron": "Cravos de ferro", "lantern-bullseye": "Lanterna furta-fogo", "bullets-firearm": "Bala de arma de fogo",
  needles: "Agulha de zarabatana", rations: "Ração para um dia", rod: "Bastão arcano", staff: "Cajado arcano", emblem: "Emblema sagrado", "stone-of-good-luck-luckstone": "Pedra da boa sorte", "potions-of-healing": "Poção de cura",
};
const proprios = (t) => t.replace(/\bioun\b/g, "Ioun").replace(/\bvalhalla\b/g, "Valhalla").replace(/raio x\b/, "raio X");
const nomear = (id, bruto) => coisa(id)?.nome || NOMES[id] || proprios(frase(limpar(bruto))).replace(/^Suprimentos de/, "Material de");
/** Fichas que só juntam versões já listadas, ou que a mesa trata de outro jeito. */
const FORA = new Set(["ammunition", "armor", "shield", "weapon", "wand-of-the-war-mage", "horn-of-valhalla", "potions-of-healing"]);
const FORA_COMUNS = new Set(["spell-scroll-cantrip", "spell-scroll-level-1"]);

/* ---------- Textos ---------- */

const arrumar = (t) => limpar(t.replace(/\*\*_(.+?)_\*\*/g, "$1").replace(/\*+(\S.*?\S)\*+/g, "$1")).replace(/\\\*|(?<=\p{L})\*(?= )/gu, "").replace(/\b([Uu])m salvaguarda/g, "$1ma salvaguarda").replace(/(\d) centímetros?\b/g, "$1 cm").replace(/(\d) quilos?\b/g, "$1 kg").replace(/(\d) po\b/g, "$1 PO").replace(/(\d) pp\b/g, "$1 PP").replace(/Pacote de Explorador/g, "Pacote de masmorra").replace(/Pacote de Aventureiro/g, "Pacote de explorador");
/** Um parágrafo que começa com um nome ("Curse. While…") ganha o nome em negrito. Quem diz isso é o original. */
const TITULO = /^\W*[A-Z][\w'’-]*(?: (?:of|the|and|to|or|a|for|in|with|[A-Z(][\w'’)-]*))*(?: \([^)]+\))?\.\W*\s/;
function paragrafos(en, pt) {
  const saida = [], iguais = en.length === pt.length;
  pt.forEach((t, i) => {
    const tabela = /^\s*\|/.test(t);
    if (tabela && /^\s*\|/.test(pt[i - 1] || "")) saida[saida.length - 1] += "\n" + arrumar(t);
    else saida.push(!tabela && iguais && TITULO.test(en[i]) ? arrumar(t).replace(/^([^.]{2,80}\.)\s+/, "**$1** ") : arrumar(t));
  });
  return saida;
}

/* ---------- Coisas comuns ---------- */

const GRUPO_COMUM = [[(k) => k.has("weapons"), "Armas"], [(k) => k.has("armor"), "Armaduras"], [(k) => k.has("tools") || k.has("other-tools"), "Ferramentas"], [() => true, "Aventura"]];
function comum(x) {
  const pt = PT.get(x.index), grupos = new Set(x.equipment_categories.map((k) => k.index));
  const usos = (pt.utilize || []).map((u, i) => `${u.name.toLowerCase()} (CD ${x.utilize[i].dc.dc_value})`);
  const texto = [pt.description && arrumar(pt.description), usos.length && `Com ${{ STR: "Força", DEX: "Destreza", CON: "Constituição", INT: "Inteligência", WIS: "Sabedoria", CHA: "Carisma" }[x.ability.name]}: ${conta(usos)}.`,
    pt.craft?.length && `Fabrica: ${conta(pt.craft.map((c) => nomear(c.index, c.name).toLowerCase()))}.`].filter(Boolean);
  if (x.index === "potion-of-healing") texto[0] = texto[0].replace(/^Esta poção é um item mágico\. /, "");
  return { id: x.index, nome: nomear(x.index, pt.name), en: x.name, grupo: x.index === "potion-of-healing" ? "Poções" : GRUPO_COMUM.find(([f]) => f(grupos))[1], ...(x.index === "potion-of-healing" && { raridade: "comum" }), preco: precoDe(x), ...(x.quantity > 1 && { junto: x.quantity }), texto };
}

/* ---------- Itens mágicos ---------- */

const RARIDADE = { Common: "comum", Uncommon: "incomum", Rare: "raro", "Very Rare": "muito raro", Legendary: "lendário", Artifact: "artefato" };
const raridadeDe = (t) => Object.entries({ "muito rar": "muito raro", incomu: "incomum", comu: "comum", rar: "raro", lendári: "lendário" }).find(([k]) => t.toLowerCase().includes(k))?.[1];
const GRUPO_MAGICO = { weapons: "Armas", armor: "Armaduras", "wondrous-items": "Itens maravilhosos", potions: "Poções", rings: "Anéis", staffs: "Varinhas e cajados", wands: "Varinhas e cajados" };
const CLASSES = { Bard: "Bardo", Cleric: "Clérigo", Druid: "Druida", Paladin: "Paladino", Sorcerer: "Feiticeiro", Warlock: "Bruxo", Wizard: "Mago" };
const MAGOS = ["Bardo", "Bruxo", "Clérigo", "Druida", "Feiticeiro", "Mago", "Paladino", "Patrulheiro"];
const quemUsa = (t) => (!t ? null : t === "Spellcaster" ? MAGOS : Object.entries(CLASSES).filter(([k]) => t.includes(k)).map(([, v]) => v));

/** De que arma ou armadura o item pode ser feito, pelo que diz a primeira linha do original. */
const EN = porId(comuns), armasEn = comuns.filter((x) => x.damage), armadurasEn = comuns.filter((x) => x.armor_class && x.index !== "shield");
function baseDe(linha) {
  const dentro = linha.match(/^(?:Weapon|Armor) \((.+)\)/)?.[1];
  if (!dentro || /Ammunition|Rare|Uncommon/.test(dentro)) return null;
  if (/^Any Simple or Martial/.test(dentro)) return armasEn.map((x) => x.index);
  if (/^Any Melee Weapon/.test(dentro)) return armasEn.filter((x) => !x.range.long || x.throw_range && x.index !== "dart").map((x) => x.index);
  if (/^Any Light, Medium, or Heavy/.test(dentro)) return armadurasEn.map((x) => x.index);
  if (/^Any Medium or Heavy/.test(dentro)) return armadurasEn.map((x) => x.index).filter((id) => ARMADURAS[id].tipo !== "leve" && id !== "hide-armor");
  const nomes = dentro.split(/, or |, | or /).map((n) => n.trim()), ids = nomes.map((n) => [...EN.values()].find((x) => (x.damage || x.armor_class) && x.name.toLowerCase() === n.toLowerCase())?.index);
  exigir(ids.every(Boolean), `base desconhecida: ${linha}`);
  return ids;
}
const TIPOS = ["ácido", "frio", "fogo", "energia", "dano elétrico", "dano necrótico", "veneno", "dano psíquico", "dano radiante", "dano trovejante"];
/** Versões de um mesmo item: [nome inteiro, raridade]. */
function versoes(id, nome, raridade, pt) {
  if (["ring-of-resistance", "potion-of-resistance", "armor-of-resistance"].includes(id)) return TIPOS.map((t) => [`${nome} a ${t}`, raridade]);
  if (id === "dragon-scale-mail") return ["negro", "azul", "latão", "bronze", "cobre", "ouro", "verde", "vermelho", "prata", "branco"].map((t) => [`${nome} ${/^(latão|bronze|cobre|ouro|prata)$/.test(t) ? "de " : ""}${t}`, raridade]);
  if (id === "elemental-gem") return [["safira azul", "do ar"], ["esmeralda", "da água"], ["coríndon vermelho", "do fogo"], ["diamante amarelo", "da terra"]].map(([g, e]) => [`${nome} ${e} (${g})`, raridade]);
  if (/giant-strength/.test(id)) return pt.desc.flatMap((t) => { const c = t.split("|").map((y) => y.trim()); const m = c[1]?.match(/\((.+)\)/); return m ? [[`${nome} (${m[1].replace("tempestades", "tempestade")}, Força ${c[2]})`, raridadeDe(c[3])]] : []; });
  if (["ioun-stone", "feather-token", "figurine-of-wondrous-power"].includes(id)) return pt.desc.flatMap((t) => { const m = t.match(/^[*_\s]*([^.(]+) \((Comum|Incomum|Raro|Muito Raro|Lendário)\)\./); return m ? [[`${nome}: ${m[1].toLowerCase()}`, raridadeDe(m[2])]] : []; });
  return null;
}
function magico(x) {
  const pt = MPT.get(x.index), nome = nomear(x.index, pt.name), raridade = RARIDADE[x.rarity.name.replace(/ \(\+\d\)/, "")] || null;
  const linha = x.desc[0], corpo = x.desc.slice(1), v = versoes(x.index, nome, raridade, pt), base = baseDe(linha), classes = quemUsa(x["limited-to"]);
  exigir(raridade || v?.every(([, r]) => r) && v.length > 1 || x.index === "spell-scroll", `sem raridade: ${x.index}`);
  const bonus = +(corpo.join(" ").match(x.equipment_category.index === "armor" ? /\+(\d) bonus to (?:Armor Class|AC)/ : /\+(\d) bonus to (?:the )?attack (?:rolls )?and damage rolls/)?.[1] || x.index.match(/^(?:weapon|armor|shield|ammunition)-(\d)$/)?.[1] || 0);
  const doOriginal = porId(magicos).get(x.index).desc.slice(1), texto = paragrafos(doOriginal, pt.desc.slice(1)).filter((t) => !/^(Raro|Muito Raro|Lendário) \(/.test(t));
  return { id: x.index, nome, en: x.name, grupo: linha === "Scroll" ? "Pergaminhos" : GRUPO_MAGICO[x.equipment_category.index], raridade: raridade || "varia", ...(x.attunement && { sintonia: true }), ...(classes?.length && { classes }),
    ...(base && { base }), ...(linha === "Armor (Shield)" && { base: ["shield"] }), ...(linha === "Staff" && /as a magic Quarterstaff/.test(corpo.join(" ")) && { base: ["quarterstaff"] }), ...(bonus && { bonus }), ...(v && { versoes: v }), texto };
}
/** As poções de cura mais fortes vêm numa tabela; aqui cada uma é um item. */
const curas = [["maior", "4d4 + 4", "incomum"], ["superior", "8d4 + 8", "raro"], ["suprema", "10d4 + 20", "muito raro"]].map(([nome, dados, raridade], i) => {
  exigir(MPT.get("potions-of-healing").desc.some((t) => t.includes(dados)), `poção de cura: ${dados}`);
  return { id: `potion-of-healing-${i + 2}`, nome: `Poção de cura ${nome}`, en: `Potion of Healing (${["greater", "superior", "supreme"][i]})`, grupo: "Poções", raridade, texto: [`Com uma Ação Bônus, você pode bebê-la ou administrá-la a outra criatura a até 1,5 m. Quem beber recupera ${dados} PV.`] };
});

/* ---------- O arquivo ---------- */

const ORDEM = ["Armas", "Armaduras", "Aventura", "Ferramentas", "Montarias e veículos", "Venenos", "Poções", "Pergaminhos", "Anéis", "Varinhas e cajados", "Itens maravilhosos"], NIVEIS = [undefined, "comum", "incomum", "raro", "muito raro", "lendário", "varia", "artefato"];
const itens = [...comuns.filter((x) => !FORA_COMUNS.has(x.index)).map(comum), ...curas, ...magicos.filter((x) => !FORA.has(x.index)).map(magico), ...MAIS]
  .sort((a, b) => ORDEM.indexOf(a.grupo) - ORDEM.indexOf(b.grupo) || NIVEIS.indexOf(a.raridade) - NIVEIS.indexOf(b.raridade) || a.nome.localeCompare(b.nome, "pt"));
const repetidos = itens.filter((x, i) => itens.findIndex((y) => y.nome === x.nome || y.id === x.id) !== i);
exigir(!repetidos.length, "nome repetido: " + repetidos.map((x) => x.nome));
exigir(itens.every((x) => x.grupo && NIVEIS.includes(x.raridade)), "item sem grupo");
const listaMagias = magias.map((m) => [frase(limpar(SPT.get(m.index).name)), m.level]).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0], "pt"));
const textoMaestria = Object.fromEntries(maestrias.map((m) => [m.name, limpar(m.description)]));
const linhas = (l) => `[\n${l.map((x) => JSON.stringify(x)).join(",\n")}\n]`;
writeFileSync(new URL("../web/mesa/itens.json", import.meta.url), `{"maestrias":${JSON.stringify(textoMaestria)},\n"magias":${JSON.stringify(listaMagias)},\n"itens":${linhas(itens)}}\n`);
console.log(`${itens.length} itens e ${listaMagias.length} magias para pergaminhos`);
