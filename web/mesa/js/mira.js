/* Em quem cada magia cai, quantos alvos cabem e o que ela deixa neles. Tudo sai do texto do livro aberto;
   aqui embaixo estão só as exceções. Quem aplica e confere é o servidor (src/mesa/encanto.rs). */

import { CONDICOES } from "./base.js";

const SIGLA = { Força: "FOR", Destreza: "DES", Constituição: "CON", Inteligência: "INT", Sabedoria: "SAB", Carisma: "CAR" };
const NUMERO = { uma: 1, um: 1, duas: 2, dois: 2, três: 3, quatro: 4, cinco: 5, seis: 6, oito: 8, nove: 9, dez: 10, doze: 12 };

/* Objetos, lugares e coisas que aparecem: não há alguém para escolher, no máximo um lugar para dizer. */
const NADA = new Set(("mending druidcraft elementalism minor-illusion mage-hand dancing-lights prestidigitation thaumaturgy produce-flame message alarm find-familiar create-or-destroy-water floating-disk illusory-script identify silent-image fog-cloud purify-food-and-drink unseen-servant goodberry " +
  "arcanists-magic-aura arcane-lock continual-flame darkness find-steed find-traps knock magic-mouth rope-trick silence spiritual-weapon gust-of-wind gentle-repose flaming-sphere animal-messenger augury animate-dead create-food-and-water daylight glyph-of-warding magic-circle major-image phantom-steed plant-growth speak-with-dead clairvoyance meld-into-stone sending tiny-hut " +
  "arcane-eye control-water dimension-door divination fabricate giant-insect hallucinatory-terrain faithful-hound private-sanctum secret-chest stone-shape guardian-of-faith animate-objects arcane-hand awaken commune creation dream hallow passwall reincarnate teleportation-circle wall-of-force wall-of-stone conjure-elemental summon-dragon raise-dead legend-lore " +
  "create-undead forbiddance guards-and-wards instant-summons move-earth planar-ally programmed-illusion transport-via-plants word-of-recall contingency find-the-path magnificent-mansion mirage-arcane plane-shift project-image resurrection simulacrum symbol teleport antipathy-sympathy clone control-weather demiplane astral-projection gate prismatic-wall true-resurrection wish time-stop").split(" "));
/* As que o texto não deixa claras. */
const ALIADO = new Set("light spare-the-dying guidance resistance sanctuary feather-fall magic-weapon enhance-ability invisibility longstrider jump protection-from-evil-and-good protection-from-poison lesser-restoration greater-restoration darkvision greater-invisibility haste fly water-walk water-breathing tongues nondetection dispel-magic remove-curse revivify death-ward telepathic-bond true-seeing warding-bond enlarge-reduce levitate seeming pass-without-trace heroes-feast holy-aura".split(" "));
const INIMIGO = new Set("hex hunters-mark counterspell maze power-word-kill power-word-stun divine-word".split(" "));
const EU = new Set("detect-thoughts contact-other-plane scrying dispel-evil-and-good shapechange mislead".split(" "));
const QUANTOS = { "holy-aura": 30, "pass-without-trace": 30, "heroes-feast": 12, "mass-suggestion": 12, disintegrate: 1, "conjure-animals": 30, "spirit-guardians": 30, "conjure-woodland-beings": 30, "wall-of-ice": 30, telekinesis: 1 };
/* Ferem ou chamam algo, mas não deixam nada marcado em ninguém. */
const SEM_MARCA = new Set("delayed-blast-fireball conjure-celestial conjure-fey arcane-sword reverse-gravity divine-word wind-walk".split(" "));
/* Não há salvaguarda ao lançar; ela vem depois, no turno do alvo. */
const SEM_SALVA = new Set("power-word-stun holy-aura".split(" "));

