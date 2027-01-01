/* A tela do gerador: escolher, sortear outro e ajustar. Serve à página /mapas/ e à janela dentro da mesa. */

import { avisar, botao, botaoIcone, campo, h, pintar } from "../../mesa/js/base.js";
import { PORTAS, TAMANHOS, TIPOS, cabe, contornoDaSala, gerar, lerCodigo, novoCodigo, medida, objetoEm, passagemPerto, regiaoEm, sorte, temasDe } from "./gerar.js";
import { desenhar, pontosPorCasa } from "./desenhar.js";
import { OBJETOS } from "./objetos.js";

const miniaturas = new Map();
/** O desenho do objeto num botão. */
function miniatura(tipo, tema) {
  const k = OBJETOS[tipo].fora ? tipo + tema : tipo;
  if (!miniaturas.has(k)) {
    const { w, h: a, des } = OBJETOS[tipo], t = document.createElement("canvas"), c = t.getContext("2d"), e = 60 / Math.max(w, a);
    t.width = t.height = 64;
    c.translate(32, 32);
    c.scale(e, e);
    c.lineCap = c.lineJoin = "round";
    c.sombra = () => {};
    des(c, sorte(tipo), tema);
    miniaturas.set(k, t.toDataURL());
  }
  return miniaturas.get(k);
}

