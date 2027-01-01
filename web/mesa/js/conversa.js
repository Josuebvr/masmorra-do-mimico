/* A conversa da mesa: falas, cochichos e rolagens, tudo numa linha do tempo só. */

import { emitir, enviar, mesa, ouvir, todos } from "./conexao.js";
import { avisar, botao, botaoIcone, campo, chave, confirmar, corDe, dialogo, escolha, h, hora, icone, markdown, pintar, vazio } from "./base.js";
import { painelVoz } from "./voz.js";
import { baixar, imagem, url } from "./arquivos.js";

let para = "", como = "", modo = "normal", secreta = false, aberto = false, pedindo = false, ultimoAviso = 0, ultimoTexto = "", rascunho = "";
const digitando = new Map();
export const naoLidas = { n: 0 };

/** Rola dados na mesa. O servidor sorteia, para que ninguém precise confiar em ninguém. */
export const rolar = (rotulo, texto, extra = {}) => enviar({ tipo: "rolar", rotulo, texto: String(texto), ...extra });

/** O mestre passa a falar com o nome de alguém. */
let pedirEncarnar = () => {};
export const encarnar = (nome) => pedirEncarnar(nome);
export const outros = () => [...new Set([mesa.dono, ...mesa.jogadores])].filter((n) => n && n !== mesa.eu);
function vozes() {
  if (!mesa.mestre) return (mesa.visao.meus || []).map((p) => p.nome);
  return [...todos("npc").filter((n) => n.vivo !== false).map((n) => n.nome_publico || n.nome), ...todos("personagem").filter((p) => !p.dono).map((p) => p.nome)];
}

/** O desenho em tamanho grande, com o botão de guardar. Baixa em PNG, que abre em qualquer lugar. */
function verDesenho(arquivo, autor) {
  const guardar = async () => {
    try {
      const b = await createImageBitmap(await (await fetch(await url(arquivo))).blob()), c = h("canvas", { width: b.width, height: b.height });
      c.getContext("2d").drawImage(b, 0, 0);
      c.toBlob((p) => p && baixar(p, `desenho-${autor}.png`), "image/png");
    } catch { avisar("Não consegui baixar este desenho."); }
  };
  return dialogo(`Desenho de ${autor}`, () => [imagem(arquivo, `Desenho de ${autor}`, "desenho-grande"), h("div", { classe: "linha" }, botao("Baixar imagem", guardar))], { classe: "grande" });
}

function mensagem(m, anterior) {
  // Compra, venda e tesouro: uma linha só, sem cara de fala.
  if (m.especie === "noticia") return h("p", { chave: "m" + m.id, classe: "msg noticia", title: hora(m.criada) }, m.texto);
  const d = m.dados ? JSON.parse(m.dados) : null;
  const minha = m.autor === mesa.eu, nome = m.como || m.autor;
  const segue = anterior && anterior.especie === "fala" && m.especie === "fala" && anterior.autor === m.autor && anterior.como === m.como && anterior.para === m.para && m.criada - anterior.criada < 240000;
  const privado = m.para && (m.especie === "rolagem" && m.para === m.autor ? "só você vê" : minha ? `só para ${m.para}` : m.especie === "rolagem" ? "rolagem secreta" : "só para você");
  return h("article", { chave: "m" + m.id, classe: ["msg", m.especie, segue && "segue", m.para && "privada", m.como && "encarnada"].filter(Boolean).join(" ") },
    !segue && h("header", null,
      h("b", { estilo: { color: corDe(nome) } }, nome),
      m.como && h("small", null, m.autor),
      privado && h("small", { classe: "privado" }, privado),
      h("time", null, hora(m.criada))),
    m.especie === "desenho" ? h("button", { type: "button", classe: "msg-desenho", title: "Ver maior", "aria-label": `Ver o desenho de ${nome}`, onclick: () => verDesenho(d.arquivo, nome) }, imagem(d.arquivo, `Desenho de ${nome}`))
      : d ? h("div", { classe: "rolagem-corpo" + (d.natural === 20 ? " critico" : d.natural === 1 ? " falha" : "") },
        h("span", { classe: "rolagem-total" }, d.total),
        h("span", { classe: "rolagem-info" }, h("b", null, m.texto || "Rolagem"), h("small", null, d.detalhe)))
      : h("div", { classe: "msg-texto" }, markdown(m.texto)),
    mesa.mestre && !minha && botaoIcone("estrela", `Dar XP a ${nome}`, () => {
      const dele = todos("personagem").filter((p) => p.dono === m.autor), p = dele.find((x) => x.nome === m.como) || dele[0];
      if (p) emitir("dar_xp", { so: p.id, motivo: m.especie === "rolagem" ? m.texto : "Atuação" }); else avisar(`${m.autor} ainda não tem personagem.`);
    }, { classe: "msg-xp" }),
    mesa.mestre && botaoIcone("lixo", "Apagar mensagem", async () => {
      if (await confirmar("Apagar mensagem", "Ela some para todos e não dá para desfazer.", "Apagar")) enviar({ tipo: "apagar_mensagem", id: m.id });
    }, { classe: "msg-apagar" }));
}

