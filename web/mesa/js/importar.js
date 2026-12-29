/* Traz a campanha da Mesa do Mestre (o aplicativo do Windows) para a mesa online.
   Lê a pasta escolhida neste navegador e envia só o que você marcar. É uma via só:
   nada volta para o aplicativo, e importar de novo troca o que veio dele. */

import { doc, gravarVarios, mesa, todos } from "./conexao.js";
import { avisar, botao, chave, dialogo, h } from "./base.js";
import { recortarRosto, reduzir, subir } from "./arquivos.js";

const CORES = { paladino: "#f0845a", bruxa: "#c0a2dc", dragoa: "#dfb860" };
const BASE_PROT = 9_000_001; // números dos três protagonistas, que no aplicativo não têm
const PARTES = [["campanha", "Cenas, NPCs, criaturas, encontros, história, diário e oferendas"], ["imagens", "Mapas, retratos e documentos, com névoa e marcadores"], ["fichas", "Personagens e fichas"], ["textos", "História e regras (textos), e as tabelas dos geradores"], ["pdfs", "PDFs"], ["ambientes", "Sons de ambiente"], ["efeitos", "Efeitos sonoros"], ["musicas", "Músicas"]];
const mb = (n) => `${(n / 1048576).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;

/** As fichas são um arquivo de código. Ele roda isolado, sem acesso à página nem à sua conta. */
function lerFichas(codigo) {
  return new Promise((ok, falha) => {
    const q = h("iframe", { sandbox: "allow-scripts", hidden: true, srcdoc: `<script>onmessage=(e)=>{try{parent.postMessage({fichas:JSON.stringify(new Function(e.data+";return fichas")())},"*")}catch(x){parent.postMessage({erro:String(x)},"*")}}</script>` });
    const fim = (f, v) => { removeEventListener("message", ouvir); clearTimeout(t); q.remove(); f(v); };
    const ouvir = (e) => { if (e.source === q.contentWindow) e.data.fichas ? fim(ok, JSON.parse(e.data.fichas)) : fim(falha, new Error("Não consegui ler as fichas.")); };
    const t = setTimeout(() => fim(falha, new Error("Não consegui ler as fichas.")), 8000);
    addEventListener("message", ouvir);
    q.onload = () => q.contentWindow.postMessage(codigo.replace(/\bexport\s+const\b/g, "var").replace(/\bexport\s+default\b/g, "var padrao ="), "*");
    document.body.append(q);
  });
}

export async function importar() {
  const entrada = h("input", { type: "file", webkitdirectory: true });
  const lista = await new Promise((r) => { entrada.onchange = () => r([...entrada.files]); entrada.oncancel = () => r([]); entrada.click(); });
  if (lista.length) await importarArquivos(lista);
}
/** `lista`: os arquivos da pasta, com o caminho em webkitRelativePath. */
export async function importarArquivos(lista) {
  const arq = new Map(lista.map((f) => [f.webkitRelativePath.split("/").slice(1).join("/"), f]));
  if (!arq.has("campanha/mesa.json")) return avisar("Essa pasta não é a da Mesa do Mestre. Escolha a pasta que tem “campanha” dentro.", 6000);
  let m;
  try { m = JSON.parse(await arq.get("campanha/mesa.json").text()); } catch { return avisar("O arquivo da campanha está ilegível."); }

  const soma = (v) => [...new Set(v)].reduce((s, a) => s + (arq.get(a)?.size || 0), 0);
  const caminhos = { imagens: m.acervo.map((a) => a.arquivo), pdfs: [...arq.keys()].filter((k) => /^pdf\/.*\.pdf$/i.test(k)), ambientes: m.ambientes.map((a) => a.arquivo), efeitos: m.efeitos.flatMap((e) => e.arquivos), musicas: m.climas.flatMap((c) => c.faixas.map((f) => f.arquivo)) };
  const espaco = mesa.espaco ? mesa.espaco.total - mesa.espaco.usado : Infinity;
  const quer = new Set(["campanha", "imagens", "fichas", "textos", "pdfs", "ambientes"]);
  const vai = await dialogo("Importar a campanha", (fechar) => {
    const caixa = h("div");
    const pintar = () => {
      const total = [...quer].reduce((s, k) => s + soma(caminhos[k] || []), 0);
      caixa.replaceChildren(h("p", { classe: "dialogo-texto" }, "Só você vê o que for importado, até mostrar ou entregar. Se algo já veio desta pasta antes, a versão de agora toma o lugar."),
        ...PARTES.map(([k, t]) => chave(t + (caminhos[k] ? `: ${mb(soma(caminhos[k]))}` : ""), quer.has(k), (v) => { quer[v ? "add" : "delete"](k); pintar(); })),
        h("p", { classe: total > espaco ? "erro" : "dica" }, `Vai enviar até ${mb(total)}. Espaço livre: ${mb(espaco)}.`),
        h("div", { classe: "dialogo-botoes" }, botao("Cancelar", () => fechar()), botao("Importar", () => fechar(true), { classe: "principal", disabled: total > espaco })));
    };
    pintar();
    return caixa;
  });
  if (vai) await trazer(m, arq, quer);
}

async function trazer(m, arq, quer) {
  const falhas = [], fila = [], barra = h("progress", { max: 1, value: 0 }), texto = h("p", { classe: "dica" }, "Lendo…");
  let parar = false, fechar;
  const janela = dialogo("Importando", (f) => { fechar = f; return [barra, texto, h("p", { classe: "dica" }, "Deixe esta janela aberta. Fechar interrompe; o que já veio continua.")]; }).then(() => (parar = true));

  const docs = [];
  const por = (tipo, id, campos) => docs.push({ doc: tipo, id, campos });
  const descarregar = () => {
    // Lotes pequenos: o servidor recusa mensagens gigantes.
    for (let lote = [], n = 0; docs.length || lote.length; ) {
      const d = docs.shift(), t = d ? JSON.stringify(d).length : 0;
      if (!d || (n + t > 400_000 && lote.length)) { if (!gravarVarios(lote)) return false; lote = []; n = 0; }
      if (d) { lote.push(d); n += t; }
    }
    return true;
  };
  /** Marca um envio: `pronto(numero)` põe o documento que usa o arquivo. */
  const enviar = (caminho, pronto, preparar) => {
    const f = arq.get(caminho);
    if (f) fila.push({ caminho, f, pronto, preparar });
    else falhas.push(caminho);
  };
  const prot = (i) => BASE_PROT + i, dono = (x) => (x?.Protagonista != null ? `personagem:${prot(x.Protagonista)}` : `npc:${x?.Npc}`);
  const h_ = m.historia || {};

  if (quer.has("campanha")) {
    por("config", 0, { nivel: m.nivel });
    m.cenas.forEach((c, i) => por("cena", c.id, { ...semId(c), ordem: i }));
    m.npcs.forEach((n) => por("npc", n.id, { ...semId(n), conhecido: !!n.conhecido, nome_publico: n.nome_publico || "" }));
    m.criaturas.forEach((c) => por("criatura", c.id, semId(c)));
    m.encontros.forEach((e) => por("encontro", e.id, semId(e)));
    (h_.acontecimentos || []).forEach((a, i) => por("acontecimento", a.id, { ...semId(a), ordem: i }));
    (h_.caminhos || []).forEach((c) => por("caminho", c.id, { ...semId(c), decidem: (c.decidem || []).map(prot), escolhas: Object.fromEntries((c.escolhas || []).map((e, i) => [prot(i), e])) }));
    (h_.lacos || []).forEach((l) => por("laco", l.id, { de: dono(l.de), para: dono(l.para), texto: l.texto, segredo: l.segredo, revelado: l.revelado }));
    (h_.relogios || []).forEach((r) => por("relogio", r.id, { ...semId(r), mostrar: false }));
    (m.oferendas || []).forEach((o, i) => por("oferenda", 9_100_000 + i, { ...o, quem: typeof o.quem === "number" ? prot(o.quem) : prot(["paladino", "bruxa", "dragoa"].indexOf(o.quem)), quando: Date.parse(o.quando) || i, gasta: (o.nivel || 0) < m.nivel }));
    (m.sessoes || []).forEach((s) => {
      por("sessao", 9_200_000 + s.numero, { numero: s.numero, titulo: s.titulo, data: s.data, resumo: s.resumo });
      (s.notas || []).forEach((n) => por("nota", n.id, { sessao: 9_200_000 + s.numero, quando: Date.parse(`${s.data}T${n.hora || "00:00"}`) || n.id, marca: n.marca || "Nota", texto: n.texto, resolvida: n.resolvida, cena: n.cena }));
    });
    m.climas.forEach((c) => por("clima", c.id, { nome: c.nome, grupo: c.grupo, aleatorio: c.aleatorio, ...(!doc("clima", c.id) && { faixas: [] }) }));
  }
  if (quer.has("fichas")) {
    try {
      const fichas = await lerFichas(await arq.get("fichas/dados.mjs").text());
      m.protagonistas.forEach((p, i) => {
        const f = fichas.filter((x) => x.id === p.id).sort((a, b) => Math.abs(a.nivel - m.nivel) - Math.abs(b.nivel - m.nivel))[0], ja = doc("personagem", prot(i));
        if (!f) return;
        const { id, nome, epiteto, nivel, ...ficha } = f;
        // Vida, bolsa e anotações do que já está em jogo online não são tocadas.
        por("personagem", prot(i), { nome: p.nome || nome, epiteto, nivel, cor: CORES[p.id] || null, ficha, ordem: i, retrato: retratoDe(m, nome),
          ...(!ja && { dono: null, ficha_aberta: true, ferimento: p.ferimento, temporarios: p.temporarios, dados_gastos: p.dados_gastos, gastos: p.gastos, condicoes: p.condicoes, sucessos: p.sucessos, falhas: p.falhas, inventario: p.inventario || "", anotacoes: p.anotacoes || "" }) });
        const item = apelido(f.artefato?.nome), carta = { entregue: ja?.carta?.entregue ?? !!p.carta_entregue };
        for (const lado of ["frente", "verso"]) {
          const c = `pdf/cartas/${item}-${lado}.jpg`;
          if (!arq.has(c)) continue;
          const n = 9_300_000 + i * 2 + (lado === "verso");
          enviar(c, ({ arquivo, largura, altura }) => { por("imagem", n, { nome: `Carta: ${f.artefato.nome}, ${lado}`, tipo: "Documento", arquivo, largura, altura }); carta[lado] = n; por("personagem", prot(i), { carta: { ...carta } }); }, "imagem");
        }
      });
    } catch (e) { falhas.push(`fichas (${e.message})`); }
  }
  if (quer.has("imagens")) for (const a of m.acervo) {
    enviar(a.arquivo, (r) => {
      const ja = doc("imagem", a.id);
      por("imagem", a.id, { nome: a.nome, tipo: a.tipo, ato: a.ato, notas: a.notas, ...r, publica: null, publicaDe: null,
        ...(a.tipo === "Mapa" && { marcadores: a.marcadores || [], desenho: ja?.desenho || { nevoa: false, salas: [], passos: [], ...a.mapa?.desenho } }) });
    }, a.tipo === "Mapa" ? "imagem" : a.rosto || a.tipo === "Retrato" ? ["rosto", a.rosto] : "miniatura");
  }
  if (quer.has("textos")) {
    let n = 9_400_000;
    for (const [c, f] of [...arq].sort()) {
      const p = c.match(/^(historia|regras)\/([^/]+)\.md$/);
      if (!p) continue;
      const corpo = await f.text();
      por("texto", n++, { titulo: corpo.match(/^#\s+(.+)/m)?.[1] || p[2], grupo: p[1] === "historia" ? "História" : "Regras", corpo, gerador: p[2] === "geradores" });
    }
  }
  if (quer.has("pdfs")) [...arq.keys()].filter((k) => /^pdf\/.*\.pdf$/i.test(k)).sort().forEach((c, i) => {
    const v = c.split("/");
    enviar(c, (r) => por("arquivo", 9_500_000 + i, { nome: v.at(-1).replace(/\.pdf$/i, "").replace(/-/g, " "), pasta: v.slice(1, -1).join(", ") || "Documentos", mime: "application/pdf", ...r }));
  });
  if (quer.has("ambientes")) m.ambientes.forEach((a) => enviar(a.arquivo, (r) => por("ambiente", a.id, { nome: a.nome, volume: a.volume, credito: a.credito, ...r })));
  if (quer.has("efeitos")) m.efeitos.forEach((e) => {
    const v = [];
    e.arquivos.forEach((c) => enviar(c, (r) => { v.push(r.arquivo); por("efeito", e.id, { nome: e.nome, categoria: e.categoria, volume: e.volume, inicio: e.inicio || 0, fim: e.fim || 0, favorito: e.favorito, credito: e.credito, arquivos: [...v] }); }));
  });
  if (quer.has("musicas")) m.climas.forEach((c) => {
    const v = [];
    c.faixas.forEach((f) => enviar(f.arquivo, (r) => { v.push({ nome: f.nome, volume: f.volume, credito: f.credito, ...r }); por("clima", c.id, { nome: c.nome, grupo: c.grupo, aleatorio: c.aleatorio, faixas: [...v] }); }));
  });

  let ok = descarregar(), feitos = 0;
  const prontos = new Map(); // o mesmo arquivo pode servir a duas músicas
  for (const { caminho, f, pronto, preparar } of fila) {
    if (parar || !ok) break;
    texto.textContent = `${feitos + 1} de ${fila.length}: ${caminho.split("/").at(-1)}`;
    try {
      const chaveDoArquivo = caminho + JSON.stringify(preparar || "");
      if (!prontos.has(chaveDoArquivo)) prontos.set(chaveDoArquivo, await enviarUm(f, preparar));
      pronto(prontos.get(chaveDoArquivo));
      ok = descarregar();
    } catch (e) { falhas.push(`${caminho} (${e.message})`); if (e.status === 413) break; }
    barra.value = ++feitos / fila.length;
  }
  const interrompida = feitos < fila.length;
  fechar?.();
  await janela;
  await dialogo(interrompida ? "Importação incompleta" : "Campanha importada", (f) => [
    h("p", { classe: "dialogo-texto" }, `${feitos} de ${fila.length} arquivos enviados.${todos("personagem").some((p) => !p.dono) ? " Agora escolha quem joga com cada personagem, na aba Gente." : ""}`),
    falhas.length > 0 && h("details", null, h("summary", null, `${falhas.length} não vieram`), h("ul", null, falhas.slice(0, 60).map((x) => h("li", null, x)))),
    h("div", { classe: "dialogo-botoes" }, botao("Pronto", () => f(), { classe: "principal" }))]);
}
async function enviarUm(f, preparar) {
  if (!preparar) return { arquivo: await subir(f, f.name) };
  const { blob, largura, altura } = await reduzir(f);
  const r = { arquivo: await subir(blob, blob === f ? f.name : "imagem.webp"), largura, altura };
  if (preparar !== "imagem") r.mini = await subir(await recortarRosto(blob, Array.isArray(preparar) ? preparar[1] : null), "rosto.webp");
  return r;
}
/** O nome do item vira o nome do arquivo da carta: "Pedra da Lua" é "pedra-da-lua". */
const apelido = (t = "") => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const semId = ({ id, ...resto }) => resto;
/** O retrato mais próximo do nível do grupo, pelo nome: “Fulano, nível 3”. */
function retratoDe(m, nome) {
  const v = m.acervo.filter((a) => a.tipo === "Retrato" && a.nome.split(/[ ,]/)[0] === nome.split(" ")[0]), n = (a) => +(a.nome.match(/n[ií]vel (\d+)/)?.[1] || 0);
  return v.sort((a, b) => Math.abs(n(a) - m.nivel) - Math.abs(n(b) - m.nivel))[0]?.id ?? null;
}
