/* O que o jogador vê diante de algo trancado: com que tentar abrir, e quanto soma.
   As contas de verdade são do servidor (src/mesa/fechadura.rs); aqui é só para mostrar antes de rolar. */

import { enviar, mesa, ouvir } from "./conexao.js";
import { botao, dialogo, h, pintar, sinal } from "./base.js";

export const PORTAS = {
  porta: { nome: "Porta", dica: "De madeira. Fechada, ninguém passa por ela." },
  grade: { nome: "Grade", dica: "De ferro. Fechada, ninguém passa por ela." },
};
export const ePorta = (b) => !!PORTAS[b?.tipo];

/** Os jeitos de abrir que este personagem tem: [{ jeito, nome, bonus, vantagem, por }]. */
export function jeitosDeAbrir(p, porta) {
  const f = p.ficha || {}, tem = (...nomes) => [...(f.equipamento || []), p.inventario || ""].some((t) => nomes.some((n) => String(t).toLowerCase().includes(n)));
  const mod = (a) => Math.floor(((f.atributos?.[a] ?? 10) - 10) / 2), prof = f.prof || 0, menos = 2 * (p.exaustao || 0);
  const treino = (x) => (f.especialidades?.includes(x) ? 2 * prof : f.pericias?.includes(x) ? prof : 0);
  const cabra = tem("pé de cabra", "pe de cabra", "pacote de masmorra", "pacote de assaltante"), ariete = porta && tem("aríete", "ariete");
  const sabe = /ladr/i.test(f.proficiencias || "") || f.linha?.includes("Criminoso"), mao = treino("Prestidigitação");
  return [
    tem("ferramentas de ladr", "ferramenta de ladr", "gazua") && { jeito: "ferramentas", nome: "Usar as ferramentas de ladrão", bonus: mod("DES") + (sabe ? Math.max(mao, prof) : mao) - menos, vantagem: sabe && mao > 0, por: "Destreza (Prestidigitação)" },
    { jeito: "forca", nome: porta ? "Arrombar" : "Abrir na força", bonus: mod("FOR") + treino("Atletismo") + (ariete && !cabra ? 4 : 0) - menos, vantagem: cabra, por: `Força (Atletismo)${cabra ? ", com o pé de cabra" : ariete ? ", com o aríete" : ""}` },
  ].filter(Boolean);
}

const NOMES = { caixa: "O caixote está trancado", barril: "O barril está lacrado", estante: "A estante está trancada", armas: "O suporte está trancado", sarcofago: "O sarcófago está lacrado", carroca: "A carroça está trancada", porta: "A porta está trancada", grade: "A grade está trancada" };

/** `quem()` devolve o personagem que está diante dela. Fecha sozinha quando a tranca cede. */
export function tentarAbrir(id, quem) {
  const bau = () => mesa.visao.mapa?.baus?.find((b) => b.id === id), b = bau();
  if (!b) return;
  return dialogo(NOMES[b.tipo] || "O baú está trancado", (fechar) => {
    const caixa = h("div", { classe: "secoes" }), antes = b.falhas || 0;
    const repintar = () => {
      const agora = bau(), p = quem();
      if (!agora?.trancado || !p) return fechar();
      const jeitos = jeitosDeAbrir(p, ePorta(agora)), falhou = (agora.falhas || 0) > antes;
      pintar(caixa,
        h("p", { classe: falhou ? "" : "dica", role: "status" }, falhou ? "Não cedeu. Dá para tentar de novo, mas quanto mais tempo, mais barulho." : `${p.nome} pode tentar abrir. O dado rola na conversa e todos veem.`),
        h("div", { classe: "escolhas" }, jeitos.map((j) => h("button", { type: "button", chave: j.jeito, onclick: () => enviar({ tipo: "personagem", id: p.id, acao: "destrancar", bau: id, jeito: j.jeito }) },
          h("b", null, j.nome), h("small", null, `d20 ${sinal(j.bonus)}${j.vantagem ? " com vantagem" : ""} · ${j.por}`)))),
        jeitos.length < 2 && h("p", { classe: "dica" }, "Com ferramentas de ladrão na bolsa, daria para abrir a fechadura, o que é mais fácil que na força. Mercadores costumam ter."),
        h("div", { classe: "dialogo-botoes" }, botao("Deixar para lá", () => fechar())));
    };
    repintar();
    const parar = ouvir("visao", () => { if (caixa.isConnected) repintar(); else parar(); });
    return caixa;
  });
}
