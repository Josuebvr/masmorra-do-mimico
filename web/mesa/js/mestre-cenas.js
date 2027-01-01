/* A primeira aba, Aventura: cada cena é uma página onde o mestre escreve a história e junta o que ela usa
   (combates, mapa, personagens, tesouros e música). O texto se salva sozinho. */

import { doc, enviar, gravar, remover, todos } from "./conexao.js";
import { avisar, botao, botaoIcone, campo, chave, confirmar, dialogo, escolha, h, icone, markdown, novoId, perguntar, vazio } from "./base.js";
import { escolherArquivos, imagem, rosto, subirImagem } from "./arquivos.js";
import { comPalco, mostrarImagem, mostrarMapa, mostrarTexto, palco, rostoDe } from "./palco.js";
import { novoClima, porAmbientes, tocarClima, tocarEfeito } from "./mestre-som.js";
import { comecarEncontro, editarCombate, resumoDoCombate } from "./mestre-combate.js";
import { faltamNoMapa, gerarMapa, novoMapa, porGrupo } from "./mestre-mapa.js";
import { editarNpc } from "./mestre-gente.js";
import { dialogoTesouro, resumoDoTesouro } from "./tesouro.js";
import { encarnar } from "./conversa.js";
import { anotar } from "./mestre-diario.js";
import { guia } from "./guia.js";

let aberta = null, repintar = () => {};
const emOrdem = () => todos("cena", (a, b) => (a.ato || 0) - (b.ato || 0) || (a.ordem || 0) - (b.ordem || 0));
const mudar = (id, campos) => gravar("cena", id, campos);

/* ---------- Escrever ----------
   O que ainda não foi salvo fica em `rascunhos`: se a conexão cair no meio, o texto não se perde. */

const rascunhos = new Map(), escrevendo = new Set();
let relogio = null;
function salvar() {
  clearTimeout(relogio);
  relogio = null;
  for (const [k, texto] of [...rascunhos]) {
    const [id, qual] = k.split(":");
    if (!doc("cena", +id)) rascunhos.delete(k);
    else if (mudar(+id, { [qual]: texto })) rascunhos.delete(k);
  }
  if (rascunhos.size) relogio = setTimeout(salvar, 3000);
}
addEventListener("pagehide", () => rascunhos.size && salvar());
addEventListener("visibilitychange", () => document.hidden && rascunhos.size && salvar());

/** O texto da cena como está agora, salvo ou não. */
const lerDe = (c) => (rascunhos.get(`${c.id}:ler`) ?? c.ler ?? "").trim();
/** A conversa aceita até 2.000 letras: um texto longo vai em partes, sem cortar parágrafo no meio se der. */
function emPartes(texto, max = 1900) {
  const partes = [];
  let t = texto.trim();
  while (t.length > max) { const corte = [t.lastIndexOf("\n\n", max), t.lastIndexOf("\n", max), t.lastIndexOf(". ", max) + 1, t.lastIndexOf(" ", max)].find((i) => i > max / 3) || max; partes.push(t.slice(0, corte).trim()); t = t.slice(corte).trim(); }
  return [...partes, t].filter(Boolean);
}

function folha(c, qual, titulo, dica, ...acoes) {
  const k = `${c.id}:${qual}`, texto = rascunhos.get(k) ?? c[qual] ?? "", aberto = escrevendo.has(k) || !texto.trim();
  const escrever = () => { escrevendo.add(k); repintar(); document.querySelector(`[data-k="t${k}"]`)?.focus(); };
  return h("section", { classe: "folha folha-" + qual, chave: "f" + qual },
    h("div", { classe: "linha" }, h("h3", { classe: "cresce" }, titulo), texto.trim() && [aberto ? botao("Pronto", () => { salvar(); escrevendo.delete(k); repintar(); }, { classe: "pequeno" }) : botao("Escrever", escrever, { classe: "pequeno" }), acoes]),
    aberto ? h("textarea", { chave: "t" + k, rows: qual === "ler" ? 3 : 6, valor: texto, placeholder: dica, "aria-label": titulo, onfocus: () => escrevendo.add(k),
      oninput: (e) => { const tinha = !!(rascunhos.get(k) ?? c[qual] ?? "").trim(); escrevendo.add(k); rascunhos.set(k, e.target.value); clearTimeout(relogio); relogio = setTimeout(salvar, 700); if (tinha !== !!e.target.value.trim()) repintar(); }, onblur: () => rascunhos.size && salvar() })
      : h("div", { classe: "pergaminho", chave: "p" + k, title: "Clique para escrever", onclick: (e) => { if (!e.target.closest("a") && !String(getSelection())) escrever(); } }, markdown(texto)));
}

