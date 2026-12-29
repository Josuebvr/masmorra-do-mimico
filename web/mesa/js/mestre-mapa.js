/* A aba do mapa: peças, névoa, salas, medidas e áreas. */

import { doc, enviar, gravar, gravarVarios, ouvir, remover, todos } from "./conexao.js";
import { $, avisar, botao, botaoIcone, campo, chave, confirmar, dialogo, escolha, h, novoId, perguntar, vazio } from "./base.js";
import { escolherArquivos, rosto, subirImagem } from "./arquivos.js";
import { Mapa, alternarSala, escreverPontos } from "./mapa.js";
import { mostrarMapa, palco, pecasDoMapa, porPecas, rostoDe, trazerTodos } from "./palco.js";
import { editarDoc, formulario } from "./form.js";
import { deslocamentoDaVez } from "./mestre-combate.js";

let atual = null, repintar = () => {};
export const verMapa = (id) => { atual = id; };
const desenhoDe = (id) => ({ nevoa: false, salas: [], passos: [], ...doc("imagem", id)?.desenho, grade: { ligada: false, casas: 30, x: 0, y: 0, ...doc("imagem", id)?.desenho?.grade } });
const mudar = (campos) => gravar("imagem", atual, { desenho: { ...desenhoDe(atual), ...campos } });

const mapa = new Mapa({
  mover: (p, x, y) => enviar({ tipo: "mover", peca: p.id, x, y }),
  apontar: (x, y) => enviar({ tipo: "apontar", mapa: atual, x, y }),
  clicarPeca: (p) => menuDaPeca(p),
  tocarSala: (s) => gravar("imagem", atual, { desenho: alternarSala({ ...desenhoDe(atual), nevoa: true }, s) }),
  novaSala: async (pontos) => {
    const nome = await perguntar("Nova sala", "Nome da sala", `Sala ${desenhoDe(atual).salas.length + 1}`, "Criar");
    if (nome) mudar({ salas: [...desenhoDe(atual).salas, { id: novoId(), nome, pontos: escreverPontos(pontos) }] });
  },
  pincel: (abre, raio, pontos) => mudar({ nevoa: true, passos: [...desenhoDe(atual).passos, { abre, raio, pontos: escreverPontos(pontos) }] }),
  novaArea: (a) => { gravar("area", novoId(), { mapa: atual, revelada: true, ...a }); usar("mover"); },
  moverArea: async (a, x, y) => {
    if (x != null) return gravar("area", a.id, { x, y });
    const v = await formulario("Área de efeito", [["metros", "Tamanho em metros", "numero"], ["angulo", "Ângulo em graus", "numero"], ["revelada", "Os jogadores veem", "sim"]], doc("area", a.id), { apagar: () => remover(["area", a.id]) });
    if (v) gravar("area", a.id, { metros: v.metros, angulo: v.angulo, revelada: v.revelada });
  },
  medirGrade: (casas, x, y) => { mudar({ grade: { ligada: true, casas, x, y } }); usar("mover"); avisar("Grade acertada."); },
  novoMarcador: (x, y) => editarMarcador(null, { x, y, nome: "", texto: "", revelado: false }),
  clicarMarcador: (i) => editarMarcador(i, doc("imagem", atual).marcadores[i]),
}, { mestre: true });
ouvir("apontar", (e) => e.mapa === atual && mapa.ping(e.x, e.y, e.nome));
ouvir("peca_volta", () => mapa.dados && mostrarDados());

function usar(f) { mapa.usar(f); repintar(); }
const mapas = () => todos("imagem").filter((i) => i.tipo === "Mapa");

