/* O que o assistente de personagem precisa saber: classes, espécies e antecedentes do livro básico aberto
   (System Reference Document 5.2.1, CC BY 4.0). Os textos são resumos; a regra completa está no livro. */

import { ATRIBUTOS, PERICIAS, sinal } from "./base.js";
import { classeDe, equipar } from "./equipamento.js";
import { CAMINHO } from "./caminho.js";
import { adiado, efeitos, gruposDaClasse, gruposDaEspecie, regrasDe, tracosDe } from "./escolhas.js";

const m = (n) => Math.floor((n - 10) / 2);
const LONGO = "descanso longo", CURTO = "descanso curto", UM = "1 no curto, todos no longo";
const DIFICEIS = ["Atletismo", "Intimidação", "Percepção", "Sobrevivência"];

/* Espaços de magia por nível de personagem: 1º ao 9º círculo. */
const CHEIO = ["2", "3", "42", "43", "432", "433", "4331", "4332", "43331", "43332", "433321", "433321", "4333211", "4333211", "43332111", "43332111", "433321111", "433331111", "433332111", "433332211"];
const espacos = (tipo, nivel) => {
  if (tipo === "pacto") return [[Math.min(5, Math.ceil(nivel / 2)), nivel < 2 ? 1 : nivel < 11 ? 2 : nivel < 17 ? 3 : 4]];
  return [...CHEIO[(tipo === "meio" ? Math.ceil(nivel / 2) : nivel) - 1]].map((n, i) => [i + 1, +n]);
};

const M = {
  raioFogo: ["Truque", "Raio de Fogo", "Ataque mágico a 36 m. Causa 1d10 de fogo."],
  luz: ["Truque", "Luz", "Um objeto brilha por 1 hora."],
  maoMagica: ["Truque", "Mão Mágica", "Uma mão flutuante mexe em coisas leves a até 9 m."],
  zombaria: ["Truque", "Zombaria Viciosa", "Salvaguarda de Sabedoria. Causa 1d6 psíquico e atrapalha o próximo ataque do alvo."],
  chama: ["Truque", "Chama Sagrada", "Salvaguarda de Destreza a 18 m. Causa 1d8 radiante."],
  orientacao: ["Truque", "Orientação", "Quem você toca soma 1d4 a testes de uma perícia. Concentração, 1 minuto."],
  produzir: ["Truque", "Criar Chamas", "Uma chama na mão ilumina. Ataque mágico a 18 m: causa 1d8 de fogo."],
  rajada: ["Truque", "Rajada Mística", "Ataque mágico a 36 m. Causa 1d10 de energia."],
  raioGelo: ["Truque", "Raio de Gelo", "Ataque mágico a 18 m. Causa 1d8 de frio e reduz o deslocamento em 3 m."],
  curar: ["1º", "Curar Ferimentos", (x) => `Toque. Recupera 2d8+${x} PV.`],
  palavra: ["1º", "Palavra Curativa", (x) => `Ação bônus, a 18 m. Recupera 2d4+${x} PV.`],
  bencao: ["1º", "Bênção", "Três criaturas somam 1d4 a ataques e salvaguardas. Concentração, 1 minuto."],
  raioGuia: ["1º", "Raio Guiador", "Ataque mágico a 36 m. Causa 4d6 radiante, e o próximo ataque contra o alvo tem vantagem."],
  enredar: ["1º", "Constrição", "Plantas prendem quem falhar numa salvaguarda de Força numa área de 6 m. Concentração."],
  trovao: ["1º", "Onda Trovejante", "Salvaguarda de Constituição num cubo de 4,5 m. Causa 2d8 trovejante e empurra 3 m."],
  sussurros: ["1º", "Sussurros Dissonantes", "Salvaguarda de Sabedoria a 18 m. Causa 3d6 psíquico e faz o alvo fugir."],
  misseis: ["1º", "Mísseis Mágicos", "Três dardos que nunca erram. Causam 3d4+3 de energia, divididos como quiser."],
  escudo: ["1º", "Escudo Arcano", "Reação: +5 na CA até o começo do seu próximo turno."],
  armadura: ["1º", "Armadura Arcana", "Sem armadura, sua CA vira 13 + Destreza por 8 horas."],
  sono: ["1º", "Sono", "Salvaguarda de Sabedoria numa área de 1,5 m de raio. Quem falha pode cair no sono. Concentração."],
  orbe: ["1º", "Orbe Cromático", "Ataque mágico a 27 m. Causa 3d8 do elemento que você escolher."],
  maldicao: ["1º", "Maldição", "Ação bônus: seus ataques causam mais 1d6 necrótico no alvo. Concentração."],
  repreensao: ["1º", "Repreensão Infernal", "Reação contra quem feriu você: salvaguarda de Destreza. Causa 2d10 de fogo, metade se passar."],
  marca: ["1º", "Marca do Caçador", "Ação bônus: seus ataques causam mais 1d6 de energia no alvo. Concentração."],
  heroismo: ["1º", "Heroísmo", "Quem você toca não sente medo e ganha PV temporários por turno. Concentração."],
  escudoFe: ["1º", "Escudo da Fé", "Ação bônus: +2 na CA de alguém. Concentração, 10 minutos."],
  animais: ["1º", "Falar com Animais", "Conversa com bichos por 10 minutos."],
  golpeDivino: ["1º", "Golpe Divino", "Ação bônus depois de acertar corpo a corpo: causa mais 2d8 radiante."],
};
export const MAGIAS_PRONTAS = Object.values(M);
/** Magias que a classe deixa sempre preparadas, fora da conta: [nível, magia]. */
const SEMPRE = { Paladino: [[2, M.golpeDivino]], Patrulheiro: [[1, M.marca]], Druida: [[1, M.animais]] };

