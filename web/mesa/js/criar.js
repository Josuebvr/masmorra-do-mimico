/* Criar personagem em cinco passos. Tudo já vem escolhido: quem tem pressa só põe o nome. */

import { ATRIBUTOS, avisar, botao, campo, dialogo, escolha, h, pintar, sinal } from "./base.js";
import { ANTECEDENTES, CLASSES, ESPECIES, atributosDe, montarFicha, periciasLivres, sugestao } from "./classes.js";
import { oQueRola, golpeDe } from "./alvo.js";
import { ARMADURAS, ARMAS, DO_ANTECEDENTE, KITS, OURO, PO, ataqueDe, caCom, comQuantos, dinheiro, forcaDoGolpe, lojaDe, precoDe, trocoDoKit } from "./equipamento.js";
import { verItem } from "./itens.js";

const PASSOS = ["Classe", "Origem", "Atributos", "Equipamento", "Nome"], NOME = 4;
const CORES = ["#f0845a", "#b794f4", "#4fd1a5", "#fcd34d", "#93c5fd", "#f0abfc", "#fca5a5", "#a3e635"];
const emBranco = () => ({ pv: 10, ca: 10, prof: 2, dv: "1d8", desl: "9 m", linha: [], atributos: { FOR: 10, DES: 10, CON: 10, INT: 10, SAB: 10, CAR: 10 }, salvaguardas: [], pericias: [], ataques: [], recursos: [], caracteristicas: [], equipamento: [] });

