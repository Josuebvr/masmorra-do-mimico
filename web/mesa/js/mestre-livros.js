/* Biblioteca: PDFs, textos e imagens. Nada aparece para os jogadores antes de o mestre entregar. */

import { gravar, mesa, remover, todos } from "./conexao.js";
import { avisar, botao, botaoIcone, chave, confirmar, dialogo, h, icone, markdown, normal, novoId, vazio } from "./base.js";
import { escolherArquivos, imagem, subir, subirImagem } from "./arquivos.js";
import { abrirPdf } from "./pdf.js";
import { mostrarImagem, mostrarPagina, mostrarTexto } from "./palco.js";
import { editarDoc } from "./form.js";
import { abaSons } from "./mestre-som.js";

export const verParte = (p) => { parte = p; };
let parte = "textos", lendo = null, busca = "";

function entregar(tipo, d) {
  const nome = d.nome || d.titulo;
  dialogo(`Entregar “${nome}”`, (fechar) => {
    let para = Array.isArray(d.para) ? [...d.para] : d.para;
    const corpo = h("div", { classe: "marcas" });
    const pintar = () => corpo.replaceChildren(chave("Todos os jogadores", para === "todos", (v) => { para = v ? "todos" : []; pintar(); }), ...(para === "todos" ? [] : mesa.jogadores.map((j) => chave(j, (para || []).includes(j), (v) => (para = v ? [...(para || []), j] : para.filter((x) => x !== j))))));
    pintar();
    return [h("p", { classe: "dica" }, "Fica na biblioteca de quem você marcar, para abrir quando quiser."), corpo,
      h("div", { classe: "dialogo-botoes" }, botao("Salvar", () => { gravar(tipo, d.id, { para: para?.length ? para : null }); fechar(); }, { classe: "principal" }))];
  });
}
const selo = (d) => d.para && h("small", { classe: "selo" }, d.para === "todos" ? "com todos" : `com ${d.para.join(", ")}`);
const editarTexto = (id) => editarDoc("texto", id, id != null ? "Texto" : "Novo texto", [["titulo", "Título"], ["grupo", "Grupo"], ["corpo", "Texto", "area", { linhas: 18, dica: "Aceita # títulos, **negrito**, listas e tabelas." }]], { titulo: "", grupo: "Meus textos", corpo: "" });

