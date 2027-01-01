/* A aba do mapa: a luta de um lado, e as peças, a névoa, as salas e as medidas. */

import { doc, enviar, gravar, ouvir, remover, todos } from "./conexao.js";
import { avisar, botao, botaoIcone, campo, chave, confirmar, dialogo, escolha, h, icone, novoId, perguntar, vazio } from "./base.js";
import { escolherArquivos, rosto, subirImagem } from "./arquivos.js";
import { Mapa, alternarSala, escreverPontos } from "./mapa.js";
import { mostrarMapa, palco, pecasDoMapa, porPecas, rostoDe, trazerTodos } from "./palco.js";
import { editarDoc, formulario } from "./form.js";
import { deslocamentoDaVez, painelLuta, participanteDaPeca, quemEstaNaVez, vidaDoParticipante } from "./mestre-combate.js";
import { atacarAlvo, naLutaPorId } from "./alvo.js";
import { bausDo, porBaus, prepararBaus, vivos } from "./baus.js";
import { QUANTOS, avistados, esperando, mapaGerado, porGuardas, tirarGuardas } from "./guardas.js";
import { comecarBando } from "./mestre-combate.js";
import { ePorta } from "./fechadura.js";
import { Muro, alternarLinhas } from "./paredes.js";
import { novoBau, painelBaus, verBau } from "./mestre-baus.js";

let atual = null, painel = "luta", todasFerramentas = false, repintar = () => {};
export const verPainel = (p) => { painel = p; };
export const verMapa = (id) => { atual = id; };
const desenhoDe = (id) => ({ nevoa: false, salas: [], passos: [], ...doc("imagem", id)?.desenho, grade: { ligada: false, casas: 30, x: 0, y: 0, ...doc("imagem", id)?.desenho?.grade } });
const mudar = (campos) => gravar("imagem", atual, { desenho: { ...desenhoDe(atual), ...campos } });

const mapa = new Mapa({
  mover: (p, x, y) => enviar({ tipo: "mover", peca: p.id, x, y }),
  apontar: (x, y) => enviar({ tipo: "apontar", mapa: atual, x, y }),
  clicarPeca: (p) => menuDaPeca(p),
  tocarSala: (s) => gravar("imagem", atual, { desenho: alternarSala({ ...desenhoDe(atual), nevoa: true }, s) }),
  novaSala: async (pontos) => {
    const nome = await perguntar("Nova sala", "Nome da sala", `Sala ${desenhoDe(atual).salas.length + 1}`, "Criar");
    if (nome) mudar({ salas: [...desenhoDe(atual).salas, { id: novoId(), nome, pontos: escreverPontos(pontos) }] });
  },
  pincel: (abre, raio, pontos) => mudar({ nevoa: true, passos: [...desenhoDe(atual).passos, { abre, raio, pontos: escreverPontos(pontos) }] }),
  novaArea: (a) => { gravar("area", novoId(), { mapa: atual, revelada: true, ...a }); usar("mover"); },
  moverArea: async (a, x, y) => {
    if (x != null) return gravar("area", a.id, { x, y });
    const v = await formulario("Área de efeito", [["metros", "Tamanho em metros", "numero"], ["angulo", "Ângulo em graus", "numero"], ["revelada", "Os jogadores veem", "sim"]], doc("area", a.id), { apagar: () => remover(["area", a.id]) });
    if (v) gravar("area", a.id, { metros: v.metros, angulo: v.angulo, revelada: v.revelada });
  },
  medirGrade: (casas, x, y) => { mudar({ grade: { ligada: true, casas, x, y } }); usar("mover"); avisar("Grade acertada."); },
  novoMarcador: (x, y) => editarMarcador(null, { x, y, nome: "", texto: "", revelado: false }),
  clicarMarcador: (i) => editarMarcador(i, doc("imagem", atual).marcadores[i]),
  clicarBau: (b) => verBau(b.id),
  moverBau: (b, x, y, medida) => gravar("bau", b.id, { x, y, solto: true, ...medida }),
  novaParede: (linhas, { casas, x, y }) => { const p = desenhoDe(atual).paredes; mudar({ paredes: { ...p, casas, x: x || 0, y: y || 0, linhas: alternarLinhas(p?.linhas, linhas) } }); },
  novaLuz: (x, y) => mudar({ luzes: [...(desenhoDe(atual).luzes || []), { x, y, casas: mapa.alcanceDaLuz || 8 }] }),
  tirarLuz: (i) => mudar({ luzes: desenhoDe(atual).luzes.filter((_, j) => j !== i) }),
  novoBau: (x, y, borda) => { usar("mover"); novoBau(atual, x, y, borda); },
}, { mestre: true });
ouvir("apontar", (e) => e.mapa === atual && mapa.ping(e.x, e.y, e.nome));
ouvir("peca_volta", () => mapa.dados && mostrarDados());

