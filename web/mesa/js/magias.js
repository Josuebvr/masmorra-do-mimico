/* As magias do livro aberto: quem usa cada uma, a partir de que nível, e a lista de escolher.
   Os dados vêm de magias.json (ferramentas/montar-magias.mjs); as tabelas de quantas cada classe sabe, do SRD 5.2.1. */

import { avisar, botao, dialogo, escolha, h, markdown, normal, temTudo, pintar } from "./base.js";
import { CREDITO, grimorio } from "./prontos.js";
import { CLASSES, MAGIAS_PRONTAS } from "./classes.js";

/* ---------- Quem usa e quando ---------- */

const CHEIAS = [4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22], MEIAS = [2, 3, 4, 5, 6, 6, 7, 7, 9, 9, 10, 10, 11, 11, 12, 12, 14, 14, 15, 15];
const DESCANSO = "Depois de um descanso longo, dá para trocar todas.", UMA = "Depois de um descanso longo, dá para trocar uma.", NIVEL = "A cada nível novo, dá para trocar uma.";
/** `truques`: quantos nos níveis 1, 4 e 10. `sabe`: quantas magias preparadas em cada nível. */
export const CONJURA = {
  Bardo: { truques: [2, 3, 4], sabe: CHEIAS, troca: NIVEL }, Clérigo: { truques: [3, 4, 5], sabe: CHEIAS, troca: DESCANSO }, Druida: { truques: [2, 3, 4], sabe: CHEIAS, troca: DESCANSO },
  Feiticeiro: { truques: [4, 5, 6], sabe: [2, 4, ...CHEIAS.slice(2)], troca: NIVEL }, Bruxo: { truques: [2, 3, 4], sabe: [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15], troca: NIVEL },
  Mago: { truques: [3, 4, 5], sabe: [...CHEIAS.slice(0, 13), 18, 19, 21, 22, 23, 24, 25], troca: "Depois de um descanso longo, dá para trocar todas pelas do grimório." },
  Paladino: { truques: [0, 0, 0], sabe: MEIAS, troca: UMA }, Patrulheiro: { truques: [0, 0, 0], sabe: MEIAS, troca: UMA },
};
const MEIO = ["Paladino", "Patrulheiro"];
/** O nível em que a classe chega a este círculo. Nada se ela nunca chega. */
export const nivelDoCirculo = (classe, circulo) => (!CONJURA[classe] ? null : circulo === 0 ? (CONJURA[classe].truques[0] ? 1 : null) : MEIO.includes(classe) ? (circulo > 5 ? null : Math.max(1, circulo * 4 - 3)) : circulo * 2 - 1);
export const maiorCirculo = (classe, nivel) => [9, 8, 7, 6, 5, 4, 3, 2, 1].find((c) => { const n = nivelDoCirculo(classe, c); return n != null && n <= nivel; }) || 0;
export const quantasMagias = (classe, nivel) => { const c = CONJURA[classe]; return c ? { truques: c.truques[nivel < 4 ? 0 : nivel < 10 ? 1 : 2], magias: c.sabe[Math.min(20, Math.max(1, nivel)) - 1] } : null; };
const rotulo = (c) => (c ? `${c}º` : "Truque"), nomeDoCirculo = (c) => (c ? `${c}º círculo` : "Truques");

/* ---------- O que vai para a ficha ---------- */

