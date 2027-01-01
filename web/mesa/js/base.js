/* Peças que todas as telas da mesa usam: criar e atualizar elementos, avisos, diálogos e textos. */

export const $ = (s, el = document) => el.querySelector(s);

/* ---------- Elementos ----------
   h("button", { classe: "x", onclick: f }, "texto", outro) cria um elemento.
   Texto nunca é interpretado como HTML. */

export function h(tag, props, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "classe") el.className = v;
    else if (k === "estilo") for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k.startsWith("on")) (el._ev ??= {})[k] = el[k] = v;
    else if (k === "valor") el._valor = v;
    else if (k === "marcado") el._marcado = el.checked = !!v;
    else if (k === "chave") el.dataset.k = v;
    else if (k === "fixo") el._fixo = true; // cuida de si mesmo: a atualização não entra nele
    else el.setAttribute(k, v === true ? "" : v);
  }
  if (props && "marcado" in props) el._marcado = !!props.marcado;
  if (props && "valor" in props) el._valor = props.valor ?? "";
  por(el, filhos);
  if (el._valor !== undefined) el.value = el._valor;
  return el;
}
function por(el, filhos) {
  for (const f of filhos.flat(9)) if (f != null && f !== false) el.append(f);
}

/** Troca o conteúdo mexendo só no que mudou: quem está digitando não perde o campo nem o cursor. */
export function pintar(alvo, ...filhos) {
  const novo = document.createElement("div");
  por(novo, filhos);
  juntar(alvo, novo);
}
function juntar(velho, novo) {
  const porChave = new Map();
  for (const f of velho.children) if (f.dataset.k) porChave.set(f.dataset.k, f);
  let atual = velho.firstChild;
  for (const n of [...novo.childNodes]) {
    const chave = n.dataset?.k;
    let v = chave ? porChave.get(chave) : atual;
    if (chave && v) porChave.delete(chave);
    if (v && !chave && v.dataset?.k) v = null;
    if (v && v.nodeName === n.nodeName && v.type === n.type && !v._fixo === !n._fixo) {
      if (v !== atual) velho.insertBefore(v, atual);
      else atual = atual.nextSibling;
      if (!v._fixo) remendar(v, n);
    } else {
      velho.insertBefore(n, atual);
    }
  }
  while (atual) {
    const prox = atual.nextSibling;
    atual.remove();
    atual = prox;
  }
}
function remendar(v, n) {
  if (v.nodeType === 3) {
    if (v.data !== n.data) v.data = n.data;
    return;
  }
  for (const { name } of [...v.attributes]) if (!n.hasAttribute(name) && !(name === "open" && v.nodeName === "DETAILS")) v.removeAttribute(name);
  for (const { name, value } of n.attributes) if (v.getAttribute(name) !== value && !(name === "open" && v.nodeName === "DETAILS")) v.setAttribute(name, value);
  for (const k of Object.keys(v._ev || {})) if (!n._ev?.[k]) v[k] = null;
  for (const [k, f] of Object.entries(n._ev || {})) v[k] = f;
  v._ev = n._ev;
  juntar(v, n);
  if (n._valor !== undefined && v !== document.activeElement && v.value !== String(n._valor)) v.value = n._valor;
  if (n._marcado !== undefined) v.checked = n._marcado;
}