function usar(f) { mapa.usar(f); repintar(); }
export const mapas = () => todos("imagem").filter((i) => i.tipo === "Mapa");

/* ---------- Onde a luta acontece ---------- */

/** O mapa da cena do encontro; sem ele, o que os jogadores estão vendo, ou o aberto aqui. */
export function mapaDaLuta(encontro) {
  const serve = (id) => id != null && doc("imagem", id)?.tipo === "Mapa", p = palco();
  return [doc("cena", doc("encontro", encontro)?.cena)?.imagem, p.modo === "mapa" ? p.mapa : null, atual].find(serve) ?? null;
}
/** Os inimigos nascem a umas seis casas do grupo, para o lado onde há mais mapa. */
export function arenaEm(id) {
  atual = id;
  const i = doc("imagem", id), prop = i.largura ? i.altura / i.largura : 1, casas = desenhoDe(id).grade.casas;
  const nossas = todos("peca").filter((p) => p.mapa === id && p.personagem != null), media = (c) => nossas.reduce((s, p) => s + p[c], 0) / nossas.length;
  const grupo = nossas.length ? [media("x"), media("y")] : entrada();
  let [dx, dy] = [0.5 - grupo[0], (0.5 - grupo[1]) * prop];
  const n = Math.hypot(dx, dy);
  [dx, dy] = n * casas < 2 ? [1, 0] : [dx / n, dy / n];
  const dentro = (v) => Math.min(0.95, Math.max(0.05, v));
  return { mapa: id, grupo, inimigos: [dentro(grupo[0] + (dx * 6) / casas), dentro(grupo[1] + (dy * 6) / casas / prop)] };
}

async function editarMarcador(i, m) {
  const v = await formulario(i == null ? "Novo marcador" : "Marcador", [
    ["nome", "Nome", "texto", { largo: true }], ["texto", "Notas, só para você", "area"], ["revelado", "Os jogadores veem o nome", "sim"],
    ["destino", "Leva ao mapa", "escolha", { numero: true, lista: [["", "Nenhum"], ...mapas().filter((x) => x.id !== atual).map((x) => [x.id, x.nome])] }],
    i != null && m.destino && ["ir", "", "livre", () => botao(`Abrir “${doc("imagem", m.destino)?.nome}”`, (e) => { atual = m.destino; e.target.closest("dialog").close(); repintar(); })],
  ], m, { apagar: i != null ? () => gravar("imagem", atual, { marcadores: doc("imagem", atual).marcadores.filter((_, j) => j !== i) }) : null });
  if (!v) return;
  const lista = [...(doc("imagem", atual).marcadores || [])];
  if (i == null) lista.push(v); else lista[i] = v;
  gravar("imagem", atual, { marcadores: lista });
}

/** Na luta, tocar em alguém é atacar com quem está na vez, ou mudar a vida dele. */
function menuDaPeca(p) {
  const d = doc("peca", p.id);
  if (!d) return;
  const x = participanteDaPeca(d), vez = x && quemEstaNaVez(), alvo = x && naLutaPorId(x.id);
  if (!vez || !alvo) return opcoesDaPeca(p, d);
  const outro = vez.id !== x.id;
  atacarAlvo({ ...alvo, nome: p.nome || alvo.nome, lado: alvo.lado === naLutaPorId(vez.id)?.lado ? "Aliado" : "Inimigo" }, outro ? [vez] : [], {
    resto: (fechar) => h("section", { classe: "secoes resto" }, h("h3", null, "Vida"), vidaDoParticipante(x), botao("Opções da peça", () => { fechar(); opcoesDaPeca(p, d); }, { classe: "pequeno" })),
  });
}
function opcoesDaPeca(p, d) {
  dialogo(p.nome || "Peça", (fechar) => {
    const fazer = (campos) => () => { gravar("peca", p.id, campos); fechar(); };
    const solta = d.personagem == null && d.participante == null;
    return [
      solta && campo("Nome que os jogadores leem", h("input", { valor: d.nome || "", onchange: (e) => gravar("peca", p.id, { nome: e.target.value }) })),
      campo("Tamanho", escolha(d.casas || 1, [[1, "Pequeno ou médio, 1 casa"], [2, "Grande, 2 casas"], [3, "Enorme, 3 casas"], [4, "Imenso, 4 casas"]], (x) => gravar("peca", p.id, { casas: +x }))),
      h("div", { classe: "dialogo-botoes" }, botao("Tirar do mapa", () => { remover(["peca", p.id]); fechar(); }, { classe: "perigo esquerda" }),
        d.personagem == null && botao(d.revelada === false ? "Revelar aos jogadores" : "Esconder dos jogadores", fazer({ revelada: d.revelada === false, espera: false }), { classe: "principal" })),
    ];
  });
}

