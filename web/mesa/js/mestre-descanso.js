/* Os descansos do grupo. No longo, cada um come e bebe da bolsa ou paga a estalagem; no curto, só dois até o próximo longo. */

import { enviar } from "./conexao.js";
import { avisar, botao, campo, chave, dialogo, escolha, h, pintar } from "./base.js";
import { dadosDeVida, pvDe } from "./ficha.js";
import { vivos } from "./baus.js";
import { dinheiro } from "./equipamento.js";
import { ESTALAGENS, mantimentos, planejar } from "./comida.js";

const CURTOS = 2;
const agir = (p, acao, extra) => enviar({ tipo: "personagem", id: p.id, acao, ...extra });
const contar = (texto) => enviar({ tipo: "conversar", para: null, como: null, texto });
const nomes = (l) => l.map((p) => p.nome).join(", ").replace(/, ([^,]*)$/, " e $1");

/** O que os dados de vida ainda podem fazer por alguém. */
const vida = (p) => {
  const falta = Math.min(p.ferimento || 0, p.ficha?.pv || 0), dados = Math.max(0, dadosDeVida(p.ficha) - (p.dados_gastos || 0));
  return falta <= 0 ? "vida cheia" : `faltam ${falta} PV, ${dados === 0 ? "sem dados de vida" : dados === 1 ? "tem 1 dado" : `tem ${dados} dados`}`;
};

export function descansoCurto() {
  const gente = vivos(), porque = (p) => ((p.curtos || 0) >= CURTOS ? "já fez os dois: precisa de um descanso longo" : pvDe(p) === 0 ? "está a 0 PV: precisa de cura antes" : ""), vao = gente.filter((p) => !porque(p));
  if (!gente.length) return avisar("Ainda não há personagens.");
  return dialogo("Descanso curto", (fechar) => h("div", { classe: "secoes" },
    h("p", null, "Uma hora de pausa. Voltam os recursos de descanso curto, e quem está ferido rola os dados de vida na hora, até encher a vida ou acabarem os dados."),
    h("ul", { classe: "simples" }, gente.map((p) => h("li", { classe: "linha" }, h("b", { classe: "cresce" }, p.nome), h("small", null, porque(p) || `${vida(p)} · ${(p.curtos || 0) + 1}º de ${CURTOS}`)))),
    h("p", { classe: "dica" }, "São dois descansos curtos para cada descanso longo."),
    h("div", { classe: "dialogo-botoes" }, botao("Cancelar", () => fechar()), botao("Descansar", () => { contar(`Descanso curto: ${nomes(vao)}.`); vao.forEach((p) => agir(p, "descanso_curto")); fechar(); }, { classe: "principal", disabled: !vao.length }))));
}

export function descansoLongo() {
  if (!vivos().length) return avisar("Ainda não há personagens.");
  const st = { onde: "bolsa", agua: true, diaria: 60, modos: new Map() };
  return dialogo("Descanso longo", (fechar) => {
    const caixa = h("div", { classe: "secoes" });
    const repintar = () => {
      const gente = vivos(), ouro = st.onde === "ouro", modos = new Map(gente.map((p) => [p.id, st.modos.get(p.id) || st.onde]));
      const plano = planejar(gente, modos, { agua: ouro || st.agua, diaria: st.diaria }), vao = plano.filter((x) => x.modo !== "nao"), total = plano.reduce((s, x) => s + x.custo, 0);
      const opcoes = [ouro && ["ouro", `Paga ${dinheiro(st.diaria)}`], ["bolsa", "Come da bolsa"], ["sem", "Fica sem comer"], ["nao", "Não descansa"]].filter(Boolean);
      const situacao = (x) => {
        const m = mantimentos(x.p.ficha?.equipamento);
        return [x.semOuro && "ninguém tem ouro para pagar", x.conta, x.vira].filter(Boolean).join(" · ") || (x.modo === "nao" ? "nada muda" : `na bolsa: comida para ${m.comida}, bebida para ${m.bebida}`);
      };
      pintar(caixa,
        h("p", { classe: "dica" }, "Oito horas. Todos recuperam PV, recursos e dados de vida, e perdem um nível de exaustão se comeram e beberam."),
        h("div", { classe: "segmentos", role: "group", "aria-label": "Onde" }, [["bolsa", "No acampamento"], ["ouro", "Numa estalagem"]].map(([k, t]) => h("button", { type: "button", "aria-pressed": String(st.onde === k), onclick: () => { st.onde = k; st.modos.clear(); repintar(); } }, t))),
        ouro ? campo("Conforto, com cama e comida por pessoa", escolha(st.diaria, ESTALAGENS.map(([n, c]) => [c, `${n}, ${dinheiro(c)}`]), (v) => { st.diaria = +v; repintar(); }))
          : chave("Há água por perto: ninguém gasta bebida", st.agua, (v) => { st.agua = v; repintar(); }),
        h("ul", { classe: "simples descanso" }, plano.map((x) => h("li", { classe: "linha", chave: "d" + x.p.id }, h("span", { classe: "cresce" }, h("b", null, x.p.nome), h("br"), h("small", { classe: x.modo !== "nao" && !(x.comeu && x.bebeu) ? "faltou" : "" }, situacao(x))),
          escolha(modos.get(x.p.id), opcoes, (v) => { st.modos.set(x.p.id, v); repintar(); }, { "aria-label": `O que ${x.p.nome} faz` })))),
        h("p", { classe: "dica" }, ouro ? `Total: ${dinheiro(total)}. Quem não tem é pago por quem tem mais.` : "Quem não tem comida recebe de quem tem sobrando."),
        h("div", { classe: "dialogo-botoes" }, botao("Cancelar", () => fechar()), botao("Descansar", () => {
          vao.forEach((x) => agir(x.p, "descanso_longo", { tirar: x.tirar, por: x.por, custo: x.custo, comeu: x.comeu, bebeu: x.bebeu }));
          const sem = vao.filter((x) => !(x.comeu && x.bebeu)).map((x) => x.p);
          contar([`Descanso longo ${ouro ? "na estalagem" : "no acampamento"}: ${nomes(vao.map((x) => x.p))}.`, total > 0 && `Custou ${dinheiro(total)}.`, sem.length && `Sem comer ou beber: ${nomes(sem)}.`].filter(Boolean).join(" "));
          fechar();
        }, { classe: "principal", disabled: !vao.length })));
    };
    repintar();
    return caixa;
  }, { classe: "medio" });
}