export const icone = (nome, t = 20) => {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", width: t, height: t, "aria-hidden": "true" })) s.setAttribute(k, v);
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("fill", "currentColor");
  p.setAttribute("d", ICONES[nome] || "");
  s.append(p);
  return s;
};
const ICONES = {
  cena: "M4 4h16v12H4zm2 2v8h12V6zm2 13h8v2H8z",
  mapa: "m9 3 6 2 6-2v16l-6 2-6-2-6 2V5zm0 2.3v11.8l6 2V7.200z",
  espadas: "m3 3 4 1 6.600 6.600-1.400 1.400L5.600 5.500zm18 0-1 4L9.500 17.500l2 2-1.400 1.400-2.300-2.300L4.700 21.700 2.300 19.300l3.100-3.100-2.300-2.300 1.400-1.400 2 2L17 4zm-6.500 11.500 1.400-1.400 1.600 1.600 2-2 1.400 1.400-2.300 2.300 3.100 3.100-2.400 2.400-3.100-3.100-2.300 2.300-1.400-1.400 2-2z",
  ficha: "M5 2h10l4 4v16H5zm2 2v16h10V7h-3V4zm2 6h6v2H9zm0 4h6v2H9z",
  bolsa: "M8 7V6a4 4 0 0 1 8 0v1h4l1 14H3L4 7zm2 0h4V6a2 2 0 0 0-4 0zM5.900 9l-.7 10h13.600l-.7-10H16v3h-2V9h-4v3H8V9z",
  gente: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8m7 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6M9 13c-3.300 0-7 1.600-7 4v2h14v-2c0-2.400-3.700-4-7-4m7 0c-.4 0-.9 0-1.400.1 1.400.9 2.400 2.200 2.400 3.900v2h5v-2c0-2.200-3.300-4-6-4",
  livro: "M4 3h7a2 2 0 0 1 1 .3A2 2 0 0 1 13 3h7v16h-7l-1 2-1-2H4zm2 2v12h5V5zm7 0v12h5V5z",
  som: "M9 4v10.200A3.500 3.500 0 1 0 11 17.300V8h7v6.200A3.500 3.500 0 1 0 20 17.300V4z",
  diario: "M6 2h13v20H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2m1 2v14h10V4zm2 3h6v2H9zm0 4h6v2H9z",
  historia: "M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20m0 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16m-1 3h2v4.600l3.200 3.200-1.400 1.400L11 12.400z",
  chama: "M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-2.500 1.200-4 2.500-5.500 0 2 .8 3 1.800 3.500C10 8 10.500 5 12 2",
  estrela: "m12 2 3 6.500 7 .8-5.200 4.800 1.500 7L12 17.500 5.700 21.100l1.500-7L2 9.300l7-.8z",
  dado: "m12 2 9 5v10l-9 5-9-5V7zm0 2.300L6.500 7.300 12 10.400l5.500-3.100zM5 9v6.800l6 3.300v-6.800zm14 0-6 3.300v6.800l6-3.300z",
  engrenagem: "M19.400 13a7.800 7.800 0 0 0 0-2l2.100-1.600-2-3.500-2.500 1a7.600 7.600 0 0 0-1.700-1L15 3.200h-4l-.4 2.700a7.600 7.600 0 0 0-1.700 1l-2.500-1-2 3.500L6.600 11a7.800 7.800 0 0 0 0 2l-2.100 1.600 2 3.500 2.500-1a7.600 7.600 0 0 0 1.700 1l.4 2.700h4l.4-2.700a7.600 7.600 0 0 0 1.700-1l2.500 1 2-3.500zM13 15.500a3.500 3.500 0 1 1 0-7 3.500 3.500 0 0 1 0 7",
  conversa: "M4 4h16v12H9l-5 4zm2 2v9.800L8.300 14H18V6z",
  mic: "M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3m5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.900V21h2v-3.100a7 7 0 0 0 6-6.900z",
  semMic: "M19 11h-2a5 5 0 0 1-.7 2.500l1.500 1.500A7 7 0 0 0 19 11M15 11V5a3 3 0 0 0-5.900-.8L15 10zM4.300 3 3 4.300l6 6V11a3 3 0 0 0 4.500 2.600l1.600 1.600A5 5 0 0 1 7 11H5a7 7 0 0 0 6 6.900V21h2v-3.100a7 7 0 0 0 3.500-1.400l3.200 3.200 1.300-1.300z",
  fone: "M12 3a9 9 0 0 0-9 9v7a2 2 0 0 0 2 2h3v-8H5v-1a7 7 0 0 1 14 0v1h-3v8h3a2 2 0 0 0 2-2v-7a9 9 0 0 0-9-9",
  semFone: "M3.300 2 2 3.300l3.400 3.400A9 9 0 0 0 3 12v7a2 2 0 0 0 2 2h3v-8H5v-1c0-1.300.4-2.600 1-3.600l9 9V21h3c.2 0 .4 0 .6-.1l2.100 2.100 1.300-1.300zM12 5a7 7 0 0 1 7 7v1h-3v1.200l5 5V12A9 9 0 0 0 8.500 3.700L10 5.200c.6-.1 1.300-.2 2-.2",
  desligar: "M12 9c-1.600 0-3.100.3-4.600.7v3.100c0 .4-.2.7-.6.9-1 .5-1.900 1.100-2.700 1.800a1 1 0 0 1-1.400 0L.3 13a1 1 0 0 1 0-1.400A16.700 16.700 0 0 1 12 7c4.600 0 8.700 1.800 11.700 4.600.4.4.4 1 0 1.400l-2.400 2.500a1 1 0 0 1-1.400 0c-.8-.7-1.700-1.300-2.700-1.800a1 1 0 0 1-.6-.9V9.700C15.100 9.300 13.600 9 12 9",
  olho: "M12 5c5 0 9 4 10 7-1 3-5 7-10 7S3 15 2 12c1-3 5-7 10-7m0 2c-3.700 0-6.700 2.700-7.800 5 1.100 2.300 4.100 5 7.800 5s6.700-2.700 7.800-5C18.700 9.700 15.700 7 12 7m0 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6",
  semOlho: "m3.300 2 18.700 18.700-1.300 1.300-3.500-3.500A11 11 0 0 1 12 19c-5 0-9-4-10-7a12 12 0 0 1 4-5.200L2 3.300zM7.400 8.200A10 10 0 0 0 4.200 12c1.100 2.300 4.100 5 7.800 5a8 8 0 0 0 3.700-.9l-1.600-1.600a3 3 0 0 1-4.600-4.600zM12 5c5 0 9 4 10 7a11 11 0 0 1-2.700 3.900l-1.400-1.400c.9-.8 1.500-1.700 1.900-2.500C18.700 9.700 15.700 7 12 7l-1.600.2L8.800 5.500A10 10 0 0 1 12 5",
  lixo: "M9 3h6l1 2h4v2H4V5h4zm-3 6h12l-1 12H7z",
  mais: "M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z",
  voltar: "M9 4v4h5a6 6 0 0 1 0 12H7v-2h7a4 4 0 0 0 0-8H9v4L3 9z",
  enviar: "M3 20.500 21 12 3 3.500 3 10l12 2-12 2z",
  casa: "M12 3 2 11h3v9h6v-6h2v6h6v-9h3z",
  mover: "m5 3 14 8-6 1.500L10 19z",
  lapis: "M4 20v-4.200L15.800 4l4.200 4.200L8.200 20zm2-2h1.400l9.800-9.800-1.400-1.400L6 16.600z",
  borracha: "m13.500 3.500 7 7-8 8.500H21v2H7.500l-4-4a1.500 1.500 0 0 1 0-2zm-4.800 7.600-3.600 4L9 19h1.200l3.300-3.400z",
  pincel: "M20.700 3.300a1 1 0 0 1 0 1.400l-8.500 8.500-2.400-2.400 8.500-8.500a1 1 0 0 1 1.400 0zM8.400 12.200l2.400 2.400c.2 3-2 5.400-7.800 5.400 2-1.500 1.400-3 1.900-5a3.500 3.500 0 0 1 3.500-2.800",
  regua: "m16.500 2 5.500 5.500L7.500 22 2 16.500zM5 16.500 7.500 19 19 7.500 16.500 5l-1 1 1.500 1.500-1 1L14.500 7l-1.500 1.500 2.300 2.300-1 1L12 9.500 10.500 11l1.500 1.500-1 1L9.500 12z",
  sala: "M4 4h16v16h-6v-2h4V6H6v12h4v2H4z",
  parede: "M3 5h18v14H3zm2 2v2.500h6V7zm8 0v2.500h6V7zM5 11.500v1.500h2.500v-1.500zm4.500 0v1.500h5v-1.500zm7 0v1.500H19v-1.500zM5 15v2h6v-2zm8 0v2h6v-2z",
  poligono: "M12 2 22 9l-4 12H6L2 9zm0 2.500L4.400 9.800l3 9.200h9.200l3-9.200z",
  grade: "M4 4h16v16H4zm2 2v3.300h3.300V6zm5.300 0v3.300h1.400V6zm3.400 0v3.300H18V6zM6 11.300v1.400h3.300v-1.400zm5.300 0v1.400h1.400v-1.400zm3.400 0v1.400H18v-1.400zM6 14.700V18h3.300v-3.300zm5.300 0V18h1.400v-3.300zm3.400 0V18H18v-3.300z",
  alvo: "M11 2h2v3a7 7 0 0 1 6 6h3v2h-3a7 7 0 0 1-6 6v3h-2v-3a7 7 0 0 1-6-6H2v-2h3a7 7 0 0 1 6-6zm1 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10m0 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4",
  marca: "M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7m0 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  play: "M7 4v16l13-8z",
  parar: "M6 6h12v12H6z",
  baixar: "M11 3h2v9l3.500-3.500L18 10l-6 6-6-6 1.500-1.500L11 12zM4 18h16v3H4z",
  subir: "M13 16h-2V7L7.500 10.500 6 9l6-6 6 6-1.500 1.500L13 7zM4 18h16v3H4z",
  convite: "M10.600 13.400a1 1 0 0 0 1.400 0l5-5a3 3 0 1 0-4.200-4.200L11 6 9.600 4.600l1.800-1.800a5 5 0 0 1 7 7l-5 5a3 3 0 0 1-4.200 0zm2.800-2.800a1 1 0 0 0-1.400 0l-5 5a3 3 0 1 0 4.200 4.200L13 18l1.400 1.400-1.800 1.800a5 5 0 0 1-7-7l5-5a3 3 0 0 1 4.200 0z",
  fechar: "m6.400 5 5.600 5.600L17.600 5 19 6.400 13.400 12l5.600 5.600-1.400 1.400-5.600-5.600L6.400 19 5 17.600l5.600-5.600L5 6.400z",
  todos: "M4 4h6v2H6v4H4zm10 0h6v6h-2V6h-4zM4 14h2v4h4v2H4zm14 0h2v6h-6v-2h4zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6",
};

