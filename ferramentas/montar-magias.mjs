/* Monta web/mesa/magias.json a partir da base aberta do SRD 5.2.1 (regras de 2024): as 339 magias, com as classes
   que usam cada uma. Números do original em inglês, textos da tradução em português.

     node ferramentas/montar-magias.mjs            baixa as fontes e escreve o arquivo
     node ferramentas/montar-magias.mjs <pasta>    usa en-Spells.json e pt-Spells.json já baixados */

import { readFileSync, writeFileSync } from "node:fs";
import { limpar, maiuscula } from "./termos.mjs";

const BASE = "https://raw.githubusercontent.com/5e-bits/5e-srd-api/main/packages/5e-database/src/2024", pasta = process.argv[2];
const ler = async (l) => (pasta ? JSON.parse(readFileSync(`${pasta}/${l}-Spells.json`, "utf8")) : (await fetch(`${BASE}/${l === "pt" ? "pt-BR" : l}/5e-SRD-Spells.json`)).json());
const [en, pt] = await Promise.all(["en", "pt"].map(ler)), PT = new Map(pt.map((x) => [x.index, x]));
const exigir = (certo, texto) => { if (!certo) throw new Error(texto); };

const CLASSES = { Bard: "Bardo", Cleric: "Clérigo", Druid: "Druida", Paladin: "Paladino", Ranger: "Patrulheiro", Sorcerer: "Feiticeiro", Warlock: "Bruxo", Wizard: "Mago" };
const SALVA = { str: "Força", dex: "Destreza", con: "Constituição", int: "Inteligência", wis: "Sabedoria", cha: "Carisma" };
const DANO = { acid: "ácido", cold: "de frio", fire: "de fogo", force: "de energia", lightning: "elétrico", necrotic: "necrótico", poison: "de veneno", psychic: "psíquico", radiant: "radiante", thunder: "trovejante", bludgeoning: "contundente", slashing: "cortante", piercing: "perfurante" };
const AREA = { sphere: "esfera de {} de raio", cylinder: "cilindro de {} de raio", cone: "cone de {}", cube: "cubo de {}", line: "linha de {}" };
const metros = (pes) => `${String(Math.round(pes * 3) / 10).replace(".", ",")} m`;
/** Aqui o dano não é o que a magia lança em alguém: é um bônus, um acidente ou vem bem depois. */
const INDIRETO = new Set(["dimension-door", "teleport", "wish", "contact-other-plane", "divine-favor", "hex", "hunters-mark", "meld-into-stone", "power-word-kill", "geas", "bestow-curse", "dream", "symbol", "fire-shield", "control-water", "earthquake", "web", "conjure-celestial", "faithful-hound", "prismatic-spray", "prismatic-wall", "contagion"]);

/** A base deixou o dano destas só no texto. */
const DO_TEXTO = { "chromatic-orb": ["3d8", ""], "spiritual-weapon": ["1d8", "de energia"], "flame-blade": ["3d6", "de fogo"], "sorcerous-burst": ["1d8", ""], disintegrate: ["10d6+40", "de energia"], "finger-of-death": ["7d8+30", "necrótico"], "magic-missile": ["3d4+3", "de energia"], "dragons-breath": ["3d6", ""] };
/** As listas de classe do livro valem mais do que a base: Estaca Mental não é de feiticeiro. */
const NAO_E_DE = { "mind-spike": "Feiticeiro" };
/** O que a magia ganha num espaço maior vai à parte, esteja no fim ou no meio do texto. */
const MAIOR = /\s*(?:\*\*)?Usando um Espaço de Magia de Nível Superior\.(?:\*\*)?\s*/;
/** Em Reencarnar, a tabela veio como texto corrido. */
const reencarnar = (t) => t.replace(/\s1d10 Espécie 1d10 Espécie[\s\S]*?10 +Tiefling/, ["", "1d10 | Espécie", "1 | Role de novo", "2 | Draconato", "3 | Anão", "4 | Elfo", "5 | Gnomo", "6 | Golias", "7 | Halfling", "8 | Humano", "9 | Orc", "10 | Tiefling"].join("\n"));
const NEGRITO = /^(Aprimoramento de Truque|(?!Você|Uma?\b|O\b|A\b|Se\b|Quando|Enquanto)[A-ZÀ-Ú][\p{L}/'-]*(?: (?:[a-zà-ú]{1,3}|[A-ZÀ-Ú][\p{L}/'-]*)){0,5})\. (?=\S)/u;
function paragrafos(t) {
  const saida = [];
  for (const l of t.split("\n").map((x) => limpar(x)).filter(Boolean)) {
    if (/ \| /.test(l)) {
      const linha = `| ${l.replace(/^\||\|$/g, "").trim()} |`, antes = saida.at(-1);
      if (antes && !/^\||[.:!?*]$/.test(antes) && antes.length < 60) saida[saida.length - 1] = `**${antes}**`;
      if (antes?.startsWith("| ")) saida[saida.length - 1] += `\n${linha}`; else saida.push(`${linha}\n|${" --- |".repeat(linha.split("|").length - 2)}`);
    } else {
      const [frase, ...itens] = l.split(/\s*•\s*/).map((x) => x.trim());
      if (frase) saida.push(frase.replace(NEGRITO, "**$1.** "));
      for (const i of itens) if (saida.at(-1)?.startsWith("- ")) saida[saida.length - 1] += `\n- ${i}`; else saida.push(`- ${i}`);
    }
  }
  return saida;
}
/** As primeiras frases, para a linha da ficha. */
function resumo(texto) {
  const t = texto.find((x) => !/^(\||\*\*|- )/.test(x)) || texto[0].replaceAll("**", "");
  let s = "";
  for (const f of t.split(/(?<=[.!?]) (?=[A-ZÀ-Ú])/)) { if (s && s.length + f.length > 210) break; s += (s ? " " : "") + f; }
  return s;
}

