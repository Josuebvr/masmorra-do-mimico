/* Diário das sessões, oferendas e geradores. */

import { doc, gravar, mesa, todos } from "./conexao.js";
import { avisar, botao, botaoIcone, campo, chave, escolha, h, hora, novoId, vazio } from "./base.js";
import { mostrarTexto } from "./palco.js";
import { editarDoc } from "./form.js";

/* ---------- Diário ---------- */

const MARCAS = ["Nota", "Pista", "Promessa", "Gancho", "Consequência"];
export const sessaoAtual = () => todos("sessao").sort((a, b) => b.numero - a.numero)[0];
export function novaSessao() {
  const numero = (sessaoAtual()?.numero || 0) + 1, id = novoId();
  gravar("sessao", id, { numero, titulo: "", data: new Date().toLocaleDateString("pt-BR"), resumo: "" });
  return id;
}
/** Anota na sessão de hoje; cria a primeira se ainda não houver. */
export function anotar(texto, marca = "Nota") {
  const sessao = sessaoAtual()?.id ?? novaSessao();
  gravar("nota", novoId(), { sessao, quando: Date.now(), marca, texto, cena: doc("palco", 0)?.cena ?? null });
}
let marca = "Nota";
function exportar() {
  const t = [`# ${mesa.nome}`];
  for (const s of todos("sessao").sort((a, b) => a.numero - b.numero)) {
    t.push(`\n## Sessão ${s.numero}${s.titulo ? `: ${s.titulo}` : ""}`, `${s.data || ""}`, s.resumo || "");
    for (const n of notasDe(s.id)) t.push(`- **${n.marca}:** ${n.texto.replace(/\n+/g, " ")}${n.resolvida ? " (resolvida)" : ""}`);
  }
  baixar(`${mesa.nome} - diário.md`, t.join("\n"), "text/markdown");
}
export function baixar(nome, conteudo, mime) {
  const a = h("a", { href: URL.createObjectURL(new Blob([conteudo], { type: mime })), download: nome.replace(/[\\/:*?"<>|]/g, "") });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const notasDe = (s) => todos("nota", (a, b) => a.quando - b.quando).filter((n) => n.sessao === s);
const editarNota = (id) => editarDoc("nota", id, "Nota", [["marca", "Marca", "escolha", { lista: MARCAS }], ["texto", "Texto", "area"], ["resolvida", "Resolvida", "sim"]]);

export function abaDiario() {
  const sessoes = todos("sessao").sort((a, b) => b.numero - a.numero), abertas = todos("nota", (a, b) => b.quando - a.quando).filter((n) => n.marca !== "Nota" && !n.resolvida);
  const ultimos = todos("acontecimento", (a, b) => (a.ordem || 0) - (b.ordem || 0)).filter((a) => a.sessao != null && a.publico), n = Math.max(0, ...ultimos.map((a) => a.sessao));
  const antes = ultimos.filter((a) => a.sessao === n);
  return [
    h("form", { classe: "linha anotar", onsubmit: (e) => { e.preventDefault(); const c = e.target.elements[1], t = c.value.trim(); if (t) { anotar(t, marca); c.value = ""; } } }, escolha(marca, MARCAS, (x) => (marca = x), { "aria-label": "Marca" }), h("input", { classe: "cresce", placeholder: "Anote o que acabou de acontecer", "aria-label": "Nota", maxlength: 2000 }), h("button", { classe: "botao principal" }, "Anotar")),
    h("div", { classe: "linha" }, botao("Começar nova sessão", novaSessao), antes.length > 0 && botao("Mostrar “Anteriormente…”", () => mostrarTexto("Anteriormente…", antes.map((a) => a.publico).join("\n\n"))), sessoes.length > 0 && botao("Baixar o diário", exportar)),
    abertas.length > 0 && h("section", { classe: "caixa" }, h("h3", null, "Em aberto"), abertas.map((x) => chave(`${x.marca}: ${x.texto}`, false, () => gravar("nota", x.id, { resolvida: true })))),
    sessoes.map((s) => h("details", { chave: "s" + s.id, open: s === sessoes[0], classe: "caixa" }, h("summary", null, `Sessão ${s.numero}`, s.titulo && `: ${s.titulo}`, h("small", null, " " + (s.data || ""))),
      campo("Título", h("input", { valor: s.titulo || "", onchange: (e) => gravar("sessao", s.id, { titulo: e.target.value }) })), campo("Resumo", h("textarea", { rows: 4, valor: s.resumo || "", onchange: (e) => gravar("sessao", s.id, { resumo: e.target.value }) })),
      h("ul", { classe: "notas-sessao" }, notasDe(s.id).map((x) => h("li", { chave: "n" + x.id, classe: x.resolvida ? "resolvida" : "" }, h("time", null, hora(x.quando)), x.marca !== "Nota" && h("small", { classe: "selo" }, x.marca), h("span", { classe: "cresce" }, x.texto), botaoIcone("engrenagem", "Editar nota", () => editarNota(x.id))))))),
    !sessoes.length && vazio("A primeira nota abre a sessão 1. O fim de cada combate também é anotado aqui."),
  ];
}

/* ---------- Oferendas ----------
   Regras da campanha: uma grande ou três pequenas sobem um nível do item especial.
   Nos níveis 5, 11 e 17 é preciso uma grande de cada personagem. */

const editarOferenda = (id) => editarDoc("oferenda", id, id != null ? "Oferenda" : "Nova oferenda", [["quem", "Quem ofereceu", "escolha", { numero: true, lista: todos("personagem").map((p) => [p.id, p.nome]) }], ["tipo", "Tipo", "escolha", { lista: [["Pacto", "Pacto"], ["Sacrificio", "Sacrifício"], ["Tesouro", "Tesouro"]] }], ["grande", "É uma oferenda grande", "sim"], ["descricao", "O que foi oferecido", "area"], ["com_quem", "Com quem"], ["termos", "Termos do pacto", "area", { linhas: 2 }], ["cobranca", "O que será cobrado", "texto", { largo: true }], ["cobrado", "Já foi cobrado", "sim"], ["nivel", "Nível em que contou", "numero"]],
  { quem: todos("personagem")[0]?.id, tipo: "Tesouro", grande: false, nivel: doc("config", 0)?.nivel || 1, quando: Date.now() });
export function abaOferendas() {
  const nivel = doc("config", 0)?.nivel || 1, grupo = todos("personagem"), lista = todos("oferenda", (a, b) => (b.quando || 0) - (a.quando || 0));
  const livres = lista.filter((o) => !o.gasta), marco = [5, 11, 17].includes(nivel + 1);
  const grandes = livres.filter((o) => o.grande), pequenas = livres.filter((o) => !o.grande);
  const faltam = marco ? grupo.filter((p) => !grandes.some((o) => o.quem === p.id)) : [];
  const pode = nivel < 20 && (marco ? grupo.length > 0 && !faltam.length : grandes.length > 0 || pequenas.length >= 3);
  const subir = () => {
    // As pequenas são gastas primeiro; o que sobra passa para o próximo nível.
    const gastar = marco ? grupo.map((p) => grandes.find((o) => o.quem === p.id)) : pequenas.length >= 3 ? pequenas.slice(-3) : grandes.slice(-1);
    gastar.forEach((o) => gravar("oferenda", o.id, { gasta: true, nivel: nivel + 1 }));
    gravar("config", 0, { nivel: nivel + 1 });
    avisar(`O grupo chegou ao nível ${nivel + 1}. Atualize as fichas.`, 6000);
  };
  return [h("div", { classe: "caixa linha" }, h("div", { classe: "cresce" }, h("h2", null, `Nível ${nivel}`), h("p", { classe: "dica" }, marco ? `O nível ${nivel + 1} é um marco: falta uma oferenda grande de ${faltam.map((p) => p.nome).join(", ") || "ninguém"}.` : `Para o nível ${nivel + 1}: uma grande (${grandes.length}) ou três pequenas (${pequenas.length}/3).`)), botao(`Subir para o nível ${nivel + 1}`, subir, { classe: "principal", disabled: !pode })),
    botao("Registrar oferenda", () => editarOferenda(null)),
    h("ul", { classe: "cartoes grade" }, lista.map((o) => h("li", { chave: "o" + o.id, classe: "cartao npc" + (o.gasta ? " morto" : "") }, h("header", null, h("div", null, h("b", null, `${o.tipo === "Sacrificio" ? "Sacrifício" : o.tipo} ${o.grande ? "grande" : "pequeno"}`), h("small", null, `${doc("personagem", o.quem)?.nome || "?"}${o.gasta ? `, usado no nível ${o.nivel}` : ""}`)), botaoIcone("engrenagem", "Editar", () => editarOferenda(o.id))),
      h("p", null, o.descricao), o.com_quem && h("p", null, h("b", null, "Com: "), o.com_quem), o.cobranca && chave(`Cobrança: ${o.cobranca}`, o.cobrado, (v) => gravar("oferenda", o.id, { cobrado: v }))))),
    h("p", { classe: "dica" }, "Os jogadores não veem esta contagem.")];
}

/* ---------- Geradores ----------
   As tabelas vêm de um texto marcado como gerador: "##" é um gerador, "###" é uma tabela. */

export const MODELO = `## Taverna\n\n- **Nome:** {adjetivo da taverna}\n- **Dono:** {dono}\n- **Hoje à noite:** {noite}\n\n### adjetivo da taverna\n- O Javali Manco\n- A Última Vela\n- O Balde Furado\n- Três Corvos\n\n### dono\n- uma viúva que não esquece rosto\n- um ex-soldado que nunca senta de costas para a porta\n- dois irmãos que não se falam\n\n### noite\n- alguém aposta {3d6x10} PO numa queda de braço\n- um músico toca a mesma canção sem parar\n- a adega está trancada, e há batidas lá dentro\n`;
function lerGeradores() {
  const geradores = new Map(), tabelas = new Map();
  for (const t of todos("texto").filter((x) => x.gerador)) {
    let alvo = null;
    for (const l of (t.corpo || "").split("\n")) {
      const g = l.match(/^##\s+(.+)/), tb = l.match(/^###\s+(.+)/), item = l.match(/^\s*[-*]\s+(.+)/);
      if (tb) tabelas.set(tb[1].trim().toLowerCase(), (alvo = []));
      else if (g) geradores.set(g[1].trim(), (alvo = []));
      else if (/^#\s/.test(l)) alvo = null;
      else if (item && alvo) alvo.push(item[1].trim());
    }
  }
  return { geradores, tabelas };
}
const contrair = (t) => t.replace(/\b([Dd])e (o|a|os|as) (?=\S)/g, "$1$2 ").replace(/\b([Ee])m (o|a|os|as) (?=\S)/g, (_, e, a) => (e === "E" ? "N" : "n") + a + " ");
function sortear(texto, tabelas, fundo = 0) {
  return texto.replace(/(\bde |\bem )?\{([^}]+)\}/gi, (_, prep = "", nome) => {
    const d = nome.match(/^(\d*)d(\d+)(?:x(\d+))?$/i);
    if (d) { let s = 0; for (let i = 0; i < (+d[1] || 1); i++) s += 1 + Math.floor(Math.random() * d[2]); return prep + (s * (+d[3] || 1)).toLocaleString("pt-BR"); }
    const v = tabelas.get(nome.trim().toLowerCase());
    const x = v?.length && fundo < 8 ? sortear(v[Math.floor(Math.random() * v.length)], tabelas, fundo + 1) : `{${nome}}`;
    return prep ? contrair(prep + x) : x;
  });
}
let resultado = null;
export function abaGeradores(refazer) {
  const { geradores, tabelas } = lerGeradores();
  const usaveis = [...geradores].filter(([, l]) => l.length);
  const gerar = (nome) => { resultado = { nome, linhas: geradores.get(nome).map((l) => { const m = l.match(/^\*\*(.+?):?\*\*:?\s*(.*)$/); return m ? [m[1], sortear(m[2], tabelas)] : ["", sortear(l, tabelas)]; }) }; refazer(); };
  if (!usaveis.length) return vazio("As tabelas ficam num texto da biblioteca, que você edita como quiser.", botao("Criar com um exemplo", () => gravar("texto", novoId(), { titulo: "Geradores", grupo: "Mestre", corpo: MODELO, gerador: true }), { classe: "principal" }));
  const pegar = (r) => resultado.linhas.find(([x]) => x.toLowerCase().startsWith(r))?.[1] || "", texto = () => resultado.linhas.map(([r, t]) => (r ? `${r}: ${t}` : t)).join("\n");
  return h("div", { classe: "duas" }, h("section", null, h("div", { classe: "efeitos" }, usaveis.map(([n]) => h("button", { type: "button", classe: "efeito", onclick: () => gerar(n) }, n))), h("p", { classe: "dica" }, "Para mudar as tabelas, edite o texto “Geradores” na Biblioteca.")),
    resultado && h("section", { classe: "caixa" }, h("h2", null, resultado.nome), h("dl", { classe: "gerado" }, resultado.linhas.map(([r, t]) => [r && h("dt", null, r), h("dd", null, t)])),
      h("div", { classe: "linha" }, botao("Gerar outro", () => gerar(resultado.nome), { classe: "principal" }), pegar("nome") && /pessoa|npc/i.test(resultado.nome) && botao("Guardar como NPC", () => { gravar("npc", novoId(), { nome: pegar("nome"), papel: pegar("papel"), voz: pegar("voz"), desejo: pegar("desejo"), segredo: pegar("segredo"), vivo: true, conhecido: false }); avisar("Guardado em Gente, NPCs."); }), botao("Anotar no diário", () => { anotar(`${resultado.nome}. ${texto()}`); avisar("Anotado no diário."); }))));
}