export function botaoIcone(nome, titulo, onclick, extra = {}) {
  return h("button", { type: "button", title: titulo, "aria-label": titulo, onclick, ...extra, classe: "botao-icone " + (extra.classe || "") }, icone(nome));
}
export function botao(texto, onclick, extra = {}) {
  return h("button", { type: "button", onclick, ...extra, classe: "botao " + (extra.classe || "") }, texto);
}

/* ---------- Avisos e diálogos ---------- */

/** `acao`, [rótulo, o que fazer], põe um botão no aviso. */
export function avisar(texto, ms = 3600, acao = null) {
  let caixa = $("#avisos");
  if (!caixa) document.body.append((caixa = h("div", { id: "avisos", role: "status", "aria-live": "polite", popover: "manual" })));
  // O mesmo aviso não se empilha, e cabem só três de uma vez.
  for (const x of [...caixa.children]) if (x.dataset.texto === texto) x.remove();
  while (caixa.children.length > 2) caixa.firstChild.remove();
  const el = h("div", { classe: "aviso-item", "data-texto": texto }, texto, acao && botao(acao[0], () => { el.remove(); acao[1](); }, { classe: "pequeno" }));
  caixa.append(el);
  // Reabre para ficar por cima de um diálogo aberto.
  if (caixa.matches(":popover-open")) caixa.hidePopover();
  caixa.showPopover();
  setTimeout(() => {
    el.remove();
    if (!caixa.children.length && caixa.matches(":popover-open")) caixa.hidePopover();
  }, ms);
}

