/* O que o assistente de personagem precisa saber: classes, espécies e antecedentes do livro básico aberto
   (System Reference Document 5.2.1, CC BY 4.0). Os textos são resumos; a regra completa está no livro. */

import { ATRIBUTOS, PERICIAS, sinal } from "./base.js";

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
  armaduraAgathys: ["1º", "Armadura de Agathys", "Ganha 5 PV temporários. Enquanto durarem, quem acertar você sofre 5 de frio."],
  marca: ["1º", "Marca do Caçador", "Ação bônus: seus ataques causam mais 1d6 de energia no alvo. Concentração."],
  heroismo: ["1º", "Heroísmo", "Quem você toca não sente medo e ganha PV temporários por turno. Concentração."],
  escudoFe: ["1º", "Escudo da Fé", "Ação bônus: +2 na CA de alguém. Concentração, 10 minutos."],
  golpeDivino: ["1º", "Golpe Divino", "Ação bônus depois de acertar corpo a corpo: causa mais 2d8 radiante."],
};

/* Armas: nome, dado, atributo ("F", "D", "A" para o melhor dos dois, "M" para o de magia), nota. */
const A = {
  machadoGrande: ["Machado grande", "1d12 cortante", "F", "Duas mãos"], machadinha: ["Machadinha", "1d6 cortante", "F", "Arremesso, 6/18 m"],
  adaga: ["Adaga", "1d4 perfurante", "A", "Arremesso, 6/18 m"], maca: ["Maça", "1d6 contundente", "F", ""], foice: ["Foice", "1d4 cortante", "F", ""],
  bordao: ["Bordão", "1d6 contundente", "F", "Com duas mãos, 1d8"], espadaGrande: ["Espada grande", "2d6 cortante", "F", "Duas mãos"],
  azagaia: ["Azagaia", "1d6 perfurante", "F", "Arremesso, 9/36 m"], lanca: ["Lança", "1d6 perfurante", "F", "Arremesso, 6/18 m"],
  espadaLonga: ["Espada longa", "1d8 cortante", "F", "Com duas mãos, 1d10"], espadaCurta: ["Espada curta", "1d6 perfurante", "A", ""],
  cimitarra: ["Cimitarra", "1d6 cortante", "A", ""], arcoLongo: ["Arco longo", "1d8 perfurante", "D", "45/180 m, duas mãos"], arcoCurto: ["Arco curto", "1d6 perfurante", "D", "24/96 m, duas mãos"],
};

/* `pontos` é o conjunto 15, 14, 13, 12, 10, 8 na ordem que combina com a classe. `ca` recebe os modificadores.
   Os recursos e características trazem o nível em que chegam. */