async function editarMarcador(i, m) {
  const v = await formulario(i == null ? "Novo marcador" : "Marcador", [
    ["nome", "Nome", "texto", { largo: true }], ["texto", "Notas, só para você", "area"], ["revelado", "Os jogadores veem o nome", "sim"],
    ["destino", "Leva ao mapa", "escolha", { numero: true, lista: [["", "Nenhum"], ...mapas().filter((x) => x.id !== atual).map((x) => [x.id, x.nome])] }],
    i != null && m.destino && ["ir", "", "livre", () => botao(`Abrir “${doc("imagem", m.destino)?.nome}”`, (e) => { atual = m.destino; e.target.closest("dialog").close(); repintar(); })],
  ], m, { apagar: i != null ? () => gravar("imagem", atual, { marcadores: doc("imagem", atual).marcadores.filter((_, j) => j !== i) }) : null });
  if (!v) return;
  const lista = [...(doc("imagem", atual).marcadores || [])];
  if (i == null) lista.push(v); else lista[i] = v;
  gravar("imagem", atual, { marcadores: lista });
}

function menuDaPeca(p) {
  const d = doc("peca", p.id);
  if (!d) return;
  dialogo(p.nome || "Peça", (fechar) => {
    const fazer = (campos) => () => { gravar("peca", p.id, campos); fechar(); };
    const solta = d.personagem == null && d.participante == null;
    return [
      solta && campo("Nome que os jogadores leem", h("input", { valor: d.nome || "", onchange: (e) => gravar("peca", p.id, { nome: e.target.value }) })),
      campo("Tamanho", escolha(d.casas || 1, [[1, "Pequeno ou médio, 1 casa"], [2, "Grande, 2 casas"], [3, "Enorme, 3 casas"], [4, "Imenso, 4 casas"]], (x) => gravar("peca", p.id, { casas: +x }))),
      h("div", { classe: "dialogo-botoes" }, botao("Tirar do mapa", () => { remover(["peca", p.id]); fechar(); }, { classe: "perigo esquerda" }),
        d.personagem == null && botao(d.revelada === false ? "Revelar aos jogadores" : "Esconder dos jogadores", fazer({ revelada: d.revelada === false }), { classe: "principal" })),
    ];
  });
}

async function novoMapa() {
  const [f] = await escolherArquivos("image/*");
  if (!f) return;
  try {
    avisar("Enviando o mapa…", 2000);
    const id = novoId();
    gravar("imagem", id, { nome: f.name.replace(/\.\w+$/, ""), tipo: "Mapa", ...(await subirImagem(f)), desenho: { nevoa: true, salas: [], passos: [], grade: { ligada: true, casas: 30, x: 0, y: 0 } } });
    atual = id;
    repintar();
  } catch (e) { avisar(e.message); }
}
function pecaSolta() {
  const gente = [...todos("npc").map((n) => ({ nome: n.nome, publico: n.nome_publico || n.nome, retrato: n.retrato, lado: "Aliado" })), ...todos("criatura").map((n) => ({ nome: n.nome, publico: n.nome_publico || n.nome, retrato: n.retrato, lado: n.lado, casas: n.casas }))];
  dialogo("Pôr no mapa", (fechar) => [
    h("form", { classe: "linha", onsubmit: (e) => { e.preventDefault(); const nome = e.target.elements[0].value.trim(); if (nome) { porPecas(atual, [{ nome }], centro()); fechar(); } } }, h("input", { placeholder: "Nome da peça", maxlength: 60, "aria-label": "Nome da peça" }), h("button", { classe: "botao principal" }, "Pôr")),
    h("div", { classe: "lista-gente" }, gente.map((g) => h("button", { type: "button", onclick: () => { porPecas(atual, [{ nome: g.publico, retrato: g.retrato, lado: g.lado, casas: g.casas || 1, revelada: false }], centro()); fechar(); } }, rosto(rostoDe(g), g.nome), g.nome))),
    h("p", { classe: "dica" }, "NPCs e criaturas entram escondidos. Clique na peça para revelar."),
  ]);
}
/** O grupo entra na sala aberta por último, para não nascer dentro da névoa. */
const entrada = () => {
  const d = desenhoDe(atual), sala = d.nevoa && d.salas.find((x) => x.id === d.passos.findLast((p) => p.sala != null && p.abre !== false)?.sala);
  if (!sala) return centro();
  const v = sala.pontos.split(" ").map((p) => p.split(",").map(Number));
  return [0, 1].map((i) => (Math.min(...v.map((p) => p[i])) + Math.max(...v.map((p) => p[i]))) / 2);
};
const centro = () => [Math.min(0.95, Math.max(0.05, mapa.vista.x)), Math.min(0.95, Math.max(0.05, mapa.vista.y))];