export async function novoMapa() {
  const [f] = await escolherArquivos("image/*");
  if (!f) return;
  const nevoa = await dialogo("Como os jogadores veem este mapa?", (fechar) => h("div", { classe: "escolhas" },
    h("button", { type: "button", onclick: () => fechar("nao") }, h("b", null, "Inteiro"), h("small", null, "Todos veem o mapa todo desde o começo.")),
    h("button", { type: "button", onclick: () => fechar("sim") }, h("b", null, "Coberto de névoa"), h("small", null, "Nada aparece. A névoa some em volta do grupo conforme ele anda."))));
  if (!nevoa) return;
  try {
    avisar("Enviando o mapa…", 2000);
    const id = novoId();
    gravar("imagem", id, { nome: f.name.replace(/\.\w+$/, ""), tipo: "Mapa", ...(await subirImagem(f)), desenho: { nevoa: nevoa === "sim", salas: [], passos: [], grade: { ligada: true, casas: 30, x: 0, y: 0 } } });
    atual = id;
    repintar();
    return id;
  } catch (e) { avisar(e.message); }
}
/** Abre o gerador numa janela. O mapa chega com a grade certa e as salas já marcadas. Devolve o número dele, ou nada. */
export async function gerarMapa() {
  let editorDeMapa, paraMesa, TIPOS;
  try { [{ editorDeMapa }, { paraMesa, TIPOS }] = await Promise.all([import("../../mapas/js/editor.js"), import("../../mapas/js/gerar.js")]); } catch { return avisar("Não consegui abrir o gerador. Confira a conexão."); }
  let nevoa = true, escuro = false, inimigos = 0, nome = "", enviando = false;
  return dialogo("Gerar um mapa", (fechar) => {
    const usarEste = async (e) => {
      if (enviando) return;
      enviando = true;
      e.atualizar();
      try {
        const blob = await new Promise((ok) => e.tela().toBlob(ok, "image/webp", 0.9));
        if (!blob) throw new Error("Não consegui montar a imagem. Tente um mapa menor.");
        const id = novoId(), campos = await subirImagem(new File([blob], "mapa.webp", { type: blob.type }));
        if (!gravar("imagem", id, { nome: nome.trim() || (!"MC".includes(e.mapa.tipo) ? TIPOS[e.mapa.tipo] : e.mapa.salas.find((s) => s.id === e.mapa.salas.filter((x) => !x.corredor).length).nome), tipo: "Mapa", ...campos, notas: `Feito no gerador de mapas. Código: ${e.mapa.codigo}`, desenho: paraMesa(e.mapa, nevoa, escuro), baus: true, portas: true })) throw new Error("Sem conexão com a mesa. Tente de novo.");
        atual = id;
        const quantos = await porBaus(id, e.mapa), salas = await porGuardas(id, e.mapa, inimigos);
        repintar();
        avisar(["O mapa está pronto", nevoa ? ", coberto de névoa. Ela some em volta dos jogadores conforme eles andam." : ".", quantos > 0 && ` Baús, caixotes e portas para abrir: ${quantos}.`, salas > 0 && ` Inimigos à espera em ${salas === 1 ? "1 sala" : `${salas} salas`}: só aparecem quando alguém chega.`].filter(Boolean).join(""), 7000);
        fechar(id);
      } catch (erro) { avisar(erro.message); enviando = false; e.atualizar(); }
    };
    return editorDeMapa({ rodape: (e) => h("div", { classe: "linha g-baixar" },
      h("input", { classe: "cresce", valor: nome, maxlength: 80, placeholder: "Nome do mapa", "aria-label": "Nome do mapa", oninput: (x) => (nome = x.target.value) }),
      chave("Coberto de névoa", nevoa, (v) => (nevoa = v)), chave("Escuro", escuro, (v) => (escuro = v)), escolha(String(inimigos), QUANTOS, (v) => (inimigos = +v), { "aria-label": "Inimigos nas salas", title: "Na medida do nível do grupo. Ficam escondidos até alguém chegar" }), botao(enviando ? "Enviando…" : "Usar este mapa", () => usarEste(e), { classe: "principal", disabled: enviando })) }).el;
  }, { classe: "gigante" });
}
const outroMapa = async () => {
  const f = await dialogo("Novo mapa", (fechar) => h("div", { classe: "escolhas" },
    h("button", { type: "button", onclick: () => fechar(gerarMapa) }, h("b", null, "Gerar um mapa"), h("small", null, "Masmorra, caverna, floresta, estrada, acampamento, taverna, casa ou cidade, sorteado na hora.")),
    h("button", { type: "button", onclick: () => fechar(novoMapa) }, h("b", null, "Enviar uma imagem"), h("small", null, "Um mapa que você já tem no computador."))));
  return f?.();
};
async function espalhar() {
  const onde = atual, quanto = await dialogo("Espalhar inimigos", (fechar) => h("div", { classe: "secoes" }, h("p", { classe: "dica" }, "O site sorteia na medida do nível do grupo. Eles ficam escondidos até alguém enxergá-los, e a sala do fundo é a mais difícil."),
    h("div", { classe: "escolhas" }, QUANTOS.slice(1).map(([n, t]) => h("button", { type: "button", onclick: () => fechar(+n) }, h("b", null, t))))));
  const m = quanto && await mapaGerado(onde), salas = m ? await porGuardas(onde, m, quanto) : 0;
  if (quanto) avisar(salas ? `Inimigos à espera em ${salas === 1 ? "1 sala" : `${salas} salas`}.` : "Não consegui pôr ninguém neste mapa.");
}
function pecaSolta() {
  const gente = [...todos("npc").map((n) => ({ nome: n.nome, publico: n.nome_publico || n.nome, retrato: n.retrato, lado: "Aliado" })), ...todos("criatura").map((n) => ({ nome: n.nome, publico: n.nome_publico || n.nome, retrato: n.retrato, lado: n.lado, casas: n.casas }))];
  dialogo("Pôr no mapa", (fechar) => [
    h("form", { classe: "linha", onsubmit: (e) => { e.preventDefault(); const nome = e.target.elements[0].value.trim(); if (nome) { porPecas(atual, [{ nome }], centro()); fechar(); } } }, h("input", { placeholder: "Nome da peça", maxlength: 60, "aria-label": "Nome da peça" }), h("button", { classe: "botao principal" }, "Pôr")),
    h("div", { classe: "lista-gente" }, gente.map((g) => h("button", { type: "button", onclick: () => { porPecas(atual, [{ nome: g.publico, retrato: g.retrato, lado: g.lado, casas: g.casas || 1, revelada: false }], centro()); fechar(); } }, rosto(rostoDe(g), g.nome), g.nome))),
    h("p", { classe: "dica" }, "NPCs e criaturas entram escondidos. Clique na peça para revelar."),
  ]);
}
/** O grupo entra na sala aberta por último, para não nascer dentro da névoa. */
const entrada = () => {
  const d = desenhoDe(atual), sala = d.nevoa && d.salas.find((x) => x.id === d.passos.findLast((p) => p.sala != null && p.abre !== false)?.sala);
  if (!sala) return centro();
  const v = sala.pontos.split(" ").map((p) => p.split(",").map(Number));
  return [0, 1].map((i) => (Math.min(...v.map((p) => p[i])) + Math.max(...v.map((p) => p[i]))) / 2);
};
/** Personagens que ainda não têm peça neste mapa. */
const deFora = () => todos("personagem").filter((p) => !todos("peca").some((x) => x.mapa === atual && x.personagem === p.id));
/** Quem chega entra ao lado de quem já está no mapa; se não há ninguém, onde o grupo entraria. */
function porPersonagens(gente) {
  const pecas = todos("peca").filter((p) => p.mapa === atual), amigo = pecas.find((p) => p.personagem != null);
  let lugares = [];
  if (amigo) {
    const d = desenhoDe(atual), i = doc("imagem", atual), segura = d.paredes?.linhas && !d.paredes.soltas;
    const muro = new Muro(segura ? d.paredes : { ...d.grade, linhas: "" }, i.largura ? i.altura / i.largura : 1, bausDo(atual).filter((b) => ePorta(b) && !b.aberto));
    // Uma criatura grande ocupa todas as casas dela.
    const c = d.grade.casas, prop = i.largura ? i.altura / i.largura : 1;
    const cheias = pecas.flatMap((p) => { const n = p.casas || 1; return Array.from({ length: n * n }, (_, k) => [p.x + ((k % n) + 0.5 - n / 2) / c, p.y + (Math.floor(k / n) + 0.5 - n / 2) / c / prop]); });
    lugares = muro.perto([amigo.x, amigo.y], gente.length, cheias);
  }
  porPecas(atual, gente.map((p, j) => ({ personagem: p.id, ...(lugares[j] && { x: lugares[j][0], y: lugares[j][1] }) })), entrada());
  avisar(`${gente.map((p) => p.nome).join(", ")} ${gente.length > 1 ? "entraram" : "entrou"} no mapa.`);
}
/** Para a próxima cena: quem falta entra junto, na entrada do mapa. */
export const faltamNoMapa = (id) => vivos().filter((p) => !todos("peca").some((x) => x.mapa === id && x.personagem === p.id));
export function porGrupo(id) { atual = id; const faltam = faltamNoMapa(id); if (faltam.length) porPersonagens(faltam); }
const quemEntra = (faltam) => (faltam.length === 1 ? porPersonagens(faltam) : dialogo("Quem entra no mapa?", (fechar) => [
  h("div", { classe: "lista-gente" }, faltam.map((p) => h("button", { type: "button", onclick: () => { porPersonagens([p]); fechar(); } }, rosto(rostoDe(p), p.nome, p.cor), p.nome))),
  h("div", { classe: "dialogo-botoes" }, botao("Pôr todos", () => { porPersonagens(faltam); fechar(); }, { classe: "principal" })),
]));
const centro = () => mapa.dados?.id !== atual ? [0.5, 0.5] : [Math.min(0.95, Math.max(0.05, mapa.vista.x)), Math.min(0.95, Math.max(0.05, mapa.vista.y))];

