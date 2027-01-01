/* "Subiu de nível!": o que mudou na ficha, os poderes que chegaram e as escolhas que faltam, numa tela só.
   Quem muda a ficha é o servidor (src/mesa/progresso.rs e classe.rs); aqui se mostra e se escolhe. */

import { enviar, mesa, ouvir, todos } from "./conexao.js";
import { ATRIBUTOS, avisar, botao, campo, dialogo, escolha, h, pintar, sinal } from "./base.js";
import { CLASSES } from "./classes.js";
import { CAMINHO } from "./caminho.js";
import { opcoesPara } from "./escolhas.js";
import { classeDe } from "./equipamento.js";
import { contagem, escolherMagias, maiorCirculo, quantasMagias } from "./magias.js";
import { nivelDe } from "./niveis.js";

const TALENTOS = [["Agarrador", "Ao acertar um golpe desarmado, pode ferir e agarrar juntos. Vantagem contra quem você agarrou, e arrastar não atrasa você.", ["FOR", "DES"]], ["Alerta", "Soma a proficiência à iniciativa e pode trocar de lugar na ordem com um aliado."], ["Atacante Selvagem", "Uma vez por turno, rola o dano da arma duas vezes e escolhe."],
  ["Habilidoso", "Proficiência em três perícias ou ferramentas à sua escolha."], ["Iniciado em Magia", "Dois truques e uma magia de 1º círculo de clérigo, druida ou mago."]];
const TODOS = ATRIBUTOS.map(([a]) => a);
const DADIVAS = [["Dádiva da Proeza em Combate", "Uma vez por turno, um ataque que errou acerta.", TODOS], ["Dádiva da Viagem Dimensional", "Depois de atacar ou conjurar, some e aparece a até 9 m.", TODOS], ["Dádiva do Destino", "Soma ou tira 2d4 do d20 de alguém a até 18 m. Volta na iniciativa ou no descanso.", TODOS], ["Dádiva da Ofensiva Irresistível", "Seus golpes físicos ignoram resistência, e o 20 natural causa dano extra.", ["FOR", "DES"]],
  ["Dádiva da Recordação de Magia", "Ao gastar espaço do 1º ao 4º círculo, rola 1d4: se der o círculo, não gasta.", ["INT", "SAB", "CAR"]], ["Dádiva do Espírito da Noite", "No escuro ou na penumbra, pode ficar invisível e resiste a quase tudo.", TODOS], ["Dádiva da Visão Verdadeira", "Enxerga a verdade a até 18 m.", TODOS]];
const TITULO = { atributos: "Atributos ou talento", dadiva: "Dádiva épica", pericias: "Proficiência em dobro", estilo: "Estilo de luta", meta: "Metamágica", invocacao: "Invocação mística" };

export const faltaEscolher = (p) => (p.escolhas || []).reduce((n, [, q]) => n + q, 0);
const achar = (id, mestre) => (mestre ? todos("personagem") : mesa.visao?.meus || []).find((p) => p.id === id);
const evoluir = (p, e) => enviar({ tipo: "personagem", id: p.id, acao: "evoluir", ...e });