/* ---------- Criar e pôr coisas ---------- */

export async function novaCena(irPara) {
  const nome = await perguntar("Nova cena", "Como ela se chama? Por exemplo: A chegada na vila", "", "Criar e escrever");
  if (!nome) return;
  const lista = emOrdem(), ato = (doc("cena", aberta) || lista.at(-1))?.ato ?? 1, id = novoId();
  if (!gravar("cena", id, { nome, ato, ordem: Math.max(-1, ...lista.map((c) => c.ordem || 0)) + 1, titulo: "", particulas: "nenhuma", ambientes: [], ler: "", notas: "", npcs: [], tesouros: [] })) return;
  aberta = id;
  escrevendo.clear();
  irPara("cenas");
  document.querySelector(`[data-k="t${id}:ler"]`)?.focus();
}

/** Escolher entre o que já existe, ou trazer algo novo. Devolve o número, ou nada. */
const escolherUm = (titulo, dica, novos, lista) => dialogo(titulo, (fechar) => h("div", { classe: "secoes" }, h("p", { classe: "dica" }, dica),
  h("div", { classe: "linha" }, novos.map(([rotulo, f]) => botao(rotulo, async () => { const id = await f(); if (id != null) fechar(id); }, { classe: "principal" }))),
  lista.length > 0 && [h("h3", null, "Ou use o que já está na mesa"), h("div", { classe: "escolhas com-foto" }, lista.map((x) => h("button", { type: "button", onclick: () => fechar(x.id) }, x.foto, h("span", null, h("b", null, x.nome), x.nota && h("small", null, x.nota)))))]), { classe: "medio" });

async function enviarImagem() {
  const [f] = await escolherArquivos("image/*");
  if (!f) return;
  try {
    avisar("Enviando a imagem…", 2000);
    const id = novoId();
    gravar("imagem", id, { nome: f.name.replace(/\.\w+$/, ""), tipo: "Cena", ...(await subirImagem(f, { retrato: true })) });
    return id;
  } catch (e) { avisar(e.message); }
}
async function porImagem(id) {
  const nova = await escolherUm("Imagem ou mapa da cena", "É o que os jogadores veem quando a cena começa. No mapa dá para mover as peças e lutar.", [["Gerar um mapa", gerarMapa], ["Enviar um mapa", novoMapa], ["Enviar uma imagem", enviarImagem]],
    todos("imagem").filter((i) => ["Mapa", "Cena"].includes(i.tipo)).sort((a, b) => (b.tipo === "Mapa") - (a.tipo === "Mapa")).map((i) => ({ id: i.id, nome: i.nome, nota: i.tipo === "Mapa" ? "mapa" : "imagem", foto: imagem(i.mini ?? i.arquivo, "") })));
  if (nova != null) mudar(id, { imagem: nova });
}
async function porMusica(id) {
  const nova = await escolherUm("Música da cena", "Começa a tocar para todos junto com a cena.", [["Enviar músicas", novoClima]], todos("clima").map((c) => ({ id: c.id, nome: c.nome, nota: (c.faixas || []).length === 1 ? "1 faixa" : `${(c.faixas || []).length} faixas` })));
  if (nova != null) mudar(id, { clima: nova });
}
async function porPersonagem(id) {
  const ja = doc("cena", id)?.npcs || [], novo = await escolherUm("Personagem do mestre", "Quem os jogadores encontram aqui. Só você vê os segredos.", [["Criar um personagem", () => editarNpc(null)]],
    todos("npc").filter((n) => !ja.includes(n.id)).map((n) => ({ id: n.id, nome: n.nome, nota: n.papel, foto: rosto(rostoDe(n), n.nome) })));
  if (novo != null) mudar(id, { npcs: [...(doc("cena", id)?.npcs || []), novo] });
}
const porTesouro = (id) => dialogoTesouro(null, { guardar: (t) => { mudar(id, { tesouros: [...(doc("cena", id)?.tesouros || []), { id: novoId(), ...t }] }); avisar("O tesouro está guardado na cena. Os jogadores ainda não sabem dele."); } });
/** Entregou tudo: sai da cena. Sobrou algo sem dono: fica só o resto. */
const abrirTesouro = (id, t) => dialogoTesouro(null, { tesouro: t, mudou: (resto) => mudar(id, { tesouros: (doc("cena", id)?.tesouros || []).flatMap((x) => (x.id !== t.id ? [x] : resto ? [{ id: t.id, ...resto }] : [])) }) });