function mostrarDados() {
  const i = doc("imagem", atual), d = deslocamentoDaVez();
  mapa.sobra = d?.limite != null ? Math.max(0, d.limite - d.andou) : null;
  prepararBaus(atual);
  mapa.mostrar(i && { id: atual, arquivo: i.arquivo, largura: i.largura, altura: i.altura, desenho: desenhoDe(atual), marcadores: i.marcadores, pecas: pecasDoMapa(atual), baus: bausDo(atual), areas: todos("area").filter((a) => a.mapa === atual) });
}

/** O grupo deu de cara com alguém: a luta começa daqui. */
const aVista = () => avistados(atual).map((b) => h("section", { classe: "avistado", chave: "a" + b.bando, role: "status" }, icone("espadas"),
  h("div", { classe: "cresce" }, h("b", null, `${b.bando}: o grupo avistou inimigos`), h("small", null, b.criaturas.map(([id, n]) => `${n > 1 ? `${n}× ` : ""}${doc("criatura", id).nome}`).join(", "))),
  botao(doc("combate", 0) ? "Entram na luta" : "Começar a luta", () => comecarBando(b, atual), { classe: "ouro" }),
  botaoIcone("lixo", "Tirar estes do mapa", () => remover(...b.pecas.map((p) => ["peca", p.id])))));