export const CLASSES = {
  Bárbaro: { resumo: "Fúria e força bruta. Aguenta muito e bate forte.", facil: true, dv: 12, salva: ["FOR", "CON"], pontos: { FOR: 15, DES: 13, CON: 14, INT: 8, SAB: 12, CAR: 10 }, antecedente: "Soldado",
    pericias: [2, ["Atletismo", "Percepção", "Intimidação", "Sobrevivência", "Natureza", "Lidar com Animais"]], ca: (x) => 10 + x.DES + x.CON, armas: [A.machadoGrande, A.machadinha],
    equipamento: ["Machado grande", "4 machadinhas", "Pacote de explorador", "15 PO"], proficiencias: "Armaduras leves e médias, escudos, todas as armas",
    recursos: (n) => [["Fúria", n < 3 ? 2 : n < 6 ? 3 : n < 12 ? 4 : n < 17 ? 5 : 6, UM]],
    tracos: [[1, "Fúria", "Ação bônus: por 1 minuto, resistência a dano contundente, cortante e perfurante, +2 no dano com Força e vantagem em testes de Força."], [1, "Defesa sem Armadura", "Sem armadura, a CA é 10 + Destreza + Constituição."], [1, "Maestria em Armas", "Usa a propriedade especial de duas armas."], [2, "Ataque Descuidado", "Ataca com vantagem no turno, mas os ataques contra você também têm vantagem."], [2, "Sentido de Perigo", "Vantagem em salvaguardas de Destreza."]] },
  Bardo: { resumo: "Música e palavras que ajudam o grupo e confundem o inimigo.", dv: 8, salva: ["DES", "CAR"], pontos: { FOR: 8, DES: 14, CON: 13, INT: 10, SAB: 12, CAR: 15 }, antecedente: "Acólito",
    pericias: [3, ["Persuasão", "Atuação", "Enganação", ...Object.keys(PERICIAS)]], ca: (x) => 11 + x.DES, armas: [A.adaga], magia: ["CAR", "cheio", [M.zombaria, M.maoMagica, M.curar, M.sussurros, M.heroismo, M.trovao]],
    equipamento: ["Armadura de couro", "2 adagas", "Instrumento musical", "Pacote de artista", "19 PO"], proficiencias: "Armaduras leves, armas simples, três instrumentos",
    recursos: (n, x) => [["Inspiração de Bardo", Math.max(1, x.CAR), n < 5 ? LONGO : CURTO]],
    tracos: [[1, "Inspiração de Bardo", "Ação bônus: alguém ganha um d6 para somar a um d20 que falhou."], [2, "Especialização", "Escolha duas perícias para dobrar a proficiência."], [2, "Pau para Toda Obra", "Soma metade da proficiência em testes sem treino."]] },
  Bruxo: { resumo: "Fez um pacto e ganhou poder. Rajadas à distância e poucos segredos.", dv: 8, salva: ["SAB", "CAR"], pontos: { FOR: 8, DES: 14, CON: 13, INT: 12, SAB: 10, CAR: 15 }, antecedente: "Acólito",
    pericias: [2, ["Arcanismo", "Enganação", "História", "Intimidação", "Investigação", "Natureza", "Religião"]], ca: (x) => 11 + x.DES, armas: [A.adaga], magia: ["CAR", "pacto", [M.rajada, M.maoMagica, M.maldicao, M.armaduraAgathys]],
    equipamento: ["Armadura de couro", "Foice", "2 adagas", "Foco arcano", "Livro de ocultismo", "15 PO"], proficiencias: "Armaduras leves, armas simples",
    recursos: () => [], tracos: [[1, "Magia de Pacto", "Os espaços voltam no descanso curto."], [1, "Invocações Místicas", "Escolha um poder permanente, como somar Carisma ao dano da Rajada Mística."], [2, "Astúcia Mágica", "Uma vez por descanso longo, um ritual de 1 minuto recupera metade dos espaços."]] },
  Clérigo: { resumo: "Cura, protege e luta em nome de um deus.", facil: true, dv: 8, salva: ["SAB", "CAR"], pontos: { FOR: 14, DES: 8, CON: 13, INT: 10, SAB: 15, CAR: 12 }, antecedente: "Acólito",
    pericias: [2, ["Medicina", "Persuasão", "Intuição", "História", "Religião"]], ca: (x) => 13 + Math.min(2, x.DES) + 2, armas: [A.maca], magia: ["SAB", "cheio", [M.chama, M.luz, M.orientacao, M.curar, M.bencao, M.raioGuia, M.escudoFe]],
    equipamento: ["Camisão de malha", "Escudo", "Maça", "Símbolo sagrado", "Pacote de sacerdote", "7 PO"], proficiencias: "Armaduras leves e médias, escudos, armas simples",
    recursos: (n) => (n < 2 ? [] : [["Canalizar Divindade", n < 6 ? 2 : n < 18 ? 3 : 4, UM]]),
    tracos: [[1, "Ordem Divina", "Protetor: armas marciais e armaduras pesadas. Taumaturgo: mais um truque e bônus em Arcanismo e Religião."], [2, "Canalizar Divindade", "Centelha Divina cura ou fere 1d8 + Sabedoria a 9 m. Expulsar Mortos-Vivos afasta quem falhar na salvaguarda."]] },
  Druida: { resumo: "Magia da natureza. Mais tarde vira animal.", dv: 8, salva: ["INT", "SAB"], pontos: { FOR: 8, DES: 14, CON: 13, INT: 12, SAB: 15, CAR: 10 }, antecedente: "Sábio",
    pericias: [2, ["Natureza", "Percepção", "Sobrevivência", "Lidar com Animais", "Medicina", "Intuição", "Arcanismo", "Religião"]], ca: (x) => 11 + x.DES + 2, armas: [A.bordao, A.foice], magia: ["SAB", "cheio", [M.produzir, M.orientacao, M.palavra, M.curar, M.enredar, M.trovao]],
    equipamento: ["Armadura de couro", "Escudo", "Foice", "Bordão", "Kit de herbalismo", "Pacote de explorador", "9 PO"], proficiencias: "Armaduras leves, escudos, armas simples, kit de herbalismo",
    recursos: (n) => (n < 2 ? [] : [["Forma Selvagem", n < 6 ? 2 : n < 17 ? 3 : 4, UM]]),
    tracos: [[1, "Druídico", "Conhece a língua secreta dos druidas e fala com animais."], [1, "Ordem Primal", "Magista: mais um truque. Guardião: armas marciais e armadura média."], [2, "Forma Selvagem", "Ação bônus: vira um animal que já conhece."]] },
  Feiticeiro: { resumo: "Magia que vem do sangue. Frágil e explosivo.", dv: 6, salva: ["CON", "CAR"], pontos: { FOR: 8, DES: 13, CON: 14, INT: 10, SAB: 12, CAR: 15 }, antecedente: "Acólito",
    pericias: [2, ["Arcanismo", "Persuasão", "Enganação", "Intimidação", "Intuição", "Religião"]], ca: (x) => 10 + x.DES, armas: [A.adaga], magia: ["CAR", "cheio", [M.raioFogo, M.luz, M.maoMagica, M.orbe, M.escudo, M.trovao]],
    equipamento: ["Lança", "2 adagas", "Foco arcano", "Pacote de masmorra", "28 PO"], proficiencias: "Armas simples",
    recursos: (n) => [["Feitiçaria Inata", 2, LONGO], ...(n < 2 ? [] : [["Pontos de Feitiçaria", n, LONGO]])],
    tracos: [[1, "Feitiçaria Inata", "Ação bônus: por 1 minuto, +1 na CD e vantagem nos ataques mágicos."], [2, "Metamágica", "Gasta pontos para mudar as magias: escolha duas formas."]] },
  Guerreiro: { resumo: "Mestre das armas. Simples de jogar e sempre útil.", facil: true, dv: 10, salva: ["FOR", "CON"], pontos: { FOR: 15, DES: 13, CON: 14, INT: 8, SAB: 12, CAR: 10 }, antecedente: "Soldado",
    pericias: [2, ["Percepção", "Sobrevivência", "Acrobacia", "História", "Intuição", "Persuasão", "Lidar com Animais", ...DIFICEIS]], ca: () => 16, armas: [A.espadaGrande, A.azagaia],
    equipamento: ["Cota de malha", "Espada grande", "Mangual", "8 azagaias", "Pacote de masmorra", "4 PO"], proficiencias: "Todas as armaduras, escudos e armas",
    recursos: (n) => [["Retomar o Fôlego", n < 4 ? 2 : n < 10 ? 3 : 4, UM], ...(n < 2 ? [] : [["Surto de Ação", n < 17 ? 1 : 2, CURTO]])],
    tracos: [[1, "Estilo de Luta", "Escolha um: Defesa dá +1 na CA de armadura; Arquearia dá +2 nos ataques à distância."], [1, "Retomar o Fôlego", "Ação bônus: recupera 1d10 + seu nível em PV."], [1, "Maestria em Armas", "Usa a propriedade especial de três armas."], [2, "Surto de Ação", "Faz mais uma ação no turno."], [2, "Mente Tática", "Gasta um Retomar o Fôlego para somar 1d10 a um teste que falhou."]] },
  Ladino: { resumo: "Furtivo e preciso. Um golpe certeiro por turno.", facil: true, dv: 8, salva: ["DES", "INT"], pontos: { FOR: 8, DES: 15, CON: 13, INT: 14, SAB: 12, CAR: 10 }, antecedente: "Criminoso",
    pericias: [4, ["Acrobacia", "Percepção", "Investigação", "Enganação", "Atletismo", "Intimidação", "Intuição", "Persuasão", "Furtividade", "Prestidigitação"]], especialidades: ["Furtividade", "Prestidigitação"], ca: (x) => 11 + x.DES, armas: [A.espadaCurta, A.arcoCurto, A.adaga],
    extras: (n) => [["Ataque Furtivo", "", `${Math.ceil(n / 2)}d6`, "Uma vez por turno, com vantagem ou um aliado perto do alvo"]],
    equipamento: ["Armadura de couro", "Espada curta", "2 adagas", "Arco curto e 20 flechas", "Ferramentas de ladrão", "Pacote de assaltante", "8 PO"], proficiencias: "Armaduras leves, armas simples e marciais leves ou de acuidade, ferramentas de ladrão",
    recursos: () => [], tracos: [[1, "Ataque Furtivo", "Uma vez por turno, soma dados ao dano se tiver vantagem ou um aliado a 1,5 m do alvo."], [1, "Especialização", "Proficiência em dobro em duas perícias."], [2, "Ação Ardilosa", "Ação bônus: corre, desengaja ou se esconde."]] },
  Mago: { resumo: "Estuda a magia nos livros. Frágil, com a maior lista de truques.", dv: 6, salva: ["INT", "SAB"], pontos: { FOR: 8, DES: 13, CON: 14, INT: 15, SAB: 12, CAR: 10 }, antecedente: "Sábio",
    pericias: [2, ["Investigação", "Intuição", "Medicina", "Natureza", "Religião", "Arcanismo", "História"]], ca: (x) => 10 + x.DES, armas: [A.bordao, A.adaga], magia: ["INT", "cheio", [M.raioFogo, M.luz, M.maoMagica, M.misseis, M.escudo, M.armadura, M.sono]],
    equipamento: ["Bordão", "2 adagas", "Grimório", "Manto", "Pacote de estudioso", "5 PO"], proficiencias: "Armas simples",
    recursos: () => [["Recuperação Arcana", 1, LONGO]], tracos: [[1, "Recuperação Arcana", "Num descanso curto, recupera espaços de magia até metade do seu nível."], [1, "Adepto de Rituais", "Conjura rituais do grimório sem gastar espaço."], [2, "Estudioso", "Proficiência em dobro numa perícia de conhecimento."]] },
  Monge: { resumo: "Luta com o corpo. Rápido, com vários golpes por turno.", dv: 8, salva: ["FOR", "DES"], pontos: { FOR: 12, DES: 15, CON: 13, INT: 10, SAB: 14, CAR: 8 }, antecedente: "Criminoso",
    pericias: [2, ["Acrobacia", "Intuição", "Atletismo", "História", "Religião", "Furtividade"]], ca: (x) => 10 + x.DES + x.SAB, armas: [], golpe: true,
    equipamento: ["Lança", "5 adagas", "Pacote de explorador", "11 PO"], proficiencias: "Armas simples e marciais leves",
    recursos: (n) => (n < 2 ? [] : [["Pontos de Foco", n, CURTO]]), tracos: [[1, "Artes Marciais", "Usa Destreza nos golpes. Ação bônus: mais um golpe desarmado."], [1, "Defesa sem Armadura", "Sem armadura nem escudo, a CA é 10 + Destreza + Sabedoria."], [2, "Foco do Monge", "Gasta 1 ponto: dois golpes de ação bônus, ou esquivar, ou correr e desengajar."], [2, "Movimento sem Armadura", "Anda 3 m a mais por turno."]] },
  Paladino: { resumo: "Cavaleiro com juramento. Protege, cura e golpeia com luz.", facil: true, dv: 10, salva: ["SAB", "CAR"], pontos: { FOR: 15, DES: 10, CON: 13, INT: 8, SAB: 12, CAR: 14 }, antecedente: "Soldado",
    pericias: [2, ["Persuasão", "Intuição", "Medicina", "Religião", "Atletismo", "Intimidação"]], ca: () => 18, armas: [A.espadaLonga, A.azagaia], magia: ["CAR", "meio", [M.curar, M.bencao, M.golpeDivino, M.escudoFe]],
    equipamento: ["Cota de malha", "Escudo", "Espada longa", "6 azagaias", "Símbolo sagrado", "Pacote de sacerdote", "9 PO"], proficiencias: "Todas as armaduras, escudos e armas",
    recursos: (n) => [[`Imposição das Mãos: ${n * 5} pontos`, 0, LONGO], ...(n < 3 ? [] : [["Canalizar Divindade", n < 11 ? 2 : 3, UM]])],
    tracos: [[1, "Imposição das Mãos", "Ação bônus: toca alguém e devolve PV da sua reserva. Por 5 pontos, tira o veneno."], [1, "Maestria em Armas", "Usa a propriedade especial de duas armas."], [2, "Estilo de Luta", "Escolha um: Defesa dá +1 na CA de armadura."], [2, "Golpe do Paladino", "Golpe Divino fica sempre preparado, e uma vez por descanso longo não gasta espaço."]] },
  Patrulheiro: { resumo: "Caçador e rastreador. Bom de arco e de caminho.", dv: 10, salva: ["FOR", "DES"], pontos: { FOR: 12, DES: 15, CON: 13, INT: 8, SAB: 14, CAR: 10 }, antecedente: "Criminoso",
    pericias: [3, ["Percepção", "Sobrevivência", "Natureza", "Atletismo", "Lidar com Animais", "Intuição", "Investigação", "Furtividade"]], ca: (x) => 12 + x.DES, armas: [A.arcoLongo, A.espadaCurta, A.cimitarra], magia: ["SAB", "meio", [M.marca, M.curar, M.enredar]],
    equipamento: ["Armadura de couro batido", "Cimitarra", "Espada curta", "Arco longo e 20 flechas", "Pacote de explorador", "7 PO"], proficiencias: "Armaduras leves e médias, escudos, todas as armas",
    recursos: (n) => [["Inimigo Favorito", n < 5 ? 2 : n < 9 ? 3 : n < 13 ? 4 : n < 17 ? 5 : 6, LONGO]], tracos: [[1, "Inimigo Favorito", "Conjura Marca do Caçador sem gastar espaço, algumas vezes por descanso longo."], [1, "Maestria em Armas", "Usa a propriedade especial de duas armas."], [2, "Explorador Hábil", "Proficiência em dobro numa perícia e mais dois idiomas."], [2, "Estilo de Luta", "Escolha um: Arquearia dá +2 nos ataques à distância."]] },
};

