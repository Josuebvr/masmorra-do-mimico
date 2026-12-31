/* Mesas online · Masmorra do Mímico
   Entrada, lista de mesas e a escolha entre a tela do mestre e a do jogador. */

import { api, conectar, mesa, ouvir, token } from "./conexao.js";
import { $, avisar, botao, botaoIcone, campo, confirmar, h, icone, obra } from "./base.js";
import { copiar, linkDoConvite } from "./ajustes.js";
import { telaJogador } from "./jogador.js";
import { telaMestre } from "./mestre.js";

const raiz = $("#raiz"), faixa = $("#sem-conexao");
const busca = new URLSearchParams(location.search);
let convite = busca.get("convite"), desmontar = null;

/* ---------- Entrar na conta ---------- */

function telaEntrada(criar = false, recado = "") {
  document.title = "Mesas · Masmorra do Mímico";
  const erro = h("p", { classe: "erro", role: "alert" }, recado);
  const nome = h("input", { autocomplete: "username", required: true, minlength: 3, maxlength: 20, spellcheck: "false" }), senha = h("input", { type: "password", autocomplete: criar ? "new-password" : "current-password", required: true, maxlength: 128 }), email = h("input", { type: "email", autocomplete: "email", required: true, maxlength: 254 });
  const ir = h("button", { classe: "botao-principal" }, criar ? "Criar conta" : "Entrar");
  raiz.replaceChildren(h("main", { classe: "entrada" }, h("div", { classe: "entrada-cartao" }, h("img", { src: "/assets/favicon.svg", classe: "entrada-logo", alt: "", width: 72, height: 72 }), h("h1", null, "Mesas de RPG"),
    h("p", { classe: "entrada-sub" }, convite ? "Você foi convidado para uma mesa. Entre para jogar." : "Use a mesma conta da comunidade."),
    h("div", { classe: "abas", role: "tablist" }, h("button", { type: "button", role: "tab", "aria-selected": String(!criar), onclick: () => telaEntrada(false) }, "Entrar"), h("button", { type: "button", role: "tab", "aria-selected": String(criar), onclick: () => telaEntrada(true) }, "Criar conta")),
    h("form", { onsubmit: async (e) => {
      e.preventDefault();
      ir.disabled = true;
      try {
        const r = await api("POST", criar ? "/api/registrar" : "/api/entrar", { nome: nome.value.trim(), senha: senha.value, ...(criar && { email: email.value.trim() }) });
        localStorage.setItem("mdm-token", r.token);
        if (criar) avisar(`Conta criada. ${r.aviso || `Falta confirmar o e-mail: abra o link que mandamos para ${email.value.trim()}.`}`, 9000);
        rotear();
      } catch (x) { erro.textContent = x.message; } finally { ir.disabled = false; }
    } }, campo("Nome", nome), criar && campo("E-mail", email), campo("Senha", senha), criar && h("p", { classe: "dica" }, "Nome com 3 a 20 caracteres. Senha com pelo menos 8. O e-mail serve para recuperar a senha e ninguém mais vê."), erro, ir, !criar && h("a", { href: "/comunidade/#recuperar", classe: "botao-texto" }, "Esqueci minha senha")),
    h("a", { href: "/", classe: "voltar" }, "← Voltar para o site"), obra())));
  nome.focus();
}

/* ---------- Minhas mesas ---------- */