/** Os kits da classe e, para quem quer escolher, a loja com o ouro que a regra dá. Só aparece o que a classe sabe usar. */
function equipamento(s, nivel, repintar) {
  s.equipo ??= { kit: 0 };
  const { equipo, classe } = s, kits = KITS[classe], loja = !!equipo.itens, f = montarFicha(s, nivel), x = Object.fromEntries(Object.entries(f.atributos).map(([k, v]) => [k, Math.floor((v - 10) / 2)]));
  const ver = (id, t) => h("button", { type: "button", classe: "peca", chave: id, title: "Ver o que é", onclick: () => verItem(id) }, t);
  const pecas = (itens) => h("div", { classe: "pecas" }, itens.map(([id, n]) => ver(id, comQuantos(id, n))));
  const escolhidos = loja ? Object.entries(equipo.itens) : kits[equipo.kit].itens, sobra = loja ? OURO[classe] * PO - precoDe(escolhidos) : trocoDoKit(classe, kits[equipo.kit]), antes = DO_ANTECEDENTE[s.antecedente];
  const mudar = (id, n) => { if (n > 0) equipo.itens[id] = n; else delete equipo.itens[id]; repintar(); };
  const golpe = (i) => ataqueDe(i, { x, prof: f.prof, monge: classe === "Monge" ? "1d6" : null });
  /** O que o item faz na mão deste personagem. */
  const faz = (i) => {
    if (ARMAS[i.id]) { const [, b, d, nota] = golpe(i); return [`${b} · ${d}`, nota].filter(Boolean).join(" · "); }
    if (i.id === "shield") return "+2 na CA";
    if (ARMADURAS[i.id]) return [`CA ${caCom({ classe, x, armadura: { id: i.id } }).ca} em você`, i.forca > x.FOR * 2 + 11 && `pede Força ${i.forca}`, i.barulho && "atrapalha a Furtividade"].filter(Boolean).join(" · ");
    return i.junto > 1 ? `${i.junto} de cada vez` : "";
  };
  return [
    h("p", { classe: "dica" }, `O que um ${classe.toLowerCase()} sabe usar. O primeiro kit já está escolhido: pode seguir, ou trocar.`),
    h("div", { classe: "escolhas", role: "group", "aria-label": "Kit" },
      kits.map((k, i) => h("button", { type: "button", chave: "k" + i, "aria-pressed": String(!loja && equipo.kit === i), onclick: () => { s.equipo = { kit: i }; repintar(); } }, h("b", null, k.nome, i === 0 && h("small", { classe: "selo" }, "do livro")), h("small", null, k.resumo))),
      h("button", { type: "button", chave: "loja", "aria-pressed": String(loja), onclick: () => { if (!loja) s.equipo = { itens: Object.fromEntries((kits.find((k) => k.po == null) || kits[0]).itens) }; repintar(); } }, h("b", null, "Escolher peça por peça"), h("small", null, `Você recebe ${OURO[classe]} PO e compra o que quiser.`))),
    h("section", { classe: "secoes ideia", chave: loja ? "minhas" : "kit" }, h("div", { classe: "linha" }, h("h3", { classe: "cresce" }, loja ? "O que você escolheu" : "Vem neste kit"), h("b", { classe: "sobra" }, `${loja ? "Sobram" : "Mais"} ${dinheiro(sobra)}`)),
      escolhidos.length ? pecas(escolhidos) : h("p", { classe: "dica" }, "Nada ainda. Escolha na lista abaixo."),
      h("p", { classe: "dica" }, `Do tempo de ${s.antecedente.toLowerCase()} você traz também: ${antes.itens.map(([id, n]) => comQuantos(id, n).toLowerCase()).join(", ")} e ${antes.po} PO.`)),
    h("div", { classe: "resultado-xp", chave: "conta" }, h("p", null, h("b", null, `CA ${f.ca}`), ` · ${f.caNota}`), h("ul", null, f.ataques.map(golpeDe).filter(Boolean).map((g) => h("li", null, `${g.nome}: ${oQueRola(g)}`)))),
    loja && lojaDe(classe).map(([grupo, itens], i) => h("details", { classe: "mais-opcoes loja", chave: "l" + grupo, open: i === 0 }, h("summary", null, `${grupo} (${itens.length})`),
      i === 0 && h("p", { classe: "dica" }, "As primeiras são as que rendem mais com os seus atributos."),
      h("ul", { classe: "linhas" }, (i === 0 ? itens.toSorted((a, b) => forcaDoGolpe(golpe(b)) - forcaDoGolpe(golpe(a))) : itens).map((item) => { const n = equipo.itens[item.id] || 0; return h("li", { chave: item.id }, h("div", null, ver(item.id, item.nome), h("span", null, faz(item))), h("small", { classe: "preco" }, dinheiro(item.preco)),
        h("span", { classe: "contador" }, botao("−", () => mudar(item.id, n - 1), { disabled: !n, "aria-label": `Menos ${item.nome}` }), h("b", null, n), botao("+", () => mudar(item.id, n + 1), { disabled: item.preco > sobra || (!!ARMADURAS[item.id] && n > 0), "aria-label": `Mais ${item.nome}` }))); })))),
  ];
}