/** +2 em um, ou +1 em dois. */
function deAtributos(p, st, repintar) {
  const at = p.ficha?.atributos || {}, v = st.mais ??= {}, soma = Object.values(v).reduce((a, b) => a + b, 0), m = (n) => Math.floor((n - 10) / 2);
  return [h("p", { classe: "dica" }, "Some 2 pontos: os dois no mesmo, ou um em cada. O modificador só muda nos números pares. O máximo é 20."),
    h("div", { classe: "sobe-atributos" }, ATRIBUTOS.map(([a, nome]) => {
      const tem = at[a] ?? 10, n = v[a] || 0;
      return h("button", { type: "button", chave: a, title: nome, "aria-pressed": String(n > 0), disabled: !n && (soma >= 2 || tem >= 20), onclick: () => { const novo = n < 2 && soma < 2 && tem + n < 20 ? n + 1 : 0; if (novo) v[a] = novo; else delete v[a]; repintar(); } },
        h("small", null, a), h("b", null, n ? `${tem} → ${tem + n}` : tem), h("small", null, m(tem + n) !== m(tem) ? `${sinal(m(tem))} → ${sinal(m(tem + n))}` : sinal(m(tem))));
    })),
    h("div", { classe: "linha" }, botao("Aumentar", () => evoluir(p, { que: "atributos", mais: v }) && (st.aberta = null, st.mais = {}), { classe: "principal", disabled: soma !== 2 }), botao("Prefiro um talento", () => { st.talento = {}; repintar(); }))];
}
function deTalento(p, st, lista, repintar) {
  const t = st.talento ??= {}, opcoes = [...lista, ["Outro", "Do seu livro: escreva o nome e o que faz."]], feito = lista.find(([n]) => n === t.nome), at = t.outro ? TODOS : feito?.[2], pronto = t.nome?.trim() && (!feito?.[2] || t.atributo);
  return [h("div", { classe: "escolhas" }, opcoes.map(([nome, texto]) => h("button", { type: "button", chave: nome, "aria-pressed": String(nome === "Outro" ? !!t.outro : !t.outro && t.nome === nome), onclick: () => { st.talento = nome === "Outro" ? { outro: true } : { nome, texto }; repintar(); } }, h("b", null, nome), h("small", null, texto)))),
    t.outro && h("div", { classe: "grade-campos" }, campo("Nome", h("input", { valor: t.nome || "", maxlength: 80, oninput: (e) => { t.nome = e.target.value; repintar(); } })), campo("O que faz", h("textarea", { rows: 2, valor: t.texto || "", maxlength: 800, oninput: (e) => (t.texto = e.target.value) }), "largo")),
    at && campo(t.outro ? "Aumenta algum atributo?" : "Também soma 1 em", escolha(t.atributo || "", [["", t.outro ? "Nenhum" : "Escolha…"], ...at.map((a) => [a, ATRIBUTOS.find(([k]) => k === a)[1]])], (a) => { t.atributo = a; repintar(); })),
    h("div", { classe: "linha" }, botao("Escolher este", () => evoluir(p, { que: "talento", nome: t.nome, texto: t.texto || "", ...(t.atributo && { atributo: t.atributo }) }) && (st.aberta = st.talento = null), { classe: "principal", disabled: !pronto }), lista === TALENTOS && botao("Voltar aos atributos", () => { st.talento = null; repintar(); }))];
}
function dePericias(p, st, n, repintar) {
  const f = p.ficha || {}, v = st.pericias ??= [], livres = (f.pericias || []).filter((x) => !(f.especialidades || []).includes(x));
  return [h("p", { classe: "dica" }, n === 1 ? "Escolha uma perícia treinada." : `Escolha ${n} perícias treinadas.`),
    h("div", { classe: "linha" }, livres.map((x) => h("button", { type: "button", classe: "efeito", chave: x, "aria-pressed": String(v.includes(x)), disabled: !v.includes(x) && v.length >= n, onclick: () => { st.pericias = v.includes(x) ? v.filter((y) => y !== x) : [...v, x]; repintar(); } }, x))),
    botao("Escolher", () => evoluir(p, { que: "pericias", pericias: v }) && (st.aberta = null, st.pericias = []), { classe: "principal", disabled: !v.length || v.length !== Math.min(n, livres.length) })];
}
const dePoder = (p, tipo) => h("div", { classe: "escolhas" }, opcoesPara(classeDe(p.ficha), tipo, nivelDe(p), p.ficha).map(([nome, texto, rotulo]) => h("button", { type: "button", chave: nome, onclick: () => evoluir(p, { que: "poder", escolha: tipo, nome, texto }) }, h("b", null, rotulo || nome), h("small", null, texto))));

