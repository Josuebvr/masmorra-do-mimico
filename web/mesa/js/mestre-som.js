/* Sons do mestre: músicas por clima, ambientes que se somam e efeitos num toque. Todos ouvem juntos. */

import { agora, doc, enviar, gravar, ouvir, remover, todos } from "./conexao.js";
import { avisar, botao, botaoIcone, confirmar, h, novoId, perguntar, vazio } from "./base.js";
import { escolherArquivos, subir } from "./arquivos.js";
import { editarDoc } from "./form.js";

const atual = () => doc("som", 0) || {};
export function tocarClima(id, faixa) {
  const c = doc("clima", id), faixas = (c?.faixas || []).filter((f) => f.arquivo != null);
  if (!faixas.length) return avisar("Este clima ainda não tem música.");
  const antes = atual().musica, i = faixa ?? (c.aleatorio ? Math.floor(Math.random() * faixas.length) : 0), f = faixas[i % faixas.length];
  gravar("som", 0, { musica: { clima: id, faixa: i % faixas.length, nome: f.nome, arquivo: f.arquivo, volume: (f.volume ?? 1) * (antes?.nivel ?? 1), nivel: antes?.nivel ?? 1, varias: faixas.length > 1, inicio: agora() } });
}
export const pararMusica = () => gravar("som", 0, { musica: null });
export function proximaFaixa() {
  const m = atual().musica;
  if (m) tocarClima(m.clima, doc("clima", m.clima)?.aleatorio ? undefined : m.faixa + 1);
}
ouvir("faixa_acabou", proximaFaixa);
export function porAmbientes(lista) {
  gravar("som", 0, { ambientes: lista.map(([id, volume]) => ({ id, arquivo: doc("ambiente", id)?.arquivo, volume, inicio: agora() })).filter((a) => a.arquivo != null) });
}
export function tocarEfeito(id) {
  const e = doc("efeito", id), v = e?.arquivos || [];
  if (v.length) enviar({ tipo: "tocar_efeito", arquivo: v[Math.floor(Math.random() * v.length)], volume: e.volume ?? 1, inicio: e.inicio || 0, fim: e.fim || 0 });
  else avisar("Este efeito não tem som.");
}
async function enviarSons(varios = true) {
  const v = [];
  for (const f of await escolherArquivos("audio/*", varios)) {
    try { avisar(`Enviando ${f.name}…`, 1800); v.push({ nome: f.name.replace(/\.\w+$/, ""), arquivo: await subir(f, f.name), volume: 1 }); }
    catch (e) { avisar(`${f.name}: ${e.message}`); }
  }
  return v;
}

/** Cria um clima com músicas do computador. Devolve o número dele, ou nada. */
export async function novoClima() {
  const nome = await perguntar("Novo clima", "Nome, como “Taverna” ou “Chefe final”", "", "Escolher músicas");
  const faixas = nome ? await enviarSons() : [], id = novoId();
  if (faixas.length && gravar("clima", id, { nome, faixas, aleatorio: true })) return id;
}