/** Em outra aba, o mestre fica sabendo na hora. */
const jaVistos = new Set();
export function avisarAvistados() {
  const p = palco();
  if (p.modo !== "mapa" || p.mapa == null) return;
  for (const { bando } of avistados(p.mapa)) { const k = `${p.mapa}:${bando}`; if (!jaVistos.has(k)) { jaVistos.add(k); avisar(`${bando}: o grupo avistou inimigos. Comece a luta na aba Mapa.`, 7000); } }
}

export function abaMapa(refazer) {
  repintar = refazer;
  const lista = mapas(), noAr = palco().modo === "mapa" ? palco().mapa : null;
  if (!lista.some((m) => m.id === atual)) atual = lista.some((m) => m.id === noAr) ? noAr : lista[0]?.id ?? null;
  const lado = h("aside", { classe: "mapa-lado", chave: "lado" },
    atual != null && h("div", { classe: "segmentos", role: "group", "aria-label": "Painel" }, [["luta", "Luta"], ["mapa", "Peças e névoa"]].map(([k, t]) => h("button", { type: "button", "aria-pressed": String(painel === k), onclick: () => { painel = k; refazer(); } }, t))),
    h("div", { classe: "secoes", chave: "painel-" + (atual == null ? "luta" : painel) }, painel === "mapa" && atual != null ? painelMapa() : painelLuta(refazer)));
  if (atual == null) return h("div", { classe: "aba-mapa", chave: "aba-mapa" }, h("div", { classe: "mapa-corpo" }, vazio("Com um mapa você move as peças e abre as salas aos poucos. Sem mapa a luta também funciona.", botao("Gerar um mapa", gerarMapa, { classe: "principal" }), botao("Enviar mapa", novoMapa)), lado));
  const d = desenhoDe(atual), f = mapa.ferramenta, faltam = deFora();
  mostrarDados();
  const bt = ([id, ic, nome, t]) => h("button", { type: "button", chave: "f" + id, title: t, "aria-pressed": String(f === id), onclick: () => usar(f === id ? "mover" : id) }, icone(ic), h("span", null, nome));
  const extras = [["cobrir", "semOlho", "Cobrir", "Cobrir de névoa com o pincel"], ["poligono", "poligono", "Nova sala", "Desenhar uma sala"], ["area", "chama", "Área", "Área de efeito"], ["bau", "bolsa", "Baú ou porta", "Pôr um baú, caixote, barril, porta ou grade"], ["parede", "parede", "Paredes", "Desenhar paredes, que seguram os jogadores"], ...(d.escuro ? [["luz", "chama", "Luz", "Pôr uma tocha, fogueira ou janela"]] : []), ["marcador", "marca", "Marcador", "Pôr um marcador"], ["grade", "grade", "Grade", "Acertar a grade pelo desenho do mapa"]];
  const abertas = todasFerramentas || extras.some(([id]) => id === f);
  const dicas = {
    sala: d.salas.length ? "Clique numa sala para abrir ou cobrir." : "Este mapa não tem salas. Desenhe uma em Mais, Nova sala.", poligono: "Clique nos cantos e feche no primeiro, ou arraste à mão livre.",
    abrir: "Pinte por onde o grupo passou.", cobrir: "Pinte o que deve voltar a ficar coberto.", regua: "Arraste para medir.", apontar: "Clique: todos veem o ponto piscar.",
    parede: "Arraste de canto a canto: em linha reta faz um muro, na diagonal faz uma sala. Repetir o mesmo traço apaga. As portas se põem em Baú ou porta.",
    luz: "Clique para pôr uma luz. Clique nela para apagar.",
    marcador: "Clique onde fica o marcador.", bau: "Clique onde fica o baú, o caixote ou a porta. A porta vai para a linha mais perto.", area: "Clique na origem e arraste na direção.",
  };
  return h("div", { classe: "aba-mapa", chave: "aba-mapa" },
    h("header", { classe: "mapa-topo" },
      escolha(atual, lista.map((m) => [m.id, m.nome + (m.id === noAr ? " (na tela)" : "")]), (x) => { atual = +x; refazer(); }, { "aria-label": "Mapa" }),
      noAr === atual && !palco().escondido ? h("span", { classe: "no-ar" }, "Na tela dos jogadores") : botao("Mostrar aos jogadores", () => mostrarMapa(atual), { classe: "principal" }),
      faltam.length > 0 && botao(faltam.length === 1 ? `Pôr ${faltam[0].nome} no mapa` : `Pôr personagens no mapa (${faltam.length})`, () => quemEntra(deFora()), { classe: "ouro", title: "Personagens que ainda não têm peça neste mapa" }),
      botao("Mostrar este ponto a todos", () => trazerTodos(mapa.vista, mapa.el.clientWidth / mapa.medidas().larg), { title: "A tela dos jogadores vem para este ponto. Não põe peças." }),
      botaoIcone("mais", "Outro mapa", outroMapa),
      botaoIcone("engrenagem", "Nome e notas do mapa", () => editarDoc("imagem", atual, "Mapa", [["nome", "Nome", "texto", { largo: true }], ["ato", "Ato", "numero"], ["notas", "Notas, só para você", "area"]]))),
    h("div", { classe: "avistados", chave: "avistados" }, aVista()),
    h("div", { classe: "mapa-corpo" },
      h("div", { classe: "mapa-area", chave: "area" }, mapa.el,
        h("div", { classe: "ferramentas" }, [["mover", "mover", "Mover", "Mover peças"], d.salas.length > 0 && ["sala", "sala", "Salas", "Abrir ou cobrir uma sala"], d.nevoa && ["abrir", "pincel", "Abrir", "Abrir a névoa com o pincel"], ["regua", "regua", "Medir", "Medir distância"], ["apontar", "alvo", "Apontar", "Apontar para todos"], ...(abertas ? extras : [])].filter(Boolean).map(bt),
          h("button", { type: "button", chave: "inteiro", title: "Ver o mapa inteiro", onclick: () => mapa.enquadrar() }, icone("todos"), h("span", null, "Inteiro")),
          h("button", { type: "button", chave: "mais", "aria-expanded": String(abertas), onclick: () => { todasFerramentas = !abertas; if (abertas) usar("mover"); else refazer(); } }, icone(abertas ? "fechar" : "mais"), h("span", null, abertas ? "Menos" : "Mais"))),
        (dicas[f] || ["abrir", "cobrir", "area", "grade"].includes(f)) && h("div", { classe: "opcoes-ferramenta" }, dicas[f],
          (f === "abrir" || f === "cobrir") && h("label", null, " Tamanho ", h("input", { type: "range", min: 0.01, max: 0.15, step: 0.005, valor: mapa.raio, oninput: (e) => { mapa.raio = +e.target.value; mapa.desenhar(); } })),
          f === "luz" && escolha(mapa.alcanceDaLuz || 8, [[2, "Vela, 2 casas"], [4, "Brasa, 4 casas"], [8, "Tocha ou fogueira, 8 casas"], [12, "Lustre ou janela, 12 casas"], [24, "Luz do dia, 24 casas"]], (x) => (mapa.alcanceDaLuz = +x), { "aria-label": "Tamanho da luz" }),
          f === "area" && [escolha(mapa.forma, [["esfera", "Esfera"], ["cone", "Cone"], ["linha", "Linha"], ["cubo", "Cubo"]], (x) => (mapa.forma = x)), h("input", { type: "number", min: 1.5, step: 1.5, valor: mapa.tamanho, "aria-label": "Metros", onchange: (e) => (mapa.tamanho = +e.target.value || 6) }), " m"],
          f === "grade" && ["Arraste por cima de ", h("input", { type: "number", min: 1, max: 50, valor: mapa.casasDoGesto || 5, "aria-label": "Casas", onchange: (e) => (mapa.casasDoGesto = +e.target.value || 5) }), " casas do desenho, de canto a canto."])),
      lado));
}
/** Na trilha de quem andou, só o último trecho volta a ficar coberto; no que o grupo viu, só a última descoberta. */
const semUltimo = (passos) => {
  const ultimo = passos.at(-1), v = ultimo.peca != null ? ultimo.pontos.split(" ") : [];
  const corte = ultimo.casas?.lastIndexOf(";");
  if (corte > 0) return [...passos.slice(0, -1), { ...ultimo, casas: ultimo.casas.slice(0, corte) }];
  return v.length > 2 ? [...passos.slice(0, -1), { ...ultimo, pontos: v.slice(0, -1).join(" ") }] : passos.slice(0, -1);
};
function painelMapa() {
  const i = doc("imagem", atual), d = desenhoDe(atual), k = doc("combate", 0);
  const grupo = todos("personagem").map((p) => ({ personagem: p.id })), inimigos = (k?.participantes || []).filter((p) => p.personagem == null).map((p) => ({ participante: p.id, casas: p.ficha.casas || 1 }));
  return [
    h("h3", null, "Peças"),
    h("div", { classe: "pilha" }, grupo.length > 0 && botao("Pôr o grupo", () => porPecas(atual, grupo, entrada())), inimigos.length > 0 && botao("Pôr os inimigos da luta", () => porPecas(atual, inimigos, centro())), botao("Pôr outra peça", pecaSolta),
      /Código: /.test(i.notas || "") && !esperando(atual).length && botao("Espalhar inimigos pelas salas", espalhar), esperando(atual).length > 0 && botao(`Tirar quem espera nas salas (${esperando(atual).length})`, async () => { if (await confirmar("Tirar os inimigos", "Saem só os que os jogadores ainda não viram.", "Tirar")) tirarGuardas(atual); })),
    h("ul", { classe: "simples" }, pecasDoMapa(atual).map((p) => h("li", { chave: "p" + p.id, classe: "linha-sala" }, h("button", { type: "button", title: "Ir até a peça", classe: p.revelada === false || p.oculto ? "oculta" : "", onclick: () => mapa.focar(p.x, p.y) }, rosto(p.mini, p.nome, p.cor), p.nome),
      p.personagem == null && p.participante == null && botaoIcone(p.revelada === false ? "semOlho" : "olho", p.revelada === false ? "Escondida. Revelar aos jogadores" : "Os jogadores veem. Esconder", () => gravar("peca", p.id, { revelada: p.revelada === false, espera: false })),
      botaoIcone("engrenagem", `Opções de ${p.nome || "peça"}`, () => opcoesDaPeca(p, doc("peca", p.id)))))),
    painelBaus(atual, (x, y) => mapa.focar(x, y), () => usar("bau")),
    h("h3", null, "Paredes"),
    d.paredes?.linhas ? chave("Seguram os jogadores", !d.paredes.soltas, (v) => mudar({ paredes: { ...d.paredes, soltas: !v } })) : h("p", { classe: "dica" }, "Este mapa não tem paredes marcadas: os jogadores passam por qualquer lugar."),
    h("div", { classe: "pilha" }, botao(d.paredes?.linhas ? "Mudar as paredes" : "Desenhar paredes", () => usar("parede")),
      d.paredes?.linhas && botao("Tirar todas", async () => { if (await confirmar("Tirar as paredes", "Os jogadores passam a andar por qualquer lugar deste mapa.", "Tirar")) mudar({ paredes: { ...d.paredes, linhas: "" } }); })),
    h("h3", null, "Névoa"),
    chave("Cobrir este mapa de névoa", d.nevoa, (v) => mudar({ nevoa: v })),
    d.nevoa && chave("Some em volta de quem anda", d.segue !== false, (v) => mudar({ segue: v })),
    d.nevoa && d.segue !== false && !d.escuro && campo("Até onde o grupo enxerga", escolha(d.visao || 4, [[2, "Perto, 2 casas"], [4, "Normal, 4 casas"], [6, "Longe, 6 casas"], [10, "Muito longe, 10 casas"], [24, d.paredes?.linhas && !d.paredes.soltas ? "A sala toda, até as paredes" : "Até 24 casas"]], (x) => mudar({ visao: +x }))),
    h("h3", null, "Luz"),
    chave("Este lugar é escuro", !!d.escuro, (v) => mudar({ escuro: v })),
    h("p", { classe: "dica" }, d.escuro ? "Cada um vê só até onde vai a própria luz ou a visão no escuro. Quem espreita no escuro não aparece para os jogadores. Tocha, lanterna e o truque Luz se acendem na ficha." : "Ligue em cavernas e masmorras sem luz: aí tochas e visão no escuro passam a contar."),
    d.escuro && h("div", { classe: "pilha" }, botao("Pôr uma luz no mapa", () => usar("luz")), d.luzes?.length > 0 && botao(`Apagar as luzes do mapa (${d.luzes.length})`, () => mudar({ luzes: [] }))),
    h("ul", { classe: "simples" }, d.salas.map((s) => {
      const aberta = [...d.passos].reverse().find((p) => p.sala === s.id)?.abre;
      return h("li", { classe: "linha-sala", chave: "s" + s.id }, h("button", { type: "button", "aria-pressed": String(!!aberta), title: aberta ? "Cobrir" : "Abrir", onclick: () => gravar("imagem", atual, { desenho: alternarSala({ ...d, nevoa: true }, s.id) }) }, h("span", { classe: "luz" + (aberta ? " acesa" : "") }), s.nome),
        botaoIcone("lixo", "Apagar sala", async () => { if (await confirmar("Apagar sala", `O contorno de “${s.nome}” some do mapa.`, "Apagar")) mudar({ salas: d.salas.filter((x) => x.id !== s.id), passos: d.passos.filter((x) => x.sala !== s.id) }); }));
    })),
    d.passos.length > 0 && h("div", { classe: "pilha" }, botao("Desfazer último gesto", () => mudar({ passos: semUltimo(d.passos) })), botao("Cobrir tudo de novo", async () => { if (await confirmar("Cobrir tudo", "Todas as salas e pinceladas voltam para a névoa.", "Cobrir")) mudar({ nevoa: true, passos: [] }); })),
    h("h3", null, "Grade"),
    chave("Mostrar a grade", d.grade.ligada, (v) => mudar({ grade: { ...d.grade, ligada: v } })),
    campo("Casas na largura", h("input", { type: "number", min: 4, max: 300, step: "any", valor: d.grade.casas, onchange: (e) => mudar({ grade: { ...d.grade, casas: Math.min(300, Math.max(4, +e.target.value || 30)) } }) })),
    i.notas && [h("h3", null, "Notas"), h("p", { classe: "notas" }, i.notas)],
  ];
}