function corpo(p, st, mestre, repintar, fechar) {
  const f = p.ficha || {}, s = p.subida, nivel = nivelDe(p), classe = classeDe(f), novo = s?.nivel === nivel;
  const chegou = new Set(s?.novidades || []), poderes = [...(f.caracteristicas || []).filter(([n]) => chegou.has(n)), ...[...(CLASSES[classe]?.tracos || []), ...(CAMINHO[classe] || [])].filter(([em]) => em === nivel).map(([, n, t]) => [n, t])];
  const nomes = new Set(poderes.map(([n]) => n)), outras = (s?.novidades || []).filter((n) => !nomes.has(n));
  const q = quantasMagias(classe, nivel), antes = quantasMagias(classe, nivel - 1), faltam = f.magia && contagem(f.magia.lista, classe, nivel)?.faltam, edita = mestre || p.ficha_aberta;
  const gravar = () => { let agora = f; return escolherMagias({ nome: p.nome, classe, nivel, livre: mestre, ler: () => agora, gravar: (nova) => { if (enviar({ tipo: "personagem", id: p.id, acao: "ficha", ficha: nova })) agora = nova; } }); };
  return [
    novo && h("section", { classe: "subida-topo", chave: "topo" }, h("b", { classe: "numerao" }, nivel), h("ul", null,
      s.pv[1] > s.pv[0] && h("li", null, "Vida máxima: ", h("b", null, `${s.pv[0]} → ${s.pv[1]}`)),
      s.prof > 0 && h("li", null, "Proficiência: ", h("b", null, sinal(f.prof)), ", já somada nos ataques e na CD"),
      outras.map((n) => h("li", { chave: n }, n[0].toUpperCase() + n.slice(1))))),
    (p.escolhas || []).length > 0 && [h("h3", { chave: "h-esc" }, "Falta escolher"), p.escolhas.map(([tipo, n]) => {
      const aberta = st.aberta === tipo || (st.aberta === undefined && tipo === p.escolhas[0][0]);
      return h("section", { classe: "caixa", chave: "e" + tipo }, h("div", { classe: "linha" }, h("b", { classe: "cresce" }, TITULO[tipo] || tipo, n > 1 && ` (${n})`), !aberta && botao("Escolher", () => { st.aberta = tipo; repintar(); }, { classe: "pequeno principal" }),
        aberta && botao("Já anotei na ficha", () => evoluir(p, { que: "dispensar", escolha: tipo }), { classe: "pequeno", title: "Tira este aviso sem mudar nada" })),
        aberta && (tipo === "atributos" && !st.talento ? deAtributos(p, st, repintar) : tipo === "atributos" ? deTalento(p, st, TALENTOS, repintar) : tipo === "dadiva" ? deTalento(p, st, DADIVAS, repintar) : tipo === "pericias" ? dePericias(p, st, n, repintar) : dePoder(p, tipo)));
    })],
    q && (faltam > 0 || (novo && q.magias + q.truques > antes.magias + antes.truques)) && h("section", { classe: "caixa", chave: "magias" }, h("div", { classe: "linha" }, h("b", { classe: "cresce" }, faltam > 0 ? `Magias: faltam ${faltam}` : "Magias escolhidas"), faltam > 0 && edita && botao("Escolher magias", gravar, { classe: "pequeno principal" })),
      h("p", { classe: "dica" }, maiorCirculo(classe, nivel) > maiorCirculo(classe, nivel - 1) ? `Chegou o ${maiorCirculo(classe, nivel)}º círculo! ` : "", faltam > 0 && !edita && "Peça ao mestre para liberar a sua ficha e escolha as novas.")),
    novo && poderes.length > 0 && [h("h3", { chave: "h-pod" }, poderes.length > 1 ? "Poderes novos" : "Poder novo"), h("ul", { classe: "linhas", chave: "poderes" }, poderes.map(([n, t]) => h("li", { chave: n }, h("div", null, h("b", null, n), h("span", null, t)))))],
    novo && nivel === 3 && !(f.linha || []).some((l, i) => i > 1 && /: /.test(l) && !/^Fé:/.test(l)) && h("p", { classe: "dica", chave: "sub" }, "No nível 3 a classe escolhe a subclasse. Anote a sua em Poderes, na ficha."),
    h("div", { classe: "dialogo-botoes", chave: "fim" }, botao(faltaEscolher(p) ? "Escolher depois" : "Pronto", () => fechar(), { classe: faltaEscolher(p) ? "" : "principal" })),
  ];
}

let aberta = null;
/** Abre para quem joga quando o nível muda, e para o mestre quando é ele quem sobe. Dá para voltar pela ficha. */
export async function abrirSubida(id, mestre = mesa.mestre) {
  const p = achar(id, mestre);
  if (!p || aberta === id) return;
  aberta = id;
  const st = {}, parar = [];
  await dialogo(p.subida?.nivel === nivelDe(p) ? `${p.nome} subiu de nível!` : `Escolhas de ${p.nome}`, (fechar) => {
    const caixa = h("div", { classe: "secoes subida" }), repintar = () => { const agora = achar(id, mestre); if (agora) pintar(caixa, corpo(agora, st, mestre, repintar, fechar)); else fechar(); };
    const mudou = () => { const agora = achar(id, mestre); if (st.aberta && !(agora?.escolhas || []).some(([t]) => t === st.aberta)) st.aberta = undefined; repintar(); };
    parar.push(ouvir(mestre ? "docs" : "visao", (t) => t.has(mestre ? "personagem" : "meus") && mudou()));
    repintar();
    return caixa;
  }, { classe: "medio" });
  parar.forEach((f) => f?.());
  aberta = null;
}
export function avisarSubida(id) { if (!document.querySelector("dialog[open]")) abrirSubida(id, false); else avisar("Subiu de nível! Veja as novidades na ficha."); }