/** Abre um diálogo. `conteudo(fechar)` devolve os elementos. Resolve com o valor dado a `fechar`.
    `segurar()` devolve o que se perde ao sair pelo X ou pelo Esc; nesse caso, pergunta antes. */
export function dialogo(titulo, conteudo, { classe = "", segurar } = {}) {
  return new Promise((resolver) => {
    let valor;
    const fechar = (v) => { valor = v; d.close(); };
    const d = h("dialog", { classe: "dialogo " + classe, "aria-label": titulo });
    d.append(h("header", { classe: "dialogo-topo" }, h("h2", null, titulo), botaoIcone("fechar", "Fechar", () => sair())));
    const sair = async () => { const perde = segurar?.(); if (!perde || await confirmar("Sair sem terminar?", perde, "Sair")) fechar(); };
    if (segurar) d.addEventListener("cancel", (e) => { if (e.target === d) { e.preventDefault(); sair(); } });
    // O navegador só deixa segurar o primeiro Esc; este pega todos.
    if (segurar) d.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); sair(); } });
    const corpo = h("div", { classe: "dialogo-corpo", tabindex: -1 });
    por(corpo, [conteudo(fechar)]);
    d.append(corpo);
    d.addEventListener("close", () => { d.remove(); resolver(valor); });
    document.body.append(d);
    d.showModal();
    // Direto no que se preenche. No celular, não: o teclado taparia o resto.
    if (!d.querySelector("[autofocus]")) ((matchMedia("(pointer: fine)").matches && corpo.querySelector("input:not([type=checkbox], [type=radio], [type=range], [type=color], [readonly], [disabled]), textarea:not([readonly])")) || corpo).focus({ preventScroll: true });
  });
}
/** Os testes contra a morte: três bolinhas de sucesso e três de falha. */
export function marcasMorte([sucessos, falhas]) {
  const tres = (n, c) => [0, 1, 2].map((i) => h("i", { classe: c + (i < n ? " cheio" : "") }));
  return h("span", { classe: "morte", title: `${sucessos} sucessos e ${falhas} falhas` }, tres(sucessos, "sim"), tres(falhas, "nao"));
}
/** A assinatura de quem fez o site. */
export const obra = () => h("a", { classe: "obra", href: "https://josuebvr.github.io/opificio/", target: "_blank", rel: "noopener", title: "Uma obra do Opifício" }, h("img", { src: "/assets/op0011-linha.svg", width: 85, height: 20, alt: "Op. 0011, uma obra do Opifício" }));
export const confirmar = (titulo, texto, acao = "Confirmar", perigo = true) =>
  dialogo(titulo, (fechar) => [
    h("p", { classe: "dialogo-texto" }, texto),
    h("div", { classe: "dialogo-botoes" }, botao("Cancelar", () => fechar(false), { autofocus: true }), botao(acao, () => fechar(true), { classe: perigo ? "perigo" : "principal" })),
  ]);
