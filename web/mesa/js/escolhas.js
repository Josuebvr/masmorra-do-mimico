/* As escolhas dentro da espécie e da classe: cor do dragão, linhagem, patrono, deus, domínio, estilo...
   Quase tudo é resumo do System Reference Document 5.2.1. As opções com `antiga` vêm do SRD 5.1 (os dois são CC BY 4.0).
   As com `nossa` são criação da Masmorra: o texto dos livros não é livre, e estas não copiam o que está neles.

   Uma opção pode ter: resumo, tracos [[nível, nome, texto]], magias [[nível, magia]], truque, resistencias, sentidos, desl,
   pericia, mais (perícias livres), treino, estilo, recursos(c) e ataques(c), com c = { nivel, prof, x }.
   Do nível 3 em diante: mais3 (perícias), pv3 (PV por nível) e ca (atributo que soma na CA sem armadura). */

const LONGO = "descanso longo";
const VEZ = "Uma vez por descanso longo, não gasta espaço.";

/* ---------- Magias que chegam pela espécie ---------- */

const G = {
  globos: ["Truque", "Globos de Luz", "Até quatro luzes flutuam onde você mandar, a até 36 m. Concentração."],
  fadas: ["1º", "Fogo das Fadas", `Salvaguarda de Destreza num cubo de 6 m. Quem falha brilha, e os ataques contra ele têm vantagem. Concentração. ${VEZ}`],
  escuridao: ["2º", "Escuridão", `Uma esfera de 4,5 m de raio apaga qualquer luz comum. Concentração. ${VEZ}`],
  prestidigitacao: ["Truque", "Prestidigitação", "Pequenos efeitos: acender uma vela, limpar, dar sabor, fazer um som."],
  detectar: ["1º", "Detectar Magia", `Sente a magia a até 9 m. Concentração. ${VEZ}`],
  passo: ["2º", "Passo Nebuloso", `Ação bônus: some e aparece a até 9 m. ${VEZ}`],
  druidismo: ["Truque", "Druidismo", "Pequenos sinais da natureza: abrir uma flor, prever o tempo, apagar uma fogueira."],
  passos: ["1º", "Passos Longos", `Quem você toca anda 3 m a mais por 1 hora. ${VEZ}`],
  pegadas: ["2º", "Passos sem Pegadas", `Você e quem está a até 9 m somam 10 à Furtividade. Concentração. ${VEZ}`],
  ilusao: ["Truque", "Ilusão Menor", "Um som ou a imagem parada de um objeto, por 1 minuto."],
  animais: ["1º", "Falar com Animais", "Conversa com bichos por 10 minutos. Sem gastar espaço, vale tantas vezes por descanso longo quanto a sua proficiência."],
  consertar: ["Truque", "Consertar", "Emenda uma quebra ou um rasgo num objeto."],
  rajadaVeneno: ["Truque", "Rajada de Veneno", "Ataque mágico a 9 m. Causa 1d12 de veneno."],
  nauseante: ["1º", "Raio Nauseante", `Ataque mágico a 18 m. Causa 2d8 de veneno e deixa envenenado até o fim do seu próximo turno. ${VEZ}`],
  imobilizar: ["2º", "Imobilizar Pessoa", `Salvaguarda de Sabedoria a 18 m. Quem falha fica paralisado. Concentração. ${VEZ}`],
  toque: ["Truque", "Toque Arrepiante", "Ataque mágico de toque. Causa 1d10 necrótico, e o alvo não recupera PV até o fim do seu próximo turno."],
  vitalidade: ["1º", "Vitalidade Falsa", `Você ganha 2d4+4 PV temporários. ${VEZ}`],
  enfraquecer: ["2º", "Raio do Enfraquecimento", `Salvaguarda de Constituição a 18 m. Quem falha bate mais fraco: tira 1d8 do que fere. Concentração. ${VEZ}`],
  raioFogo: ["Truque", "Raio de Fogo", "Ataque mágico a 36 m. Causa 1d10 de fogo."],
  repreensao: ["1º", "Repreensão Infernal", `Reação contra quem feriu você: salvaguarda de Destreza. Causa 2d10 de fogo, metade se passar. ${VEZ}`],
  taumaturgia: ["Truque", "Taumaturgia", "Pequenos sinais do além: voz que troveja, chamas que mudam de cor, portas que batem."],
  aumentar: ["2º", "Aumentar/Reduzir", `Só em você: dobra de tamanho por 1 minuto. Vantagem em testes e salvaguardas de Força, e as armas causam mais 1d4. Concentração. ${VEZ}`],
  invisivel: ["2º", "Invisibilidade", `Só em você, até atacar ou conjurar. Concentração. ${VEZ}`],
  disfarce: ["1º", "Disfarçar-se", `Muda a própria aparência por 1 hora. ${VEZ}`],
  nublar: ["2º", "Nublar", `Seu corpo fica borrado: os ataques contra você têm desvantagem. Concentração. ${VEZ}`],
  estabilizar: ["Truque", "Estabilizar", "Quem está com 0 PV a até 4,5 m para de piorar."],
};

/* ---------- Espécies ---------- */