/** Devolve { nome, epiteto, cor, ficha, dono? }, ou nada se a pessoa desistiu. `donos` só o mestre passa. */
export function criarPersonagem({ nivel = 1, donos } = {}) {
  let passo = 0, s = null, branco = false;
  const eu = { nome: "", epiteto: "", cor: CORES[Math.floor(Math.random() * CORES.length)], dono: null };
  return dialogo(donos ? "Novo personagem" : "Criar meu personagem", (fechar) => {
    const caixa = h("div", { classe: "secoes criar" });
    const ir = (n) => { passo = n; repintar(); caixa.closest(".dialogo-corpo").scrollTop = 0; if (n === NOME) caixa.querySelector("#criar-nome input")?.focus(); };
    const cartoes = (lista, atual, f, rotulo) => h("div", { classe: "escolhas", role: "group", "aria-label": rotulo }, Object.entries(lista).map(([nome, x]) => h("button", { type: "button", chave: nome, "aria-pressed": String(atual === nome), onclick: () => f(nome) }, h("b", null, nome, x.facil && h("small", { classe: "selo" }, "fácil")), h("small", null, x.resumo))));
    /** Mudar a origem refaz bônus e perícias, mas guarda o que a pessoa já distribuiu. */
    const origem = (campos) => { const antes = s; s = { ...sugestao(s.classe, campos.especie ?? s.especie, campos.antecedente ?? s.antecedente), pontos: antes.pontos, equipo: antes.equipo }; repintar(); };
    const paginas = [
      () => [h("p", { classe: "dica" }, "O que o seu personagem sabe fazer? As marcadas como fáceis são boas para começar."), cartoes(CLASSES, s?.classe, (c) => { if (s?.classe !== c) s = sugestao(c, s?.especie); ir(1); }, "Classe"),
        donos && h("div", null, botao("Prefiro uma ficha em branco", () => { branco = true; ir(NOME); }, { classe: "pequeno" }))],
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
      () => equipamento(s, nivel, repintar),
      () => {
        const f = branco ? emBranco() : montarFicha(s, nivel);
        const criar = (e) => { e.preventDefault(); if (!eu.nome.trim()) return avisar("Falta o nome."); fechar({ nome: eu.nome.trim(), epiteto: eu.epiteto.trim(), cor: eu.cor, ficha: f, ...(donos && { dono: eu.dono }) }); };
        return h("form", { classe: "secoes", id: "criar-nome", onsubmit: criar },
          campo("Nome", h("input", { valor: eu.nome, maxlength: 60, placeholder: "Como o personagem se chama", oninput: (e) => (eu.nome = e.target.value) })), campo("Apelido, se tiver", h("input", { valor: eu.epiteto, maxlength: 80, placeholder: "a Ribeirinha", oninput: (e) => (eu.epiteto = e.target.value) })),
          h("div", { classe: "linha cores", role: "group", "aria-label": "Cor" }, h("span", null, "Cor"), CORES.map((c, i) => h("button", { type: "button", "aria-pressed": String(eu.cor === c), "aria-label": `Cor ${i + 1}`, estilo: { "--cor": c }, onclick: () => { eu.cor = c; repintar(); } }))),
          donos && campo("Quem joga", escolha(eu.dono, donos, (v) => (eu.dono = v || null))),
          !branco && h("div", { classe: "resultado-xp" }, h("b", null, `${s.classe} ${nivel} · ${s.especie} · ${s.antecedente}`), h("p", null, `${f.pv} PV · CA ${f.ca} (${f.caNota.toLowerCase()}) · anda ${f.desl}`), h("ul", null, f.ataques.map(golpeDe).filter(Boolean).map((g) => h("li", null, `${g.nome}: ${oQueRola(g)}`)), f.magia && h("li", null, `${f.magia.lista.length} magias`))));
      },
    ];
    const repintar = () => {
      const falta = passo === 2 && s ? periciasLivres(s).quantas - s.pericias.length : 0;
      pintar(caixa, h("ol", { classe: "passos" }, PASSOS.map((t, i) => h("li", { "aria-current": i === passo ? "step" : null }, h("button", { type: "button", disabled: branco ? i !== NOME : !s && i > 0, "aria-label": `${i + 1}. ${t}`, onclick: () => ir(i) }, `${i + 1}`, h("span", null, `. ${t}`))))),
        h("div", { classe: "secoes", chave: "passo" + passo }, paginas[passo]()),
        h("div", { classe: "dialogo-botoes rodape", chave: "rodape" }, passo > 0 && botao("Voltar", () => { if (branco) { branco = false; ir(0); } else ir(passo - 1); }, { classe: "esquerda" }),
          passo === NOME ? h("button", { classe: "botao principal", form: "criar-nome" }, "Criar personagem")
            : s && [passo < NOME - 1 && botao("Pular para o nome", () => ir(NOME)), botao(falta > 0 ? `Continuar (${falta > 1 ? `faltam ${falta} perícias` : "falta 1 perícia"})` : "Continuar", () => ir(passo + 1), { classe: "principal" })]));
    };
    repintar();
    return caixa;
  }, { classe: "grande" });
}