/** A condição que fica em quem não resiste. `null`: o texto cita uma, mas não é disso que se trata. */
const CONDICAO = { "faerie-fire": null, command: null, "calm-emotions": null, "hideous-laughter": "Incapacitado", sleep: "Incapacitado", heroism: null, "blindness-deafness": "Cego", silence: null, "see-invisibility": null, "mirror-image": null, "protection-from-evil-and-good": null, "protection-from-poison": null, "lesser-restoration": null, "greater-restoration": null, "freedom-of-movement": null, haste: null, "gaseous-form": null, "holy-aura": null, "heroes-feast": null, "mind-blank": null, "starry-wisp": null, "prismatic-spray": null, "contact-other-plane": null, "power-word-stun": "Atordoado", mislead: "Invisível" };
/** O que muda nos números. `acima`: quantos círculos o espaço está acima do da magia. */
const NUMEROS = {
  "mage-armor": () => ({ encanto: { ca_base: 13 } }), shield: () => ({ encanto: { ca_mais: 5 } }), "shield-of-faith": () => ({ encanto: { ca_mais: 2 } }), haste: () => ({ encanto: { ca_mais: 2 } }), "warding-bond": () => ({ encanto: { ca_mais: 1 } }), slow: () => ({ encanto: { ca_mais: -2 } }),
  barkskin: () => ({ encanto: { ca_minima: 17 } }), aid: (acima) => ({ encanto: { pv: 5 * (1 + acima) } }), "false-life": (acima) => ({ temporarios: `2d4+${4 + 5 * acima}` }),
  light: () => ({ encanto: { luz: 8 } }), darkvision: () => ({ encanto: { visao: 24 } }),
  "lesser-restoration": () => ({ tira: ["Cego", "Envenenado", "Paralisado", "Surdo"] }), "greater-restoration": () => ({ tira: ["Enfeitiçado", "Petrificado"] }), "protection-from-poison": () => ({ tira: ["Envenenado"] }),
};

/** "8 horas" em minutos. Sem fim marcado, vale até alguém tirar. */
function minutos(duracao = "") {
  const [, n, u] = duracao.match(/(\d+) (rodada|minuto|hora|dia)/) || [];
  return !n ? (/dissipada/.test(duracao) ? 1e6 : 0) : u === "rodada" ? 0 : +n * { minuto: 1, hora: 60, dia: 1440 }[u];
}
function rodadas(duracao = "") {
  const [, n, u] = duracao.match(/(\d+) (rodada|minuto)/) || [];
  return !n ? 0 : u === "rodada" ? +n : n === "1" ? 10 : 0;
}
function condicaoDe(m, texto) {
  if (m.id in CONDICAO) return CONDICAO[m.id];
  const serve = (c) => (CONDICOES.includes(c) && c !== "Exausto" ? c : null);
  // Com salvaguarda ou ataque, vale a condição de quem falha; sem isso, a que a magia dá a quem recebe.
  const onde = m.salva || m.ataque ? texto.match(/(?:\bou (?:ficará|fica|terá|tem|sofrerá|sofre|adquire|receberá|recebe)|[Ss]e falhar|[Ee]m caso de (?:falha|fracasso)|[Ss]e acertar|[Ff]alhando|falha)[^.]{0,160}?condiç(?:ão|ões) ([A-ZÀ-Ú][a-zà-ú]+)/) : texto.match(/(?:fica|tem|ganha|recebe|adquire)[^.]{0,30}condição ([A-ZÀ-Ú][a-zà-ú]+)/);
  return serve(onde?.[1]);
}
/** Quantos cabem. Com área, quantos estiverem nela. */
function quantos(m, texto, acima, nivel) {
  if (m.id === "magic-missile" || m.id === "scorching-ray") return 3 + acima;
  if (m.id === "chain-lightning") return 4 + acima;
  if (m.id === "eldritch-blast") return 1 + (nivel >= 5) + (nivel >= 11) + (nivel >= 17);
  if (QUANTOS[m.id]) return QUANTOS[m.id];
  const [, n] = texto.slice(0, 320).match(/\baté (duas|dois|três|quatro|cinco|seis|oito|nove|dez|doze)(?: outras)? (?:criaturas|alvos|humanoides)/i) || [];
  if (!n && (m.area || /[Cc]ada (?:criatura|humanoide)|qualquer número/i.test(texto.slice(0, 260)))) return 30;
  return (NUMERO[n?.toLowerCase()] || 1) + (/(?:criatura|humanoide|alvo|besta)s? adiciona(?:l|is)/i.test(m.mais || "") ? acima : 0);
}

