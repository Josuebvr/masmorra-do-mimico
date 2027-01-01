/* O caderno: uma janela que flutua sobre a cena, para desenhar enquanto é a vez dos outros.
   Fica guardado neste aparelho. Só sai daqui quando a pessoa baixa a imagem ou manda na conversa. */

import { enviar, mesa, ouvir } from "./conexao.js";
import { avisar, botao, botaoIcone, escolha, h, pintar } from "./base.js";
import { baixar, subir } from "./arquivos.js";
import { outros } from "./conversa.js";
import { criarJanela, guardar, ler } from "./janela.js";

const L = 1200, A = 900, PAPEL = "#f7f1e3";
const CORES = [["#1b1426", "Preto"], ["#8a8296", "Cinza"], ["#d13438", "Vermelho"], ["#e8862e", "Laranja"], ["#e5bd2f", "Amarelo"], ["#3c9a4e", "Verde"], ["#2f74c9", "Azul"], ["#7d45c7", "Roxo"], ["#8a5a34", "Marrom"], ["#eab48f", "Pele"]];
const PONTAS = [[5, "Fina"], [14, "Média"], [38, "Grossa"]];

/** Cada risco é { c: cor, l: largura, p: [x, y, x, y…] }. { limpo: true } apaga tudo o que veio antes, e também pode ser desfeito. */
let riscos = [], refazer = [], cor = CORES[0][0], ponta = 5, borracha = false, para = "", mandando = false;

const chaveDe = () => `mdm-caderno-${mesa.id}-${mesa.eu}`;
const desdeOLimpo = () => riscos.slice(riscos.findLastIndex((r) => r.limpo) + 1);
let semLugar = false;
function guardarDesenho() {
  if (!guardar(chaveDe(), desdeOLimpo()) && !semLugar) { semLugar = true; avisar("O desenho ficou grande demais para guardar aqui. Baixe a imagem para não perder."); }
}

/** Risca do ponto `de` em diante, com as curvas passando pelo meio de cada par de pontos. */
function riscar(c, { c: cor, l, p }, de = 0) {
  const n = p.length / 2, em = (i) => [p[i * 2], p[i * 2 + 1]], meio = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  c.strokeStyle = c.fillStyle = cor; c.lineWidth = l; c.lineCap = c.lineJoin = "round";
  c.beginPath();
  if (n === 1) { c.arc(...em(0), l / 2, 0, 7); return c.fill(); }
  c.moveTo(...(de > 1 ? meio(em(de - 2), em(de - 1)) : em(0)));
  for (let i = Math.max(1, de - 1); i < n - 1; i++) c.quadraticCurveTo(...em(i), ...meio(em(i), em(i + 1)));
  c.lineTo(...em(n - 1));
  c.stroke();
}