const COR = { Preto: ["Ácido", "ácido", "#4b5563"], Azul: ["Elétrico", "elétrico", "#3b82f6"], Latão: ["Fogo", "fogo", "#c9973f"], Bronze: ["Elétrico", "elétrico", "#a16a3a"], Cobre: ["Ácido", "ácido", "#c2703d"], Ouro: ["Fogo", "fogo", "#eab308"], Verde: ["Veneno", "veneno", "#22a559"], Vermelho: ["Fogo", "fogo", "#dc2626"], Prata: ["Frio", "frio", "#cbd5e1"], Branco: ["Frio", "frio", "#f8fafc"] };
const DO_SOPRO = { ácido: "Sopro ácido", elétrico: "Sopro elétrico", fogo: "Sopro de fogo", veneno: "Sopro de veneno", frio: "Sopro de frio" };
const dadosDoSopro = (nivel) => `${nivel < 5 ? 1 : nivel < 11 ? 2 : nivel < 17 ? 3 : 4}d10`;
const notaDoSopro = (cd) => `Cone de 4,5 m ou linha de 9 m. Destreza CD ${cd}: quem passa sofre metade`;
const dragao = (cor) => {
  const [nome, dano, tom] = COR[cor];
  return { resumo: `Sopro e resistência: ${nome.toLowerCase()}.`, tom, resistencias: nome,
    ataques: ({ nivel, prof, x }) => [[DO_SOPRO[dano], "", `${dadosDoSopro(nivel)} ${dano}`, notaDoSopro(8 + prof + x.CON)]],
    recursos: ({ prof }) => [[DO_SOPRO[dano], prof, LONGO]],
    tracos: [[1, DO_SOPRO[dano], `No lugar de um ataque, sopra num cone de 4,5 m ou numa linha de 9 m. O dano é ${dano} e cresce nos níveis 5, 11 e 17.`], [1, "Resistência Dracônica", `Resistência a dano: ${nome.toLowerCase()}.`]] };
};
const gigante = (resumo, nome, texto) => ({ resumo, tracos: [[1, nome, texto]], recursos: ({ prof }) => [[nome, prof, LONGO]] });
const SEM = { resumo: "Como na regra de 2024, que não divide esta espécie.", simples: true };

const ESPECIE = {
  Draconato: [{ id: "linhagem", rotulo: "Cor do dragão", dica: "A cor do seu ancestral decide o elemento do sopro e a resistência.", titulo: "Ancestral", opcoes: Object.fromEntries(["Vermelho", "Preto", "Azul", "Verde", "Branco", "Ouro", "Prata", "Bronze", "Cobre", "Latão"].map((c) => [c, dragao(c)])) }],
  Anão: [{ id: "linhagem", rotulo: "Povo", livre: true, titulo: "Povo", opcoes: {
    "Sem divisão": SEM,
    "Da colina (dourado)": { resumo: "Sentidos aguçados e boa leitura das pessoas.", nossa: true, pericia: "Intuição", tracos: [[1, "Olhar da Colina", "Proficiência em Intuição. Reconhece de longe o valor de uma joia ou de um trabalho em ouro."]] },
    "Da montanha (escudo)": { resumo: "Forte e acostumado ao peso.", nossa: true, tracos: [[1, "Costas de Pedra", "Carrega, puxa e empurra como se fosse de um tamanho maior, e tem vantagem para não ser derrubado."]] },
    "Duergar (cinzento)": { resumo: "Das profundezas: cresce de tamanho e some.", antiga: true, tracos: [[1, "Resiliência Duergar", "Vantagem em salvaguardas contra ilusões e para não ser enfeitiçado ou paralisado."], [1, "Sensível ao Sol", "Sob a luz do sol, desvantagem em ataques e em Percepção com a visão."]], magias: [[3, G.aumentar], [5, G.invisivel]] },
  } }],
  Elfo: [{ id: "linhagem", rotulo: "Linhagem élfica", livre: true, titulo: "Linhagem", opcoes: {
    "Alto elfo": { resumo: "Magia estudada: Prestidigitação, Detectar Magia e Passo Nebuloso.", tracos: [[1, "Truque Variável", "Depois de um descanso longo, pode trocar Prestidigitação por outro truque de mago."]], magias: [[1, G.prestidigitacao], [3, G.detectar], [5, G.passo]] },
    "Elfo da floresta": { resumo: "Anda 10,5 m. Druidismo, Passos Longos e Passos sem Pegadas.", desl: 10.5, magias: [[1, G.druidismo], [3, G.passos], [5, G.pegadas]] },
    "Drow": { resumo: "Enxerga a 36 m no escuro. Globos de Luz, Fogo das Fadas e Escuridão.", sentidos: "Visão no escuro, 36 m", magias: [[1, G.globos], [3, G.fadas], [5, G.escuridao]] },
  } }, { id: "sentido", rotulo: "Sentidos aguçados", dica: "Uma perícia a mais, de graça.", opcoes: {
    "Percepção": { resumo: "Nota o que os outros deixam passar.", pericia: "Percepção" }, "Intuição": { resumo: "Lê as intenções das pessoas.", pericia: "Intuição" }, "Sobrevivência": { resumo: "Segue rastros e acha o caminho.", pericia: "Sobrevivência" },
  } }],
  Gnomo: [{ id: "linhagem", rotulo: "Linhagem gnômica", livre: true, titulo: "Linhagem", opcoes: {
    "Da floresta": { resumo: "Ilusão Menor e conversa com animais.", magias: [[1, G.ilusao], [1, G.animais]], recursos: ({ prof }) => [["Falar com Animais", prof, LONGO]] },
    "Das rochas": { resumo: "Conserta coisas e monta engenhocas.", tracos: [[1, "Engenhoca", "Em 10 minutos, monta um aparelhinho de corda (CA 5, 1 PV) que repete um efeito de Prestidigitação. Até três de cada vez, por 8 horas."]], magias: [[1, G.consertar], [1, G.prestidigitacao]] },
    "Das profundezas (svirfneblin)": { resumo: "Enxerga a 36 m no escuro e some entre as pedras.", antiga: true, sentidos: "Visão no escuro, 36 m", tracos: [[1, "Camuflagem na Pedra", "Vantagem em Furtividade para se esconder em terreno rochoso."]], magias: [[3, G.disfarce], [5, G.nublar]] },
  } }],
  Golias: [{ id: "linhagem", rotulo: "Ancestral gigante", dica: "Vale tantas vezes por descanso longo quanto a sua proficiência.", titulo: "Ancestral", opcoes: {
    "Pedra": gigante("Reduz o dano que sofre.", "Resistência da Pedra", "Reação ao sofrer dano: rola 1d12, soma a Constituição e tira do dano."),
    "Colina": gigante("Derruba quem acerta.", "Tombo da Colina", "Ao acertar e ferir uma criatura Grande ou menor, pode derrubá-la."),
    "Fogo": gigante("Queima junto com o golpe.", "Queimadura do Fogo", "Ao acertar e ferir, causa mais 1d10 de fogo."),
    "Gelo": gigante("Congela e atrasa.", "Frio do Gelo", "Ao acertar e ferir, causa mais 1d6 de frio e tira 3 m do deslocamento do alvo até o seu próximo turno."),
    "Nuvem": gigante("Some e aparece perto.", "Passo da Nuvem", "Ação bônus: aparece num espaço livre que vê, a até 9 m."),
    "Tempestade": gigante("Devolve o golpe com trovão.", "Trovão da Tempestade", "Reação ao ser ferido por alguém a até 18 m: ele sofre 1d8 trovejante."),
  } }],
  Halfling: [{ id: "linhagem", rotulo: "Povo", livre: true, titulo: "Povo", opcoes: {
    "Sem divisão": SEM,
    "Pés-leves": { resumo: "Faz amigos em qualquer taverna.", nossa: true, pericia: "Persuasão", tracos: [[1, "Boa Companhia", "Proficiência em Persuasão. Sempre acha quem lhe dê pouso numa vila em paz."]] },
    "Robusto": { resumo: "Come bem e se recupera melhor.", nossa: true, tracos: [[1, "Mesa Farta", "No descanso curto, quando gasta ao menos um dado de vida, recupera mais PV iguais à sua proficiência."]] },
  } }],
  Humano: [{ id: "talento", rotulo: "Talento de origem", dica: "Além do que o antecedente já dá.", titulo: "Talento", opcoes: {
    "Habilidoso": { resumo: "Três perícias a mais.", mais: 3, tracos: [[1, "Habilidoso", "Proficiência em mais três perícias."]] },
    "Alerta": { resumo: "Age antes dos outros.", tracos: [[1, "Alerta", "Soma a proficiência à iniciativa e pode trocar de lugar na ordem com um aliado."]] },
    "Atacante Selvagem": { resumo: "Rola o dano duas vezes.", tracos: [[1, "Atacante Selvagem", "Uma vez por turno, ao acertar com arma, rola o dano duas vezes e fica com o que quiser."]] },
    "Iniciado em Magia": { resumo: "Dois truques e uma magia.", tracos: [[1, "Iniciado em Magia", "Escolhe dois truques e uma magia de 1º círculo de clérigo, druida ou mago. A magia sai uma vez por descanso longo sem gastar espaço."]] },
  } }],
  Tiefling: [{ id: "linhagem", rotulo: "Legado ínfero", livre: true, titulo: "Legado", opcoes: {
    "Infernal": { resumo: "Resiste ao fogo. Raio de Fogo, Repreensão Infernal e Escuridão.", resistencias: "Fogo", magias: [[1, G.raioFogo], [3, G.repreensao], [5, G.escuridao]] },
    "Abissal": { resumo: "Resiste ao veneno. Rajada de Veneno, Raio Nauseante e Imobilizar Pessoa.", resistencias: "Veneno", magias: [[1, G.rajadaVeneno], [3, G.nauseante], [5, G.imobilizar]] },
    "Ctônico": { resumo: "Resiste a dano necrótico. Toque Arrepiante, Vitalidade Falsa e Raio do Enfraquecimento.", resistencias: "Necrótico", magias: [[1, G.toque], [3, G.vitalidade], [5, G.enfraquecer]] },
  } }],
};

