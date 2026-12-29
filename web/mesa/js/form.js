/* Formulário para criar e editar qualquer documento do mestre, a partir de uma lista de campos. */

import { doc, gravar, remover } from "./conexao.js";
import { botao, campo, chave, confirmar, dialogo, escolha, h, novoId } from "./base.js";

/** campos: [nome, rótulo, tipo, extra]. Tipos: texto, area, numero, sim, escolha, varios. */
export function formulario(titulo, campos, valores, { acao = "Salvar", apagar } = {}) {
  return dialogo(titulo, (fechar) => {
    const v = structuredClone(valores);
    const muda = (k) => (x) => (v[k] = x);
    const um = ([k, rotulo, tipo = "texto", extra = {}]) => {
      switch (tipo) {
        case "area": return campo(rotulo, h("textarea", { rows: extra.linhas || 4, valor: extra.ler ? extra.ler(v[k]) : v[k] || "", placeholder: extra.dica, oninput: (e) => muda(k)(extra.escrever ? extra.escrever(e.target.value) : e.target.value) }), "largo");
        case "numero": return campo(rotulo, h("input", { type: "number", step: "any", valor: v[k] ?? "", ...extra, oninput: (e) => muda(k)(e.target.value === "" ? extra.vazio ?? 0 : +e.target.value) }));
        case "sim": return h("div", { classe: "largo" }, chave(rotulo, v[k], muda(k)));
        case "escolha": return campo(rotulo, escolha(v[k] ?? "", extra.lista, (x) => muda(k)(x === "" ? null : extra.numero ? +x : x)));
        case "varios": return h("fieldset", { classe: "largo" }, h("legend", null, rotulo), h("div", { classe: "marcas" }, extra.lista.map(([id, nome]) => chave(nome, (v[k] || []).includes(id), (sim) => (v[k] = sim ? [...(v[k] || []), id] : v[k].filter((x) => x !== id))))));
        case "livre": return h("div", { classe: "largo" }, extra(v));
        default: return campo(rotulo, h("input", { valor: v[k] ?? "", ...extra, oninput: (e) => muda(k)(e.target.value) }), extra.largo ? "largo" : "");
      }
    };
    return h("form", { classe: "grade-campos", onsubmit: (e) => { e.preventDefault(); fechar(v); } }, campos.filter(Boolean).map(um),
      h("div", { classe: "dialogo-botoes largo" },
        apagar && botao("Apagar", async () => { if (await confirmar("Apagar", `“${valores.nome || valores.titulo || "Este item"}” some para sempre.`, "Apagar")) { fechar(); apagar(); } }, { classe: "perigo esquerda" }),
        botao("Cancelar", () => fechar()), h("button", { classe: "botao principal" }, acao)));
  }, { classe: "medio" });
}

/** Cria (sem `id`) ou edita um documento. Devolve o número dele se foi salvo. */
export async function editarDoc(tipo, id, titulo, campos, padrao = {}) {
  const atual = id != null ? doc(tipo, id) || {} : padrao;
  const v = await formulario(titulo, campos, atual, { acao: id != null ? "Salvar" : "Criar", apagar: id != null ? () => remover([tipo, id]) : null });
  if (!v) return null;
  const numero = id ?? novoId();
  // Só vai o que mudou: o resto pode ter sido alterado por um jogador enquanto isso.
  gravar(tipo, numero, id != null ? Object.fromEntries(Object.entries(v).filter(([k, x]) => JSON.stringify(x) !== JSON.stringify(atual[k]))) : v);
  return numero;
}