export function abaSons() {
  const s = atual(), m = s.musica, ligados = new Map((s.ambientes || []).map((a) => [a.id, a]));
  const grupos = Map.groupBy(todos("clima"), (c) => c.grupo || "Climas"), cats = Map.groupBy(todos("efeito"), (e) => e.categoria || "Efeitos");
  const favoritos = todos("efeito").filter((e) => e.favorito);
  const efeito = (e) => h("button", { type: "button", classe: "efeito", title: "Tocar para todos. Botão direito edita.", onclick: () => tocarEfeito(e.id), oncontextmenu: (ev) => { ev.preventDefault(); editarEfeito(e.id); } }, e.nome);
  const editarEfeito = (id) => editarDoc("efeito", id, "Efeito", [["nome", "Nome"], ["categoria", "Categoria"], ["volume", "Volume (0 a 1)", "numero", { min: 0, max: 1 }], ["inicio", "Começa em (s)", "numero"], ["fim", "Termina em (s)", "numero"], ["favorito", "Deixar entre os favoritos", "sim"]]);
  return [
    h("section", { classe: "tocando" }, m ? [h("div", null, h("small", null, doc("clima", m.clima)?.nome || "Música"), h("b", null, m.nome)),
      h("label", { classe: "volume" }, "Volume para todos", h("input", { type: "range", min: 0, max: 1, step: 0.05, valor: m.nivel ?? 1, onchange: (e) => { const f = doc("clima", m.clima)?.faixas?.[m.faixa]; gravar("som", 0, { musica: { ...m, nivel: +e.target.value, volume: (f?.volume ?? 1) * e.target.value } }); } })),
      botao("Outra faixa", proximaFaixa), botao("Parar", pararMusica, { classe: "perigo" })] : h("p", { classe: "dica" }, "Nenhuma música tocando. Clique num clima para todos ouvirem.")),
    h("header", { classe: "secao" }, h("h2", null, "Músicas"), botao("Novo clima", novoClima)),
    !grupos.size && vazio("Envie suas músicas, ou importe a campanha em Ajustes."),
    [...grupos].map(([g, lista]) => h("div", { chave: g }, h("h3", null, g), h("div", { classe: "climas" }, lista.map((c) => h("div", { classe: "clima" + (m?.clima === c.id ? " ligado" : ""), chave: "c" + c.id },
      h("button", { type: "button", onclick: () => (m?.clima === c.id ? pararMusica() : tocarClima(c.id)) }, h("b", null, c.nome), h("small", null, `${(c.faixas || []).length} ${(c.faixas || []).length === 1 ? "faixa" : "faixas"}`)),
      botaoIcone("mais", "Pôr mais músicas", async () => { const f = await enviarSons(); if (f.length) gravar("clima", c.id, { faixas: [...(doc("clima", c.id).faixas || []), ...f] }); }),
      botaoIcone("lixo", "Apagar clima", async () => { if (await confirmar("Apagar clima", `“${c.nome}” e as músicas dele saem da mesa.`, "Apagar")) remover(["clima", c.id]); })))))),
    h("header", { classe: "secao" }, h("h2", null, "Ambientes"), botao("Enviar ambiente", async () => { for (const a of await enviarSons()) gravar("ambiente", novoId(), a); })),
    h("div", { classe: "ambientes" }, todos("ambiente").map((a) => {
      const l = ligados.get(a.id), outros = () => (atual().ambientes || []).filter((x) => x.id !== a.id);
      return h("div", { classe: "ambiente" + (l ? " ligado" : ""), chave: "a" + a.id },
        h("button", { type: "button", "aria-pressed": String(!!l), onclick: () => gravar("som", 0, { ambientes: l ? outros() : [...outros(), { id: a.id, arquivo: a.arquivo, volume: a.volume ?? 0.6, inicio: agora() }] }) }, a.nome),
        l ? h("input", { type: "range", min: 0, max: 1, step: 0.05, valor: l.volume, "aria-label": `Volume de ${a.nome}`, onchange: (e) => gravar("som", 0, { ambientes: [...outros(), { ...l, volume: +e.target.value }] }) })
          : botaoIcone("lixo", "Apagar ambiente", async () => { if (await confirmar("Apagar ambiente", `“${a.nome}” sai da mesa.`, "Apagar")) remover(["ambiente", a.id]); }));
    })),
    h("header", { classe: "secao" }, h("h2", null, "Efeitos"), botao("Enviar efeitos", async () => { for (const f of await enviarSons()) gravar("efeito", novoId(), { nome: f.nome, categoria: "Meus efeitos", arquivos: [f.arquivo], volume: 1 }); })),
    favoritos.length > 0 && h("div", null, h("h3", null, "Favoritos"), h("div", { classe: "efeitos" }, favoritos.map(efeito))),
    [...cats].map(([c, lista]) => h("div", { chave: "e" + c }, h("h3", null, c), h("div", { classe: "efeitos" }, lista.map(efeito)))),
  ];
}