function textos(refazer) {
  const b = normal(busca), lista = todos("texto").filter((t) => !b || normal(t.titulo + " " + t.corpo).includes(b)), t = lista.find((x) => x.id === lendo) || lista[0];
  return h("div", { classe: "duas leitura" },
    h("section", null, h("div", { classe: "linha" }, h("input", { type: "search", placeholder: "Procurar nos textos", "aria-label": "Procurar nos textos", valor: busca, oninput: (e) => { busca = e.target.value; refazer(); } }), botao("Novo", async () => { lendo = (await editarTexto(null)) || lendo; refazer(); })),
      [...Map.groupBy(lista, (x) => x.grupo || "Textos")].map(([g, v]) => [h("h3", null, g), h("ul", { classe: "estante" }, v.map((x) => h("li", { chave: "t" + x.id }, h("button", { type: "button", "aria-current": x === t ? "true" : null, onclick: () => { lendo = x.id; refazer(); } }, icone("ficha"), h("span", null, x.titulo, selo(x))))))])),
    t ? h("section", { classe: "caixa", chave: "l" + t.id }, h("div", { classe: "linha" }, h("h2", { classe: "cresce" }, t.titulo), botao("Mostrar na tela", () => mostrarTexto(t.titulo, t.corpo)), botao("Entregar", () => entregar("texto", t)), botaoIcone("engrenagem", "Editar", () => editarTexto(t.id))),
      h("div", { classe: "pergaminho", title: "Selecione um trecho para mostrar só ele" }, markdown(t.corpo || "")),
      botao("Mostrar só o trecho selecionado", () => { const s = String(getSelection()).trim(); s ? mostrarTexto("", s) : avisar("Selecione um trecho do texto primeiro."); }))
      : vazio("Escreva aqui as cartas, os livros e as regras que o grupo vai ler. A história você escreve em Aventura."));
}
function documentos() {
  const lista = todos("arquivo");
  return [botao("Enviar PDFs", async () => {
    for (const f of await escolherArquivos("application/pdf,.pdf", true)) try { avisar(`Enviando ${f.name}…`, 2000); gravar("arquivo", novoId(), { nome: f.name.replace(/\.pdf$/i, ""), arquivo: await subir(f, f.name), mime: "application/pdf", pasta: "Documentos" }); } catch (e) { avisar(`${f.name}: ${e.message}`); }
  }, { classe: "principal" }),
    [...Map.groupBy(lista, (a) => a.pasta || "Documentos")].map(([p, v]) => [h("h3", null, p), h("ul", { classe: "estante" }, v.map((a) => h("li", { chave: "a" + a.id, classe: "linha" },
      h("button", { type: "button", classe: "cresce", onclick: () => abrirPdf(a.arquivo, a.nome, (blob, n, l, al) => mostrarPagina(a.arquivo, a.nome, blob, n, l, al)) }, icone("livro"), h("span", null, a.nome, selo(a))), botao("Entregar", () => entregar("arquivo", a)),
      botaoIcone("lixo", "Apagar", async () => { if (await confirmar("Apagar PDF", `“${a.nome}” sai da mesa.`, "Apagar")) remover(["arquivo", a.id]); }))))]),
    !lista.length && vazio("Envie os PDFs da campanha. Você lê aqui e mostra uma página por vez, ou entrega o arquivo inteiro.")];
}
function imagens() {
  const lista = todos("imagem").filter((i) => i.tipo !== "Mapa");
  return [botao("Enviar imagens", async () => {
    for (const f of await escolherArquivos("image/*", true)) try { avisar(`Enviando ${f.name}…`, 2000); gravar("imagem", novoId(), { nome: f.name.replace(/\.\w+$/, ""), tipo: "Cena", ...(await subirImagem(f, { retrato: true })) }); } catch (e) { avisar(`${f.name}: ${e.message}`); }
  }, { classe: "principal" }),
    h("ul", { classe: "galeria" }, lista.map((i) => h("li", { chave: "i" + i.id }, h("button", { type: "button", title: "Ver inteira", onclick: () => dialogo(i.nome, () => imagem(i.arquivo, i.nome, "inteira"), { classe: "grande" }) }, imagem(i.mini ?? i.arquivo, i.nome)), h("b", null, i.nome), selo(i),
      h("div", { classe: "linha" }, botao("Mostrar", () => mostrarImagem(i.id, i.nome_publico || "")), botaoIcone("gente", "Entregar aos jogadores", () => entregar("imagem", i)),
        botaoIcone("engrenagem", "Editar", () => editarDoc("imagem", i.id, "Imagem", [["nome", "Nome"], ["nome_publico", "Nome que os jogadores leem"], ["tipo", "Tipo", "escolha", { lista: ["Cena", "Retrato", "Documento", "Mapa"] }], ["ato", "Ato", "numero"], ["notas", "Notas", "area"]])))))),
    !lista.length && vazio("Envie cenários, retratos e documentos para mostrar durante o jogo.")];
}
export function abaLivros(refazer) {
  return [h("nav", { classe: "subabas", role: "tablist" }, [["textos", "Textos"], ["documentos", "PDFs"], ["imagens", "Imagens"], ["sons", "Sons"]].map(([k, t]) => h("button", { type: "button", role: "tab", "aria-selected": String(parte === k), onclick: () => { parte = k; refazer(); } }, t))),
    h("div", { chave: "b" + parte, classe: "secoes" }, { textos, documentos, imagens, sons: abaSons }[parte](refazer))];
}