/* ---------- Deuses: os panteões do SRD 5.1 ---------- */

const D = { V: "Vida", L: "Luz", C: "Conhecimento", N: "Natureza", T: "Tempestade", E: "Enganação", G: "Guerra", M: "Morte" };
const ler = (t) => t.split("; ").map((l) => { const [nome, de, dominios, simbolo] = l.split("|"); return [nome, { de, dominios: [...dominios].map((x) => D[x]), simbolo }]; });
export const PANTEOES = {
  "Gregos": ler("Zeus|do céu, rei dos deuses|T|punho cheio de raios; Afrodite|do amor e da beleza|L|concha; Apolo|da luz, da música e da cura|CVL|lira; Ares|da guerra e da discórdia|G|lança; Ártemis|da caça e dos partos|VN|arco e flecha sobre a lua; Atena|da sabedoria e da civilização|CG|coruja; Deméter|da agricultura|V|cabeça de égua; Dionísio|da alegria e do vinho|V|bastão com uma pinha; Hades|do mundo dos mortos|M|carneiro preto; Hécate|da magia e da lua|CE|lua que se põe; Hefesto|da forja e do ofício|C|martelo e bigorna; Hera|do casamento e da intriga|E|leque de penas de pavão; Hércules|da força e da aventura|TG|cabeça de leão; Hermes|das viagens e do comércio|E|bastão com asas e serpentes; Héstia|do lar e da família|V|lareira; Nike|da vitória|G|mulher com asas; Pã|da natureza|N|flauta de bambus; Poseidon|do mar e dos terremotos|T|tridente; Tique|da boa sorte|E|pentagrama vermelho"),
  "Nórdicos": ler("Odin|do conhecimento e da guerra|CG|olho azul que vigia; Aegir|do mar e das tormentas|T|ondas bravas; Balder|da beleza e da poesia|VL|cálice de prata com joias; Forseti|da justiça e da lei|L|cabeça de um homem barbado; Frey|da fertilidade e do sol|VL|espada azul como gelo; Freya|da fertilidade e do amor|V|falcão; Frigga|dos partos e da fertilidade|VL|gato; Heimdall|da vigilância e da lealdade|LG|trompa curva; Hel|do mundo dos mortos|M|rosto de mulher, metade apodrecido; Hermod|da sorte|E|pergaminho com asas; Loki|dos ladrões e da trapaça|E|chama; Njord|do mar e do vento|NT|moeda de ouro; Odur|da luz e do sol|L|disco solar; Sif|da guerra|G|espada erguida; Skadi|da terra e das montanhas|N|pico de montanha; Surtur|dos gigantes de fogo e da guerra|G|espada em chamas; Thor|das tempestades e do trovão|TG|martelo; Thrym|dos gigantes do gelo e do frio|G|machado branco de dois gumes; Tyr|da coragem e da estratégia|CG|espada; Uller|da caça e do inverno|N|arco longo"),
  "Egípcios": ler("Rá-Horakhty|do sol, rei dos deuses|VL|disco solar com uma serpente; Anúbis|do julgamento e da morte|M|chacal preto; Apep|do mal, do fogo e das serpentes|E|cobra em chamas; Bastet|dos gatos e da vingança|G|gato; Bes|da sorte e da música|E|a imagem do próprio deus; Hator|do amor, da música e da maternidade|VL|cabeça de vaca com o disco lunar; Imhotep|do ofício e da medicina|C|pirâmide de degraus; Ísis|da fertilidade e da magia|CV|ankh e estrela; Néftis|da morte e do luto|M|chifres em volta do disco lunar; Osíris|da natureza e do mundo dos mortos|VN|cajado e mangual; Ptah|do ofício, do saber e dos segredos|C|touro; Set|da escuridão e das tempestades do deserto|MTE|naja enrolada; Sobek|da água e dos crocodilos|NT|cabeça de crocodilo; Thot|do conhecimento e da sabedoria|C|íbis"),
  "Celtas": ler("Dagda|do tempo e das colheitas|NE|caldeirão que ferve; Arawn|da vida e da morte|VM|estrela preta em fundo cinza; Belenus|do sol, da luz e do calor|L|disco solar e pedras em pé; Brigantia|dos rios e dos rebanhos|V|ponte pequena; Diancecht|da medicina e da cura|V|ramos de carvalho e visco; Dunatis|das montanhas e dos picos|N|pico com o sol vermelho; Goibhniu|dos ferreiros e da cura|CV|marreta sobre espada; Lugh|das artes, das viagens e do comércio|CV|par de mãos longas; Manannán mac Lir|dos mares e dos seus bichos|NT|onda branca em fundo verde; Math Mathonwy|da magia|C|cajado; Morrigan|da batalha|G|duas lanças cruzadas; Nuada|da guerra e dos guerreiros|G|mão de prata em fundo preto; Ogma|da fala e da escrita|C|pergaminho aberto; Silvano|da natureza e das florestas|N|carvalho no verão"),
};
const DEUSES = Object.fromEntries(Object.values(PANTEOES).flat());
export const deusDe = (nome) => DEUSES[nome];