const degrau = (nivel) => (nivel < 5 ? 0 : nivel < 11 ? 1 : nivel < 17 ? 2 : 3);
/** Uma ou duas frases com o que se rola. A tela de atacar lê os dados daqui. */
export function emPoucas(m, nivel = 1, mod = 0) {
  const tempo = /^Ação Bônus/.test(m.tempo) ? "Ação bônus" : /^Reação/.test(m.tempo) ? "Reação" : /^Ação/.test(m.tempo) ? "" : `Leva ${m.tempo} para conjurar`;
  const onde = m.alcance === "Pessoal" ? "" : m.alcance === "Toque" ? "de toque" : /\d/.test(m.alcance) ? `a até ${m.alcance}` : "";
  const dano = m.dano && [m.escala?.[degrau(nivel)] || m.dano[0], m.dano[1]].filter(Boolean).join(" "), junto = (...l) => l.filter(Boolean).join(" ");
  const maiuscula = (t) => t && t[0].toUpperCase() + t.slice(1);
  const como = m.ataque ? junto("Ataque mágico", onde) : m.dano && m.salva ? junto(`Salvaguarda de ${m.salva}`, m.area ? `num${m.area.startsWith("esfera") || m.area.startsWith("linha") ? "a" : ""} ${m.area}` : "", onde) : onde;
  return [tempo, maiuscula(como), dano ? `Causa ${dano}${m.metade ? ", metade se passar" : ""}` : m.cura ? `Recupera ${m.cura}${mod > 0 ? `+${mod}` : ""} PV` : m.resumo.replace(/\.$/, ""), m.conc && `Concentração, ${m.duracao.toLowerCase()}`].filter(Boolean).join(". ") + ".";
}
/** As mais comuns têm um resumo escrito à mão, mais curto. */
let prontas;
function paraFicha(g, m, nivel, mod) {
  prontas ??= new Map(MAGIAS_PRONTAS.map((l) => [g.achar(l[1])?.id, l[2]]));
  const t = prontas.get(m.id), forte = m.escala?.[degrau(nivel)], feixes = m.id === "eldritch-blast" && degrau(nivel) + 1;
  return [rotulo(m.circulo), m.nome, (!t ? emPoucas(m, nivel, mod) : typeof t === "function" ? t(Math.max(0, mod)) : forte ? t.replace(m.dano[0], forte) : t) + (feixes > 1 ? ` São ${feixes} feixes, cada um com seu ataque.` : "")];
}
/** Os truques de dano crescem nos níveis 5, 11 e 17: a lista com os dados de agora, ou nada se já está certa. */
function emDia(g, lista, nivel) {
  let mudou = false;
  const nova = lista.map((l) => {
    const m = eTruque(l) && g.achar(l[1]), certo = m?.escala?.[degrau(nivel)], velho = certo && m.escala.find((d) => d !== certo && new RegExp(`(?<!\\d)${d}`).test(l[2] || ""));
    if (!velho) return l;
    mudou = true;
    return [l[0], l[1], l[2].replace(velho, certo), ...l.slice(3)];
  });
  return mudou ? nova : null;
}
/** As que vieram da espécie, de um talento ou que a classe deixa sempre prontas não contam no limite. */
const deFora = (l) => l[3] === "extra" || /[Nn]ão gasta espaço|Sem gastar espaço/.test(l[2] || "");
const eTruque = (l) => /^truque/i.test(l[0] || "");
export const contar = (lista) => { const minhas = (lista || []).filter((l) => !deFora(l)); return { truques: minhas.filter(eTruque).length, magias: minhas.filter((l) => !eTruque(l)).length }; };
const poeEmOrdem = (lista) => lista.sort((a, b) => (parseInt(a[0], 10) || 0) - (parseInt(b[0], 10) || 0));

