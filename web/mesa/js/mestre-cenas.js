/* A primeira aba: as cenas da campanha. Um clique troca a imagem, a música e os ambientes para todos. */

import { doc, gravar, todos } from "./conexao.js";
import { avisar, botao, botaoIcone, campo, h, icone, markdown, vazio } from "./base.js";
import { comPalco, mostrarImagem, mostrarMapa } from "./palco.js";
import { porAmbientes, tocarClima, tocarEfeito } from "./mestre-som.js";
import { ajustarEncontro, comecarEncontro } from "./mestre-combate.js";
import { editarDoc } from "./form.js";
import { anotar } from "./mestre-diario.js";
import { guia } from "./guia.js";

let aberta = null;
const nada = [["", "Nenhum"]];
const editarCena = (id) => editarDoc("cena", id, id != null ? "Cena" : "Nova cena", [["nome", "Nome"], ["ato", "Ato", "numero"], ["ordem", "Ordem", "numero"], ["titulo", "Título que aparece na tela"],
  ["imagem", "Imagem ou mapa", "escolha", { numero: true, lista: [["", "Nenhuma"], ...todos("imagem").map((i) => [i.id, `${i.nome}${i.tipo === "Mapa" ? " (mapa)" : ""}`])] }], ["clima", "Música", "escolha", { numero: true, lista: [["", "Não mudar"], ...todos("clima").map((c) => [c.id, c.nome])] }], ["efeito", "Efeito ao começar", "escolha", { numero: true, lista: [...nada, ...todos("efeito").map((e) => [e.id, e.nome])] }], ["particulas", "Partículas", "escolha", { lista: [["nenhuma", "Nenhuma"], ["neve", "Neve"], ["brasas", "Brasas"], ["nevoa", "Névoa"]] }],
  ["a", "", "livre", (v) => h("fieldset", null, h("legend", null, "Ambientes"), h("div", { classe: "marcas" }, todos("ambiente").map((a) => h("label", { classe: "opcao" }, h("input", { type: "checkbox", marcado: (v.ambientes || []).some((x) => x[0] === a.id), onchange: (e) => (v.ambientes = e.target.checked ? [...(v.ambientes || []), [a.id, a.volume ?? 0.6]] : v.ambientes.filter((x) => x[0] !== a.id)) }), h("span", null, a.nome)))))],
  ["notas", "Notas", "area", { linhas: 8 }]], { nome: "", ato: 1, ordem: todos("cena").length, particulas: "nenhuma", ambientes: [] });

export async function comecarCena(id) {
  const c = doc("cena", id);
  if (!c) return;
  const img = c.imagem != null ? doc("imagem", c.imagem) : null;
  if (img?.tipo === "Mapa") await mostrarMapa(c.imagem);
  else if (img) mostrarImagem(c.imagem);
  // Sem imagem nem mapa, entra o título sozinho.
  else comPalco({ modo: "texto", texto: "" });
  gravar("palco", 0, { cena: id, titulo: c.titulo || "", particulas: c.particulas || "nenhuma" });
  if (c.clima != null) tocarClima(c.clima);
  porAmbientes(c.ambientes || []);
  if (c.efeito != null) tocarEfeito(c.efeito);
}

export function abaCenas(refazer, irPara) {
  const lista = todos("cena", (a, b) => (a.ato || 0) - (b.ato || 0) || (a.ordem || 0) - (b.ordem || 0)), ativa = doc("palco", 0)?.cena;
  const c = lista.find((x) => x.id === aberta) || lista.find((x) => x.id === ativa) || lista[0];
  const passos = guia(refazer, irPara);
  if (!c) return [passos, vazio("Uma cena junta imagem, música, ambientes e notas. Um clique leva a mesa inteira para ela.", h("div", { classe: "pilha linha" }, botao("Criar cena", () => editarCena(null), { classe: passos ? "" : "principal" }), botao("Importar a campanha", () => irPara("ajustes"))))];
  const i = lista.indexOf(c), img = doc("imagem", c.imagem), encontros = todos("encontro").filter((e) => e.cena === c.id);
  return [passos, h("div", { classe: "duas leitura", chave: "cenas" },
    h("section", null, botao("Nova cena", () => editarCena(null)),
      [...Map.groupBy(lista, (x) => x.ato || 0)].map(([ato, v]) => [h("h3", null, ato ? `Ato ${ato}` : "Prólogo"), h("ul", { classe: "estante" }, v.map((x) => h("li", { chave: "c" + x.id }, h("button", { type: "button", "aria-current": x === c ? "true" : null, onclick: () => { aberta = x.id; refazer(); } }, icone(x.id === ativa ? "play" : "cena"), h("span", null, x.nome)))))])),
    h("section", { classe: "caixa", chave: "v" + c.id }, h("div", { classe: "linha" }, h("h2", { classe: "cresce" }, c.nome), botaoIcone("engrenagem", "Editar cena", () => editarCena(c.id))),
      h("div", { classe: "linha" }, botao(c.id === ativa ? "Começar de novo" : "Começar esta cena", () => comecarCena(c.id), { classe: "principal" }), lista[i + 1] && botao(`Próxima: ${lista[i + 1].nome}`, () => { aberta = lista[i + 1].id; refazer(); }),
        img?.tipo === "Mapa" && botao("Abrir o mapa", () => irPara("mapa", c.imagem))),
      h("p", { classe: "dica" }, [img && `Imagem: ${img.nome}`, c.clima != null && `Música: ${doc("clima", c.clima)?.nome || "?"}`, (c.ambientes || []).length > 0 && `Ambientes: ${c.ambientes.map(([a]) => doc("ambiente", a)?.nome).filter(Boolean).join(", ")}`].filter(Boolean).join(" · ") || "Sem imagem nem música."),
      encontros.map((e) => h("div", { classe: "linha", chave: "e" + e.id }, botao(`Começar a luta: ${e.nome}`, () => comecarEncontro(e.id, irPara), { classe: "ouro" }), botaoIcone("engrenagem", `Ajustar ${e.nome} antes`, () => ajustarEncontro(e.id, irPara)))),
      h("div", { classe: "pergaminho" }, markdown(c.notas || "*Sem notas.*")),
      campo("Anotar no diário", h("input", { placeholder: "O que o grupo fez aqui? Enter guarda.", onkeydown: (e) => { if (e.key === "Enter" && e.target.value.trim()) { anotar(e.target.value.trim()); e.target.value = ""; avisar("Anotado no diário."); } } }))))];
}