/* `pontos` é o conjunto 15, 14, 13, 12, 10, 8 na ordem que combina com a classe. Armas, armaduras e kits ficam em equipamento.js.
   Os recursos e características trazem o nível em que chegam. */
export const CLASSES = {
  Bárbaro: { resumo: "Fúria e força bruta. Aguenta muito e bate forte.", dv: 12, salva: ["FOR", "CON"], pontos: { FOR: 15, DES: 13, CON: 14, INT: 8, SAB: 12, CAR: 10 }, antecedente: "Soldado",
    pericias: [2, ["Atletismo", "Percepção", "Intimidação", "Sobrevivência", "Natureza", "Lidar com Animais"]],
    proficiencias: "Armaduras leves e médias, escudos, todas as armas",
    recursos: (n) => [["Fúria", n < 3 ? 2 : n < 6 ? 3 : n < 12 ? 4 : n < 17 ? 5 : 6, UM]],
    tracos: [[1, "Fúria", "Ação bônus: por 1 minuto, resistência a dano contundente, cortante e perfurante, +2 no dano com Força e vantagem em testes de Força."], [1, "Defesa sem Armadura", "Sem armadura, a CA é 10 + Destreza + Constituição."], [1, "Maestria em Armas", "Usa a propriedade especial de duas armas."], [2, "Ataque Descuidado", "Ataca com vantagem no turno, mas os ataques contra você também têm vantagem."], [2, "Sentido de Perigo", "Vantagem em salvaguardas de Destreza."]] },
  Bardo: { resumo: "Música e palavras que ajudam o grupo e confundem o inimigo.", dv: 8, salva: ["DES", "CAR"], pontos: { FOR: 8, DES: 14, CON: 13, INT: 10, SAB: 12, CAR: 15 }, antecedente: "Acólito",
    pericias: [3, ["Persuasão", "Atuação", "Enganação", ...Object.keys(PERICIAS)]], magia: ["CAR", "cheio", [M.zombaria, M.maoMagica, M.curar, M.sussurros, M.heroismo, M.trovao]],
    proficiencias: "Armaduras leves, armas simples, três instrumentos",
    recursos: (n, x) => [["Inspiração de Bardo", Math.max(1, x.CAR), n < 5 ? LONGO : CURTO]],
    tracos: [[1, "Inspiração de Bardo", "Ação bônus: alguém ganha um d6 para somar a um d20 que falhou."], [2, "Especialização", "Escolha duas perícias para dobrar a proficiência."], [2, "Pau para Toda Obra", "Soma metade da proficiência em testes sem treino."]] },
  Bruxo: { resumo: "Fez um pacto e ganhou poder. Rajadas à distância e poucos segredos.", dv: 8, salva: ["SAB", "CAR"], pontos: { FOR: 8, DES: 14, CON: 13, INT: 12, SAB: 10, CAR: 15 }, antecedente: "Acólito",
    pericias: [2, ["Arcanismo", "Enganação", "História", "Intimidação", "Investigação", "Natureza", "Religião"]], magia: ["CAR", "pacto", [M.rajada, M.maoMagica, M.maldicao, M.repreensao]],
    proficiencias: "Armaduras leves, armas simples",
    recursos: () => [], tracos: [[1, "Magia de Pacto", "Os espaços voltam no descanso curto."], [2, "Astúcia Mágica", "Uma vez por descanso longo, um ritual de 1 minuto recupera metade dos espaços."]] },
  Clérigo: { resumo: "Cura, protege e luta em nome de um deus.", dv: 8, salva: ["SAB", "CAR"], pontos: { FOR: 14, DES: 8, CON: 13, INT: 10, SAB: 15, CAR: 12 }, antecedente: "Acólito",
    pericias: [2, ["Medicina", "Persuasão", "Intuição", "História", "Religião"]], magia: ["SAB", "cheio", [M.chama, M.luz, M.orientacao, M.curar, M.bencao, M.raioGuia, M.escudoFe]],
    proficiencias: "Armaduras leves e médias, escudos, armas simples",
    recursos: (n) => (n < 2 ? [] : [["Canalizar Divindade", n < 6 ? 2 : n < 18 ? 3 : 4, UM], ...(n < 10 ? [] : [["Intervenção Divina", 1, LONGO]])]),
    tracos: [[2, "Canalizar Divindade", "Centelha Divina cura ou fere 1d8 + Sabedoria a 9 m. Expulsar Mortos-Vivos afasta quem falhar na salvaguarda."]] },
  Druida: { resumo: "Magia da natureza. Mais tarde vira animal.", dv: 8, salva: ["INT", "SAB"], pontos: { FOR: 8, DES: 14, CON: 13, INT: 12, SAB: 15, CAR: 10 }, antecedente: "Sábio",
    pericias: [2, ["Natureza", "Percepção", "Sobrevivência", "Lidar com Animais", "Medicina", "Intuição", "Arcanismo", "Religião"]], magia: ["SAB", "cheio", [M.produzir, M.orientacao, M.palavra, M.curar, M.enredar, M.trovao]],
    proficiencias: "Armaduras leves, escudos, armas simples, kit de herbalismo",
    recursos: (n) => (n < 2 ? [] : [["Forma Selvagem", n < 6 ? 2 : n < 17 ? 3 : 4, UM]]),
    tracos: [[1, "Druídico", "Conhece a língua secreta dos druidas e fala com animais."], [2, "Forma Selvagem", "Ação bônus: vira um animal que já conhece."]] },
  Feiticeiro: { resumo: "Magia que vem do sangue. Frágil e explosivo.", dv: 6, salva: ["CON", "CAR"], pontos: { FOR: 8, DES: 13, CON: 14, INT: 10, SAB: 12, CAR: 15 }, antecedente: "Acólito",
    pericias: [2, ["Arcanismo", "Persuasão", "Enganação", "Intimidação", "Intuição", "Religião"]], magia: ["CAR", "cheio", [M.raioFogo, M.luz, M.maoMagica, M.orbe, M.escudo, M.trovao]],
    proficiencias: "Armas simples",
    recursos: (n) => [["Feitiçaria Inata", 2, LONGO], ...(n < 2 ? [] : [["Pontos de Feitiçaria", n, LONGO]])],
    tracos: [[1, "Feitiçaria Inata", "Ação bônus: por 1 minuto, +1 na CD e vantagem nos ataques mágicos."], [2, "Metamágica", "Gasta pontos de feitiçaria para mudar as magias, de duas formas à sua escolha."]] },
  Guerreiro: { resumo: "Mestre das armas. Simples de jogar e sempre útil.", dv: 10, salva: ["FOR", "CON"], pontos: { FOR: 15, DES: 13, CON: 14, INT: 8, SAB: 12, CAR: 10 }, antecedente: "Soldado",
    pericias: [2, ["Percepção", "Sobrevivência", "Acrobacia", "História", "Intuição", "Persuasão", "Lidar com Animais", ...DIFICEIS]],
    proficiencias: "Todas as armaduras, escudos e armas",
    recursos: (n) => [["Retomar o Fôlego", n < 4 ? 2 : n < 10 ? 3 : 4, UM], ...(n < 2 ? [] : [["Surto de Ação", n < 17 ? 1 : 2, CURTO]]), ...(n < 9 ? [] : [["Indomável", n < 13 ? 1 : n < 17 ? 2 : 3, LONGO]])],
    tracos: [[1, "Retomar o Fôlego", "Ação bônus: recupera 1d10 + seu nível em PV."], [1, "Maestria em Armas", "Usa a propriedade especial de três armas."], [2, "Surto de Ação", "Faz mais uma ação no turno."], [2, "Mente Tática", "Gasta um Retomar o Fôlego para somar 1d10 a um teste que falhou."]] },
  Ladino: { resumo: "Furtivo e preciso. Um golpe certeiro por turno.", dv: 8, salva: ["DES", "INT"], pontos: { FOR: 8, DES: 15, CON: 13, INT: 14, SAB: 12, CAR: 10 }, antecedente: "Criminoso",
    pericias: [4, ["Acrobacia", "Percepção", "Investigação", "Enganação", "Atletismo", "Intimidação", "Intuição", "Persuasão", "Furtividade", "Prestidigitação"]], especialidades: ["Furtividade", "Prestidigitação"],
    extras: (n) => [["Ataque Furtivo", "", `${Math.ceil(n / 2)}d6`, "Uma vez por turno, com vantagem ou um aliado perto do alvo"]],
    proficiencias: "Armaduras leves, armas simples e marciais leves ou de acuidade, ferramentas de ladrão",
    recursos: (n) => (n < 20 ? [] : [["Golpe de Sorte", 1, CURTO]]), tracos: [[1, "Ataque Furtivo", "Uma vez por turno, soma dados ao dano se tiver vantagem ou um aliado a 1,5 m do alvo."], [1, "Especialização", "Proficiência em dobro em duas perícias."], [2, "Ação Ardilosa", "Ação bônus: corre, desengaja ou se esconde."]] },
  Mago: { resumo: "Estuda a magia nos livros. Frágil, com a maior lista de truques.", dv: 6, salva: ["INT", "SAB"], pontos: { FOR: 8, DES: 13, CON: 14, INT: 15, SAB: 12, CAR: 10 }, antecedente: "Sábio",
    pericias: [2, ["Investigação", "Intuição", "Medicina", "Natureza", "Religião", "Arcanismo", "História"]], magia: ["INT", "cheio", [M.raioFogo, M.luz, M.maoMagica, M.misseis, M.escudo, M.armadura, M.sono]],
    proficiencias: "Armas simples",
    recursos: () => [["Recuperação Arcana", 1, LONGO]], tracos: [[1, "Recuperação Arcana", "Num descanso curto, recupera espaços de magia até metade do seu nível."], [1, "Adepto de Rituais", "Conjura rituais do grimório sem gastar espaço."], [2, "Estudioso", "Proficiência em dobro numa perícia de conhecimento."]] },
  Monge: { resumo: "Luta com o corpo. Rápido, com vários golpes por turno.", dv: 8, salva: ["FOR", "DES"], pontos: { FOR: 12, DES: 15, CON: 13, INT: 10, SAB: 14, CAR: 8 }, antecedente: "Criminoso",
    pericias: [2, ["Acrobacia", "Intuição", "Atletismo", "História", "Religião", "Furtividade"]], golpe: true,
    proficiencias: "Armas simples e marciais leves",
    recursos: (n) => (n < 2 ? [] : [["Pontos de Foco", n, CURTO], ["Metabolismo Incomum", 1, LONGO]]), tracos: [[1, "Artes Marciais", "Usa Destreza nos golpes. Ação bônus: mais um golpe desarmado."], [1, "Defesa sem Armadura", "Sem armadura nem escudo, a CA é 10 + Destreza + Sabedoria."], [2, "Foco do Monge", "Gasta 1 ponto: dois golpes de ação bônus, ou esquivar, ou correr e desengajar."], [2, "Movimento sem Armadura", "Anda 3 m a mais por turno. Cresce nos níveis 6, 10, 14 e 18."], [2, "Metabolismo Incomum", "Ao rolar iniciativa, recupera todos os pontos de foco e cura o dado de Artes Marciais + nível. Uma vez por descanso longo."]] },
  Paladino: { resumo: "Cavaleiro com juramento. Protege, cura e golpeia com luz.", dv: 10, salva: ["SAB", "CAR"], pontos: { FOR: 15, DES: 10, CON: 13, INT: 8, SAB: 12, CAR: 14 }, antecedente: "Soldado",
    pericias: [2, ["Persuasão", "Intuição", "Medicina", "Religião", "Atletismo", "Intimidação"]], magia: ["CAR", "meio", [M.curar, M.bencao, M.golpeDivino, M.escudoFe]],
    proficiencias: "Todas as armaduras, escudos e armas",
    recursos: (n) => [[`Imposição das Mãos: ${n * 5} pontos`, 0, LONGO], ...(n < 3 ? [] : [["Canalizar Divindade", n < 11 ? 2 : 3, UM]])],
    tracos: [[1, "Imposição das Mãos", "Ação bônus: toca alguém e devolve PV da sua reserva. Por 5 pontos, tira o veneno."], [1, "Maestria em Armas", "Usa a propriedade especial de duas armas."], [2, "Golpe do Paladino", "Golpe Divino fica sempre preparado, e uma vez por descanso longo não gasta espaço."]] },
  Patrulheiro: { resumo: "Caçador e rastreador. Bom de arco e de caminho.", dv: 10, salva: ["FOR", "DES"], pontos: { FOR: 12, DES: 15, CON: 13, INT: 8, SAB: 14, CAR: 10 }, antecedente: "Criminoso",
    pericias: [3, ["Percepção", "Sobrevivência", "Natureza", "Atletismo", "Lidar com Animais", "Intuição", "Investigação", "Furtividade"]], magia: ["SAB", "meio", [M.marca, M.curar, M.enredar]],
    proficiencias: "Armaduras leves e médias, escudos, todas as armas",
    recursos: (n, x) => [["Inimigo Favorito", n < 5 ? 2 : n < 9 ? 3 : n < 13 ? 4 : n < 17 ? 5 : 6, LONGO], ...(n < 10 ? [] : [["Incansável", Math.max(1, x.SAB), LONGO]])], tracos: [[1, "Inimigo Favorito", "Conjura Marca do Caçador sem gastar espaço, algumas vezes por descanso longo."], [1, "Maestria em Armas", "Usa a propriedade especial de duas armas."], [2, "Explorador Hábil", "Proficiência em dobro numa perícia e mais dois idiomas."]] },
};

