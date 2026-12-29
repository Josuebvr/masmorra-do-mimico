/* Ajustes da mesa: convite, regras, jogadores, importação e cópia de segurança. */

import { api, doc, enviar, gravar, gravarVarios, mesa } from "./conexao.js";
import { avisar, botao, campo, confirmar, corDe, dialogo, escolha, h } from "./base.js";
import { baixar } from "./mestre-diario.js";
import { importar } from "./importar.js";
import { escolherArquivos } from "./arquivos.js";

let convite = null;
export const linkDoConvite = (c) => `${location.origin}/mesa/?convite=${c}`;
export async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); avisar("Link copiado. Mande para os jogadores."); }
  catch { await dialogo("Link do convite", () => h("input", { valor: texto, readonly: true, onfocus: (e) => e.target.select() })); }
}

export function abaAjustes(refazer) {
  if (convite?.mesa !== mesa.id) {
    convite = { mesa: mesa.id };
    api("GET", "/api/mesas").then((r) => { convite.codigo = r.mesas.find((m) => m.id === mesa.id)?.convite; refazer(); }).catch(() => {});
  }
  const cfg = doc("config", 0) || {}, e = mesa.espaco, usado = e ? e.usado / 1048576 : 0;
  return h("div", { classe: "duas" },
    h("section", { classe: "secoes" },
      h("div", { classe: "caixa" }, h("h2", null, "Convidar jogadores"), h("p", { classe: "dica" }, "Quem abrir o link entra com a conta da comunidade, ou cria uma."),
        convite.codigo && h("code", { classe: "convite" }, linkDoConvite(convite.codigo)),
        h("div", { classe: "linha" }, botao("Copiar link", () => copiar(linkDoConvite(convite.codigo)), { classe: "principal", disabled: !convite.codigo }), botao("Trocar o link", async () => {
          if (!(await confirmar("Trocar o link", "O link antigo deixa de funcionar. Quem já entrou continua na mesa.", "Trocar"))) return;
          try { convite.codigo = (await api("POST", "/api/mesas/convite", { id: mesa.id })).convite; refazer(); } catch (x) { avisar(x.message); }
        }))),
      h("div", { classe: "caixa" }, h("h2", null, "Jogadores"), mesa.jogadores.length ? h("ul", { classe: "simples" }, mesa.jogadores.map((n) => h("li", { classe: "linha", chave: "j" + n }, h("span", { classe: "rosto mini" + (mesa.online.has(n) ? " aqui" : ""), estilo: { "--cor": corDe(n) } }, [...n][0]), h("span", { classe: "cresce" }, n),
        botao("Ver a tela", () => open(`/mesa/?ver=${encodeURIComponent(n)}#${mesa.id}`, "_blank"), { classe: "pequeno" }), botao("Tirar da mesa", async () => { if (await confirmar("Tirar da mesa", `${n} perde o acesso agora. A ficha continua com você.`, "Tirar")) enviar({ tipo: "expulsar", nome: n }); }, { classe: "pequeno perigo" })))) : h("p", { classe: "dica" }, "Ninguém entrou ainda.")),
      h("div", { classe: "caixa" }, h("h2", null, "Regras da mesa"),
        campo("Movimento dos jogadores", escolha(cfg.movimento || "vez", [["vez", "Livre fora de combate; em combate, só na própria vez"], ["livre", "Sempre livre"], ["travado", "Só o mestre move as peças"]], (v) => gravar("config", 0, { movimento: v }))),
        campo("Nível do grupo", h("input", { type: "number", min: 1, max: 20, valor: cfg.nivel || 1, onchange: (x) => gravar("config", 0, { nivel: Math.min(20, Math.max(1, +x.target.value || 1)) }) })))),
    h("section", { classe: "secoes" },
      h("div", { classe: "caixa" }, h("h2", null, "Trazer da Mesa do Mestre"), h("p", null, "Escolha a pasta do seu aplicativo. Cenas, mapas com névoa, fichas, NPCs, história e sons vêm para cá."), h("p", { classe: "dica" }, "É uma via só: o que mudar aqui não volta para o aplicativo."), botao("Escolher a pasta", importar, { classe: "principal" })),
      h("div", { classe: "caixa" }, h("h2", null, "Cópia de segurança"), h("p", { classe: "dica" }, "Guarda textos, fichas, mapas desenhados e história. Imagens, PDFs e sons não entram no arquivo."),
        h("div", { classe: "linha" }, botao("Baixar cópia", () => baixar(`${mesa.nome} ${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ mesa: mesa.nome, docs: [...mesa.docs].flatMap(([doc_, m]) => [...m].map(([id, campos]) => ({ doc: doc_, id, campos }))) }), "application/json")),
          botao("Voltar a uma cópia", async () => {
            const [f] = await escolherArquivos(".json");
            if (!f) return;
            let docs;
            try { docs = JSON.parse(await f.text()).docs.filter((d) => d.doc !== "combate"); } catch { return avisar("Esse arquivo não é uma cópia da mesa."); }
            if (!(await confirmar("Voltar a uma cópia", `${docs.length} itens voltam a ser como estavam na cópia. O que foi criado depois continua.`, "Voltar"))) return;
            for (let i = 0; i < docs.length; ) { const lote = []; for (let n = 0; i < docs.length && (n += JSON.stringify(docs[i]).length) < 400000 || !lote.length; ) lote.push(docs[i++]); gravarVarios(lote); }
            avisar("Cópia restaurada.");
          }))),
      e && h("div", { classe: "caixa" }, h("h2", null, "Espaço"), h("meter", { min: 0, max: e.total, value: e.usado }), h("p", { classe: "dica" }, `${usado.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} MB de ${(e.total / 1048576).toLocaleString("pt-BR")} MB, contado quando você abriu a mesa.`)),
      h("div", { classe: "caixa" }, h("h2", null, "Apagar a mesa"), h("p", { classe: "dica" }, "Some tudo, para todos, sem volta. Baixe uma cópia antes."), botao("Apagar esta mesa", async () => {
        const nome = await dialogo("Apagar a mesa", (fechar) => h("form", { onsubmit: (x) => { x.preventDefault(); fechar(x.target.elements[0].value.trim()); } }, campo(`Digite “${mesa.nome}” para confirmar`, h("input", { autocomplete: "off" })), h("div", { classe: "dialogo-botoes" }, botao("Cancelar", () => fechar()), h("button", { classe: "botao perigo" }, "Apagar para sempre"))));
        if (nome == null) return;
        if (nome !== mesa.nome) return avisar("O nome não confere. Nada foi apagado.");
        try { await api("POST", "/api/mesas/apagar", { id: mesa.id }); location.href = "/mesa/"; } catch (x) { avisar(x.message); }
      }, { classe: "perigo" }))));
}