/* ---------- Começar ---------- */

const tipoDaImagem = (c) => (c.imagem != null ? doc("imagem", c.imagem)?.tipo : null);
export async function comecarCena(id) {
  salvar();
  const c = doc("cena", id);
  if (!c) return;
  const tipo = tipoDaImagem(c), texto = c.ler?.trim() || "";
  if (tipo === "Mapa") await mostrarMapa(c.imagem);
  else if (tipo) mostrarImagem(c.imagem);
  else if (texto || c.titulo) comPalco({ modo: "texto", texto });
  else {
    comPalco({ modo: "nada" });
    avisar("A cena começou, mas ainda não tem nada para os jogadores verem. Ponha uma imagem, um mapa ou o texto para ler.", 6000);
  }
  gravar("palco", 0, { cena: id, titulo: c.titulo || "", particulas: c.particulas || "nenhuma" });
  if (c.clima != null) tocarClima(c.clima);
  porAmbientes(c.ambientes || []);
  if (c.efeito != null) tocarEfeito(c.efeito);
}
/** A cena que vem depois da que está no ar; sem nenhuma no ar, a primeira. */
export function cenaSeguinte() {
  const lista = emOrdem(), onde = lista.findIndex((c) => c.id === palco().cena);
  return lista[onde + 1] || null;
}
export function proximaCena(irPara) {
  const c = cenaSeguinte();
  return c ? iniciar(c.id, irPara) : avisar("Esta é a última cena. Escreva a próxima na aba Aventura.");
}
/** Um botão só: mostra o que a cena traz, com tudo já marcado, e começa. O mapa novo aparece na hora para todos. */
export async function iniciar(id, irPara) {
  salvar();
  const c = todos("cena").find((x) => x.id === id);
  if (!c) return;
  const ler = c.ler?.trim() || "", tipo = tipoDaImagem(c), chegam = tipo === "Mapa" ? faltamNoMapa(c.imagem).length : 0, lutas = todos("encontro").filter((e) => e.cena === c.id);
  let texto = !!(ler && tipo), grupo = chegam > 0, luta = lutas.length === 1 && !doc("combate", 0) ? lutas[0].id : null;
  const foi = await dialogo(c.nome, (fechar) => h("div", { classe: "secoes" },
    h("p", null, oQueAcontece(c)),
    ler && h("div", { classe: "pergaminho" }, markdown(ler)),
    doc("combate", 0) && h("p", { classe: "dica" }, "A luta que está aberta continua. Encerre-a antes, se já acabou."),
    ler && tipo && chave("Pôr este texto na conversa, para todos", texto, (v) => (texto = v)),
    chegam > 0 && chave(chegam === 1 ? "Pôr 1 personagem na entrada do mapa" : `Pôr os ${chegam} personagens na entrada do mapa`, grupo, (v) => (grupo = v)),
    !doc("combate", 0) && (lutas.length === 1 ? chave(`Já começar a luta: ${lutas[0].nome}`, true, (v) => (luta = v ? lutas[0].id : null))
      : lutas.length > 1 && campo("Já começar uma luta?", escolha("", [["", "Não, só a cena"], ...lutas.map((e) => [e.id, e.nome])], (v) => { luta = v === "" ? null : +v; }))),
    h("div", { classe: "dialogo-botoes" }, botao("Agora não", () => fechar()), botao("Começar", () => fechar(true), { classe: "principal", autofocus: true }))));
  if (!foi || !doc("cena", c.id)) return;
  aberta = c.id;
  if (grupo) porGrupo(c.imagem);
  await comecarCena(c.id);
  if (palco().escondido) gravar("palco", 0, { escondido: false });
  if (texto) for (const t of emPartes(ler)) enviar({ tipo: "conversar", texto: t, para: null, como: null });
  if (luta != null) return comecarEncontro(luta, irPara);
  if (tipo === "Mapa") irPara("mapa", c.imagem); else irPara("cenas");
}
function oQueAcontece(c) {
  const tipo = tipoDaImagem(c), nome = doc("imagem", c.imagem)?.nome, musica = doc("clima", c.clima)?.nome;
  const ve = tipo === "Mapa" ? `o mapa “${nome}”` : tipo ? `a imagem “${nome}”` : lerDe(c) ? "o texto para ler" : c.titulo ? `o título “${c.titulo}”` : null;
  return `${ve ? `Ao começar, os jogadores veem ${ve}` : "Ainda não há nada para os jogadores verem: ponha uma imagem, um mapa ou o texto para ler"}${musica ? `, e toca “${musica}”` : ""}.`;
}