/** Monta a coluna. Fica pronta uma vez só; depois cada parte se atualiza. */
export function montarConversa(caixa) {
  const lista = h("div", { classe: "msgs", role: "log", "aria-live": "polite", tabindex: 0, "aria-label": "Conversa" });
  const vozes_ = h("div"), aviso = h("div", { classe: "digitando", "aria-live": "polite" }), quem = h("div", { classe: "compor-quem" }), painel = h("div", { classe: "dados-caixa" });
  const texto = h("textarea", { rows: 1, maxlength: 2000, placeholder: "Fale com a mesa", "aria-label": "Mensagem" });
  const abrir = h("button", { type: "button", classe: "botao-icone abrir-dados", "aria-expanded": "false", "aria-label": "Dados e opções", title: "Dados e opções", onclick: () => { aberto = !aberto; pintarOpcoes(); } }, icone("dado"));
  const compor = h("form", { classe: "compor" }, abrir, texto, h("button", { classe: "botao-icone enviar", "aria-label": "Enviar", title: "Enviar" }, "➤"));
  caixa.replaceChildren(vozes_, lista, aviso, ...(mesa.ver ? [] : [painel, quem, compor]));

  const pintarLista = (fundo) => {
    const falta = lista.scrollHeight - lista.scrollTop - lista.clientHeight, alto = lista.scrollHeight;
    pintar(lista, !mesa.mensagens.length && vazio("Ninguém falou ainda. As rolagens de dados também aparecem aqui."), mesa.mensagens.map((m, i) => mensagem(m, mesa.mensagens[i - 1])));
    if (fundo || falta < 120) lista.scrollTop = lista.scrollHeight;
    else if (pedindo) lista.scrollTop += lista.scrollHeight - alto;
  };
  /** O que está diferente do normal fica escrito em cima do campo, com um × para voltar. */
  const pintarQuem = () => {
    if (para && !outros().includes(para)) para = "";
    if (como && !vozes().includes(como)) como = "";
    const etiqueta = (t, tirar) => h("button", { type: "button", classe: "etiqueta", title: "Voltar ao normal", onclick: () => { tirar(); pintarOpcoes(); } }, t, " ×");
    pintar(quem, para && etiqueta(`Só para ${para}`, () => { para = ""; }), como && etiqueta(`Como ${como}`, () => { como = ""; }), modo !== "normal" && etiqueta(modo === "vantagem" ? "Com vantagem" : "Com desvantagem", () => { modo = "normal"; }), secreta && etiqueta("Rolagem secreta", () => { secreta = false; }));
  };
  const pintarOpcoes = () => {
    abrir.setAttribute("aria-expanded", String(aberto));
    const v = vozes();
    pintar(painel, aberto && h("div", { classe: "dados-painel" },
      h("div", { classe: "dados" }, [20, 4, 6, 8, 10, 12, 100].map((n) => h("button", { type: "button", title: `Rolar 1d${n}`, onclick: () => { rolar(`d${n}`, `1d${n}`, { modo: n === 20 ? modo : "normal", secreta }); modo = "normal"; pintarOpcoes(); } }, `d${n}`))),
      h("div", { classe: "segmentos", role: "group", "aria-label": "Próximo d20" }, [["desvantagem", "Desvantagem"], ["normal", "Normal"], ["vantagem", "Vantagem"]].map(([m, t]) => h("button", { type: "button", "aria-pressed": String(modo === m), onclick: () => { modo = m; pintarOpcoes(); } }, t))),
      chave(mesa.mestre ? "Rolagem secreta, só você vê" : "Rolagem secreta, só você e o mestre veem", secreta, (x) => { secreta = x; pintarOpcoes(); }),
      h("div", { classe: "linha" },
        campo("Falar com", escolha(para, [["", "Todos"], ...outros().map((n) => [n, `Só ${n}${n === mesa.dono ? " (mestre)" : ""}`])], (x) => { para = x; pintarOpcoes(); })),
        v.length > 0 && campo("Falar como", escolha(como, [["", mesa.mestre ? "Mestre" : "Jogador"], ...v], (x) => { como = x; pintarOpcoes(); }))),
      h("p", { classe: "dica" }, "Vários dados: escreva /2d6+3 na conversa.")));
    pintarQuem();
  };
  const altura = () => { texto.style.height = "auto"; texto.style.height = Math.min(160, texto.scrollHeight + 2) + "px"; };

  // A coluna é montada de novo quando a conexão volta: o que estava sendo escrito continua no campo.
  texto.value = rascunho;
  pedindo = false;
  digitando.forEach((t) => clearTimeout(t));
  digitando.clear();
  texto.oninput = () => {
    rascunho = texto.value;
    altura();
    if (texto.value.trim() && !para && !texto.value.startsWith("/") && Date.now() - ultimoAviso > 3000) { ultimoAviso = Date.now(); enviar({ tipo: "digitando" }); }
  };
  texto.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); compor.requestSubmit(); } };
  compor.onsubmit = (e) => {
    e.preventDefault();
    const t = texto.value.trim();
    if (!t) return;
    const r = t.match(/^\/(?:r(?:olar)?\s+)?(\S*\d*d\d.*)$/i);
    const foi = r ? rolar(r[1].slice(0, 100), r[1], { modo, secreta }) : enviar({ tipo: "conversar", texto: t, para: para || null, como: como || null });
    if (!foi) return;
    if (r && modo !== "normal") { modo = "normal"; pintarOpcoes(); }
    [ultimoTexto, ultimoAviso, texto.value, rascunho] = [t, 0, "", ""];
    altura();
  };
  const pedirAntigas = () => {
    if (!lista.clientHeight || lista.scrollTop > 100 || pedindo || mesa.fim || !mesa.mensagens.length) return;
    pedindo = enviar({ tipo: "historico", antes: mesa.mensagens[0].id });
  };
  // Quem estava no fim continua no fim quando a coluna aparece no celular, o teclado abre ou a voz cresce.
  let noFim = true;
  lista.onscroll = () => {
    if (lista.clientHeight) noFim = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 120;
    pedirAntigas();
  };
  const descer = () => { lista.scrollTop = lista.scrollHeight; };
  // Duas vezes: ao reaparecer, o navegador ainda devolve a lista à rolagem antiga depois da primeira.
  const medidor = new ResizeObserver(() => { if (lista.clientHeight && noFim) { descer(); requestAnimationFrame(descer); } });
  medidor.observe(lista);
  const pintarDigitando = () => (aviso.textContent = digitando.size ? `${[...digitando.keys()].join(", ")} ${digitando.size > 1 ? "estão" : "está"} digitando…` : "");
  const parar = (nome) => { clearTimeout(digitando.get(nome)); digitando.delete(nome); pintarDigitando(); };

  const fins = [
    ouvir("mensagem", (m) => {
      parar(m.autor);
      if (m.autor === mesa.eu) ultimoTexto = "";
      if (!caixa.offsetParent && m.autor !== mesa.eu) { naoLidas.n++; caixa.dispatchEvent(new CustomEvent("naolida", { bubbles: true })); }
      pintarLista(m.autor === mesa.eu);
    }),
    // Numa tela alta a primeira página pode não encher a lista, e sem rolagem ninguém pediria o resto.
    ouvir("historico", () => { pintarLista(); pedindo = false; pedirAntigas(); }),
    ouvir("erro", (codigo) => {
      if (!["devagar", "mensagem_invalida"].includes(codigo) || !ultimoTexto || texto.value) return;
      [texto.value, rascunho, ultimoTexto] = [ultimoTexto, ultimoTexto, ""];
      altura();
    }),
    ouvir("digitando", (e) => { clearTimeout(digitando.get(e.nome)); digitando.set(e.nome, setTimeout(parar, 4500, e.nome)); pintarDigitando(); }),
    ouvir("voz_estado", () => pintar(vozes_, painelVoz())),
    ouvir("presenca", pintarOpcoes),
    ouvir("docs", (t) => (t.has("npc") || t.has("personagem")) && pintarOpcoes()),
    ouvir("visao", (t) => t.has("meus") && pintarOpcoes()),
  ];
  pedirEncarnar = (nome) => { como = nome; pintarOpcoes(); texto.focus(); };
  pintar(vozes_, painelVoz());
  pintarOpcoes(); pintarLista(true);
  requestAnimationFrame(() => { if (rascunho) altura(); lista.scrollTop = lista.scrollHeight; pedirAntigas(); });
  return () => { medidor.disconnect(); fins.forEach((f) => f()); };
}