export function perguntar(titulo, rotulo, valor = "", acao = "Salvar") {
  return dialogo(titulo, (fechar) => {
    const entrada = h("input", { valor, maxlength: 200, autofocus: true });
    return h("form", { onsubmit: (e) => { e.preventDefault(); fechar(entrada.value.trim() || undefined); } },
      campo(rotulo, entrada),
      h("div", { classe: "dialogo-botoes" }, botao("Cancelar", () => fechar()), h("button", { classe: "botao principal" }, acao)));
  });
}

/** Quando a vez muda, rola a faixa de turnos até quem age. Fora disso, fica onde a pessoa deixou. */
export function seguirVez(faixa) {
  const lista = faixa.querySelector("ol"), ativo = lista?.querySelector(".ativo"), vez = ativo?.dataset.k;
  if (faixa._vez === vez) return;
  faixa._vez = vez;
  if (!ativo) return;
  const [l, a] = [lista.getBoundingClientRect(), ativo.getBoundingClientRect()];
  lista.scrollLeft += a.left + a.width / 2 - l.left - l.width / 2;
}

/* ---------- Campos ---------- */

export const campo = (rotulo, entrada, classe = "") => h("label", { classe: "campo " + classe }, h("span", null, rotulo), entrada);
export const opcoes = (lista) => lista.map((o) => (Array.isArray(o) ? h("option", { value: o[0] ?? "" }, o[1]) : h("option", { value: o }, o)));
export const escolha = (valor, lista, onmudar, extra = {}) =>
  h("select", { ...extra, valor: valor ?? "", onchange: (e) => onmudar(e.target.value) }, opcoes(lista));
export const chave = (rotulo, ligado, onmudar) =>
  h("label", { classe: "opcao" }, h("input", { type: "checkbox", marcado: !!ligado, onchange: (e) => onmudar(e.target.checked) }), h("span", null, rotulo));
export const vazio = (texto, ...acoes) => h("div", { classe: "vazio" }, h("p", null, texto), acoes);

/** Chama `f` só quando param de chamar por `ms`. */
export function depois(ms, f) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); };
}

/* ---------- Gente ---------- */

const CORES = ["#c4b5fd", "#f0abfc", "#fcd34d", "#6ee7b7", "#93c5fd", "#fca5a5", "#fdba74", "#5eead4"];
export function corDe(nome = "") {
  let n = 0;
  for (const c of nome.toLowerCase()) n = (n * 31 + c.codePointAt(0)) >>> 0;
  return CORES[n % CORES.length];
}
/** Todas as palavras da busca aparecem no texto, em qualquer ordem. */
export const temTudo = (texto, busca) => normal(busca).split(/\s+/).every((p) => texto.includes(p));
export const normal = (t = "") => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const sinal = (n) => (n >= 0 ? `+${n}` : `−${-n}`);
export const novoId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);

const fmtHora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
const fmtData = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" });
export const hora = (ms) => (new Date(ms).toDateString() === new Date().toDateString() ? "" : fmtData.format(ms) + " ") + fmtHora.format(ms);

/* ---------- Textos ----------
   Markdown simples: títulos, listas, tabelas, citações, negrito e itálico. Nunca vira HTML do autor. */