/* ---------- A página ---------- */

const linha = (chave, foto, nome, nota, ...botoes) => h("li", { chave, classe: "linha" }, foto, h("span", { classe: "cresce" }, h("b", null, nome), nota && h("small", null, nota)), botoes);

function oQueTem(c, irPara) {
  const img = doc("imagem", c.imagem), clima = doc("clima", c.clima), npcs = (c.npcs || []).map((n) => doc("npc", n)).filter(Boolean), lutas = todos("encontro").filter((e) => e.cena === c.id), tesouros = c.tesouros || [];
  const tem = [
    ...lutas.map((e) => linha("e" + e.id, icone("espadas"), e.nome, resumoDoCombate(e), botao("Começar a luta", () => { salvar(); comecarEncontro(e.id, irPara); }, { classe: "ouro" }), botaoIcone("engrenagem", `Mudar o combate ${e.nome}`, () => editarCombate(e.id)))),
    img && linha("img", icone(img.tipo === "Mapa" ? "mapa" : "cena"), img.nome, img.tipo === "Mapa" ? "mapa" : "imagem", img.tipo === "Mapa" ? botao("Abrir o mapa", () => irPara("mapa", c.imagem)) : botao("Mostrar", () => mostrarImagem(c.imagem, c.titulo || "")),
      botaoIcone("engrenagem", "Trocar a imagem ou o mapa", () => porImagem(c.id)), botaoIcone("lixo", "Tirar da cena", () => mudar(c.id, { imagem: null }))),
    ...npcs.map((n) => linha("n" + n.id, rosto(rostoDe(n), n.nome), n.nome, n.papel, botao("Falar como", () => { encarnar(n.nome_publico || n.nome); avisar(`O que você escrever na conversa sai como ${n.nome_publico || n.nome}.`); }), botaoIcone("engrenagem", `Ver e mudar ${n.nome}`, () => editarNpc(n.id)), botaoIcone("lixo", `Tirar ${n.nome} da cena`, () => mudar(c.id, { npcs: c.npcs.filter((x) => x !== n.id) })))),
    ...tesouros.map((t) => linha("t" + t.id, icone("bolsa"), "Tesouro", resumoDoTesouro(t), botao("Entregar", () => abrirTesouro(c.id, t)), botaoIcone("lixo", "Tirar o tesouro da cena", async () => { if (await confirmar("Tirar o tesouro", "Ele sai desta cena.", "Tirar")) mudar(c.id, { tesouros: (doc("cena", c.id).tesouros || []).filter((x) => x.id !== t.id) }); }))),
    clima && linha("som", icone("som"), clima.nome, "música", botao("Tocar", () => tocarClima(c.clima)), botaoIcone("engrenagem", "Trocar a música", () => porMusica(c.id)), botaoIcone("lixo", "Tirar da cena", () => mudar(c.id, { clima: null }))),
  ].filter(Boolean);
  const por = (ic, rotulo, f) => h("button", { type: "button", classe: "botao com-icone", onclick: f }, icone(ic, 18), h("span", null, rotulo));
  return h("section", { classe: "secoes na-cena", chave: "tem" }, h("h3", null, "Nesta cena"),
    tem.length ? h("ul", { classe: "simples" }, tem) : h("p", { classe: "dica" }, "Só o texto, por enquanto. Ponha o que a cena usa:"),
    h("div", { classe: "linha por", role: "group", "aria-label": "Pôr nesta cena" }, por("espadas", "Combate", () => editarCombate(null, c.id)), !img && por("mapa", "Imagem ou mapa", () => porImagem(c.id)), por("gente", "Personagem", () => porPersonagem(c.id)), por("bolsa", "Tesouro", () => porTesouro(c.id)), !clima && por("som", "Música", () => porMusica(c.id))));
}