function montar(j, el) {
  const folha = h("canvas", { width: L, height: A, classe: "caderno-folha", role: "img", "aria-label": "Folha de desenho" }), c = folha.getContext("2d");
  const barra = h("div", { classe: "caderno-barra" }), pe = h("div", { classe: "janela-pe" });
  const v = ler(chaveDe()); riscos = Array.isArray(v) ? v : [];

  const tudo = () => { c.fillStyle = PAPEL; c.fillRect(0, 0, L, A); desdeOLimpo().forEach((r) => riscar(c, r)); };
  const mudou = () => { guardarDesenho(); pintarBarra(); };
  const desfaz = () => { if (riscos.length) { refazer.push(riscos.pop()); tudo(); mudou(); } };
  const refaz = () => { if (refazer.length) { riscos.push(refazer.pop()); tudo(); mudou(); } };
  const pintarBarra = () => {
    const vazia = !desdeOLimpo().length;
    pintar(barra,
      h("div", { classe: "caderno-cores", role: "group", "aria-label": "Cor" },
        CORES.map(([k, nome]) => h("button", { type: "button", chave: k, title: nome, "aria-label": nome, "aria-pressed": String(!borracha && cor === k), estilo: { "--cor": k }, onclick: () => { [cor, borracha] = [k, false]; pintarBarra(); } })),
        h("label", { chave: "outra", classe: "outra-cor" + (!borracha && !CORES.some(([k]) => k === cor) ? " atual" : ""), title: "Outra cor" }, h("input", { type: "color", "aria-label": "Outra cor", valor: cor, oninput: (e) => { [cor, borracha] = [e.target.value, false]; pintarBarra(); } }))),
      h("div", { classe: "caderno-pontas", role: "group", "aria-label": "Ponta" },
        PONTAS.map(([n, nome]) => h("button", { type: "button", chave: "p" + n, title: `Ponta ${nome.toLowerCase()}`, "aria-label": `Ponta ${nome.toLowerCase()}`, "aria-pressed": String(ponta === n), onclick: () => { ponta = n; pintarBarra(); } }, h("i", { estilo: { "--n": `${4 + n / 3}px` } })))),
      h("div", { classe: "caderno-acoes" },
        botaoIcone("borracha", "Borracha", () => { borracha = !borracha; pintarBarra(); }, { "aria-pressed": String(borracha) }),
        botaoIcone("voltar", "Desfazer o risco", desfaz, { disabled: !riscos.length }),
        botaoIcone("voltar", "Refazer o risco", refaz, { classe: "virado", disabled: !refazer.length }),
        botaoIcone("lixo", "Limpar a folha", () => { riscos.push({ limpo: true }); refazer = []; tudo(); mudou(); }, { disabled: vazia })));
    if (para && !outros().includes(para)) para = "";
    pintar(pe,
      botao("Baixar", () => folha.toBlob((b) => b && baixar(b, nomeDoArquivo() + ".png"), "image/png"), { classe: "pequeno", disabled: vazia, title: "Guardar como imagem neste aparelho" }),
      h("span", { classe: "cresce" }),
      escolha(para, [["", "Para todos"], ...outros().map((n) => [n, `Só ${n}${n === mesa.dono ? " (mestre)" : ""}`])], (x) => { para = x; }, { "aria-label": "Quem recebe" }),
      botao(mandando ? "Mandando…" : "Mandar", mandar, { classe: "pequeno principal", disabled: vazia || mandando }));
  };
  async function mandar() {
    const quem = para;
    mandando = true; pintarBarra();
    try {
      const b = await new Promise((r) => folha.toBlob(r, "image/webp", 0.9));
      const arquivo = await subir(b, `${nomeDoArquivo()}.${b.type === "image/webp" ? "webp" : "png"}`);
      if (enviar({ tipo: "desenho", arquivo, para: quem || null })) avisar(quem ? `Desenho mandado só para ${quem}.` : "Desenho mandado para todos.");
    } catch (e) { avisar(e.message || "Não consegui mandar o desenho. Tente de novo."); }
    mandando = false; pintarBarra();
  }

  /* ---------- riscar ---------- */
  let atual = null, dedo = null;
  const ponto = (e) => { const q = folha.getBoundingClientRect(); return [Math.round(((e.clientX - q.left) / q.width) * L), Math.round(((e.clientY - q.top) / q.height) * A)]; };
  folha.onpointerdown = (e) => {
    if (e.button || dedo != null) return;
    e.preventDefault();
    dedo = e.pointerId; folha.setPointerCapture(dedo);
    // A borracha é mais larga que a ponta: apagar com um fio não serve.
    atual = { c: borracha ? PAPEL : cor, l: borracha ? ponta * 2.5 : ponta, p: ponto(e) };
    riscar(c, atual);
  };
  folha.onpointermove = (e) => {
    if (e.pointerId !== dedo) return;
    const de = atual.p.length / 2, vieram = e.getCoalescedEvents?.() || [];
    for (const x of vieram.length ? vieram : [e]) {
      const [u, v] = ponto(x), n = atual.p.length;
      if (Math.hypot(u - atual.p[n - 2], v - atual.p[n - 1]) >= 3) atual.p.push(u, v);
    }
    if (atual.p.length / 2 > de) riscar(c, atual, de);
  };
  const soltar = () => { dedo = null; riscos.push(atual); atual = null; refazer = []; tudo(); mudou(); };
  folha.onpointerup = folha.onpointercancel = (e) => { if (e.pointerId === dedo) soltar(); };
  el.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || !/^[zy]$/i.test(e.key)) return;
    e.preventDefault();
    if (e.key.toLowerCase() === "y" || e.shiftKey) refaz(); else desfaz();
  });

  ouvir("presenca", () => j.aberta && j.pintar());
  // A tela pode ser montada de novo no meio de um risco, e aí ninguém avisa que o dedo soltou.
  return { partes: [barra, folha, pe], pintar: pintarBarra, abrir() { if (atual) soltar(); tudo(); } };
}
const nomeDoArquivo = () => `desenho-${new Date().toLocaleDateString("sv")}`;

export const caderno = criarJanela({ chave: "caderno", nome: "Caderno", ic: "lapis", classe: "caderno", prop: A / L, sobra: 150, montar });