/** `rodape(editor)`: os botões de quem usa. `aoMudar(codigo)`: a cada mapa novo. */
export function editorDeMapa({ codigo, rodape = () => null, aoMudar = () => {} } = {}) {
  let m, pronto, usar = "escolher", porta = "porta", objeto = "caixa", sala = null, preso = null, perto = 1, erro = "";
  const antes = [], desfazer = [];
  const vista = h("canvas", { classe: "g-tela", role: "img", "aria-label": "O mapa gerado" }), rolo = h("div", { classe: "g-rolo", tabindex: 0, "aria-label": "Mapa" }, vista);
  const criar = h("div", { classe: "g-criar secoes" }), ajustar = h("div", { classe: "g-ajustar secoes" }), pe = h("div", { classe: "g-pe" });
  const eu = { el: h("div", { classe: "gerador" }, h("div", { classe: "g-medida" }, criar, h("div", { classe: "g-mapa" }, rolo, pe), ajustar)), get mapa() { return m; }, tela, atualizar: () => refazer(false) };

  /* ---------- Desenho ---------- */

  /** Um lugar dentro da sala para o número: perto do meio e sem objeto. */
  function lugarDoNumero(s) {
    const L = m.L, meio = [0, 1].map((k) => s.casas.reduce((t, c) => t + (k ? Math.floor(c / L) : c % L), 0) / s.casas.length);
    const peso = (c) => Math.hypot((c % L) - meio[0], Math.floor(c / L) - meio[1]) + (objetoEm(m, c % L, Math.floor(c / L)) ? 1.6 : 0);
    const c = s.casas.reduce((a, b) => (peso(b) < peso(a) ? b : a));
    return [(c % L) + 0.5, Math.floor(c / L) + 0.5];
  }
  function anotar(c, { numeros, grade }) {
    const P = pontosPorCasa(m);
    if (grade) {
      c.strokeStyle = "rgb(0 0 0 / .28)";
      c.lineWidth = Math.max(1, P / 40);
      c.beginPath();
      if (m.fora) { for (let x = 1; x < m.L; x++) { c.moveTo(x * P, 0); c.lineTo(x * P, m.A * P); } for (let y = 1; y < m.A; y++) { c.moveTo(0, y * P); c.lineTo(m.L * P, y * P); } }
      else for (const s of m.salas) for (const k of s.casas) c.rect((k % m.L) * P, Math.floor(k / m.L) * P, P, P);
      c.stroke();
    }
    if (!numeros) return;
    c.textAlign = "center";
    c.textBaseline = "middle";
    const bola = ([x, y], texto, fundo, letra, r) => { c.beginPath(); c.arc(x * P, y * P, r * P, 0, 7); c.fillStyle = fundo; c.fill(); c.strokeStyle = letra; c.lineWidth = P * 0.05; c.stroke(); c.fillStyle = letra; c.font = `700 ${r * P * 1.15}px Inter, sans-serif`; c.fillText(texto, x * P, (y + r * 0.08) * P); };
    for (const s of m.salas) if (!s.corredor) bola(lugarDoNumero(s), s.id, "#120a20d9", "#f3d58a", 0.5);
    for (const p of m.portas) if (p.tipo === "secreta") bola([p.x + (p.em === "v" ? 0 : 0.5), p.y + (p.em === "v" ? 0.5 : 0)], "S", "#5b21b6e6", "#ffffff", 0.36);
  }
  function mostrar() {
    const P = pontosPorCasa(m), c = vista.getContext("2d");
    c.drawImage(pronto, 0, 0);
    if (sala != null) {
      c.beginPath();
      contornoDaSala(m, sala).forEach(([x, y]) => c.lineTo(x * vista.width, y * vista.height));
      c.closePath();
      c.strokeStyle = "#f3d58a";
      c.lineWidth = P * 0.1;
      c.stroke();
    }
    anotar(c, { numeros: true });
    if (preso && m.objetos.includes(preso)) { const [w, a] = medida(preso); c.strokeStyle = "#c4b5fd"; c.lineWidth = P * 0.09; c.setLineDash([P * 0.2, P * 0.14]); c.strokeRect(preso.x * P, preso.y * P, w * P, a * P); c.setLineDash([]); }
  }
  /** Uma cópia limpa, para baixar ou mandar à mesa. */
  function tela(opcoes = {}) {
    const t = Object.assign(document.createElement("canvas"), { width: pronto.width, height: pronto.height }), c = t.getContext("2d");
    c.drawImage(pronto, 0, 0);
    anotar(c, opcoes);
    return t;
  }
  function refazer(desenho = true) {
    if (desenho) pronto = desenhar(m);
    if (vista.width !== pronto.width || vista.height !== pronto.height) Object.assign(vista, { width: pronto.width, height: pronto.height });
    mostrar();
    paineis();
  }

  /* ---------- Mudanças ---------- */

  function abrir(novo, guardar = true) {
    let g;
    try { g = gerar(novo); } catch (e) { erro = e.message; return paineis(); }
    if (m && guardar) antes.push(m.codigo);
    m = g;
    if (m.fora && usar === "porta") usar = "escolher";
    [erro, sala, preso, desfazer.length] = ["", null, null, 0];
    refazer();
    aoMudar(m.codigo);
  }
  const outro = (campos = {}) => abrir(novoCodigo({ tipo: m.tipo, tamanho: m.tamanho, tema: m.tema, ...campos }));
  /** O tema muda as cores e os móveis, mas o traçado é outro: o código também muda. */
  const lembrar = () => { desfazer.push(structuredClone({ portas: m.portas, objetos: m.objetos })); if (desfazer.length > 60) desfazer.shift(); };
  const mexer = (f) => { lembrar(); f(); refazer(); };

  function tocar(e) {
    const q = vista.getBoundingClientRect(), x = ((e.clientX - q.left) / q.width) * m.L, y = ((e.clientY - q.top) / q.height) * m.A, a = Math.floor(x), b = Math.floor(y), o = objetoEm(m, a, b), n = regiaoEm(m, a, b);
    const passagem = passagemPerto(m, x, y), ja = passagem && m.portas.find((p) => p.x === passagem.x && p.y === passagem.y && p.em === passagem.em);
    const tirar = (v) => mexer(() => { m.objetos = m.objetos.filter((k) => k !== v); });
    if (usar === "porta") {
      if (!passagem) return avisar(m.dentro ? "Clique na parede entre um cômodo e outro." : "Clique na passagem entre uma sala e outra.");
      return mexer(() => { const p = ja || (m.portas.push({ ...passagem }), m.portas.at(-1)); p.tipo = p.tipo === porta ? null : porta; });
    }
    if (usar === "apagar") return o ? tirar(o) : ja?.tipo && mexer(() => (ja.tipo = null));
    if (usar === "objeto") {
      if (o) return mexer(() => girar(o));
      const novo = { tipo: objeto, x: a, y: b, r: 0 };
      return cabe(m, novo) ? mexer(() => m.objetos.push(novo)) : avisar(n < 0 ? m.predios ? "Aqui é casa. Escolha a rua ou a praça." : m.fora ? "A mata é fechada aqui. Escolha um lugar aberto." : "Objetos ficam no chão." : "Não cabe aqui.");
    }
    if (o && o !== preso) { preso = o; sala = null; return refazer(false); }
    if (preso && !o) {
      const novo = { ...preso, x: a, y: b };
      if (cabe(m, novo, preso)) return mexer(() => { Object.assign(preso, novo); preso = null; });
      if (n >= 0) return avisar("Não cabe aqui.");
    }
    preso = null;
    sala = n < 0 || sala === n ? null : n;
    refazer(false);
    if (sala != null) ajustar.querySelector(`[data-k="s${sala}"]`)?.scrollIntoView({ block: "nearest" });
  }
  function girar(o) {
    for (let k = 1; k < 4; k++) { const novo = { ...o, r: (o.r + k) % 4 }; if (cabe(m, novo, o)) return Object.assign(o, novo); }
  }
  vista.addEventListener("click", tocar);

  /* ---------- Painéis ---------- */

  const segmentos = (nome, lista, atual, f) => h("div", { classe: "campo", chave: "seg" + nome }, h("span", null, nome), h("div", { classe: "segmentos", role: "group", "aria-label": nome }, lista.map(([k, t]) => h("button", { type: "button", "aria-pressed": String(k === atual), onclick: () => f(k) }, t))));
  function paineis() {
    pintar(criar,
      segmentos("Tipo", Object.entries(TIPOS), m.tipo, (tipo) => outro({ tipo })), segmentos("Tamanho", Object.entries(TAMANHOS).map(([k, v]) => [k, v[0]]), m.tamanho, (tamanho) => outro({ tamanho })), segmentos("Tema", Object.entries(temasDe(m.tipo)), m.tema, (tema) => outro({ tema })),
      h("div", { classe: "linha" }, botao("Outro mapa", () => outro(), { classe: "principal cresce" }), botao("Anterior", () => abrir(antes.pop(), false), { disabled: !antes.length, title: "Voltar ao mapa que estava aqui antes" })),
      h("div", { chave: "codigo" }, campo("Código deste mapa", h("input", { valor: m.codigo, spellcheck: "false", autocomplete: "off", maxlength: 14, onfocus: (e) => e.target.select(),
        onchange: (e) => { const p = lerCodigo(e.target.value); if (!p) { erro = "Este código não é de um mapa."; return paineis(); } if (p.codigo !== m.codigo) abrir(p.codigo); } })),
        h("small", { classe: erro ? "g-erro" : "g-nota", role: erro ? "alert" : null }, erro || "Guarde para abrir o mesmo mapa depois. Os ajustes não entram no código.")));
    pintar(pe, h("div", { classe: "linha" }, h("span", { classe: "g-nota cresce" }, `${m.L} × ${m.A} casas. Os números só aparecem para você.`),
      botao("−", () => { perto = Math.max(1, perto - 0.5); lupa(); }, { classe: "pequeno", "aria-label": "Afastar", disabled: perto <= 1 }), botao("+", () => { perto = Math.min(4, perto + 0.5); lupa(); }, { classe: "pequeno", "aria-label": "Aproximar", disabled: perto >= 4 })), rodape(eu));
    const modo = (k, t) => [k, t], dicas = { escolher: preso ? "Clique numa casa vazia para levar o objeto até lá." : "Clique num objeto para mover, ou num lugar do mapa para achar o nome dele.", porta: m.dentro ? "Clique numa parede para pôr uma porta. Clique de novo para fechar a parede." : "Clique numa passagem para pôr. Clique de novo para tirar.", objeto: `${OBJETOS[objeto].nome}: clique no chão para pôr. Clique num objeto para girar.`, apagar: m.fora ? `Clique num objeto para tirar. ${m.predios ? "As casas são fixas." : "A mata em volta é fixa."}` : "Clique num objeto ou numa porta para tirar." };
    pintar(ajustar,
      h("div", { chave: "ferramentas", classe: "secoes" }, segmentos("Ajustar", [modo("escolher", "Mover"), !m.fora && modo("porta", "Portas"), modo("objeto", "Objetos"), modo("apagar", "Apagar")].filter(Boolean), usar, (k) => { [usar, preso] = [k, null]; refazer(false); }),
        usar === "porta" && h("div", { classe: "segmentos", chave: "portas", role: "group", "aria-label": "Tipo de porta" }, Object.entries(PORTAS).map(([k, t]) => h("button", { type: "button", "aria-pressed": String(k === porta), onclick: () => { porta = k; paineis(); } }, t))),
        usar === "objeto" && h("div", { classe: "g-objetos", chave: "objetos", role: "group", "aria-label": "Objeto" }, Object.entries(OBJETOS).sort((a, b) => (m.fora ? !!b[1].fora - !!a[1].fora : 0)).map(([k, o]) => h("button", { type: "button", title: o.nome, "aria-label": o.nome, "aria-pressed": String(k === objeto), onclick: () => { objeto = k; paineis(); } }, h("img", { src: miniatura(k, m.tema), alt: "", width: 34, height: 34 })))),
        h("p", { classe: "dica" }, dicas[usar]),
        h("div", { classe: "linha" }, preso && [botao("Girar", () => mexer(() => girar(preso)), { classe: "pequeno" }), botao(`Tirar ${OBJETOS[preso.tipo].nome.toLowerCase()}`, () => mexer(() => { m.objetos = m.objetos.filter((o) => o !== preso); preso = null; }), { classe: "pequeno" })],
          botao("Desfazer", () => { Object.assign(m, desfazer.pop()); preso = null; refazer(); }, { classe: "pequeno", disabled: !desfazer.length }))),
      h("div", { chave: "salas", classe: "secoes" }, h("h3", null, m.fora ? "Lugares" : "Salas"), h("ul", { classe: "simples g-salas" }, m.salas.map((s, n) => !s.corredor && h("li", { chave: "s" + n, classe: "linha" + (sala === n ? " escolhida" : "") }, h("span", { classe: "g-numero" }, s.id),
        h("input", { classe: "cresce", valor: s.nome, maxlength: 60, "aria-label": `Nome do lugar ${s.id}`, onfocus: () => { if (sala !== n) { sala = n; mostrar(); } }, onchange: (e) => { s.nome = e.target.value.trim() || `Lugar ${s.id}`; paineis(); } }))))));
  }
  function lupa() {
    const q = [(rolo.scrollLeft + rolo.clientWidth / 2) / rolo.scrollWidth, (rolo.scrollTop + rolo.clientHeight / 2) / rolo.scrollHeight];
    vista.style.width = `${perto * 100}%`;
    rolo.scrollTo(q[0] * rolo.scrollWidth - rolo.clientWidth / 2, q[1] * rolo.scrollHeight - rolo.clientHeight / 2);
    paineis();
  }

  abrir(lerCodigo(codigo || "")?.codigo || novoCodigo(), false);
  return eu;
}