function maisOpcoes(c, lista) {
  const ambientes = todos("ambiente"), i = lista.indexOf(c), irmas = lista.filter((x) => (x.ato || 0) === (c.ato || 0)), onde = irmas.indexOf(c);
  const trocar = (d) => { const nova = [...irmas]; [nova[onde], nova[onde + d]] = [nova[onde + d], nova[onde]]; nova.forEach((x, n) => (x.ordem || 0) !== n && mudar(x.id, { ordem: n })); };
  return h("details", { classe: "mais-opcoes", chave: "mais" }, h("summary", null, "Mais opções"), h("div", { classe: "secoes" }, h("div", { classe: "grade-campos" },
    campo("Título na tela dos jogadores", h("input", { valor: c.titulo || "", maxlength: 120, placeholder: "Vazio: não aparece", onchange: (e) => mudar(c.id, { titulo: e.target.value.trim() }) })),
    campo("Ato (0 é o prólogo)", h("input", { type: "number", min: 0, max: 99, valor: c.ato ?? 1, onchange: (e) => mudar(c.id, { ato: Math.max(0, Math.trunc(+e.target.value) || 0), ordem: 999 }) })),
    campo("No ar", escolha(c.particulas || "nenhuma", [["nenhuma", "Nada"], ["neve", "Neve"], ["brasas", "Brasas"], ["nevoa", "Névoa"]], (v) => mudar(c.id, { particulas: v }))),
    todos("efeito").length > 0 && campo("Som ao começar", escolha(c.efeito ?? "", [["", "Nenhum"], ...todos("efeito").map((e) => [e.id, e.nome])], (v) => mudar(c.id, { efeito: v === "" ? null : +v })))),
    ambientes.length > 0 && h("fieldset", null, h("legend", null, "Sons de fundo"), h("div", { classe: "marcas" }, ambientes.map((a) => h("label", { classe: "opcao" }, h("input", { type: "checkbox", marcado: (c.ambientes || []).some((x) => x[0] === a.id), onchange: (e) => mudar(c.id, { ambientes: e.target.checked ? [...(c.ambientes || []), [a.id, a.volume ?? 0.6]] : (c.ambientes || []).filter((x) => x[0] !== a.id) }) }), h("span", null, a.nome))))),
    h("div", { classe: "linha" }, botao("Mover para cima", () => trocar(-1), { classe: "pequeno", disabled: onde < 1 }), botao("Mover para baixo", () => trocar(1), { classe: "pequeno", disabled: onde >= irmas.length - 1 }),
      botao("Apagar a cena", async () => {
        const lutas = todos("encontro").filter((e) => e.cena === c.id);
        if (!(await confirmar("Apagar a cena", `“${c.nome}” some para sempre, com o texto${lutas.length ? " e os combates dela" : ""}. Mapas, personagens e músicas continuam na mesa.`, "Apagar"))) return;
        for (const k of ["ler", "notas"]) rascunhos.delete(`${c.id}:${k}`);
        aberta = (lista[i + 1] || lista[i - 1])?.id ?? null;
        remover(["cena", c.id], ...lutas.map((e) => ["encontro", e.id]));
      }, { classe: "pequeno perigo" }))));
}

