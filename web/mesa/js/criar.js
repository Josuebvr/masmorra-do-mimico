/* Criar personagem em quatro passos. Tudo já vem escolhido: quem tem pressa só põe o nome. */

import { ATRIBUTOS, avisar, botao, campo, dialogo, escolha, h, pintar, sinal } from "./base.js";
import { ANTECEDENTES, CLASSES, ESPECIES, atributosDe, montarFicha, periciasLivres, sugestao } from "./classes.js";
import { oQueRola, golpeDe } from "./alvo.js";

const PASSOS = ["Classe", "Origem", "Atributos", "Nome"];
const CORES = ["#f0845a", "#b794f4", "#4fd1a5", "#fcd34d", "#93c5fd", "#f0abfc", "#fca5a5", "#a3e635"];
const emBranco = () => ({ pv: 10, ca: 10, prof: 2, dv: "1d8", desl: "9 m", linha: [], atributos: { FOR: 10, DES: 10, CON: 10, INT: 10, SAB: 10, CAR: 10 }, salvaguardas: [], pericias: [], ataques: [], recursos: [], caracteristicas: [], equipamento: [] });

/** Devolve { nome, epiteto, cor, ficha, dono? }, ou nada se a pessoa desistiu. `donos` só o mestre passa. */
export function criarPersonagem({ nivel = 1, donos } = {}) {
  let passo = 0, s = null, branco = false;
  const eu = { nome: "", epiteto: "", cor: CORES[Math.floor(Math.random() * CORES.length)], dono: null };
  return dialogo(donos ? "Novo personagem" : "Criar meu personagem", (fechar) => {
    const caixa = h("div", { classe: "secoes criar" });
    const ir = (n) => { passo = n; repintar(); caixa.closest(".dialogo-corpo").scrollTop = 0; if (n === 3) caixa.querySelector("#criar-nome input")?.focus(); };
    const cartoes = (lista, atual, f, rotulo) => h("div", { classe: "escolhas", role: "group", "aria-label": rotulo }, Object.entries(lista).map(([nome, x]) => h("button", { type: "button", chave: nome, "aria-pressed": String(atual === nome), onclick: () => f(nome) }, h("b", null, nome, x.facil && h("small", { classe: "selo" }, "fácil")), h("small", null, x.resumo))));
    /** Mudar a origem refaz bônus e perícias, mas guarda o que a pessoa já distribuiu. */
    const origem = (campos) => { const antes = s; s = { ...sugestao(s.classe, campos.especie ?? s.especie, campos.antecedente ?? s.antecedente), pontos: antes.pontos }; repintar(); };
    const paginas = [
      () => [h("p", { classe: "dica" }, "O que o seu personagem sabe fazer? As marcadas como fáceis são boas para começar."), cartoes(CLASSES, s?.classe, (c) => { if (s?.classe !== c) s = sugestao(c, s?.especie); ir(1); }, "Classe"),
        donos && h("div", null, botao("Prefiro uma ficha em branco", () => { branco = true; ir(3); }, { classe: "pequeno" }))],
      () => [h("h3", null, "Espécie"), cartoes(ESPECIES, s.especie, (especie) => origem({ especie }), "Espécie"), h("h3", null, "O que fazia antes de se aventurar"), cartoes(ANTECEDENTES, s.antecedente, (antecedente) => origem({ antecedente }), "Antecedente")],
      () => {
        const a = atributosDe(s), { quantas, lista, ja } = periciasLivres(s), [mais, menos] = [2, 1].map((n) => Object.keys(s.bonus).find((k) => s.bonus[k] === n)), tres = ANTECEDENTES[s.antecedente].bonus;
        const trocar = (k, v) => { const outro = Object.keys(s.pontos).find((x) => s.pontos[x] === v); [s.pontos[outro], s.pontos[k]] = [s.pontos[k], v]; repintar(); };
        const bonus = (n) => (k) => { const outro = n === 2 ? menos : mais; s.bonus = k === outro ? { [k]: n, [n === 2 ? mais : menos]: 3 - n } : { [k]: n, [outro]: 3 - n }; repintar(); };
        return [h("p", { classe: "dica" }, `Já deixamos do jeito que um ${s.classe.toLowerCase()} costuma usar. Pode seguir, ou trocar.`),
          h("div", { classe: "atributos" }, ATRIBUTOS.map(([k, nome]) => h("label", { classe: "atributo criar-atributo", chave: k }, h("span", null, nome), h("b", null, sinal(Math.floor((a[k] - 10) / 2))), escolha(s.pontos[k], [15, 14, 13, 12, 10, 8].map((n) => [n, n + (s.bonus[k] || 0)]), (v) => trocar(k, +v), { "aria-label": nome })))),
          h("div", { classe: "linha" }, h("span", null, `${s.antecedente} dá`), h("label", { classe: "linha" }, "+2 em", escolha(mais, tres.map((k) => [k, k]), bonus(2))), h("label", { classe: "linha" }, "+1 em", escolha(menos, tres.map((k) => [k, k]), bonus(1)))),
          h("h3", null, "Perícias", h("small", null, ` ${s.pericias.length} de ${quantas}, além de ${ja.join(" e ")}`)),
          h("div", { classe: "gente-xp", role: "group", "aria-label": "Perícias" }, lista.map((p) => { const tem = s.pericias.includes(p); return h("button", { type: "button", chave: p, classe: "simples-chip", "aria-pressed": String(tem), disabled: !tem && s.pericias.length >= quantas, onclick: () => { s.pericias = tem ? s.pericias.filter((x) => x !== p) : [...s.pericias, p]; repintar(); } }, p); }))];
      },
      () => {
        const f = branco ? emBranco() : montarFicha(s, nivel);
        const criar = (e) => { e.preventDefault(); if (!eu.nome.trim()) return avisar("Falta o nome."); fechar({ nome: eu.nome.trim(), epiteto: eu.epiteto.trim(), cor: eu.cor, ficha: f, ...(donos && { dono: eu.dono }) }); };
        return h("form", { classe: "secoes", id: "criar-nome", onsubmit: criar },
          campo("Nome", h("input", { valor: eu.nome, maxlength: 60, placeholder: "Como o personagem se chama", oninput: (e) => (eu.nome = e.target.value) })), campo("Apelido, se tiver", h("input", { valor: eu.epiteto, maxlength: 80, placeholder: "a Ribeirinha", oninput: (e) => (eu.epiteto = e.target.value) })),
          h("div", { classe: "linha cores", role: "group", "aria-label": "Cor" }, h("span", null, "Cor"), CORES.map((c, i) => h("button", { type: "button", "aria-pressed": String(eu.cor === c), "aria-label": `Cor ${i + 1}`, estilo: { "--cor": c }, onclick: () => { eu.cor = c; repintar(); } }))),
          donos && campo("Quem joga", escolha(eu.dono, donos, (v) => (eu.dono = v || null))),
          !branco && h("div", { classe: "resultado-xp" }, h("b", null, `${s.classe} ${nivel} · ${s.especie} · ${s.antecedente}`), h("p", null, `${f.pv} PV · CA ${f.ca} · anda ${f.desl}`), h("ul", null, f.ataques.map(golpeDe).filter(Boolean).map((g) => h("li", null, `${g.nome}: ${oQueRola(g)}`)), f.magia && h("li", null, `${f.magia.lista.length} magias`))));
      },
    ];
    const repintar = () => {
      const falta = passo === 2 && s ? periciasLivres(s).quantas - s.pericias.length : 0;
      pintar(caixa, h("ol", { classe: "passos" }, PASSOS.map((t, i) => h("li", { "aria-current": i === passo ? "step" : null }, h("button", { type: "button", disabled: branco ? i !== 3 : !s && i > 0, onclick: () => ir(i) }, `${i + 1}. ${t}`)))),
        h("div", { classe: "secoes", chave: "passo" + passo }, paginas[passo]()),
        h("div", { classe: "dialogo-botoes rodape", chave: "rodape" }, passo > 0 && botao("Voltar", () => { if (branco) { branco = false; ir(0); } else ir(passo - 1); }, { classe: "esquerda" }),
          passo === 3 ? h("button", { classe: "botao principal", form: "criar-nome" }, "Criar personagem")
            : s && [passo < 2 && botao("Pular para o nome", () => ir(3)), botao(falta > 0 ? `Continuar (${falta > 1 ? `faltam ${falta} perícias` : "falta 1 perícia"})` : "Continuar", () => ir(passo + 1), { classe: "principal" })]));
    };
    repintar();
    return caixa;
  }, { classe: "grande" });
}