export const ESPECIES = {
  Anão: { resumo: "Resistente: 1 PV a mais por nível.", pv: 1, sentidos: "Visão no escuro, 36 m", resistencias: "Veneno", tracos: [["Resiliência Anã", "Vantagem em salvaguardas contra veneno."], ["Conhecimento da Pedra", "Ação bônus sobre pedra: sente vibrações a 18 m."]] },
  Draconato: { resumo: "Sangue de dragão: a cor decide o sopro.", sentidos: "Visão no escuro, 18 m", tracos: [["Voo Dracônico", "Ação bônus: asas de energia por 10 minutos, com voo igual ao deslocamento. Uma vez por descanso longo.", 5]] },
  Elfo: { resumo: "Sentidos aguçados e um pouco de magia.", sentidos: "Visão no escuro, 18 m", tracos: [["Ancestral Feérico", "Vantagem contra ser enfeitiçado."], ["Transe", "Descansa em 4 horas, sem dormir."]] },
  Gnomo: { resumo: "Pequeno e esperto: mente difícil de dobrar.", sentidos: "Visão no escuro, 18 m", tracos: [["Astúcia Gnômica", "Vantagem em salvaguardas de Inteligência, Sabedoria e Carisma."]] },
  Golias: { resumo: "Sangue de gigante: grande e rápido.", desl: 10.5, tracos: [["Forma Grande", "Ação bônus: fica Grande por 10 minutos, com vantagem em testes de Força e mais 3 m de deslocamento. Uma vez por descanso longo.", 5], ["Constituição Poderosa", "Vantagem para se soltar de agarrões e carrega mais peso."]] },
  Halfling: { resumo: "Pequeno e sortudo: rola de novo o 1 no d20.", tracos: [["Sorte", "Quando tirar 1 no d20, role de novo e use o novo valor."], ["Bravura", "Vantagem contra ficar amedrontado."], ["Agilidade Halfling", "Passa pelo espaço de criaturas maiores."]] },
  Humano: { resumo: "Versátil: uma perícia e um talento a mais.", mais: 1, recursos: () => [["Inspiração Heroica", 1, LONGO]], tracos: [["Engenhoso", "Começa cada dia com Inspiração Heroica: role de novo um dado."]] },
  Orc: { resumo: "Forte e teimoso: não cai na primeira.", sentidos: "Visão no escuro, 36 m", recursos: (prof) => [["Surto de Adrenalina", prof, CURTO], ["Resistência Implacável", 1, LONGO]], tracos: [["Surto de Adrenalina", "Ação bônus: corre e ganha PV temporários iguais à proficiência."], ["Resistência Implacável", "Quando cairia a 0 PV, fica com 1."]] },
  Tiefling: { resumo: "Herança infernal: resistência e magia.", sentidos: "Visão no escuro, 18 m", truque: ["Truque", "Taumaturgia", "Pequenos sinais do além: voz que troveja, chamas que mudam de cor, portas que batem."], tracos: [] },
};