/* ---------- Classes ---------- */

const sempre = (n3, n5) => [3, "Magias do caminho", `Sempre preparadas: ${n3}.${n5 ? ` No nível 5, também ${n5}.` : ""}`];
const sub = (resumo, ...tracos) => ({ resumo, tracos: tracos.map((t) => (typeof t[0] === "number" ? t : [3, ...t])) });
const nossa = (...a) => ({ ...sub(...a), nossa: true });
const subclasse = (rotulo, opcoes, extra) => ({ id: "sub", rotulo, livre: true, titulo: rotulo, dica: "Os poderes chegam no nível 3 e entram sozinhos na ficha.", opcoes, ...extra });
const PROF = "Usa tantas vezes por descanso longo quanto a sua proficiência.";

const ESTILOS = {
  Defesa: { resumo: "+1 na CA vestindo armadura.", estilo: "defesa", tracos: [[1, "Estilo: Defesa", "+1 na CA enquanto veste armadura. Já está na conta."]] },
  Arquearia: { resumo: "+2 no acerto com armas de tiro.", estilo: "arquearia", tracos: [[1, "Estilo: Arquearia", "+2 no acerto com arcos, bestas e outras armas à distância. Já está na conta."]] },
  "Armas Grandes": { resumo: "O dano com duas mãos nunca sai muito baixo.", tracos: [[1, "Estilo: Armas Grandes", "Ao atacar com as duas mãos corpo a corpo, cada 1 ou 2 nos dados de dano vale 3."]] },
  "Duas Armas": { resumo: "O segundo golpe bate cheio.", tracos: [[1, "Estilo: Duas Armas", "Soma o atributo ao dano do ataque extra com arma leve."]] },
};
const estilo = (nivel, mais = {}) => ({ id: "estilo", rotulo: "Estilo de luta", nivel, opcoes: { ...ESTILOS, ...mais } });
const deus = { id: "deus", rotulo: "Deus", deuses: true, livre: true, titulo: "Fé" };

const INVOCACOES = {
  "Pacto do Tomo": [1, "Um livro de sombras dá três truques e dois rituais de 1º círculo de qualquer classe."],
  "Pacto da Lâmina": [1, "Ação bônus: faz surgir uma arma de pacto, ou se liga a uma mágica. Com ela, pode usar Carisma para acertar e ferir."],
  "Pacto da Corrente": [1, "Conjura Convocar Familiar sem gastar espaço, e o familiar pode ter formas especiais, como diabrete ou pseudodragão."],
  "Armadura das Sombras": [1, "Conjura Armadura Arcana em si sem gastar espaço."],
  "Mente Mística": [1, "Vantagem em salvaguardas de Constituição para manter a concentração."],
  "Explosão Agonizante": [2, "Soma o Carisma ao dano da Rajada Mística. Já está na conta."],
  "Explosão Repulsiva": [2, "A Rajada Mística empurra criaturas Grandes ou menores até 3 m."],
  "Lança Mística": [2, "O alcance da Rajada Mística aumenta 9 m por nível de bruxo."],
  "Visão do Diabo": [2, "Enxerga a 36 m em qualquer escuridão, até na mágica."],
  "Vigor Ínfero": [2, "Conjura Vitalidade Falsa em si sem gastar espaço, sempre com o valor máximo: 12 PV temporários."],
  "Máscara de Muitas Faces": [2, "Conjura Disfarçar-se sem gastar espaço."],
  "Visões Enevoadas": [2, "Conjura Imagem Silenciosa sem gastar espaço."],
  "Salto Sobrenatural": [2, "Conjura Salto em si sem gastar espaço."],
};
const METAMAGIAS = {
  "Magia Cuidadosa": "1 ponto: aliados que você escolher passam na salvaguarda da sua magia.", "Magia Distante": "1 ponto: dobra o alcance, ou leva uma magia de toque a 9 m.",
  "Magia Potente": "1 ponto: rola de novo alguns dados de dano, até o seu Carisma.", "Magia Estendida": "1 ponto: dobra a duração e ajuda a manter a concentração.",
  "Magia Elevada": "2 pontos: um alvo tem desvantagem na salvaguarda.", "Magia Acelerada": "2 pontos: uma magia de ação vira ação bônus.",
  "Magia Certeira": "1 ponto: rola de novo um ataque mágico que errou.", "Magia Sutil": "1 ponto: conjura sem gestos nem palavras.",
  "Magia Transmutada": "1 ponto: troca o tipo do dano entre ácido, elétrico, fogo, frio, trovejante e veneno.", "Magia Geminada": "1 ponto: uma magia que ganha alvos em círculos maiores pega mais uma criatura.",
};