function trechos(t) {
  const saida = [];
  let i = 0;
  for (const m of t.matchAll(/\*\*(.+?)\*\*|\*(\S(?:.*?\S)?)\*|`([^`]+)`|\[([^\]]+)\]\((https?:[^)\s]+)\)|(https?:\/\/[^\s<]+[^\s<.,:;"')\]!?])/g)) {
    saida.push(t.slice(i, m.index));
    const a = (href, texto) => h("a", { href, target: "_blank", rel: "noopener noreferrer nofollow" }, texto);
    if (m[1]) saida.push(h("strong", null, trechos(m[1])));
    else if (m[2]) saida.push(h("em", null, trechos(m[2])));
    else if (m[3]) saida.push(h("code", null, m[3]));
    else if (m[4]) saida.push(a(m[5], m[4]));
    else saida.push(a(m[6], m[6]));
    i = m.index + m[0].length;
  }
  saida.push(t.slice(i));
  return saida;
}
export function markdown(texto = "") {
  const linhas = texto.replace(/\r/g, "").split("\n");
  const saida = [];
  const pegar = (re) => { const v = []; while (i < linhas.length && re.test(linhas[i])) v.push(linhas[i++]); return v; };
  let i = 0;
  while (i < linhas.length) {
    const l = linhas[i];
    let m;
    if (!l.trim()) i++;
    else if ((m = l.match(/^(#{1,5})\s+(.*)/))) { saida.push(h("h" + Math.min(6, m[1].length + 1), null, trechos(m[2]))); i++; }
    else if (/^\s*(---+|\*\*\*+)\s*$/.test(l)) { saida.push(h("hr")); i++; }
    else if (/^\s*>/.test(l)) saida.push(h("blockquote", null, markdown(pegar(/^\s*>/).map((x) => x.replace(/^\s*> ?/, "")).join("\n"))));
    else if (/^\s*\|/.test(l)) {
      const celulas = pegar(/^\s*\|/).map((x) => x.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
      const corpo = celulas.filter((c) => !c.every((x) => /^:?-+:?$/.test(x)));
      const linha = (c, tag) => h("tr", null, c.map((x) => h(tag, null, trechos(x))));
      saida.push(h("div", { classe: "tabela" }, h("table", null, corpo.map((c, n) => linha(c, n === 0 && corpo.length < celulas.length ? "th" : "td")))));
    } else if (/^\s*([-*+]|\d+[.)])\s+/.test(l)) {
      const itens = pegar(/^\s*([-*+]|\d+[.)])\s+|^\s{2,}\S/);
      const lista = h(/^\s*\d/.test(l) ? "ol" : "ul");
      for (const x of itens) {
        const it = x.match(/^(\s*)(?:[-*+]|\d+[.)])\s+(.*)/);
        if (it) lista.append(h("li", { classe: it[1].length > 1 ? "dentro" : "" }, trechos(it[2])));
        else lista.lastElementChild?.append(" ", ...trechos(x.trim()));
      }
      saida.push(lista);
    } else {
      const v = [linhas[i++]];
      while (i < linhas.length && linhas[i].trim() && !/^\s*([-*+]\s|\d+[.)]\s|>|\||#{1,5}\s)/.test(linhas[i])) v.push(linhas[i++]);
      saida.push(h("p", null, v.flatMap((x, n) => (n ? [/ {2}$/.test(v[n - 1]) ? h("br") : " ", ...trechos(x.trim())] : trechos(x.trim())))));
    }
  }
  return saida;
}

/* ---------- Regras de 2024 usadas nas telas ---------- */

export const CONDICOES = ["Agarrado", "Amedrontado", "Atordoado", "Caído", "Cego", "Concentrando", "Contido", "Enfeitiçado", "Envenenado", "Exausto", "Incapacitado", "Inconsciente", "Invisível", "Paralisado", "Petrificado", "Surdo"];
export const ATRIBUTOS = [["FOR", "Força"], ["DES", "Destreza"], ["CON", "Constituição"], ["INT", "Inteligência"], ["SAB", "Sabedoria"], ["CAR", "Carisma"]];
export const PERICIAS = { Acrobacia: "DES", Arcanismo: "INT", Atletismo: "FOR", Atuação: "CAR", Enganação: "CAR", Furtividade: "DES", História: "INT", Intimidação: "CAR", Intuição: "SAB", Investigação: "INT", "Lidar com Animais": "SAB", Medicina: "SAB", Natureza: "INT", Percepção: "SAB", Persuasão: "CAR", Prestidigitação: "DES", Religião: "INT", Sobrevivência: "SAB" };
