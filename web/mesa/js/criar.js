/* Criar personagem em seis passos, ou sete para quem usa magia. Tudo já vem escolhido: quem tem pressa só põe o nome. */

import { ATRIBUTOS, avisar, botao, campo, dialogo, escolha, h, pintar, sinal } from "./base.js";
import { ANTECEDENTES, CLASSES, ESPECIES, atributosDe, bonusDoAntecedente, montarFicha, periciasLivres, sugestao } from "./classes.js";
import { PANTEOES, deusDe, efeitos, gruposDaClasse, gruposDaEspecie, marcado, tracosDe } from "./escolhas.js";
import { oQueRola, golpeDe } from "./alvo.js";
import { ARMADURAS, ARMAS, DO_ANTECEDENTE, KITS, OURO, PO, ataqueDe, caCom, comQuantos, dinheiro, forcaDoGolpe, lojaDe, precoDe, trocoDoKit, usaArma } from "./equipamento.js";
import { verItem } from "./itens.js";
import { CONJURA, buscaNova, completar, contagem, passoMagias, refazer } from "./magias.js";
import { grimorio } from "./prontos.js";

const PASSOS = ["Classe", "Caminho", "Origem", "Atributos", "Equipamento", "Magias", "Nome"], MAGIAS = 5, NOME = 6;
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
  const golpe = (i) => ataqueDe(i, { x, prof: f.prof, regras: f.regras, treinado: usaArma(classe, i, f.regras?.treino), monge: classe === "Monge" ? "1d6" : null });
  /** O que o item faz na mão deste personagem. */
  const faz = (i) => {
    if (ARMAS[i.id]) { const [, b, d, nota] = golpe(i); return [`${b} · ${d}`, nota].filter(Boolean).join(" · "); }
    if (i.id === "shield") return "+2 na CA";
    if (ARMADURAS[i.id]) return [`CA ${caCom({ classe, x, regras: f.regras, armadura: { id: i.id } }).ca} em você`, i.forca > x.FOR * 2 + 11 && `pede Força ${i.forca}`, i.barulho && "atrapalha a Furtividade"].filter(Boolean).join(" · ");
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
    loja && lojaDe(classe, f.regras?.treino).map(([grupo, itens], i) => h("details", { classe: "mais-opcoes loja", chave: "l" + grupo, open: i === 0 }, h("summary", null, `${grupo} (${itens.length})`),
      i === 0 && h("p", { classe: "dica" }, "As primeiras são as que rendem mais com os seus atributos."),
      h("ul", { classe: "linhas" }, (i === 0 ? itens.toSorted((a, b) => forcaDoGolpe(golpe(b)) - forcaDoGolpe(golpe(a))) : itens).map((item) => { const n = equipo.itens[item.id] || 0; return h("li", { chave: item.id }, h("div", null, ver(item.id, item.nome), h("span", null, faz(item))), h("small", { classe: "preco" }, dinheiro(item.preco)),
        h("span", { classe: "contador" }, botao("−", () => mudar(item.id, n - 1), { disabled: !n, "aria-label": `Menos ${item.nome}` }), h("b", null, n), botao("+", () => mudar(item.id, n + 1), { disabled: item.preco > sobra || (!!ARMADURAS[item.id] && n > 0), "aria-label": `Mais ${item.nome}` }))); })))),
  ];
}