export const ANTECEDENTES = {
  Acólito: { resumo: "Serviu num templo.", bonus: ["SAB", "CAR", "INT"], pericias: ["Intuição", "Religião"], talento: "Iniciado em Magia: dois truques e uma magia de clérigo." },
  Criminoso: { resumo: "Viveu fora da lei.", bonus: ["DES", "CON", "INT"], pericias: ["Furtividade", "Prestidigitação"], talento: "Alerta: soma a proficiência à iniciativa." },
  Sábio: { resumo: "Passou anos entre livros.", bonus: ["INT", "SAB", "CON"], pericias: ["Arcanismo", "História"], talento: "Iniciado em Magia: dois truques e uma magia de mago." },
  Soldado: { resumo: "Lutou numa guerra.", bonus: ["FOR", "CON", "DES"], pericias: ["Atletismo", "Intimidação"], talento: "Atacante Selvagem: uma vez por turno, rola o dano da arma duas vezes e escolhe." },
};

/** +2 e +1 do antecedente, nos atributos que mais ajudam a classe entre os três que ele permite. */
export function bonusDoAntecedente(antecedente, classe) {
  const [a, b] = [...ANTECEDENTES[antecedente].bonus].sort((x, y) => CLASSES[classe].pontos[y] - CLASSES[classe].pontos[x]);
  return { [a]: 2, [b]: 1 };
}
/** Perícias que a classe oferece, sem as que o personagem já ganhou de outro jeito. */
export function periciasLivres(s, nivel = 1) {
  const c = CLASSES[s.classe], escolhas = efeitos(s, nivel).map(({ o }) => o), vindas = [...ANTECEDENTES[s.antecedente].pericias, ...escolhas.map((o) => o.pericia)].filter(Boolean), ja = [...new Set(vindas)];
  // Perícia que veio duas vezes vira outra, à escolha.
  const mais = (ESPECIES[s.especie].mais || 0) + vindas.length - ja.length + escolhas.reduce((n, o) => n + (o.mais || 0) + (nivel >= 3 ? o.mais3 || 0 : 0), 0);
  const lista = [...new Set(mais ? [...c.pericias[1], ...Object.keys(PERICIAS)] : c.pericias[1])].filter((p) => !ja.includes(p));
  return { quantas: Math.min(lista.length, c.pericias[0] + mais), lista, ja };
}

