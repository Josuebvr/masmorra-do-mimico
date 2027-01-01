/* Ajustes da mesa: convite, regras, jogadores, importação e cópia de segurança. */

import { api, doc, emitir, enviar, gravar, gravarVarios, mesa } from "./conexao.js";
import { avisar, botao, campo, chave, confirmar, corDe, dialogo, escolha, h, obra, perguntar } from "./base.js";
import { baixar } from "./mestre-diario.js";
import { importar } from "./importar.js";
import { escolherArquivos } from "./arquivos.js";
import { carregarExemplo, temExemplo, tirarExemplo } from "./exemplo.js";
import { CREDITO } from "./prontos.js";

let convite = null;
async function codigoDoConvite() {
  if (convite?.mesa !== mesa.id || !convite.codigo) convite = { mesa: mesa.id, codigo: (await api("GET", "/api/mesas")).mesas.find((m) => m.id === mesa.id)?.convite };
  return convite.codigo;
}
/** O convite, de qualquer aba. */
export async function convidar() {
  let codigo;
  try { codigo = await codigoDoConvite(); } catch (e) { return avisar(e.message); }
  dialogo("Convidar jogadores", () => [h("p", { classe: "dica" }, "Mande este link. Quem abrir entra com a conta da comunidade, ou cria uma na hora."), h("code", { classe: "convite" }, linkDoConvite(codigo)),
    h("div", { classe: "dialogo-botoes" }, botao("Copiar link", () => copiar(linkDoConvite(codigo)), { classe: "principal" }))]);
}
export const linkDoConvite = (c) => `${location.origin}/mesa/?convite=${c}`;
export async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); avisar("Link copiado. Mande para os jogadores."); }
  catch { await dialogo("Link do convite", () => h("input", { valor: texto, readonly: true, onfocus: (e) => e.target.select() })); }
}

async function renomear() {
  const nome = await perguntar("Nome da mesa", "Como a mesa se chama", mesa.nome);
  if (!nome || nome === mesa.nome) return;
  try { mesa.nome = (await api("POST", "/api/mesas/nome", { id: mesa.id, nome })).nome; document.title = `${mesa.nome} · Masmorra do Mímico`; emitir("presenca"); avisar("Nome trocado. Os jogadores veem quando entrarem de novo."); } catch (x) { avisar(x.message); }
}
export function abaAjustes(refazer) {
  if (convite?.mesa !== mesa.id) {
    convite = { mesa: mesa.id };
    codigoDoConvite().then(refazer).catch(() => {});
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
      h("div", { classe: "caixa" }, h("h2", null, "A mesa"),
        h("div", { classe: "linha" }, h("span", { classe: "cresce" }, "Nome: ", h("b", null, mesa.nome)), botao("Mudar o nome", renomear, { classe: "pequeno" })),
        chave("Conferir as regras da luta", cfg.regras !== false, (v) => gravar("config", 0, { regras: v })),
        h("p", { classe: "dica" }, "O site conta ação, ação bônus, reação, distância, paredes e resistências. Quando algo não pode, você ainda pode permitir. Desligado, ninguém é barrado."),
        campo("Movimento dos jogadores", escolha(cfg.movimento || "vez", [["vez", "Livre fora de combate; em combate, na própria vez e até o deslocamento"], ["livre", "Sempre livre, sem limite"], ["travado", "Só o mestre move as peças"]], (v) => gravar("config", 0, { movimento: v }))),
        h("p", { classe: "dica" }, "Em combate, cada um anda no turno o deslocamento da ficha. Correr soma o deslocamento de novo. As regras de XP ficam em Gente, Nível e XP."),
        chave("Jogador sem personagem pode criar o próprio", cfg.criar_personagem !== false, (v) => gravar("config", 0, { criar_personagem: v })))),
    h("section", { classe: "secoes" },
      h("div", { classe: "caixa" }, h("h2", null, "Aventura de exemplo"), h("p", { classe: "dica" }, "Uma vila, uma torre alagada, três personagens, inimigos, mapas e sons, para ver tudo funcionando."),
        h("div", { classe: "linha" }, temExemplo() ? botao("Tirar o exemplo da mesa", tirarExemplo) : botao("Carregar o exemplo", carregarExemplo), cfg.guia_fechado && botao("Mostrar os primeiros passos", () => { gravar("config", 0, { guia_fechado: false }); avisar("Os primeiros passos estão em Aventura."); }))),
      h("div", { classe: "caixa" }, h("h2", null, "Trazer da Mesa do Mestre"), h("p", null, "Escolha a pasta do seu aplicativo. Cenas, mapas com névoa, fichas, NPCs, história e sons vêm para cá."), h("p", { classe: "dica" }, "É uma via só: o que mudar aqui não volta para o aplicativo."), botao("Escolher a pasta", importar, { classe: "principal" })),
      h("div", { classe: "caixa" }, h("h2", null, "Cópia de segurança"), h("p", { classe: "dica" }, "Guarda textos, fichas, mapas desenhados e história. Imagens, PDFs e sons não entram no arquivo."),
        h("div", { classe: "linha" }, botao("Baixar cópia", () => baixar(`${mesa.nome} ${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ mesa: mesa.nome, docs: [...mesa.docs].flatMap(([doc_, m]) => [...m].map(([id, campos]) => ({ doc: doc_, id, campos }))) }), "application/json")),
          botao("Voltar a uma cópia", async () => {
            const [f] = await escolherArquivos(".json");
            if (!f) return;
            let docs;
            try { docs = JSON.parse(await f.text()).docs.filter((d) => d.doc !== "combate"); } catch { return avisar("Esse arquivo não é uma cópia da mesa."); }
            if (!(await confirmar("Voltar a uma cópia", `${docs.length} itens voltam a ser como estavam na cópia. O que foi criado depois continua.`, "Voltar"))) return;
            for (let i = 0; i < docs.length; ) { const lote = []; for (let n = 0; i < docs.length && (n += JSON.stringify(docs[i]).length) < 400000 || !lote.length; ) lote.push(docs[i++]); if (!gravarVarios(lote)) return avisar("A conexão caiu no meio e parte da cópia não voltou. Tente de novo.", 7000); }
            avisar("Cópia restaurada.");
          }))),
      e && h("div", { classe: "caixa" }, h("h2", null, "Espaço"), h("meter", { min: 0, max: e.total, value: e.usado }), h("p", { classe: "dica" }, `${usado.toLocaleString("pt-BR", { maximumFractionDigits: 0 })} MB de ${(e.total / 1048576).toLocaleString("pt-BR")} MB, contado quando você abriu a mesa.`)),
      h("div", { classe: "caixa" }, h("h2", null, "Apagar a mesa"), h("p", { classe: "dica" }, "Some tudo, para todos, sem volta. Baixe uma cópia antes."), botao("Apagar esta mesa", async () => {
        const nome = await dialogo("Apagar a mesa", (fechar) => h("form", { onsubmit: (x) => { x.preventDefault(); fechar(x.target.elements[0].value.trim()); } }, campo(`Digite “${mesa.nome}” para confirmar`, h("input", { autocomplete: "off" })), h("div", { classe: "dialogo-botoes" }, botao("Cancelar", () => fechar()), h("button", { classe: "botao perigo" }, "Apagar para sempre"))));
        if (nome == null) return;
        if (nome !== mesa.nome) return avisar("O nome não confere. Nada foi apagado.");
        try { await api("POST", "/api/mesas/apagar", { id: mesa.id }); location.href = "/mesa/"; } catch (x) { avisar(x.message); }
      }, { classe: "perigo" })),
      h("small", null, CREDITO), obra()));
}