const BOAS = "fire-bolt sacred-flame eldritch-blast vicious-mockery produce-flame ray-of-frost guidance minor-illusion mage-hand light shocking-grasp prestidigitation thaumaturgy starry-wisp spare-the-dying mending cure-wounds healing-word magic-missile bless shield thunderwave hellish-rebuke entangle faerie-fire guiding-bolt burning-hands dissonant-whispers hunters-mark charm-person sleep detect-magic mage-armor heroism shield-of-faith misty-step scorching-ray spiritual-weapon hold-person moonbeam invisibility aid lesser-restoration shatter suggestion web pass-without-trace mirror-image fireball spirit-guardians call-lightning revivify lightning-bolt counterspell fly hypnotic-pattern dispel-magic haste mass-healing-word conjure-animals fear polymorph banishment dimension-door ice-storm wall-of-fire greater-invisibility death-ward freedom-of-movement stoneskin cone-of-cold flame-strike hold-monster mass-cure-wounds greater-restoration wall-of-force telekinesis insect-plague raise-dead chain-lightning heal disintegrate sunbeam mass-suggestion heroes-feast finger-of-death fire-storm teleport plane-shift resurrection regenerate sunburst dominate-monster earthquake holy-aura maze power-word-stun meteor-swarm mass-heal wish foresight shapechange power-word-kill time-stop".split(" ");
/** Completa o que falta com as mais úteis, espalhando pelos círculos que a classe já alcança. As de fora da conta ficam. */
export function completar(g, lista, classe, nivel, mod) {
  const q = quantasMagias(classe, nivel), saida = [];
  if (!q) return [...lista];
  // A sugestão da classe pode ter mais do que cabe no nível: ficam as primeiras.
  for (const l of lista) if (contar([...saida, l])[eTruque(l) ? "truques" : "magias"] <= q[eTruque(l) ? "truques" : "magias"]) saida.push(l);
  const ordem = (m) => { const i = BOAS.indexOf(m.id); return i < 0 ? 999 : i; };
  const livres = (c) => g.lista.filter((m) => m.circulo === c && m.classes.includes(classe) && !saida.some((l) => g.achar(l[1]) === m)).sort((a, b) => ordem(a) - ordem(b))[0];
  for (let m; contar(saida).truques < q.truques && (m = livres(0)); ) saida.push(paraFicha(g, m, nivel, mod));
  for (let c = maiorCirculo(classe, nivel), topo = c, vazios = 0; contar(saida).magias < q.magias && vazios < topo; c = c > 1 ? c - 1 : topo) { const m = livres(c); if (m) { saida.push(paraFicha(g, m, nivel, mod)); vazios = 0; } else vazios++; }
  return poeEmOrdem(saida);
}
/** Reescreve os resumos com os números de agora, quando muda o atributo ou o nível. */
export const refazer = (g, lista, nivel, mod) => lista.map((l) => { const m = g.achar(l[1]); return m && l[3] !== "extra" ? paraFicha(g, m, nivel, mod) : l; });

/* ---------- Ler ---------- */