const CLASSE = {
  Bárbaro: [subclasse("Caminho", {
    "Berserker": sub("Fúria que vira frenesi.", ["Frenesi", "Se atacar com Ataque Descuidado em fúria, o primeiro alvo que acertar com Força no turno sofre mais dano: tantos d6 quanto o bônus de dano da Fúria."], [6, "Fúria Irracional", "Em fúria, ninguém enfeitiça nem amedronta você."]),
    "Muralha de Pedra": nossa("Fica na frente e protege.", ["Muralha Viva", "Em fúria, quando um aliado a 1,5 m é acertado, usa a reação e tira 1d8 + Constituição do dano."]),
    "Sangue de Fera": nossa("O corpo vira arma.", ["Garras e Presas", "Em fúria, uma ação bônus faz um golpe natural com Força: 1d8 cortante."]),
  })],
  Bardo: [subclasse("Colégio", {
    "Conhecimento": { ...sub("Sabe de tudo e desmonta o inimigo com palavras.", ["Proficiências Extras", "Mais três perícias à sua escolha."], ["Palavras Cortantes", "Reação, a até 18 m: gasta uma Inspiração de Bardo e tira o dado de um ataque, teste ou dano do inimigo."], [6, "Descobertas Mágicas", "Aprende duas magias de clérigo, druida ou mago."]), mais3: 3 },
    "Estrada": nossa("Canta para o grupo andar.", ["Canção de Marcha", "Quem recebe a sua Inspiração também anda na hora até metade do deslocamento, sem provocar ataques."]),
    "Riso": nossa("Faz do inimigo a piada.", ["Alvo da Piada", "Quando alguém erra um ataque a até 18 m de você, gasta uma Inspiração: ele tem desvantagem em tudo até o fim do próximo turno dele."]),
  })],
  Bruxo: [subclasse("Patrono", {
    "Ínfero": sub("Um diabo ou demônio. Fogo, e força a cada inimigo que cai.", ["Bênção do Tenebroso", "Quando você derruba um inimigo, ou alguém derruba um a até 3 m de você, ganha PV temporários iguais a Carisma + nível de bruxo."], sempre("Mãos Flamejantes, Comando, Raio Ardente e Sugestão", "Bola de Fogo e Névoa Fétida"), [6, "Sorte do Tenebroso", "Soma 1d10 a um teste ou salvaguarda depois de ver o dado. Usa tantas vezes por descanso longo quanto o Carisma."]),
    "Arquifada": nossa("Uma senhora ou senhor das fadas. Encanto e favores com preço.", ["Favor com Preço", `Ação bônus: um aliado a até 18 m ganha vantagem na próxima jogada. O primeiro que o ferir antes disso faz salvaguarda de Sabedoria ou fica enfeitiçado por você até o seu próximo turno. ${PROF}`], sempre("Enfeitiçar Pessoa, Fogo das Fadas, Passo Nebuloso e Acalmar Emoções", "Piscar")),
    "Ser Celestial": nossa("Um anjo, um unicórnio, uma luz antiga. Cura e brilho.", ["Luz Partilhada", "Uma vez por turno, quando fere alguém com um truque, um aliado a até 9 m do alvo ganha PV temporários iguais ao seu Carisma."], sempre("Curar Ferimentos, Raio Guiador, Ajuda e Restauração Menor", "Luz do Dia e Revivificar")),
    "Grande Antigo": nossa("Algo que dorme entre as estrelas. Mente e loucura.", ["Eco na Mente", "Uma vez por turno, quem falha numa salvaguarda contra magia sua fica sem reações até o fim do próximo turno dele. Você e ele se ouvem em pensamento por 1 minuto."], sempre("Sussurros Dissonantes, Riso Histérico, Detectar Pensamentos e Silêncio", "Medo")),
    "Rei Morto": nossa("Um senhor dos mortos que não aceitou o fim.", ["Meio Vivo", "Uma vez por descanso longo, quando cairia a 0 PV, gasta um espaço de pacto e fica com 5 PV por círculo do espaço."], sempre("Vitalidade Falsa, Infligir Ferimentos, Cegueira/Surdez e Raio do Enfraquecimento", "Falar com os Mortos e Toque Vampírico")),
    "Lâmina Faminta": nossa("Uma arma com vontade própria.", ["Fome do Aço", "Uma vez por turno, ao acertar com arma, pode sofrer 1d4 necrótico para causar mais 2d6 necrótico."], sempre("Escudo Arcano, Maldição, Arma Mágica e Nublar", "Velocidade")),
    "Abismo do Mar": nossa("O que mora onde a luz não chega.", ["Maré Cheia", "Respira debaixo d'água. Quando conjura magia gastando espaço, empurra ou puxa 3 m quem você escolher a até 3 m."], sempre("Névoa Obscurecente, Onda Trovejante, Lufada de Vento e Despedaçar", "Respirar na Água e Nevasca")),
    "Gênio": nossa("Um senhor dos elementos que concede desejos.", ["Três Desejos Pequenos", "Três vezes por descanso longo, depois de um d20 seu ou de um aliado a até 9 m, troca o resultado por 10."], sempre("Detectar Magia, Criar ou Destruir Água, Invisibilidade e Localizar Objeto", "Voo")),
  }, { padrao: "Ínfero", nome: "Como essa entidade se chama?", dica: "Quem lhe deu o poder. Os poderes do patrono chegam no nível 3 e entram sozinhos na ficha." }),
  { id: "invocacao", rotulo: "Invocações místicas", quantas: (n) => (n < 2 ? 1 : n < 5 ? 3 : n < 7 ? 5 : n < 9 ? 6 : 7), padrao: ["Pacto do Tomo", "Explosão Agonizante", "Visão do Diabo", "Mente Mística", "Explosão Repulsiva", "Armadura das Sombras", "Vigor Ínfero"], opcoes: Object.fromEntries(Object.entries(INVOCACOES).map(([nome, [nivel, t]]) => [nome, { nivel, resumo: t, tracos: [[1, `Invocação: ${nome}`, t]] }])) }],
  Clérigo: [deus, subclasse("Domínio", {
    "Vida": sub("Cura mais do que os outros.", ["Discípulo da Vida", "Magias de cura com espaço recuperam mais 2 + o círculo do espaço."], ["Preservar a Vida", "Canalizar Divindade: divide 5 PV por nível entre feridos a até 9 m, sem passar da metade da vida de cada um."], sempre("Ajuda, Bênção, Curar Ferimentos e Restauração Menor", "Palavra Curativa em Massa e Revivificar"), [6, "Curandeiro Abençoado", "Quando cura outra pessoa com espaço, você também recupera 2 + o círculo."]),
    "Luz": nossa("Revela o que se esconde e queima.", ["Brasa Santa", "Canalizar Divindade: uma luz gruda num inimigo a até 18 m até o fim do seu próximo turno. Ele não se esconde, e o primeiro acerto de cada aliado nele causa mais 1d6 radiante."], sempre("Mãos Flamejantes, Fogo das Fadas, Raio Ardente e Ver o Invisível", "Luz do Dia e Bola de Fogo")),
    "Conhecimento": nossa("Descobre a fraqueza de tudo.", ["Pergunta Certa", `Ação bônus: estuda uma criatura a até 18 m e descobre uma resistência ou fraqueza dela. O próximo ataque de um aliado nela tem vantagem. ${PROF}`], sempre("Comando, Identificação, Augúrio e Sugestão", "Dissipar Magia e Falar com os Mortos")),
    "Natureza": nossa("A terra fica do seu lado.", ["Chão Amigo", "Canalizar Divindade: raízes cobrem 6 m de raio a até 18 m por 1 minuto. É terreno difícil para os inimigos, e os aliados ali têm +1 na CA."], sempre("Falar com Animais, Constrição, Pele de Árvore e Crescer Espinhos", "Convocar Relâmpagos")),
    "Tempestade": nossa("Vento, trovão e movimento.", ["Passo de Tempestade", "Canalizar Divindade: neste turno anda o dobro sem provocar ataques, e cada inimigo por quem passar faz salvaguarda de Força ou cai."], sempre("Névoa Obscurecente, Onda Trovejante, Lufada de Vento e Despedaçar", "Convocar Relâmpagos e Nevasca")),
    "Enganação": nossa("Truques em nome da fé.", ["Rosto Trocado", "Canalizar Divindade: você e um aliado a até 9 m trocam de lugar. O primeiro ataque contra cada um até o seu próximo turno tem desvantagem."], sempre("Enfeitiçar Pessoa, Disfarçar-se, Reflexos e Passos sem Pegadas", "Rogar Maldição")),
    "Guerra": nossa("Comanda o golpe dos outros.", ["Ordem de Avanço", "Canalizar Divindade, ação bônus: um aliado a até 9 m usa a reação para atacar e soma 1d8 ao dano."], sempre("Raio Guiador, Escudo da Fé, Arma Mágica e Arma Espiritual", "Velocidade")),
    "Morte": nossa("Colhe a força de quem cai.", ["Última Colheita", `Reação quando uma criatura cai a 0 PV a até 9 m: a sua próxima magia de dano causa mais 2d6 necrótico. ${PROF}`], sempre("Vitalidade Falsa, Infligir Ferimentos, Cegueira/Surdez e Raio do Enfraquecimento", "Animar Mortos e Toque Vampírico")),
  }, { padrao: "Vida" }),
  { id: "ordem", rotulo: "Ordem divina", opcoes: {
    "Protetor": { resumo: "Armas marciais e armaduras pesadas.", treino: ["marcial", "pesada"], tracos: [[1, "Ordem Divina: Protetor", "Usa armas marciais e armaduras pesadas."]] },
    "Taumaturgo": { resumo: "Um truque a mais e saber sagrado.", truque: G.taumaturgia, tracos: [[1, "Ordem Divina: Taumaturgo", "Mais um truque. Soma a Sabedoria, no mínimo 1, em testes de Arcanismo e Religião."]] },
  } }],
  Druida: [subclasse("Círculo", {
    "Terra": sub("A magia do lugar onde você está.", ["Magias da Terra", "A cada descanso longo, escolhe um terreno e prepara as magias dele. Árido: Nublar, Mãos Flamejantes, Raio de Fogo. Polar: Névoa Obscurecente, Imobilizar Pessoa, Raio de Gelo. Temperado: Passo Nebuloso, Toque Chocante, Sono. Tropical: Espirro Ácido, Raio Nauseante, Teia."], ["Auxílio da Terra", "Gasta uma Forma Selvagem: a até 18 m, num raio de 3 m, fere quem escolher em 2d6 necrótico (Constituição, metade) e cura um aliado em 2d6."], [6, "Recuperação Natural", "Uma magia do círculo sai sem gastar espaço, e um descanso curto devolve espaços até metade do seu nível."]),
    "Alcateia": nossa("Caça em grupo, como os lobos.", ["Cerco", "Em Forma Selvagem, aliados que atacam alguém a 1,5 m de você causam mais 1d4 de dano, uma vez por turno cada."]),
    "Chuva": nossa("Água mansa que cura.", ["Chuva Mansa", "Gasta uma Forma Selvagem: chove num raio de 3 m a até 18 m por 1 minuto. Aliados que começam o turno ali recuperam 1d6 PV, e fogo comum se apaga."]),
  }), { id: "ordem", rotulo: "Ordem primal", opcoes: {
    "Magista": { resumo: "Um truque a mais e saber da natureza.", truque: ["Truque", "Fagulha Estelar", "Ataque mágico a 18 m. Causa 1d8 radiante, e o alvo brilha: não consegue ficar invisível."], tracos: [[1, "Ordem Primal: Magista", "Mais um truque. Soma a Sabedoria, no mínimo 1, em testes de Arcanismo e Natureza."]] },
    "Guardião": { resumo: "Armas marciais e armadura média.", treino: ["marcial", "média"], tracos: [[1, "Ordem Primal: Guardião", "Usa armas marciais e armaduras médias."]] },
  } }],
  Feiticeiro: [subclasse("Origem da magia", {
    "Dracônica": { ...sub("Sangue de dragão: escamas e mais vida.", ["Resiliência Dracônica", "Mais 3 PV, e mais 1 a cada nível seguinte. Sem armadura, a CA é 10 + Destreza + Carisma."], sempre("Alterar-se, Orbe Cromático, Comando e Sopro de Dragão", "Medo e Voo"), [6, "Afinidade Elemental", "Escolhe ácido, elétrico, fogo, frio ou veneno: tem resistência e soma o Carisma ao dano das magias desse tipo."]), pv3: 1, ca: "CAR" },
    "Acaso": nossa("A magia faz o que quer.", ["Maré do Acaso", "Ao conjurar gastando espaço, rola 1d6. No 6, recupera 1 ponto de feitiçaria e a magia causa ou cura mais 1d6. No 1, você brilha até o próximo turno, e os ataques contra você têm vantagem."]),
    "Sombra": nossa("Poder que veio do escuro.", ["Passo na Sombra", "Enxerga no escuro a 36 m. Por 1 ponto de feitiçaria, uma ação bônus leva você de uma sombra a outra a até 9 m."]),
  }), { id: "meta", rotulo: "Metamágica", nivel: 2, quantas: (n) => (n < 10 ? 2 : n < 17 ? 4 : 6), padrao: ["Magia Acelerada", "Magia Potente", "Magia Sutil", "Magia Elevada", "Magia Geminada", "Magia Distante"], opcoes: Object.fromEntries(Object.entries(METAMAGIAS).map(([nome, t]) => [nome, { resumo: t, tracos: [[2, nome, t]] }])) }],
  Guerreiro: [estilo(1), subclasse("Arquétipo", {
    "Campeão": sub("Corpo treinado para acertar em cheio.", ["Crítico Aprimorado", "Acerto crítico com 19 ou 20 no d20."], ["Atleta Notável", "Vantagem na iniciativa e em Atletismo. Depois de um crítico, anda metade do deslocamento sem provocar ataques."]),
    "Comandante": nossa("Vence com o grupo.", ["Ordens de Batalha", "Três vezes por descanso curto, ao acertar um ataque, um aliado a até 9 m anda metade do deslocamento sem provocar ataques e soma 1d6 no próximo acerto."]),
    "Lâmina Arcana": nossa("Aço e um pouco de magia.", ["Aço Encantado", "Aprende dois truques de mago, com Inteligência. Uma vez por descanso curto, conjura Escudo Arcano sem gastar espaço."]),
  })],
  Ladino: [subclasse("Arquétipo", {
    "Gatuno": sub("Mãos rápidas e nenhum muro alto demais.", ["Mãos Rápidas", "Ação bônus: usa Prestidigitação para abrir fechaduras, desarmar armadilhas ou bater carteiras, ou usa um objeto, mesmo mágico."], ["Andarilho dos Telhados", "Escala na mesma velocidade em que anda, e salta usando Destreza."]),
    "Sombra Contratada": nossa("Um golpe antes de ser visto.", ["Primeiro Corte", "Se o alvo ainda não agiu na luta, o Ataque Furtivo causa mais 2d6."]),
    "Trapaceiro de Feira": nossa("Distrai com uma mão, acerta com a outra.", ["Olha Aqui", `Ação bônus: alguém a até 9 m faz salvaguarda de Sabedoria (CD 8 + proficiência + Destreza) ou tem desvantagem no próximo ataque. ${PROF}`]),
  })],
  Mago: [subclasse("Escola", {
    "Evocação": sub("Magia que explode sem ferir os amigos.", ["Sábio da Evocação", "Põe duas magias de evocação de até 2º círculo no grimório, de graça."], ["Truque Potente", "Os truques de dano causam metade mesmo quando erram ou o alvo passa na salvaguarda."], [6, "Esculpir Magias", "Protege das suas evocações 1 + o círculo da magia em criaturas que você vê."]),
    "Escudo": nossa("Protege quem está perto.", ["Sobra de Magia", "Quando conjura gastando espaço, um aliado a até 9 m ganha PV temporários iguais a 3 vezes o círculo."]),
    "Véu": nossa("Ilusões que confundem.", ["Dúvida", "Conjura Ilusão Menor como ação bônus. O primeiro que tocar numa ilusão sua perde a reação, e o próximo ataque contra ele tem vantagem."]),
  })],
  Monge: [subclasse("Tradição", {
    "Mão Aberta": sub("O golpe desarmado no seu melhor.", ["Técnica da Mão Aberta", "Cada golpe da Rajada de Golpes que acerta pode tirar a reação do alvo, empurrá-lo 4,5 m (Força) ou derrubá-lo (Destreza)."], [6, "Integridade Corporal", "Ação bônus: recupera o dado de Artes Marciais + Sabedoria. Usa tantas vezes por descanso longo quanto a Sabedoria."]),
    "Água Parada": nossa("Usa a força do outro.", ["Devolver a Onda", "Quando alguém erra você corpo a corpo, gasta 1 ponto de foco e a reação: ele faz salvaguarda de Destreza ou cai, e sofre o seu dado de Artes Marciais."]),
    "Sino": nossa("Cada golpe ecoa.", ["Golpe que Ressoa", "Ao acertar desarmado, gasta 1 ponto de foco: outra criatura a até 3 m do alvo sofre 1d8 trovejante."]),
  })],
  Paladino: [subclasse("Juramento", {
    "Devoção": sub("Honra, verdade e proteção.", ["Arma Sagrada", "Canalizar Divindade: por 10 minutos, soma o Carisma ao acerto com uma arma, que brilha e pode causar dano radiante."], sempre("Proteção contra o Bem e o Mal e Escudo da Fé", "Ajuda e Zona da Verdade")),
    "Estrada Aberta": nossa("Ninguém fica para trás.", ["Caminho Livre", "Canalizar Divindade: por 1 minuto, aliados a até 9 m andam 3 m a mais e não podem ser agarrados nem impedidos."], sempre("Passos Longos e Heroísmo", "Passo Nebuloso e Ajuda")),
    "Dívida": nossa("Quem fere os seus paga.", ["Cobrança", "Canalizar Divindade: marca um inimigo que feriu um aliado seu. Por 1 minuto, uma vez por turno, você causa mais 1d8 radiante nele."], sempre("Maldição e Comando", "Imobilizar Pessoa e Arma Mágica")),
  }), estilo(2, { "Guerreiro Abençoado": { resumo: "Dois truques de clérigo no lugar do estilo.", truque: ["Truque", "Chama Sagrada", "Salvaguarda de Destreza a 18 m. Causa 1d8 radiante."], tracos: [[2, "Guerreiro Abençoado", "Conhece Chama Sagrada e mais um truque de clérigo à sua escolha."]] } }), deus],
  Patrulheiro: [subclasse("Conclave", {
    "Caçador": sub("Derruba o que os outros temem.", ["Saber do Caçador", "Conhece as imunidades, resistências e fraquezas de quem está com a sua Marca do Caçador."], ["Presa do Caçador", "Escolhe a cada descanso: mais 1d8 por turno em quem já está ferido, ou um segundo ataque em outro inimigo a 1,5 m do primeiro."]),
    "Amigo das Feras": nossa("Nunca caça só.", ["Companheiro", "Um animal de ND 1/4 ou menos anda com você e age no seu turno. Soma a sua proficiência à CA e ao dano dele. Se cair, volta depois de um descanso longo."]),
    "Andarilho da Névoa": nossa("Chega antes e some depois.", ["Primeiro Passo", "No primeiro turno da luta, anda 3 m a mais e o primeiro acerto causa mais 1d8 de frio."]),
  }), estilo(2, { "Guerreiro Druídico": { resumo: "Dois truques de druida no lugar do estilo.", truque: ["Truque", "Fagulha Estelar", "Ataque mágico a 18 m. Causa 1d8 radiante, e o alvo brilha: não consegue ficar invisível."], tracos: [[2, "Guerreiro Druídico", "Conhece Fagulha Estelar e mais um truque de druida à sua escolha."]] } })],
};