async function telaMesas() {
  document.title = "Minhas mesas · Masmorra do Mímico";
  let r;
  try { r = await api("GET", "/api/mesas"); }
  catch (e) {
    if (e.status === 401) { localStorage.removeItem("mdm-token"); return telaEntrada(false, e.message); }
    return raiz.replaceChildren(h("main", { classe: "mesas" }, h("p", null, e.message), botao("Tentar de novo", telaMesas)));
  }
  const nome = h("input", { maxlength: 60, placeholder: "Nome da campanha", "aria-label": "Nome da campanha" }), codigo = h("input", { placeholder: "Link ou código do convite", "aria-label": "Convite" });
  const tentar = (f) => async (e) => { e.preventDefault(); try { await f(); } catch (x) { avisar(x.message, 6000); } };
  raiz.replaceChildren(h("main", { classe: "mesas" },
    h("header", null, h("a", { classe: "botao-icone", href: "/comunidade/", title: "Voltar para a comunidade", "aria-label": "Voltar para a comunidade" }, icone("conversa")), h("h1", null, "Minhas mesas"), h("span", { classe: "dica" }, r.usuario)),
    r.mesas.length ? h("ul", { classe: "mesas-lista" }, r.mesas.map((m) => h("li", null, h("a", { href: "#" + m.id }, h("small", null, m.minha ? "Você é o mestre" : `Mestre: ${m.mestre}`), h("b", null, m.nome)),
      m.minha ? botaoIcone("convite", "Copiar link de convite", () => copiar(linkDoConvite(m.convite))) : botaoIcone("desligar", "Sair desta mesa", async () => { if (await confirmar("Sair da mesa", `Para voltar a “${m.nome}” você vai precisar de um convite.`, "Sair")) { await api("POST", "/api/mesas/sair", { id: m.id }).catch((x) => avisar(x.message)); telaMesas(); } }))))
      : h("p", { classe: "dica" }, r.pode_criar ? "Você ainda não está em nenhuma mesa. Crie uma para mestrar, ou abra o link que o mestre mandou." : "Você ainda não está em nenhuma mesa. Abra o link que o mestre mandou."),
    h("div", { classe: "mesas-novo" },
      r.pode_criar && h("form", { classe: "caixa", onsubmit: tentar(async () => { location.hash = (await api("POST", "/api/mesas", { nome: nome.value })).id; }) }, h("h2", null, "Mestrar"), h("p", { classe: "dica" }, "Você prepara tudo e convida os jogadores."), nome, h("button", { classe: "botao principal" }, "Criar mesa")),
      h("form", { classe: "caixa", onsubmit: tentar(() => aceitar(codigo.value.trim().split("convite=").pop())) }, h("h2", null, "Jogar"), h("p", { classe: "dica" }, "O mestre manda o convite."), codigo, h("button", { classe: "botao principal" }, "Entrar na mesa"))),
    h("p", { classe: "dica" }, "Precisa de um mapa? ", h("a", { href: "/mapas/" }, "Abra o gerador de mapas"), "."),
    !r.pode_criar && h("p", { classe: "dica" }, "Quer mestrar? Só quem tem a tag de mestre cria campanhas. Peça a um admin."), obra()));
}
async function aceitar(c) {
  const { id } = await api("POST", "/api/mesas/entrar", { convite: c });
  history.replaceState(null, "", "/mesa/#" + id);
  rotear();
}

/* ---------- Caminho ---------- */

// Sair de uma mesa sempre recarrega a página. Os números de imagens, sons e criaturas recomeçam
// em cada mesa, e nada do que ficou guardado de uma pode aparecer na outra.
const RECADO = "mdm-recado";
async function rotear() {
  const id = location.hash.slice(1);
  if (mesa.id) return id !== mesa.id && location.reload();
  raiz.replaceChildren(h("p", { classe: "abrindo" }, "Abrindo…"));
  if (!token()) return telaEntrada();
  if (convite) {
    const c = convite;
    convite = null;
    try { return await aceitar(c); }
    catch (e) { history.replaceState(null, "", "/mesa/"); if (e.status === 401) { convite = c; localStorage.removeItem("mdm-token"); return telaEntrada(false, e.message); } avisar(e.message, 7000); }
  }
  if (/^[0-9a-f]{16}$/.test(id)) conectar(id, busca.get("ver"));
  else telaMesas();
}
const sairDaMesa = () => (busca.get("ver") ? close() : location.assign("/mesa/"));

ouvir("pronto", () => {
  desmontar?.();
  document.title = `${mesa.nome} · Masmorra do Mímico`;
  desmontar = (mesa.mestre ? telaMestre : telaJogador)(raiz, sairDaMesa);
});
ouvir("conexao", (sim) => (faixa.hidden = sim));
ouvir("fora", (motivo) => {
  sessionStorage.setItem(RECADO, motivo);
  location.replace("/mesa/");
});
addEventListener("hashchange", rotear);
const recado = sessionStorage.getItem(RECADO);
sessionStorage.removeItem(RECADO);
if (recado) avisar(recado, 7000);
rotear();