/** As escolhas dentro da classe ou da espécie (escolhas.js): cartões, e embaixo o que o marcado dá. */
function escolhas(s, nivel, grupos, mudar) {
  const cartao = (g, nome, o, ligado, f, extra) => h("button", { type: "button", chave: nome, "aria-pressed": String(ligado), ...extra, onclick: f },
    h("b", null, o.tom ? h("span", { classe: "com-cor" }, h("i", { estilo: { background: o.tom } }), nome) : nome, o.selo ? h("small", { classe: "selo" }, o.selo) : null), h("small", null, o.resumo));
  const livre = (id, rotulo, dica) => campo(rotulo, h("input", { valor: s.livre[id] || "", maxlength: 60, placeholder: dica, oninput: (e) => (s.livre[id] = e.target.value) }));
  return grupos.map((g) => {
    const v = marcado(s, g, nivel), varias = g.quantas?.(nivel), titulo = h("h3", null, g.rotulo, varias && h("small", null, ` ${v.length} de ${varias}`));
    if (g.deuses) {
      const d = deusDe(v);
      return h("section", { classe: "secoes", chave: g.id }, titulo,
        h("select", { "aria-label": g.rotulo, valor: v, onchange: (e) => mudar(g, e.target.value) }, h("option", { value: "" }, "Decido depois"), h("option", { value: "*" }, "Outro, do mundo desta mesa"),
          Object.entries(PANTEOES).map(([nome, l]) => h("optgroup", { label: nome }, l.map(([n, x]) => h("option", { value: n }, `${n}, ${x.de}`))))),
        v === "*" && livre(g.id, "Nome do deus", "Como o mestre o chama"),
        d && h("p", { classe: "dica" }, `Domínios: ${d.dominios.join(" e ")}. Símbolo: ${d.simbolo}.`));
    }
    const doDeus = g.id === "sub" && s.classe === "Clérigo" ? deusDe(s.opcoes.deus)?.dominios : null;
    const dado = tracosDaEscolha(s, g, nivel);
    return h("section", { classe: "secoes", chave: g.id }, titulo, g.dica && h("p", { classe: "dica" }, g.dica),
      h("div", { classe: "escolhas", role: "group", "aria-label": g.rotulo },
        Object.entries(g.opcoes).map(([nome, o]) => { const tem = varias ? v.includes(nome) : v === nome; return cartao(g, nome, doDeus?.includes(nome) ? { ...o, selo: `de ${s.opcoes.deus}` } : o, tem, () => mudar(g, varias ? (tem ? v.filter((n) => n !== nome) : [...v, nome]) : nome), { disabled: !!varias && !tem && v.length >= varias }); }),
        g.livre && cartao(g, "Outro", { resumo: "Você escreve o nome aqui e o que ele dá na ficha." }, v === "*", () => mudar(g, "*"))),
      v === "*" && livre(g.id, `Nome: ${g.rotulo.toLowerCase()}`, "Como está no seu livro"),
      g.nome && livre(g.id + "-nome", g.nome, "Pode deixar em branco"),
      dado.length > 0 && h("details", { classe: "mais-opcoes", chave: "da-" + g.id, open: true }, h("summary", null, "O que isto dá"), h("dl", { classe: "da" }, dado.map(([nome, t]) => [h("dt", null, nome), h("dd", null, t)]))));
  });
}
/** Os poderes do que está marcado. As que são só uma frase já se explicam no cartão. */
const tracosDaEscolha = (s, g, nivel) => (g.quantas || g.id === "sentido" ? [] : efeitos(s, nivel, [g]).flatMap((x) => [...tracosDe({ ...x, g: { ...x.g, titulo: null } }, s, nivel), ...[x.o.truque, ...(x.o.magias || []).filter(([n]) => n <= nivel).map(([, m]) => m)].filter(Boolean).map((m) => [m[1], m[2]])]));