export const mostrarMagia = (m, acoes) => dialogo(m.nome, (fechar) => h("div", { classe: "secoes ficha-item" },
  h("p", { classe: "dica" }, [m.circulo ? nomeDoCirculo(m.circulo) : "Truque", m.escola, m.ritual && "dá para fazer como ritual", m.conc && "pede concentração"].filter(Boolean).join(" · ")),
  h("dl", { classe: "da" }, [["Tempo", m.tempo], ["Alcance", [m.alcance, m.area].filter(Boolean).join(", ")], ["Duração", m.duracao], ["Pede", m.partes.replace(/\bV\b/, "voz").replace(/\bS\b/, "gesto").replace(/\bM \(/, "material (")]].map(([k, v]) => [h("dt", null, k), h("dd", null, v)])),
  h("div", { classe: "texto-item" }, markdown(m.texto.join("\n\n"))), m.mais && h("p", null, h("b", null, "Num espaço maior: "), m.mais),
  acoes?.(fechar), h("small", { classe: "credito" }, "SRD 5.2.1, Wizards of the Coast LLC, CC BY 4.0.")), { classe: "medio" });
/** Pelo nome escrito na ficha. */
export async function verMagia(nome, escrito) {
  const g = await grimorio();
  if (!g) return;
  const m = g.achar(nome);
  if (m) mostrarMagia(m); else if (escrito) dialogo(nome, () => h("p", { classe: "dialogo-texto" }, escrito)); else avisar(`${nome} não está no livro aberto. Vale o que está escrito na ficha.`);
}

/* ---------- A lista ---------- */

/** `st` guarda a busca. `escolher`: { tem(m), por(m), tirar(m), livre }, para pôr na ficha; sem ele, é só leitura. */
export function listaDeMagias(g, st, repintar, { nivel = 0, escolher } = {}) {
  const q = normal(st.busca || ""), mudar = (campos) => { Object.assign(st, campos); repintar(); }, ate = st.classe && nivel && st.so ? maiorCirculo(st.classe, nivel) : 9;
  const acham = g.lista.filter((m) => (!q || temTudo(m.busca, q)) && (!st.classe || m.classes.includes(st.classe)) && (st.circulo === "" || m.circulo === +st.circulo) && m.circulo <= ate && (!st.fixo || (st.fixo === "truques") === !m.circulo));
  const depois = q && !acham.length && st.classe && g.lista.find((m) => m.circulo > ate && m.classes.includes(st.classe) && temTudo(m.busca, q));
  const alcanca = (m) => escolher?.livre || !st.classe || nivelDoCirculo(st.classe, m.circulo) <= nivel;
  return [
    h("div", { classe: "linha busca-bestiario", chave: "busca" }, h("input", { type: "search", classe: "cresce", placeholder: "Procurar: fogo, cura, fireball…", "aria-label": "Procurar magia", valor: st.busca || "", oninput: (e) => mudar({ busca: e.target.value }) }),
      !st.presa && escolha(st.classe, [["", "Todas as classes"], ...Object.keys(CONJURA)], (v) => mudar({ classe: v }), { "aria-label": "Classe" }),
      !st.fixo && escolha(st.circulo, [["", "Todos os círculos"], ...Array.from({ length: 10 }, (_, c) => [c, nomeDoCirculo(c)])], (v) => mudar({ circulo: v }), { "aria-label": "Círculo" })),
    h("div", { classe: "bestiario itens", chave: "lista" },
      [...Map.groupBy(acham, (m) => m.circulo)].map(([c, v]) => { const em = st.classe && nivelDoCirculo(st.classe, c); return [h("h3", { chave: "h" + c }, nomeDoCirculo(c), em && !st.fixo && h("small", null, ` ${st.classe}, a partir do nível ${em}`)),
        h("ul", { chave: "u" + c }, v.map((m) => { const tem = escolher?.tem(m); return h("li", { chave: m.id },
          h("button", { type: "button", onclick: () => mostrarMagia(m) }, h("span", null, h("b", null, m.nome), h("small", null, [m.escola, m.conc && "concentração", m.ritual && "ritual"].filter(Boolean).join(" · ")))),
          escolher && (tem || alcanca(m) ? botao(tem ? "Tirar" : "Pôr", () => { (tem ? escolher.tirar : escolher.por)(m); repintar(); }, { classe: tem ? "pequeno" : "pequeno ouro", "aria-label": `${tem ? "Tirar" : "Pôr"} ${m.nome}` }) : h("small", { classe: "preco" }, `nível ${nivelDoCirculo(st.classe, m.circulo)}`))); }))]; }),
      !acham.length && h("p", { classe: "dica" }, depois ? `${depois.nome}: só a partir do nível ${nivelDoCirculo(st.classe, depois.circulo)}.` : "Nenhuma magia assim."),
      h("small", { classe: "credito" }, CREDITO)),
  ];
}
export const buscaNova = (classe = "", presa = false) => ({ busca: "", classe: CONJURA[classe] ? classe : "", circulo: "", so: true, presa: presa && !!CONJURA[classe] });

const falta = (n, q, um, varios) => `${n} de ${q} ${q === 1 ? um : varios}`;
/** Quantas tem e quantas o livro dá neste nível. */
export function contagem(lista, classe, nivel) {
  const q = quantasMagias(classe, nivel), n = contar(lista);
  return q && { texto: ([q.truques > 0 && falta(n.truques, q.truques, "truque", "truques"), falta(n.magias, q.magias, "magia preparada", "magias preparadas")].filter(Boolean)).join(" e "), faltam: Math.max(0, q.truques - n.truques) + Math.max(0, q.magias - n.magias) };
}

export const COMO_LER = "As 339 magias do livro aberto. Escolha uma classe para ver só as dela.";
/** Só para ler e procurar. */
export async function abrirMagias(classe) {
  const g = await grimorio(), st = buscaNova(classe);
  if (!g) return;
  return dialogo("Livro de magias", (fechar) => {
    const caixa = h("div", { classe: "secoes" }), repintar = () => pintar(caixa, h("p", { classe: "dica" }, COMO_LER), listaDeMagias(g, st, repintar), h("div", { classe: "dialogo-botoes" }, botao("Pronto", () => fechar(), { classe: "principal" })));
    repintar();
    return caixa;
  }, { classe: "medio" });
}

/* ---------- Escolher ----------
   Ninguém lê 339 magias para começar. As da ficha já vêm prontas; quem quer mudar toca em Trocar e vê poucas ideias,
   separadas pelo que se quer fazer. A lista inteira fica a um toque dali. */

const ids = (t) => new Set(t.split(" "));
const CURAM = ids("goodberry prayer-of-healing lesser-restoration greater-restoration heal mass-heal power-word-heal revivify raise-dead resurrection true-resurrection regenerate reincarnate spare-the-dying beacon-of-hope remove-curse aura-of-life");
const FEREM = ids("hunters-mark hex divine-favor true-strike shillelagh delayed-blast-fireball prismatic-spray power-word-kill conjure-celestial earthquake divine-word magic-weapon guardian-of-faith");
const AJUDAM = ids("bless heroism barkskin blur mirror-image false-life stoneskin fire-shield invisibility greater-invisibility haste enhance-ability guidance blink foresight wall-of-force heroes-feast expeditious-retreat longstrider fly misty-step time-stop shapechange tiny-hut");
const ATRAPALHAM = ids("banishment darkness fog-cloud silence maze plant-growth planar-binding imprisonment symbol");
const RESOLVEM = ids("detect-thoughts animal-messenger levitate zone-of-truth scrying contact-other-plane dream seeming telekinesis control-water glibness animal-friendship pass-without-trace private-sanctum alarm arcane-lock nondetection hallow forbiddance guards-and-wards contingency");
const PARA_QUE = [["ferir", "Para ferir"], ["curar", "Para curar"], ["ajudar", "Para proteger e ajudar"], ["atrapalhar", "Para atrapalhar o inimigo"], ["resolver", "Para explorar e resolver problemas"]];
/** Para que serve a magia, em uma palavra. */
export const serveParaQue = (m) => (m.cura || CURAM.has(m.id) ? "curar" : FEREM.has(m.id) ? "ferir" : AJUDAM.has(m.id) ? "ajudar" : ATRAPALHAM.has(m.id) ? "atrapalhar" : RESOLVEM.has(m.id) ? "resolver"
  : m.dano || m.ataque ? "ferir" : m.escola === "Abjuração" ? "ajudar" : m.escola === "Encantamento" || m.salva ? "atrapalhar" : "resolver");
const IDEIAS = 3;

/** As da ficha, com Trocar em cada uma, e embaixo as ideias para pôr no lugar. `mudar(lista)` guarda a lista nova. */
function escolhaFacil(g, st, { lista, classe, nivel, mod, livre, mudar, repintar }) {
  const q = quantasMagias(classe, nivel), n = contar(lista), ir = (campos) => { Object.assign(st, campos); repintar(); };
  st.parte ??= q?.truques ? "truques" : "magias";
  const truques = st.parte === "truques", minhas = lista.filter((l) => eTruque(l) === truques), cabem = q ? q[st.parte] - n[st.parte] : 0, um = truques ? "um truque" : "uma magia";
  const tem = (m) => lista.some((l) => g.achar(l[1]) === m), tirar = (nome) => mudar(lista.filter((l) => l[1] !== nome));
  const por = (m) => {
    mudar(poeEmOrdem([...lista.filter((l) => l[1] !== st.sai), paraFicha(g, m, nivel, mod)]));
    // Trocou uma: acabou. Pondo as que faltam, a lista segue aberta até encher.
    ir({ sai: null, todas: st.sai ? false : st.todas, aberta: !st.sai && cabem > 1 });
  };
  const ideias = () => {
    const circulo = parseInt(st.sai && lista.find((l) => l[1] === st.sai)?.[0], 10) || 0, ordem = (m) => { const i = BOAS.indexOf(m.id); return (i < 0 ? 999 : i) + (circulo && m.circulo !== circulo ? 2000 : 0); };
    const cabe = g.lista.filter((m) => !m.circulo === truques && m.circulo <= maiorCirculo(classe, nivel) && m.classes.includes(classe) && !tem(m)).sort((a, b) => ordem(a) - ordem(b)), grupos = Map.groupBy(cabe, serveParaQue);
    return PARA_QUE.filter(([k]) => grupos.has(k)).map(([k, nome]) => {
      const v = grupos.get(k), vista = st.mais === k ? v : v.slice(0, IDEIAS);
      return h("section", { chave: "g" + k }, h("h4", null, nome), h("ul", { classe: "linhas" }, vista.map((m) => { const l = paraFicha(g, m, nivel, mod); return h("li", { classe: "magia", chave: m.id },
        h("button", { type: "button", title: "Ler a magia inteira", onclick: () => mostrarMagia(m, (fechar) => h("div", { classe: "dialogo-botoes" }, botao("Escolher", () => { fechar(); por(m); }, { classe: "principal" }))) }, h("b", null, m.nome, !truques && h("i", null, ` ${m.circulo}º círculo`)), h("small", null, l[2])),
        botao("Escolher", () => por(m), { classe: "ouro", "aria-label": `Escolher ${m.nome}` })); })),
        v.length > vista.length && botao(`Mais ${v.length - vista.length}`, () => ir({ mais: k }), { classe: "pequeno", "aria-label": `${nome}: ver mais ${v.length - vista.length}` }));
    });
  };
  const parte = (k, nome) => h("button", { type: "button", "aria-pressed": String(st.parte === k), onclick: () => ir({ parte: k, sai: null, aberta: false, todas: false, mais: null }) }, nome, q && h("small", null, ` ${n[k]} de ${q[k]}`));
  const aberta = st.aberta || st.sai;
  return [
    q?.truques > 0 && h("div", { classe: "segmentos", chave: "partes", role: "group", "aria-label": "O que escolher" }, parte("truques", "Truques"), parte("magias", "Magias")),
    h("p", { classe: "dica", chave: "oque" }, truques ? "Truques não gastam nada: use quantas vezes quiser." : `Cada magia gasta um espaço ao ser usada.${CONJURA[classe] ? ` ${CONJURA[classe].troca}` : ""}`),
    aberta ? h("section", { classe: "secoes", chave: "ideias" },
      h("div", { classe: "linha" }, h("h3", { classe: "cresce" }, st.sai ? `No lugar de ${st.sai}` : cabem > 0 ? `Falta${cabem > 1 ? "m" : ""} ${cabem}` : `Pôr mais ${um}`), botao(st.sai ? "Deixar como está" : "Voltar", () => ir({ sai: null, aberta: false, todas: false, mais: null }), { classe: "pequeno" })),
      st.todas || !q ? listaDeMagias(g, Object.assign(st, { fixo: st.parte }), repintar, { nivel, escolher: { livre, tem, por, tirar: (m) => tirar(lista.find((l) => g.achar(l[1]) === m)?.[1]) } })
        : [ideias(), h("div", null, botao("Procurar em todas", () => ir({ todas: true })))])
      : h("section", { classe: "secoes", chave: "minhas" },
        h("ul", { classe: "linhas" }, minhas.map((l) => { const m = g.achar(l[1]), fora = deFora(l); return h("li", { classe: "magia", chave: l[1] },
          h("button", { type: "button", title: "Ler a magia inteira", onclick: () => verMagia(l[1], l[2]) }, h("b", null, l[1], !truques && h("i", null, ` ${l[0]} círculo`)), h("small", null, l[2])),
          fora ? h("small", null, "fixa") : m || livre ? [botao("Trocar", () => ir({ sai: l[1], mais: null }), { "aria-label": `Trocar ${l[1]}` }), (livre || cabem < 0) && botao("Tirar", () => { tirar(l[1]); repintar(); }, { "aria-label": `Tirar ${l[1]}` })] : null); })),
        !minhas.length && h("p", { classe: "dica" }, truques ? "Nenhum truque ainda." : "Nenhuma magia ainda."),
        cabem < 0 && h("p", { classe: "dica" }, `Passou ${-cabem} do que o livro dá no nível ${nivel}.`),
        h("div", { classe: "linha" }, cabem > 0 && botao("Completar por mim", () => { mudar(completar(g, lista, classe, nivel, mod)); repintar(); }, { classe: "ouro" }),
          (cabem > 0 || livre || !q) && botao(cabem > 0 ? `Escolher ${cabem > 1 ? `as ${cabem} que faltam` : "a que falta"}`.replace("as", truques ? "os" : "as").replace("a que", truques ? "o que" : "a que") : `Pôr mais ${um}`, () => ir({ aberta: true, sai: null }))))];
}

/** Escolhe as magias de uma ficha. `ler()` devolve a ficha de agora e `gravar(ficha)` guarda. */
export async function escolherMagias({ nome, classe, nivel, livre, ler, gravar }) {
  const g = await grimorio(), st = buscaNova(classe, !livre), [a] = CLASSES[classe]?.magia || ["INT"];
  if (!g) return;
  const lista = () => ler().magia?.lista || [], mod = Math.floor(((ler().atributos?.[a] ?? 10) - 10) / 2);
  const mudar = (nova) => {
    const ficha = structuredClone(ler());
    ficha.magia ??= { atributo: { INT: "Inteligência", SAB: "Sabedoria", CAR: "Carisma" }[a], cd: 8 + (ficha.prof || 2) + mod, ataque: `+${(ficha.prof || 2) + mod}`, lista: [] };
    ficha.magia.lista = nova;
    gravar(ficha);
  };
  return dialogo(`Magias de ${nome}`, (fechar) => {
    const caixa = h("div", { classe: "secoes" });
    const repintar = () => {
      const novos = emDia(g, lista(), nivel);
      pintar(caixa, !CONJURA[classe] && h("p", { chave: "sem" }, "Esta classe não prepara magias pelo livro. O mestre pode dar uma por item, talento ou história."),
        novos && h("div", { chave: "fortes" }, botao(`Atualizar os truques para o nível ${nivel}`, () => { mudar(novos); repintar(); }, { classe: "pequeno" })),
        escolhaFacil(g, st, { lista: lista(), classe, nivel, mod, livre, mudar, repintar }), h("div", { classe: "dialogo-botoes" }, botao("Pronto", () => fechar(), { classe: "principal" })));
    };
    repintar();
    return caixa;
  }, { classe: "medio" });
}

/** O passo das magias ao criar um personagem. `s.magias` é a lista da ficha. */
export const passoMagias = (g, st, s, nivel, mod, repintar) => [
  h("p", { classe: "dica" }, `Já escolhemos as mais úteis para um ${s.classe.toLowerCase()} de nível ${nivel}. É só seguir, ou trocar a que não gostar.`),
  escolhaFacil(g, st, { lista: s.magias, classe: s.classe, nivel, mod, mudar: (nova) => (s.magias = nova), repintar }),
];