/** Escolhas prontas para uma classe: dá para só confirmar e jogar. `opcoes` e `livre` são as de escolhas.js. */
export function sugestao(classe, especie = "Humano", antecedente = CLASSES[classe].antecedente, { opcoes = {}, livre = {}, nivel = 1 } = {}) {
  const s = { classe, especie, antecedente, opcoes, livre, pontos: { ...CLASSES[classe].pontos }, bonus: bonusDoAntecedente(antecedente, classe) };
  const { quantas, lista } = periciasLivres(s, nivel);
  return { ...s, pericias: lista.slice(0, quantas) };
}
export const atributosDe = (s) => Object.fromEntries(ATRIBUTOS.map(([a]) => [a, s.pontos[a] + (s.bonus[a] || 0)]));

/** Metros a mais que a classe anda. O servidor faz a mesma conta ao subir de nível. */
const andaMais = (classe, n) => (classe === "Monge" ? (n < 2 ? 0 : 3 + 1.5 * Math.floor((n - 2) / 4)) : (classe === "Bárbaro" && n >= 5) || (classe === "Patrulheiro" && n >= 6) ? 3 : 0);
/** Truque de dano fica mais forte nos níveis 5, 11 e 17. A Rajada Mística ganha raios, não dados. */
const truqueNoNivel = (m, nivel) => (m[0] === "Truque" && m[1] !== "Rajada Mística" && nivel >= 5 && /causa/i.test(m[2]) ? [m[0], m[1], m[2].replace(/(?<!\d)1d(\d+)/, `${nivel < 11 ? 2 : nivel < 17 ? 3 : 4}d$1`), ...m.slice(3)] : m);
/** A ficha pronta, no formato que a mesa usa. */
export function montarFicha(s, nivel = 1) {
  const c = CLASSES[s.classe], e = ESPECIES[s.especie], n = ANTECEDENTES[s.antecedente], atributos = atributosDe(s);
  const x = Object.fromEntries(Object.entries(atributos).map(([k, v]) => [k, m(v)])), prof = 2 + Math.floor((nivel - 1) / 4);
  const { ja } = periciasLivres(s, nivel), pericias = [...new Set([...ja, ...s.pericias])];
  const daEspecie = efeitos(s, nivel, gruposDaEspecie(s)), daClasse = efeitos(s, nivel, gruposDaClasse(s, nivel)), tudo = [...daEspecie, ...daClasse], op = tudo.map(({ o }) => o), regras = regrasDe(s, nivel), ctx = { nivel, prof, x };
  const pvNivel = (e.pv || 0) + (nivel >= 3 && op.some((o) => o.pv3) ? 1 : 0);
  const texto = (b) => (b >= 0 ? `+${b}` : String(b));
  // As armas do monge usam a Destreza e o dado de Artes Marciais.
  const monge = c.golpe ? `1d${nivel < 5 ? 6 : nivel < 11 ? 8 : nivel < 17 ? 10 : 12}` : null;
  const { ataques, equipamento, ca, caNota } = equipar({ classe: s.classe, antecedente: s.antecedente, equipo: s.equipo, x, prof, monge, regras });
  if (monge) ataques.unshift(["Golpe desarmado", texto(x.DES + prof), `${monge}${x.DES ? texto(x.DES) : ""} contundente`, "Ação bônus: mais um"]);
  if (c.extras) ataques.push(...c.extras(nivel));
  ataques.push(...op.flatMap((o) => o.ataques?.(ctx) || []));
  const recursos = [...c.recursos(nivel, x), ...(e.recursos?.(prof) || []), ...op.flatMap((o) => o.recursos?.(ctx) || [])];
  const nomeado = (id) => tudo.find(({ g }) => g.id === id), linhagem = nomeado("linhagem"), sub = nomeado("sub"), deus = nomeado("deus");
  const treinos = { marcial: "armas marciais", pesada: "armaduras pesadas", média: "armaduras médias" };
  const f = {
    pv: c.dv + x.CON + (nivel - 1) * Math.max(1, c.dv / 2 + 1 + x.CON) + pvNivel * nivel, ca, caNota, prof, dv: `${nivel}d${c.dv}`, desl: `${String(Math.max(e.desl || 9, ...op.map((o) => o.desl || 0)) + andaMais(s.classe, nivel)).replace(".", ",")} m`,
    linha: [`${s.classe} ${nivel}`, linhagem && !linhagem.o.simples ? `${s.especie}, ${linhagem.nome[0].toLowerCase()}${linhagem.nome.slice(1)}` : s.especie, s.antecedente, sub && `${sub.g.rotulo}: ${sub.nome}`, deus && `Fé: ${deus.nome}`].filter(Boolean), atributos, salvaguardas: c.salva, pericias, especialidades: (c.especialidades || []).filter((p) => pericias.includes(p)).slice(0, 2),
    ataques, equipamento, proficiencias: [c.proficiencias, ...(regras.treino || []).map((t) => treinos[t])].join(", "), idiomas: "Comum e mais dois à sua escolha", sentidos: op.find((o) => o.sentidos)?.sentidos || e.sentidos || "", resistencias: [e.resistencias, ...op.map((o) => o.resistencias)].filter(Boolean).join(", "),
    caracteristicas: [...c.tracos.map(([em, nome, t]) => [adiado(em, nivel, nome), t]), ...daClasse.flatMap((x_) => tracosDe(x_, s, nivel)), ...daEspecie.flatMap((x_) => tracosDe(x_, s, nivel)), ...e.tracos.map(([nome, t, em = 1]) => [adiado(em, nivel, nome), t]), [`Talento de ${s.antecedente}`, n.talento], ...(nivel > 2 ? [["Próximas escolhas", `Este personagem começa no nível ${nivel}. Falta escolher o que a classe ganha a partir do nível 3 além do caminho, como talentos e magias.`]] : [])],
  };
  if (pvNivel) f.pvNivel = pvNivel;
  if (Object.keys(regras).length) f.regras = regras;
  // Magias que não vêm da classe: truques das escolhas e as da espécie que já chegaram neste nível.
  const outras = [...(SEMPRE[s.classe] || []).filter(([em]) => em <= nivel).map(([, g]) => g), e.truque, ...op.flatMap((o) => [o.truque, ...(o.magias || []).filter(([em]) => em <= nivel).map(([, g]) => g)])].filter(Boolean);
  if (c.magia || outras.length) {
    // Quem não tem magia pela classe usa o melhor entre os três atributos.
    const [a, tipo, lista] = c.magia || [["CAR", "SAB", "INT"].sort((p, q) => x[q] - x[p])[0], null, []], agonizante = daClasse.some(({ nome }) => nome === "Explosão Agonizante") && x.CAR > 0;
    const nome = ATRIBUTOS.find(([k]) => k === a)[1], minhas = (s.magias || lista).filter(([, n_]) => !outras.some((g) => g[1] === n_));
    f.magia = { atributo: nome, cd: 8 + prof + x[a], ataque: texto(prof + x[a]), lista: minhas.map(([circulo, n_, t]) => [circulo, n_, typeof t === "function" ? t(Math.max(0, x[a])) : agonizante && n_ === "Rajada Mística" ? t.replace("1d10", `1d10+${x.CAR}`) : t]) };
    for (const g of outras) if (!f.magia.lista.some(([, n_]) => n_ === g[1])) f.magia.lista.push([...g.slice(0, 3), "extra"]);
    f.magia.lista = f.magia.lista.map((g) => truqueNoNivel(g, nivel));
    if (tipo) recursos.push(...espacos(tipo, nivel).map(([circulo, quantos]) => [`Magias de ${circulo}º círculo`, quantos, tipo === "pacto" ? CURTO : LONGO]));
  }
  return { ...f, recursos };
}
/** Os poderes que a pessoa já tem. Os dos níveis seguintes ficam guardados na ficha e só aparecem quando chegam. */
export function poderesDe(f, nivel) {
  const lista = f?.caracteristicas || [], nomes = lista.map(([n]) => String(n));
  const tem = lista.flatMap(([nome, ...resto]) => {
    const [, n, limpo] = String(nome).match(/^Nível (\d+) · (.+)$/) || [];
    if (n) return +n <= nivel ? [[limpo, ...resto]] : [];
    // Fichas antigas trazem o nome do caminho desde o começo, e ele só vale no nível 3.
    return nivel < 3 && (f.linha || []).slice(1).includes(nome) && !/^Fé: /.test(nome) ? [] : [[nome, ...resto]];
  });
  // As fichas antigas do assistente também não guardavam o que a classe dá no nível 2.
  const daqui = nomes.some((n) => n.startsWith("Talento de ")), classe = daqui && CLASSES[classeDe(f)];
  return [...tem, ...(classe ? [...classe.tracos, ...(CAMINHO[classeDe(f)] || [])].filter(([em, n]) => em <= nivel && !nomes.some((x) => x === n || x.endsWith(` · ${n}`))).map(([, n, t]) => [n, t]) : [])];
}
export const resumoDosAtributos = (s) => ATRIBUTOS.map(([a]) => { const v = atributosDe(s)[a]; return `${a} ${v} (${sinal(m(v))})`; }).join(" · ");