/** { quem, max, salva, marca } de uma magia do livro. `quem`: "eu", "aliado", "inimigo", "qualquer" ou "nada". */
export function miraDe(m, linha = [], { cd = 0, acima = 0, nivel = 1 } = {}) {
  if (!m) {
    // Escrita à mão na ficha: o resumo diz o que dá, e quem joga escolhe.
    const t = linha[2] || "", fere = /causa|dano|salvaguarda|ataque mágico/i.test(t);
    return { quem: /\b(cura|recupera)/i.test(t) && !/dano/i.test(t) ? "aliado" : fere ? "inimigo" : "qualquer", max: 30, salva: null, marca: null };
  }
  const texto = [].concat(m.texto).join(" "), pessoal = m.alcance === "Pessoal", dura = minutos(m.duracao), nRodadas = rodadas(m.duracao);
  const voluntaria = /voluntári/i.test(texto.slice(0, 400)), ofensiva = !!(m.dano || m.ataque || (m.salva && !voluntaria));
  const quem = EU.has(m.id) ? "eu" : NADA.has(m.id) ? "nada" : m.cura || ALIADO.has(m.id) ? "aliado" : INIMIGO.has(m.id) || ofensiva ? "inimigo" : pessoal ? "eu"
    : m.id === "command" ? "inimigo" : voluntaria || (/\b(criaturas?|alvos?)\b/i.test(texto.slice(0, 260)) && !m.area) ? "aliado" : "nada";
  const salva = m.salva && !SEM_SALVA.has(m.id) && quem === "inimigo" && !m.ataque && SIGLA[m.salva] && cd > 0 ? { atributo: SIGLA[m.salva], cd, metade: !!m.metade } : null;
  const extra = NUMEROS[m.id]?.(acima) || {}, regra = quem === "nada" ? null : condicaoDe(m, texto), passa = !dura && !nRodadas;
  // Sem duração, só fica uma condição da regra. A concentração de quem conjura em si já aparece na ficha.
  const nome = m.nome.slice(0, 40), condicao = regra || (passa || (quem === "eu" && m.conc && !extra.encanto) || (m.dano && quem === "inimigo") ? "" : nome);
  const marca = quem !== "nada" && (condicao || extra.temporarios || extra.tira) ? { condicao, rodadas: nRodadas || (regra && passa && m.id !== "power-word-stun" ? 1 : 0), temporarios: extra.temporarios || "", tira: extra.tira || [], encanto: { ...extra.encanto, dura: dura || 0 } } : null;
  return { quem, max: quantos(m, texto, acima, nivel), salva, marca: SEM_MARCA.has(m.id) ? null : marca };
}

/* ---------- O que as magias mudam na ficha ---------- */

const ativas = (p) => Object.values(p?.magias || {});
export const pvMax = (p) => Math.max(1, (p.ficha?.pv || 1) + ativas(p).reduce((s, e) => s + (e.pv || 0), 0));
export const pvDe = (p) => Math.max(0, pvMax(p) - (p.ferimento || 0));
/** A CA com as magias que estão valendo. A mesma conta de `ca_com`, no servidor. */
export function caDe(p, ca = p.ficha?.ca || 0, des = Math.floor(((p.ficha?.atributos?.DES ?? 10) - 10) / 2)) {
  let base = ca, mais = 0, minima = 0;
  for (const e of ativas(p)) { if (e.ca_base > 0) base = Math.max(base, e.ca_base + des); mais += e.ca_mais || 0; minima = Math.max(minima, e.ca_minima || 0); }
  return ca <= 0 && base <= 0 ? ca : Math.max(base + mais, minima);
}