const magias = en.map((x) => {
  const p = PT.get(x.index), [descricao, maior] = reencarnar(p.description).split(MAIOR), texto = paragrafos(descricao), d = !INDIRETO.has(x.index) && (x.damage?.damage_at_slot_level || x.damage?.damage_at_character_level), classes = x.classes.map((k) => CLASSES[k.name]).filter((c) => c !== NAO_E_DE[x.index]);
  const aMao = DO_TEXTO[x.index], cresce = x.index === "sorcerous-burst" ? { 1: "1d8", 5: "2d8", 11: "3d8", 17: "4d8" } : d;
  exigir(!aMao || aMao[0].split("+").every((n) => p.description.includes(n)) || x.index === "magic-missile", `dano mudou: ${x.index}`);
  exigir(p && classes.length && classes.every(Boolean) && texto.length, `incompleta: ${x.index}`);
  const area = x.area_of_effect && AREA[x.area_of_effect.type]?.replace("{}", metros(x.area_of_effect.size)), cura = x.index !== "conjure-celestial" && Object.values(x.heal_at_slot_level || {})[0];
  const mais = limpar(maior || p.higher_level?.replace(MAIOR, "") || "");
  return { id: x.index, nome: p.name, en: x.name, circulo: x.level, escola: p.school.name, classes: classes.sort((a, b) => a.localeCompare(b, "pt")), tempo: limpar(p.casting_time), alcance: limpar(p.range), duracao: maiuscula(limpar(p.duration)),
    partes: x.components.join(", ") + (p.material ? ` (${limpar(p.material)})` : ""), ...(x.concentration && { conc: true }), ...(x.ritual && { ritual: true }), ...(area && { area }), ...(x.attack_type && { ataque: true }),
    ...(x.dc && { salva: SALVA[x.dc.dc_type.index], ...(x.dc.dc_success === "half" && { metade: true }) }), ...((aMao || d) && { dano: aMao || [Object.values(d)[0].replaceAll(" ", ""), DANO[x.damage.damage_type.index]], ...(x.level === 0 && cresce[5] && { escala: [cresce[1], cresce[5], cresce[11], cresce[17]] }) }),
    ...(cura && { cura: cura.replace(" + MOD", "") }), resumo: resumo(texto), texto, ...(mais && { mais }) };
}).sort((a, b) => a.circulo - b.circulo || a.nome.localeCompare(b.nome, "pt"));

exigir(new Set(magias.map((x) => x.nome)).size === magias.length, "nome repetido");
writeFileSync(new URL("../web/mesa/magias.json", import.meta.url), `[\n${magias.map((x) => JSON.stringify(x)).join(",\n")}\n]\n`);
console.log(`${magias.length} magias. ${Object.values(CLASSES).map((c) => `${c} ${magias.filter((x) => x.classes.includes(c)).length}`).join(", ")}`);