/** Devolve { nome, epiteto, cor, ficha, dono? }, ou nada se a pessoa desistiu. `donos` só o mestre passa. */
export function criarPersonagem({ nivel = 1, donos } = {}) {
  let passo = 0, s = null, branco = false, livro = null, busca = null;
  const eu = { nome: "", epiteto: "", cor: CORES[Math.floor(Math.random() * CORES.length)], dono: null };
  return dialogo(donos ? "Novo personagem" : "Criar meu personagem", (fechar) => {
    const caixa = h("div", { classe: "secoes criar" });
    const ir = (n) => { passo = n; repintar(); caixa.closest(".dialogo-corpo").scrollTop = 0; if (n === NOME) caixa.querySelector("#criar-nome input")?.focus(); };
    /** O próximo passo, ou o anterior: quem não usa magia pula o das magias. */
    const vizinho = (n) => { const p = passo + n; return p === MAGIAS && !CONJURA[s?.classe] ? p + n : p; };
    /** As magias já vêm escolhidas, e os números acompanham o que mudou nos passos de antes. */
    const prepararMagias = () => {
      if (!livro || !CONJURA[s?.classe]) return;
      const f = montarFicha({ ...s, magias: undefined }, nivel), mod = Math.floor((f.atributos[CLASSES[s.classe].magia[0]] - 10) / 2);
      s.magias = s.magias ? refazer(livro, s.magias, nivel, mod) : refazer(livro, completar(livro, f.magia.lista, s.classe, nivel, mod).filter((l) => l[3] !== "extra"), nivel, mod);
      return mod;
    };
    const cartoes = (lista, atual, f, rotulo) => h("div", { classe: "escolhas", role: "group", "aria-label": rotulo }, Object.entries(lista).map(([nome, x]) => h("button", { type: "button", chave: nome, "aria-pressed": String(atual === nome), onclick: () => f(nome) }, h("b", null, nome), h("small", null, x.resumo))));
    /** Mudar a origem refaz bônus e perícias, mas guarda o que a pessoa já distribuiu. */
    const origem = (campos) => { const antes = s; s = { magias: antes.magias, ...sugestao(s.classe, campos.especie ?? s.especie, campos.antecedente ?? s.antecedente, { opcoes: s.opcoes, livre: s.livre, nivel }), pontos: antes.pontos, bonus: campos.antecedente ? undefined : antes.bonus, equipo: antes.equipo }; if (!s.bonus) s.bonus = bonusDoAntecedente(s.antecedente, s.classe); repintar(); };
    const largar = (grupos) => { for (const g of grupos) { delete s.opcoes[g.id]; delete s.livre[g.id]; delete s.livre[g.id + "-nome"]; } };
    /** Trocar uma escolha pode mudar quantas perícias há para marcar: só o que não cabe mais sai. */
    const mudar = (g, v) => {
      s.opcoes[g.id] = v;
      const dominios = g.id === "deus" && s.classe === "Clérigo" && deusDe(v)?.dominios;
      if (dominios && !dominios.includes(s.opcoes.sub)) s.opcoes.sub = dominios[0];
      const { quantas, lista } = periciasLivres(s, nivel), ficam = s.pericias.filter((p) => lista.includes(p));
      s.pericias = [...ficam, ...lista.filter((p) => !ficam.includes(p))].slice(0, quantas);
      repintar();
    };
    const paginas = [
      () => [h("p", { classe: "dica" }, "O que o seu personagem sabe fazer?"), cartoes(CLASSES, s?.classe, (c) => { if (s?.classe !== c) { if (s) largar(gruposDaClasse(s, 20)); s = sugestao(c, s?.especie, undefined, { opcoes: s?.opcoes, livre: s?.livre, nivel }); busca = buscaNova(c, true); if (CONJURA[c] && !livro) grimorio().then((g) => { livro = g; if (passo >= MAGIAS) repintar(); }); } ir(1); }, "Classe"),
        donos && h("div", null, botao("Prefiro uma ficha em branco", () => { branco = true; ir(NOME); }, { classe: "pequeno" }))],
      () => [h("p", { classe: "dica" }, "Já vem tudo marcado. Pode seguir, ou escolher do seu jeito."), escolhas(s, nivel, gruposDaClasse(s, nivel), mudar)],
      () => [h("h3", null, "Espécie"), cartoes(ESPECIES, s.especie, (especie) => { if (especie !== s.especie) largar(gruposDaEspecie(s)); origem({ especie }); }, "Espécie"), escolhas(s, nivel, gruposDaEspecie(s), mudar), h("h3", null, "O que fazia antes de se aventurar"), cartoes(ANTECEDENTES, s.antecedente, (antecedente) => origem({ antecedente }), "Antecedente")],
      () => {
        const a = atributosDe(s), { quantas, lista, ja } = periciasLivres(s, nivel), [mais, menos] = [2, 1].map((n) => Object.keys(s.bonus).find((k) => s.bonus[k] === n)), tres = ANTECEDENTES[s.antecedente].bonus;
        const trocar = (k, v) => { const outro = Object.keys(s.pontos).find((x) => s.pontos[x] === v); [s.pontos[outro], s.pontos[k]] = [s.pontos[k], v]; repintar(); };
        const bonus = (n) => (k) => { const outro = n === 2 ? menos : mais; s.bonus = k === outro ? { [k]: n, [n === 2 ? mais : menos]: 3 - n } : { [k]: n, [outro]: 3 - n }; repintar(); };
        return [h("p", { classe: "dica" }, `Já deixamos do jeito que um ${s.classe.toLowerCase()} costuma usar. Pode seguir, ou trocar.`),
          h("div", { classe: "atributos" }, ATRIBUTOS.map(([k, nome]) => h("label", { classe: "atributo criar-atributo", chave: k }, h("span", null, nome), h("b", null, sinal(Math.floor((a[k] - 10) / 2))), escolha(s.pontos[k], [15, 14, 13, 12, 10, 8].map((n) => [n, n + (s.bonus[k] || 0)]), (v) => trocar(k, +v), { "aria-label": nome })))),
          h("div", { classe: "linha" }, h("span", null, `${s.antecedente} dá`), h("label", { classe: "linha" }, "+2 em", escolha(mais, tres.map((k) => [k, k]), bonus(2))), h("label", { classe: "linha" }, "+1 em", escolha(menos, tres.map((k) => [k, k]), bonus(1)))),
          h("h3", null, "Perícias", h("small", null, ` ${s.pericias.length} de ${quantas}, além de ${ja.join(" e ")}`)),
          h("div", { classe: "gente-xp", role: "group", "aria-label": "Perícias" }, lista.map((p) => { const tem = s.pericias.includes(p); return h("button", { type: "button", chave: p, classe: "simples-chip", "aria-pressed": String(tem), disabled: !tem && s.pericias.length >= quantas, onclick: () => { s.pericias = tem ? s.pericias.filter((x) => x !== p) : [...s.pericias, p]; repintar(); } }, p); }))];
      },
      () => equipamento(s, nivel, repintar),
      () => { const mod = prepararMagias(); return livro ? passoMagias(livro, busca, s, nivel, mod, repintar) : h("p", { classe: "dica" }, "Abrindo o livro de magias…"); },
      () => {
        if (!branco) prepararMagias();
        const f = branco ? emBranco() : montarFicha(s, nivel);
        const criar = (e) => { e.preventDefault(); if (!eu.nome.trim()) return avisar("Falta o nome."); fechar({ nome: eu.nome.trim(), epiteto: eu.epiteto.trim(), cor: eu.cor, ficha: f, ...(donos && { dono: eu.dono }) }); };
        return h("form", { classe: "secoes", id: "criar-nome", onsubmit: criar },
          campo("Nome", h("input", { valor: eu.nome, maxlength: 60, placeholder: "Como o personagem se chama", oninput: (e) => (eu.nome = e.target.value) })), campo("Apelido, se tiver", h("input", { valor: eu.epiteto, maxlength: 80, placeholder: "a Ribeirinha", oninput: (e) => (eu.epiteto = e.target.value) })),
          h("div", { classe: "linha cores", role: "group", "aria-label": "Cor" }, h("span", null, "Cor"), CORES.map((c, i) => h("button", { type: "button", "aria-pressed": String(eu.cor === c), "aria-label": `Cor ${i + 1}`, estilo: { "--cor": c }, onclick: () => { eu.cor = c; repintar(); } }))),
          donos && campo("Quem joga", escolha(eu.dono, donos, (v) => (eu.dono = v || null))),
          !branco && h("div", { classe: "resultado-xp" }, h("b", null, f.linha.join(" · ")), h("p", null, `${f.pv} PV · CA ${f.ca} (${f.caNota.toLowerCase()}) · anda ${f.desl}`), h("ul", null, f.ataques.map(golpeDe).filter(Boolean).map((g) => h("li", null, `${g.nome}: ${oQueRola(g)}`)), f.magia && h("li", null, `${f.magia.lista.length} magias`))));
      },
    ];
    const repintar = () => {
      const falta = passo === 3 && s ? periciasLivres(s, nivel).quantas - s.pericias.length : 0, semMagia = !CONJURA[s?.classe];
      pintar(caixa, h("ol", { classe: "passos" }, PASSOS.map((t, i) => (i !== MAGIAS || !semMagia) && h("li", { "aria-current": i === passo ? "step" : null }, h("button", { type: "button", disabled: branco ? i !== NOME : !s && i > 0, "aria-label": `${semMagia && i > MAGIAS ? i : i + 1}. ${t}`, onclick: () => ir(i) }, `${semMagia && i > MAGIAS ? i : i + 1}`, h("span", null, `. ${t}`))))),
        h("div", { classe: "secoes", chave: "passo" + passo }, paginas[passo]()),
        h("div", { classe: "dialogo-botoes rodape", chave: "rodape" }, passo > 0 && botao("Voltar", () => { if (branco) { branco = false; ir(0); } else ir(vizinho(-1)); }, { classe: "esquerda" }),
          passo === NOME ? h("button", { classe: "botao principal", form: "criar-nome" }, "Criar personagem")
            : s && [passo < NOME - 1 && botao("Pular para o nome", () => ir(NOME)), botao(falta > 0 ? `Continuar (${falta > 1 ? `faltam ${falta} perícias` : "falta 1 perícia"})` : "Continuar", () => ir(vizinho(1)), { classe: "principal" })]));
    };
    repintar();
    return caixa;
  }, { classe: "grande", segurar: () => (s || branco || eu.nome) && "O personagem ainda não foi criado. Saindo agora, as escolhas se perdem." });
}