/* ---------- O que foi escolhido ---------- */

export const gruposDaEspecie = (s) => ESPECIE[s.especie] || [];
export const gruposDaClasse = (s, nivel = 1) => CLASSE[s.classe].filter((g) => (g.nivel || 1) <= nivel).map((g) => (g.quantas ? { ...g, opcoes: Object.fromEntries(Object.entries(g.opcoes).filter(([, o]) => (o.nivel || 1) <= nivel)) } : g));

/** O que dá para escolher num nível novo, sem o que já está na ficha: [nome do poder, texto, nome da opção]. */
export const opcoesPara = (classe, tipo, nivel, f) => Object.entries((CLASSE[classe] || []).find((g) => g.id === tipo)?.opcoes || {}).filter(([, o]) => (o.nivel || 1) <= nivel)
  .map(([nome, o]) => [o.tracos?.[0]?.[1] || nome, o.tracos?.[0]?.[2] || o.resumo || "", nome]).filter(([poder]) => !(f?.caracteristicas || []).some(([n]) => n === poder));
/** O que a pessoa marcou num grupo, ou o que já vem marcado. Um nome; ou uma lista, quando se escolhem várias. "*" é "outro". */
export function marcado(s, g, nivel = 1) {
  const v = s.opcoes?.[g.id];
  if (g.quantas) return (v ? v.filter((n) => g.opcoes[n]) : g.padrao.filter((n) => g.opcoes[n])).slice(0, g.quantas(nivel));
  if (v === "*" && g.livre) return v;
  if (g.deuses) return DEUSES[v] ? v : "";
  return g.opcoes[v] ? v : g.padrao || Object.keys(g.opcoes)[0];
}
export const textoLivre = (s, g) => (s.livre?.[g.id] || "").trim();