function mostrarDados() {
  const i = doc("imagem", atual), d = deslocamentoDaVez();
  mapa.sobra = d?.limite != null ? Math.max(0, d.limite - d.andou) : null;
  mapa.mostrar(i && { id: atual, arquivo: i.arquivo, largura: i.largura, altura: i.altura, desenho: desenhoDe(atual), marcadores: i.marcadores, pecas: pecasDoMapa(atual), areas: todos("area").filter((a) => a.mapa === atual) });
}

export function abaMapa(refazer) {
  repintar = refazer;
  const lista = mapas(), noAr = palco().modo === "mapa" ? palco().mapa : null;
  if (!lista.some((m) => m.id === atual)) atual = noAr ?? lista[0]?.id ?? null;
  if (atual == null) return vazio("Nenhum mapa ainda. Envie a imagem de um mapa; ele nasce coberto de névoa e você abre as salas durante o jogo.", botao("Enviar mapa", novoMapa, { classe: "principal" }));
  const i = doc("imagem", atual), d = desenhoDe(atual), k = doc("combate", 0), f = mapa.ferramenta;
  mostrarDados();
  const bt = (id, ic, t) => botaoIcone(ic, t, () => usar(f === id ? "mover" : id), { "aria-pressed": String(f === id) });
  const dicas = {
    sala: d.salas.length ? "Clique numa sala para abrir ou cobrir." : "Este mapa não tem salas. Desenhe uma com a ferramenta ao lado.", poligono: "Clique nos cantos e feche no primeiro, ou arraste à mão livre.",
    abrir: "Pinte por onde o grupo passou.", cobrir: "Pinte o que deve voltar a ficar coberto.", regua: "Arraste para medir.", apontar: "Clique: todos veem o ponto piscar.",
    marcador: "Clique onde fica o marcador.", area: "Clique na origem e arraste na direção.",
  };
  const grupo = todos("personagem").map((p) => ({ personagem: p.id })), inimigos = (k?.participantes || []).filter((p) => p.personagem == null).map((p) => ({ participante: p.id, casas: p.ficha.casas || 1 }));
  return h("div", { classe: "aba-mapa", chave: "aba-mapa" },
    h("header", { classe: "mapa-topo" },
      escolha(atual, lista.map((m) => [m.id, m.nome + (m.id === noAr ? " (na tela)" : "")]), (x) => { atual = +x; refazer(); }, { "aria-label": "Mapa" }),
      noAr === atual && !palco().escondido ? h("span", { classe: "no-ar" }, "Na tela dos jogadores") : botao("Mostrar aos jogadores", () => mostrarMapa(atual), { classe: "principal" }),
      botao("Focar todos aqui", () => trazerTodos(mapa.vista, mapa.el.clientWidth / mapa.medidas().larg), { title: "A tela dos jogadores vem para este ponto" }),
      botaoIcone("mais", "Enviar outro mapa", novoMapa),
      botaoIcone("engrenagem", "Nome e notas do mapa", () => editarDoc("imagem", atual, "Mapa", [["nome", "Nome", "texto", { largo: true }], ["ato", "Ato", "numero"], ["notas", "Notas, só para você", "area"]]))),
    h("div", { classe: "mapa-corpo" },
      h("div", { classe: "mapa-area", chave: "area" }, mapa.el,
        h("div", { classe: "ferramentas" }, bt("mover", "mover", "Mover peças"), bt("sala", "sala", "Abrir ou cobrir uma sala"), bt("abrir", "pincel", "Abrir a névoa com o pincel"), bt("cobrir", "semOlho", "Cobrir com o pincel"), bt("poligono", "poligono", "Desenhar uma sala"),
          bt("regua", "regua", "Medir distância"), bt("area", "chama", "Área de efeito"), bt("marcador", "marca", "Pôr um marcador"), bt("apontar", "alvo", "Apontar para todos"), bt("grade", "grade", "Acertar a grade pelo desenho do mapa"), botaoIcone("todos", "Ver o mapa inteiro", () => mapa.enquadrar())),
        (dicas[f] || ["abrir", "cobrir", "area", "grade"].includes(f)) && h("div", { classe: "opcoes-ferramenta" }, dicas[f],
          (f === "abrir" || f === "cobrir") && h("label", null, " Tamanho ", h("input", { type: "range", min: 0.01, max: 0.15, step: 0.005, valor: mapa.raio, oninput: (e) => { mapa.raio = +e.target.value; mapa.desenhar(); } })),
          f === "area" && [escolha(mapa.forma, [["esfera", "Esfera"], ["cone", "Cone"], ["linha", "Linha"], ["cubo", "Cubo"]], (x) => (mapa.forma = x)), h("input", { type: "number", min: 1.5, step: 1.5, valor: mapa.tamanho, "aria-label": "Metros", onchange: (e) => (mapa.tamanho = +e.target.value || 6) }), " m"],
          f === "grade" && ["Arraste por cima de ", h("input", { type: "number", min: 1, max: 50, valor: mapa.casasDoGesto || 5, "aria-label": "Casas", onchange: (e) => (mapa.casasDoGesto = +e.target.value || 5) }), " casas do desenho, de canto a canto."])),
      h("aside", { classe: "mapa-lado" },
        h("h3", null, "Peças"),
        h("div", { classe: "pilha" }, grupo.length > 0 && botao("Pôr o grupo", () => porPecas(atual, grupo, entrada())), inimigos.length > 0 && botao("Pôr os inimigos do combate", () => porPecas(atual, inimigos, centro())), botao("Pôr outra peça", pecaSolta)),
        h("ul", { classe: "simples" }, pecasDoMapa(atual).map((p) => h("li", { chave: "p" + p.id }, h("button", { type: "button", classe: "linha-peca" + (p.revelada === false || p.oculto ? " oculta" : ""), onclick: () => mapa.focar(p.x, p.y), ondblclick: () => menuDaPeca(p) }, rosto(p.mini, p.nome, p.cor), p.nome)))),
        h("h3", null, "Névoa"),
        chave("Cobrir este mapa de névoa", d.nevoa, (v) => mudar({ nevoa: v })),
        h("ul", { classe: "simples" }, d.salas.map((s) => {
          const aberta = [...d.passos].reverse().find((p) => p.sala === s.id)?.abre;
          return h("li", { classe: "linha-sala", chave: "s" + s.id }, h("button", { type: "button", "aria-pressed": String(!!aberta), title: aberta ? "Cobrir" : "Abrir", onclick: () => gravar("imagem", atual, { desenho: alternarSala({ ...d, nevoa: true }, s.id) }) }, h("span", { classe: "luz" + (aberta ? " acesa" : "") }), s.nome),
            botaoIcone("lixo", "Apagar sala", async () => { if (await confirmar("Apagar sala", `O contorno de “${s.nome}” some do mapa.`, "Apagar")) mudar({ salas: d.salas.filter((x) => x.id !== s.id), passos: d.passos.filter((x) => x.sala !== s.id) }); }));
        })),
        d.passos.length > 0 && h("div", { classe: "pilha" }, botao("Desfazer último gesto", () => mudar({ passos: d.passos.slice(0, -1) })), botao("Cobrir tudo de novo", async () => { if (await confirmar("Cobrir tudo", "Todas as salas e pinceladas voltam para a névoa.", "Cobrir")) mudar({ nevoa: true, passos: [] }); })),
        h("h3", null, "Grade"),
        chave("Mostrar a grade", d.grade.ligada, (v) => mudar({ grade: { ...d.grade, ligada: v } })),
        campo("Casas na largura", h("input", { type: "number", min: 4, max: 300, step: "any", valor: d.grade.casas, onchange: (e) => mudar({ grade: { ...d.grade, casas: Math.min(300, Math.max(4, +e.target.value || 30)) } }) })),
        i.notas && [h("h3", null, "Notas"), h("p", { classe: "notas" }, i.notas)])));
}