export function abaCenas(refazer, irPara) {
  repintar = refazer;
  const lista = emOrdem(), ativa = doc("palco", 0)?.cena, c = lista.find((x) => x.id === aberta) || lista.find((x) => x.id === ativa) || lista[0];
  const passos = guia(refazer, irPara, { escrever: () => novaCena(irPara), combate: () => c && editarCombate(null, c.id), mapa: () => c && porImagem(c.id), comecar: () => c && iniciar(c.id, irPara) });
  if (!c) return [passos, vazio("A aventura é feita de cenas: a chegada na vila, uma conversa, uma emboscada. Cada uma é uma página onde você escreve a história e junta o combate, o mapa e quem aparece.",
    h("div", { classe: "pilha linha" }, botao("Escrever a primeira cena", () => novaCena(irPara), { classe: passos ? "" : "principal" }), botao("Importar a campanha", () => irPara("ajustes"))))];
  const proxima = lista[lista.indexOf(c) + 1], atos = [...Map.groupBy(lista, (x) => x.ato || 0)], abrir = (id) => { salvar(); escrevendo.clear(); aberta = id; refazer(); };
  return [passos, h("div", { classe: "duas leitura cenas", chave: "cenas" },
    h("section", null, botao("Nova cena", () => novaCena(irPara)),
      atos.map(([ato, v]) => [atos.length > 1 && h("h3", null, ato ? `Ato ${ato}` : "Prólogo"), h("ul", { classe: "estante" }, v.map((x) => h("li", { chave: "c" + x.id }, h("button", { type: "button", "aria-current": x === c ? "true" : null, onclick: () => abrir(x.id) }, icone(x.id === ativa ? "play" : "cena"), h("span", null, x.nome, x.id === ativa && h("small", { classe: "selo" }, "agora"))))))])),
    h("section", { classe: "caixa pagina", chave: "v" + c.id },
      h("input", { classe: "nome-da-cena", chave: "nome", valor: c.nome, maxlength: 200, "aria-label": "Nome da cena", onchange: (e) => { const nome = e.target.value.trim(); if (nome) mudar(c.id, { nome }); else e.target.value = c.nome; } }),
      h("div", { classe: "linha", chave: "acoes" }, botao(c.id === ativa ? "Começar de novo" : "Começar esta cena", () => iniciar(c.id, irPara), { classe: "principal" }), proxima && botao(`Próxima: ${proxima.nome}`, () => abrir(proxima.id))),
      h("p", { classe: "dica", chave: "ve" }, oQueAcontece(c)),
      folha(c, "ler", "Ler para os jogadores", "O que eles veem, ouvem e sentem ao chegar. Leia em voz alta, ou mostre na tela deles.", botao("Mostrar", () => { salvar(); mostrarTexto(c.titulo || "", doc("cena", c.id).ler); avisar("O texto está na tela dos jogadores."); }, { classe: "pequeno", title: "Põe este texto na tela dos jogadores" })),
      folha(c, "notas", "Só para mim", "A sua história: o que está acontecendo de verdade, quem está aqui, os segredos e o que pode dar errado."),
      h("p", { classe: "dica", chave: "salva" }, "O texto se salva sozinho enquanto você escreve."),
      oQueTem(c, irPara), maisOpcoes(c, lista),
      h("div", { chave: "diario" }, campo("O que o grupo fez aqui? Vai para o Diário", h("input", { placeholder: "Escreva e aperte Enter", onkeydown: (e) => { if (e.key === "Enter" && e.target.value.trim()) { anotar(e.target.value.trim()); e.target.value = ""; avisar("Anotado no diário."); } } })))))];
}