export const ESPECIES = {
  Anão: { resumo: "Resistente: 1 PV a mais por nível.", pv: 1, sentidos: "Visão no escuro, 36 m", resistencias: "Veneno", tracos: [["Resiliência Anã", "Vantagem em salvaguardas contra veneno."], ["Conhecimento da Pedra", "Ação bônus sobre pedra: sente vibrações a 18 m."]] },
  Draconato: { resumo: "Sangue de dragão: sopro de energia.", sentidos: "Visão no escuro, 18 m", recursos: (prof) => [["Sopro", prof, LONGO]], tracos: [["Sopro", "No lugar de um ataque: cone de 4,5 m ou linha de 9 m, 1d10 do elemento do seu ancestral. Metade se passar em Destreza."], ["Resistência Dracônica", "Resistência ao elemento do seu ancestral."]] },
  Elfo: { resumo: "Sentidos aguçados e um pouco de magia.", sentidos: "Visão no escuro, 18 m", pericia: "Percepção", tracos: [["Ancestral Feérico", "Vantagem contra ser enfeitiçado."], ["Transe", "Descansa em 4 horas, sem dormir."], ["Linhagem Élfica", "Escolha com o mestre: alto elfo, drow ou elfo da floresta. Cada uma dá um truque."]] },
  Gnomo: { resumo: "Pequeno e esperto: mente difícil de dobrar.", sentidos: "Visão no escuro, 18 m", tracos: [["Astúcia Gnômica", "Vantagem em salvaguardas de Inteligência, Sabedoria e Carisma."], ["Linhagem Gnômica", "Escolha com o mestre: gnomo da floresta ou das rochas."]] },
  Golias: { resumo: "Sangue de gigante: grande e rápido.", desl: 10.5, recursos: (prof) => [["Ancestral Gigante", prof, LONGO]], tracos: [["Ancestral Gigante", "Escolha um dom: por exemplo, reduzir o dano sofrido em 1d12 + Constituição."], ["Constituição Poderosa", "Vantagem para se soltar de agarrões e carrega mais peso."]] },
  Halfling: { resumo: "Pequeno e sortudo: rola de novo o 1 no d20.", tracos: [["Sorte", "Quando tirar 1 no d20, role de novo e use o novo valor."], ["Bravura", "Vantagem contra ficar amedrontado."], ["Agilidade Halfling", "Passa pelo espaço de criaturas maiores."]] },
  Humano: { resumo: "Versátil: uma perícia a mais.", mais: 1, recursos: () => [["Inspiração Heroica", 1, LONGO]], tracos: [["Engenhoso", "Começa cada dia com Inspiração Heroica: role de novo um dado."], ["Versátil", "Ganha um talento de origem à sua escolha."]] },
  Orc: { resumo: "Forte e teimoso: não cai na primeira.", sentidos: "Visão no escuro, 36 m", recursos: (prof) => [["Surto de Adrenalina", prof, CURTO], ["Resistência Implacável", 1, LONGO]], tracos: [["Surto de Adrenalina", "Ação bônus: corre e ganha PV temporários iguais à proficiência."], ["Resistência Implacável", "Quando cairia a 0 PV, fica com 1."]] },
  Tiefling: { resumo: "Herança infernal: resistência e magia.", sentidos: "Visão no escuro, 18 m", tracos: [["Legado Ínfero", "Escolha com o mestre: abissal (veneno), ctônico (necrótico) ou infernal (fogo). Dá resistência e um truque."], ["Presença Sobrenatural", "Conhece o truque Taumaturgia."]] },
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
export function periciasLivres({ classe, especie, antecedente }) {
  const c = CLASSES[classe], ja = [...ANTECEDENTES[antecedente].pericias, ESPECIES[especie].pericia].filter(Boolean);
  const lista = [...new Set(ESPECIES[especie].mais ? [...c.pericias[1], ...Object.keys(PERICIAS)] : c.pericias[1])].filter((p) => !ja.includes(p));
  return { quantas: c.pericias[0] + (ESPECIES[especie].mais || 0), lista, ja };
}

/** Escolhas prontas para uma classe: dá para só confirmar e jogar. */
export function sugestao(classe, especie = "Humano", antecedente = CLASSES[classe].antecedente) {
  const s = { classe, especie, antecedente, pontos: { ...CLASSES[classe].pontos }, bonus: bonusDoAntecedente(antecedente, classe) };
  const { quantas, lista } = periciasLivres(s);
  return { ...s, pericias: lista.slice(0, quantas) };
}
export const atributosDe = (s) => Object.fromEntries(ATRIBUTOS.map(([a]) => [a, s.pontos[a] + (s.bonus[a] || 0)]));

/** A ficha pronta, no formato que a mesa usa. */
export function montarFicha(s, nivel = 1) {
  const c = CLASSES[s.classe], e = ESPECIES[s.especie], n = ANTECEDENTES[s.antecedente], atributos = atributosDe(s);
  const x = Object.fromEntries(Object.entries(atributos).map(([k, v]) => [k, m(v)])), prof = 2 + Math.floor((nivel - 1) / 4);
  const { ja } = periciasLivres(s), pericias = [...new Set([...ja, ...s.pericias])];
  const deQue = { F: x.FOR, D: x.DES, A: Math.max(x.FOR, x.DES) };
  const soma = (dado, b) => dado.replace(/^(\d+d\d+)/, (d) => d + (b > 0 ? `+${b}` : b < 0 ? b : ""));
  const texto = (b) => (b >= 0 ? `+${b}` : String(b));
  const ataques = c.armas.map(([nome, dado, de, nota]) => [nome, texto(deQue[de] + prof), soma(dado, deQue[de]), nota]);
  if (c.golpe) ataques.push(...[["Golpe desarmado", "Ação bônus: mais um"], ["Lança", "Arremesso, 6/18 m"]].map(([nome, nota], i) => [nome, texto(x.DES + prof), soma(`1d${nivel < 5 ? 6 : nivel < 11 ? 8 : nivel < 17 ? 10 : 12} ${i ? "perfurante" : "contundente"}`, x.DES), nota]));
  if (c.extras) ataques.push(...c.extras(nivel));
  const recursos = [...c.recursos(nivel, x), ...(e.recursos?.(prof) || [])];
  const f = {
    pv: c.dv + x.CON + (nivel - 1) * Math.max(1, c.dv / 2 + 1 + x.CON) + (e.pv || 0) * nivel, ca: c.ca(x), prof, dv: `${nivel}d${c.dv}`, desl: `${String((e.desl || 9) + (c.golpe && nivel > 1 ? 3 : 0)).replace(".", ",")} m`,
    linha: [`${s.classe} ${nivel}`, s.especie, s.antecedente], atributos, salvaguardas: c.salva, pericias, especialidades: (c.especialidades || []).filter((p) => pericias.includes(p)).slice(0, 2),
    ataques, equipamento: c.equipamento, proficiencias: c.proficiencias, idiomas: "Comum e mais dois à sua escolha", sentidos: e.sentidos || "", resistencias: e.resistencias || "",
    caracteristicas: [...c.tracos.filter(([em]) => em <= nivel).map(([, nome, t]) => [nome, t]), ...e.tracos, [`Talento de ${s.antecedente}`, n.talento], ...(nivel > 2 ? [["Próximas escolhas", `Este personagem começa no nível ${nivel}. Escolha a subclasse e o que a classe ganha a partir do nível 3.`]] : [])],
  };
  if (c.magia) {
    const [a, tipo, lista] = c.magia;
    const nome = ATRIBUTOS.find(([k]) => k === a)[1];
    f.magia = { atributo: nome, cd: 8 + prof + x[a], ataque: texto(prof + x[a]), lista: lista.map(([circulo, n_, t]) => [circulo, n_, typeof t === "function" ? t(Math.max(0, x[a])) : t]) };
    recursos.push(...espacos(tipo, nivel).map(([circulo, quantos]) => [`Magias de ${circulo}º círculo`, quantos, tipo === "pacto" ? CURTO : LONGO]));
  }
  return { ...f, recursos };
}
export const resumoDosAtributos = (s) => ATRIBUTOS.map(([a]) => { const v = atributosDe(s)[a]; return `${a} ${v} (${sinal(m(v))})`; }).join(" · ");