/** Tudo o que vale para este personagem: [{ g, nome, o }]. */
export function efeitos(s, nivel = 1, grupos = [...gruposDaEspecie(s), ...gruposDaClasse(s, nivel)]) {
  return grupos.flatMap((g) => [marcado(s, g, nivel)].flat().filter(Boolean).map((v) => {
    if (v === "*") { const nome = textoLivre(s, g); return nome ? { g, nome, o: { resumo: "Copie do seu livro o que isto dá e escreva aqui." } } : null; }
    if (g.deuses) { const d = DEUSES[v]; return { g, nome: v, o: { resumo: `Divindade ${d.de}. Símbolo: ${d.simbolo}.` } }; }
    return { g, nome: v, o: g.opcoes[v] };
  }).filter(Boolean));
}

/** Os traços de uma escolha, com os que ainda vão chegar marcados pelo nível. */
export const adiado = (n, nivel, nome) => (n <= nivel ? nome : `Nível ${n} · ${nome}`);
export function tracosDe({ g, nome, o }, s, nivel) {
  const titulo = g.titulo && !o.simples && g.id !== "talento" ? [[adiado(g.id === "sub" ? 3 : 1, nivel, `${g.titulo}: ${nome}`), [g.nome && textoLivre(s, { id: g.id + "-nome" }) && `${textoLivre(s, { id: g.id + "-nome" })}.`, o.resumo].filter(Boolean).join(" ")]] : [];
  return [...titulo, ...(o.tracos || []).map(([n, t, d]) => [adiado(n, nivel, t), d]), ...(o.magias || []).filter(([n]) => n > nivel).map(([n, m]) => [`Nível ${n} · Magia de ${m[0]} círculo: ${m[1]}`, m[2]])];
}

/** O que as escolhas mudam nas contas de armas e armaduras: { treino, defesa, arquearia, ca }. Vai junto na ficha. */
export function regrasDe(s, nivel) {
  const l = efeitos(s, nivel).map(({ o }) => o), treino = l.flatMap((o) => o.treino || []), ca = nivel >= 3 && l.find((o) => o.ca)?.ca, regras = {};
  if (treino.length) regras.treino = treino;
  for (const o of l) if (o.estilo) regras[o.estilo] = true;
  if (ca) regras.ca = ca;
  return regras;
}
