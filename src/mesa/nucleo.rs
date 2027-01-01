//! O núcleo da mesa: guarda os documentos da campanha, aplica as regras e decide o que
//! cada jogador pode ver. Não conhece rede nem banco, e por isso dá para testar no computador.
//!
//! Tudo o que o mestre prepara é um documento JSON com tipo e número (`personagem 12`,
//! `imagem 106`...). O navegador do mestre recebe todos. O do jogador nunca recebe documento
//! nenhum: recebe a **visão** dele, montada aqui campo por campo. O que não está escrito em
//! `visao` não sai do servidor.

use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};

use super::{
    dados::{self, Dado, Modo, Rolagem},
    nevoa::{CASA_M, Desenho},
    parede::{Muro, Rota},
};

#[path = "ataque.rs"]
mod ataque;
pub use ataque::Ataque;
#[path = "arena.rs"]
mod arena;
pub use arena::{Arena, NovoPersonagem};
#[path = "progresso.rs"]
mod progresso;
#[path = "bolsa.rs"]
mod bolsa;
#[path = "loja.rs"]
mod loja;
#[path = "achados.rs"]
mod achados;
#[path = "descanso.rs"]
mod descanso;
pub use descanso::Diaria;
use descanso::EXAUSTO;
#[path = "fechadura.rs"]
mod fechadura;
pub use fechadura::Jeito;
#[path = "encanto.rs"]
mod encanto;
use encanto::{Encanto, Marca, Salva};
#[path = "luz.rs"]
mod luz;
#[path = "classe.rs"]
mod classe;
/// O que já foi usado neste turno.
#[path = "turno.rs"]
mod turno;
#[path = "juiz.rs"]
mod juiz;
#[path = "desfazer.rs"]
mod desfazer;
/// Quantas ações o mestre pode desfazer, uma por vez.
pub const DESFAZER: usize = 20;
#[path = "poder.rs"]
mod poder;
pub use poder::Volta;
pub use classe::Evolucao;
#[path = "magia.rs"]
mod magia;
pub use magia::Conjuro;
pub use progresso::{AcaoXp, Premio};

pub type Id = i64;

/// Tipos que o mestre grava livremente. O `combate` fica de fora: só muda pelas ações.
pub const TIPOS: &[&str] = &[
    "config", "palco", "som", "personagem", "peca", "area", "imagem", "arquivo", "texto", "clima", "ambiente", "efeito",
    "cena", "npc", "criatura", "encontro", "acontecimento", "caminho", "laco", "relogio", "sessao", "nota", "xp", "item", "loja", "bau",
    "oferenda", // não tem mais tela; fica para as cópias de segurança antigas
];

const CONCENTRANDO: &str = "Concentrando";
const INCONSCIENTE: &str = "Inconsciente";
const CORRER: &str = "Correr";
/// Poderes que deixam correr com a ação bônus.
const LIGEIROS: [&str; 3] = ["Ação Ardilosa", "Foco do Monge", "Correria Instintiva"];
/// A marca de quem está em fúria: resiste a dano físico.
const FURIA: &str = "Em fúria";
/// Com uma destas, o deslocamento é zero.
const PRENDEM: &[&str] = &["Agarrado", "Contido", INCONSCIENTE, "Paralisado", "Petrificado"];
/// Quem tem uma destas não consegue se concentrar.
const INCAPACITAM: [&str; 5] = ["Atordoado", "Incapacitado", INCONSCIENTE, "Paralisado", "Petrificado"];
/// Somem com um descanso longo.
const PASSAGEIRAS: [&str; 11] = ["Agarrado", "Amedrontado", "Atordoado", "Caído", "Cego", "Contido", "Enfeitiçado", "Envenenado", "Incapacitado", "Paralisado", "Surdo"];
const TEXTO_DO_JOGADOR: usize = 12_000;

// ---------- leitura tolerante de JSON ----------

fn texto<'a>(v: &'a Value, campo: &str) -> &'a str {
    v[campo].as_str().unwrap_or("")
}
fn inteiro(v: &Value, campo: &str) -> i32 {
    v[campo].as_f64().unwrap_or(0.0) as i32
}
fn numero(v: &Value, campo: &str) -> f64 {
    v[campo].as_f64().unwrap_or(0.0)
}
fn id_em(v: &Value, campo: &str) -> Option<Id> {
    v[campo].as_i64()
}
fn ligado(v: &Value, campo: &str) -> bool {
    v[campo].as_bool().unwrap_or(false)
}
fn lista<'a>(v: &'a Value, campo: &str) -> &'a [Value] {
    v[campo].as_array().map_or(&[], Vec::as_slice)
}
fn textos(v: &Value, campo: &str) -> Vec<String> {
    lista(v, campo).iter().filter_map(|x| x.as_str().map(String::from)).collect()
}
fn ou<'a>(a: &'a str, b: &'a str) -> &'a str {
    if a.trim().is_empty() { b } else { a.trim() }
}

// ---------- quem pede ----------

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Papel<'a> {
    Mestre,
    Jogador(&'a str),
}

/// O que uma ação causou além de mudar documentos.
#[derive(Default, Debug)]
pub struct Feito {
    /// Só o mestre lê.
    pub avisos: Vec<String>,
    /// Vai para a conversa, para todos: o que se comprou, vendeu ou recebeu.
    pub noticia: Option<String>,
    /// Rolagem para a conversa: quem rolou, o que era e o resultado.
    pub rolagem: Option<(String, String, Rolagem)>,
}
type Resposta = Result<Feito, &'static str>;
const SEM_PERMISSAO: &str = "sem_permissao";
const INEXISTENTE: &str = "inexistente";

#[derive(Deserialize, Debug)]
#[serde(tag = "acao", rename_all = "snake_case")]
pub enum AcaoPersonagem {
    Dano { n: i32, #[serde(default)] critico: bool },
    Cura { n: i32 },
    Temporarios { n: i32 },
    Recurso { nome: String, gasto: u32 },
    Condicao { nome: String },
    DadoDeVida,
    /// O jogador testa uma vez fora da luta; na luta, rola sozinho no começo da vez.
    Morte,
    /// O mestre deixa quem caiu fora da luta testar de novo.
    LiberarMorte,
    /// Um poder que cura ou protege. `em` é o personagem que recebe; `quanto`, os pontos gastos.
    Poder { nome: String, #[serde(default)] em: Option<Id>, #[serde(default)] quanto: i32 },
    Recuperar(Volta),
    Iniciativa { #[serde(default)] modo: Modo },
    Concentracao { #[serde(default)] modo: Modo },
    Inventario { texto: String },
    Anotacoes { texto: String },
    /// O que entra e o que sai da bolsa. `cobre` soma ou tira dinheiro, em peças de cobre.
    Bolsa {
        #[serde(default)]
        por: Vec<String>,
        #[serde(default)]
        tirar: Vec<String>,
        #[serde(default)]
        cobre: i64,
        /// Conta para a mesa toda o que o mestre entregou.
        #[serde(default)]
        anunciar: bool,
    },
    /// Leva algo da loja que está na tela. `preco` é o que a pessoa viu, em peças de cobre.
    Comprar { loja: Id, item: Id, quantos: i64, preco: i64 },
    Ficha { ficha: Value },
    Foto { arquivo: Id },
    /// Pega o que está num baú, caixote ou barril do mapa.
    Abrir { bau: Id },
    /// Testa para abrir o que está trancado: com ferramentas de ladrão ou na força.
    Destrancar { bau: Id, jeito: Jeito, #[serde(default)] modo: Modo },
    /// Acende uma tocha, vela, lâmpada ou lanterna da bolsa.
    Acender { fonte: String },
    /// Uma magia sem alvo a ferir ou curar. Com alvo, o conjuro vai junto do ataque.
    Conjurar(Conjuro),
    DescansoCurto,
    DescansoLongo(Diaria),
    /// Níveis de exaustão, de 0 a 6.
    Exaustao { n: i32 },
    Reviver,
    SubirNivel { #[serde(default)] rolar: bool },
    /// Resolve uma escolha do nível: atributos, talento, perícias, estilo…
    Evoluir(Evolucao),
}

#[derive(Deserialize, Debug)]
#[serde(tag = "acao", rename_all = "snake_case")]
pub enum AcaoCombate {
    Montar {
        nome: String,
        encontro: Option<Id>,
        personagens: Vec<Id>,
        criaturas: Vec<(Id, u32)>,
        /// Começa sozinho: rola por quem não tem jogador e abre a rodada 1 quando não falta ninguém.
        #[serde(default)]
        sozinho: bool,
        /// Onde pôr as peças de quem ainda não está no mapa.
        #[serde(default)]
        arena: Option<Arena>,
        /// A música da luta. No fim, volta a que estava tocando antes.
        #[serde(default)]
        clima: Option<Id>,
    },
    Incluir { criatura: Id, n: u32 },
    IncluirPersonagem { personagem: Id },
    Iniciativa { id: Id, valor: Option<i32> },
    /// Rola por quem não tem jogador. Com `todos`, também por quem demorou a rolar.
    RolarInimigos { #[serde(default)] todos: bool },
    Comecar,
    Proximo { #[serde(default)] vez: Option<Id> },
    Vez { id: Id },
    Ordem { id: Id, passo: i32 },
    Dano { id: Id, n: i32, #[serde(default)] critico: bool },
    Cura { id: Id, n: i32 },
    Temporarios { id: Id, n: i32 },
    Condicao { id: Id, nome: String, #[serde(default)] rodadas: u32 },
    Concentracao { id: Id, passou: bool },
    Oculto { id: Id },
    Lendaria { id: Id, gastas: u32 },
    Resistencia { id: Id, gastas: u32 },
    Fase { id: Id },
    Editar { id: Id, campos: Map<String, Value> },
    Retirar { id: Id },
    /// Neste turno, quem está na vez anda quanto o mestre quiser.
    SemLimite { ligado: bool },
    Encerrar {
        #[serde(default)]
        xp: Option<Premio>,
        /// Tira do mapa as peças dos derrotados.
        #[serde(default)]
        limpar: bool,
    },
}

#[derive(Serialize, Deserialize, Clone, Default, Debug)]
#[serde(default)]
pub struct Prazo {
    pub condicao: String,
    pub rodadas: u32,
}
#[derive(Serialize, Deserialize, Clone, Default, Debug)]
#[serde(default)]
pub struct Participante {
    pub id: Id,
    /// Vida e condições de um personagem ficam no documento dele. Sem personagem, é uma criatura.
    pub personagem: Option<Id>,
    /// Cópia da criatura: mudar os números aqui não altera a original.
    pub ficha: Value,
    pub iniciativa: Option<i32>,
    pub ferimento: i32,
    pub temporarios: i32,
    pub condicoes: Vec<String>,
    pub prazos: Vec<Prazo>,
    /// CD dos testes de concentração ainda não resolvidos.
    pub testes: Vec<i32>,
    pub oculto: bool,
    pub lendarias_gastas: u32,
    pub resistencias_gastas: u32,
    pub fase: usize,
    /// Efeitos de magia, pelo nome da marca que está em `condicoes`.
    pub magias: BTreeMap<String, Encanto>,
    /// O personagem da vez quando a criatura caiu. É palpite: o mestre corrige no fim da luta.
    pub derrubado_por: Option<Id>,
}
impl Participante {
    fn pv_max(&self) -> i32 {
        inteiro(&self.ficha, "pv")
    }
    fn pv(&self) -> i32 {
        (self.pv_max() - self.ferimento).max(0)
    }
    /// Criatura sem PV anotado nunca cai sozinha.
    fn caiu(&self) -> bool {
        self.pv_max() > 0 && self.pv() == 0
    }
    fn nome_publico(&self) -> &str {
        ou(texto(&self.ficha, "nome_publico"), texto(&self.ficha, "nome"))
    }
}

#[derive(Serialize, Deserialize, Clone, Default, Debug)]
#[serde(default)]
pub struct Combate {
    pub nome: String,
    pub encontro: Option<Id>,
    /// Zero: ainda na iniciativa.
    pub rodada: u32,
    pub vez: Id,
    pub proximo_id: Id,
    pub participantes: Vec<Participante>,
    /// Quem o mestre tirou no meio da luta. Ainda conta para o XP.
    pub sairam: Vec<Participante>,
    /// Metros que o personagem da vez já andou neste turno.
    pub andou: f64,
    /// Quantas vezes correu neste turno: cada uma soma o deslocamento de novo.
    pub corridas: u32,
    pub sem_limite: bool,
    /// O que usou a ação e a ação bônus deste turno, e quantos ataques ela já fez.
    pub acao: String,
    pub bonus: String,
    pub golpes: u32,
    /// Já usou a ação deste turno tentando abrir algo trancado.
    pub tentou: bool,
    /// Já usou o Surto de Ação neste turno.
    pub surto: bool,
    /// Quem já usou a reação. Cada um ganha outra quando a própria vez começa.
    pub reagiram: Vec<Id>,
    /// Quem se esquiva até a própria vez voltar.
    pub esquivam: Vec<Id>,
    /// O último golpe deste turno que acertou, e se foi crítico: é nele que entra o Ataque Furtivo.
    pub acertou: Option<(Id, bool)>,
    /// O dano extra de uma vez por turno já saiu.
    pub furtivo: bool,
    /// Personagens que já gastaram um espaço de magia neste turno.
    pub gastaram: Vec<Id>,
    /// Abre a rodada 1 assim que todos tiverem iniciativa.
    pub sozinho: bool,
    pub arena: Option<Arena>,
    pub clima: Option<Id>,
    pub musica_antes: Value,
}
impl Combate {
    fn entrar(&mut self, p: Participante) {
        self.proximo_id += 1;
        self.participantes.push(Participante { id: self.proximo_id, ..p });
    }
    fn um(&mut self, id: Id) -> Result<&mut Participante, &'static str> {
        self.participantes.iter_mut().find(|p| p.id == id).ok_or(INEXISTENTE)
    }
    fn do_personagem(&mut self, personagem: Id) -> Option<&mut Participante> {
        self.participantes.iter_mut().find(|p| p.personagem == Some(personagem))
    }
    fn abrir_vez(&mut self, id: Id) {
        (self.vez, self.andou, self.corridas, self.sem_limite, self.tentou) = (id, 0.0, 0, false, false);
        self.gastaram.clear();
        (self.acao, self.bonus, self.golpes) = (String::new(), String::new(), 0);
        (self.surto, self.acertou, self.furtivo) = (false, None, false);
        self.reagiram.retain(|x| *x != id);
        self.esquivam.retain(|x| *x != id);
    }
    fn personagem_da_vez(&self) -> Option<Id> {
        (self.rodada > 0).then(|| self.participantes.iter().find(|p| p.id == self.vez)?.personagem).flatten()
    }
    /// Maior iniciativa primeiro. No empate, os personagens; quem não rolou fica no fim.
    fn ordenar(&mut self) {
        self.participantes.sort_by_key(|p| {
            (std::cmp::Reverse(p.iniciativa), p.personagem.is_none(), std::cmp::Reverse(inteiro(&p.ficha, "iniciativa")), p.id)
        });
    }
}

#[derive(Default)]
pub struct Nucleo {
    docs: BTreeMap<String, BTreeMap<Id, Value>>,
    /// O que mudou desde a última gravação.
    mudados: BTreeSet<(String, Id)>,
    historico: desfazer::Historico,
    /// Sem o mestre na mesa, ninguém explora a névoa: é o navegador dele que refaz a cópia coberta.
    pub sem_mestre: bool,
}

impl Nucleo {
    // ---------- documentos ----------

    /// Traz um documento do banco, sem marcar como mudado.
    pub fn carregar(&mut self, tipo: &str, id: Id, corpo: Value) {
        self.docs.entry(tipo.into()).or_default().insert(id, corpo);
    }
    pub fn doc(&self, tipo: &str, id: Id) -> Option<&Value> {
        self.docs.get(tipo)?.get(&id)
    }
    fn todos(&self, tipo: &str) -> impl Iterator<Item = (Id, &Value)> {
        self.docs.get(tipo).into_iter().flatten().map(|(id, v)| (*id, v))
    }
    pub fn tudo(&self) -> Vec<Value> {
        let um = |t: &String, i: &Id, v: &Value| json!({ "tipo": t, "id": i, "corpo": v });
        self.docs.iter().flat_map(|(t, m)| m.iter().map(move |(i, v)| um(t, i, v))).collect()
    }
    /// Esvazia a lista do que mudou. Corpo vazio: o documento foi removido.
    pub fn colher(&mut self) -> Vec<(String, Id, Option<Value>)> {
        let mudados = std::mem::take(&mut self.mudados);
        mudados.into_iter().map(|(t, i)| { let v = self.doc(&t, i).cloned(); (t, i, v) }).collect()
    }
    fn por(&mut self, tipo: &str, id: Id, corpo: Value) {
        if self.doc(tipo, id) != Some(&corpo) {
            self.lembrar(tipo, id);
            self.carregar(tipo, id, corpo);
            self.mudados.insert((tipo.into(), id));
        }
    }
    fn tirar(&mut self, tipo: &str, id: Id) {
        self.lembrar(tipo, id);
        if self.docs.get_mut(tipo).is_some_and(|m| m.remove(&id).is_some()) {
            self.mudados.insert((tipo.into(), id));
        }
    }
    fn mudar(&mut self, tipo: &str, id: Id, f: impl FnOnce(&mut Value)) {
        if let Some(v) = self.doc(tipo, id) {
            let mut v = v.clone();
            f(&mut v);
            self.por(tipo, id, v);
        }
    }

    pub fn aceita(tipo: &str, id: Id) -> bool {
        TIPOS.contains(&tipo) && id >= 0
    }
    /// Grava só os campos enviados: o que um jogador mudou ao mesmo tempo continua lá.
    pub fn gravar(&mut self, tipo: &str, id: Id, campos: Map<String, Value>) -> Result<(), &'static str> {
        if !TIPOS.contains(&tipo) || id < 0 {
            return Err("pedido_invalido");
        }
        let mut corpo = match self.doc(tipo, id) {
            Some(Value::Object(m)) => m.clone(),
            _ => Map::new(),
        };
        corpo.extend(campos);
        let corpo = Value::Object(corpo);
        let olha = Self::muda_a_vista(tipo, self.doc(tipo, id), &corpo);
        self.por(tipo, id, corpo);
        if olha {
            self.grupo_olha();
        }
        Ok(())
    }

    pub fn remover(&mut self, tipo: &str, id: Id) -> Result<(), &'static str> {
        if !TIPOS.contains(&tipo) {
            return Err("pedido_invalido");
        }
        self.tirar(tipo, id);
        // Peças, áreas e baús não sobrevivem ao mapa nem ao personagem delas.
        let presas: Vec<(&str, Id)> = ["peca", "area", "bau"]
            .into_iter()
            .flat_map(|t| self.todos(t).map(move |(i, v)| (t, i, v)))
            .filter(|(_, _, v)| match tipo {
                "imagem" => id_em(v, "mapa") == Some(id),
                "personagem" => id_em(v, "personagem") == Some(id),
                _ => false,
            })
            .map(|(t, i, _)| (t, i))
            .collect();
        presas.into_iter().for_each(|(t, i)| self.tirar(t, i));
        if tipo == "personagem"
            && let Some(mut k) = self.combate()
        {
            let da_vez = k.personagem_da_vez() == Some(id);
            if da_vez {
                self.passar(&mut k);
            }
            k.participantes.retain(|p| p.personagem != Some(id));
            self.abrir_se_todos_rolaram(&mut k);
            self.guardar_combate(Some(k));
        }
        Ok(())
    }

    /// Números de todos os arquivos que algum documento ainda usa.
    pub fn arquivos_em_uso(&self) -> HashSet<Id> {
        fn catar(v: &Value, achados: &mut HashSet<Id>) {
            match v {
                Value::Object(m) => {
                    for (k, x) in m {
                        match (k.as_str(), x.as_i64()) {
                            ("arquivo" | "mini" | "publica" | "foto", Some(n)) => drop(achados.insert(n)),
                            ("arquivos", _) => achados.extend(x.as_array().into_iter().flatten().filter_map(Value::as_i64)),
                            _ => catar(x, achados),
                        }
                    }
                }
                Value::Array(l) => l.iter().for_each(|x| catar(x, achados)),
                _ => {}
            }
        }
        let mut achados = HashSet::new();
        self.docs.values().flat_map(BTreeMap::values).for_each(|v| catar(v, &mut achados));
        achados
    }

    fn config(&self, campo: &str) -> &Value {
        self.doc("config", 0).map_or(&Value::Null, |c| &c[campo])
    }

    // ---------- personagens ----------

    /// O jogador só mexe no que é dele.
    fn conferir_dono(&self, quem: Papel, personagem: Id) -> Result<&Value, &'static str> {
        let p = self.doc("personagem", personagem).ok_or(INEXISTENTE)?;
        match quem {
            Papel::Jogador(nome) if texto(p, "dono") != nome => Err(SEM_PERMISSAO),
            _ => Ok(p),
        }
    }
    fn modificador(p: &Value, atributo: &str) -> i32 {
        (p["ficha"]["atributos"][atributo].as_f64().unwrap_or(10.0) as i32 - 10).div_euclid(2)
    }
    fn salvaguarda(p: &Value, atributo: &str) -> i32 {
        let treinado = textos(&p["ficha"], "salvaguardas").iter().any(|s| s == atributo);
        Self::modificador(p, atributo) + if treinado { inteiro(&p["ficha"], "prof") } else { 0 }
    }
    fn pv_max(p: &Value) -> i32 {
        inteiro(&p["ficha"], "pv").max(1) + Self::pv_de_magia(p)
    }
    fn pv(p: &Value) -> i32 {
        (Self::pv_max(p) - inteiro(p, "ferimento")).max(0)
    }
    fn morto(p: &Value) -> bool {
        inteiro(p, "falhas") >= 3
    }

    pub fn agir(&mut self, quem: Papel, id: Id, acao: AcaoPersonagem, dado: Dado) -> Resposta {
        let p = self.conferir_dono(quem, id)?.clone();
        let nome = texto(&p, "nome").to_string();
        let mestre = quem == Papel::Mestre;
        let mut feito = Feito::default();
        // Vida, condições e cansaço mudam pelo que acontece na mesa, e não pela mão de quem joga.
        let proibida = match &acao {
            AcaoPersonagem::Dano { .. } | AcaoPersonagem::Cura { .. } | AcaoPersonagem::Temporarios { .. } | AcaoPersonagem::Exaustao { .. } | AcaoPersonagem::LiberarMorte => true,
            AcaoPersonagem::Condicao { nome } => {
                let dele = nome == FURIA || nome.ends_with(" acesa") || id_em(&p["magias"][nome.as_str()], "de") == Some(id);
                nome != CONCENTRANDO && !(dele && textos(&p, "condicoes").contains(nome))
            }
            AcaoPersonagem::Recurso { nome, gasto } => i64::from(*gasto) < p["gastos"][nome.as_str()].as_i64().unwrap_or(0),
            _ => false,
        };
        if proibida && !mestre {
            return Err("so_o_mestre_muda");
        }
        let cansaco = Self::cansaco(&p);
        let bonus = |n: i32| if n + cansaco == 0 { "d20".into() } else { format!("d20{:+}", n + cansaco) };
        match acao {
            AcaoPersonagem::Dano { n, critico } => feito.avisos = self.ferir(id, n.min(9999), critico),
            AcaoPersonagem::Cura { .. } if Self::morto(&p) => return Err("esta_morto"),
            AcaoPersonagem::Cura { n } => self.curar(id, n.min(9999)),
            AcaoPersonagem::Temporarios { n } => {
                // Pontos temporários não somam: vale o maior. Zero limpa.
                let t = if n <= 0 { 0 } else { inteiro(&p, "temporarios").max(n.min(9999)) };
                self.mudar("personagem", id, |p| p["temporarios"] = t.into());
            }
            AcaoPersonagem::Recurso { nome, gasto } => self.mudar("personagem", id, |p| {
                if !p["gastos"].is_object() {
                    p["gastos"] = json!({});
                }
                if nome.len() <= 200 && (p["gastos"].get(&nome).is_some() || p["gastos"].as_object().unwrap().len() < 60) {
                    p["gastos"][nome] = gasto.min(999).into();
                }
            }),
            AcaoPersonagem::Condicao { nome } => {
                let nome: String = nome.trim().chars().take(40).collect();
                if nome.is_empty() {
                    return Err("pedido_invalido");
                }
                self.condicao_do_personagem(id, &nome);
            }
            AcaoPersonagem::Exaustao { n } => feito.avisos = self.por_exaustao(id, n),
            AcaoPersonagem::DadoDeVida => {
                // No descanso curto os dados rolam sozinhos. Fora dele, só o mestre abre exceção.
                if !mestre {
                    return Err("so_no_descanso");
                }
                let r = self.usar_dados_de_vida(id, 1, dado).ok_or("sem_recurso")?;
                feito.rolagem = Some((nome, "Dado de vida".into(), r));
            }
            AcaoPersonagem::Morte => {
                if Self::pv(&p) > 0 || Self::morto(&p) || inteiro(&p, "sucessos") >= 3 {
                    return Err("sem_recurso");
                }
                if !mestre {
                    if self.combate().is_some_and(|mut k| k.rodada > 0 && k.do_personagem(id).is_some()) {
                        return Err("teste_na_vez");
                    }
                    if ligado(&p, "testou") {
                        return Err("espera_o_mestre");
                    }
                    self.mudar("personagem", id, |p| p["testou"] = true.into());
                }
                feito.rolagem = self.testar_morte(id, dado);
            }
            AcaoPersonagem::LiberarMorte => self.mudar("personagem", id, |p| p["testou"] = false.into()),
            AcaoPersonagem::Poder { nome, em, quanto } => return self.usar_poder(id, &nome, em, quanto, dado),
            AcaoPersonagem::Recuperar(volta) => return self.recuperar(id, volta),
            AcaoPersonagem::Iniciativa { modo } => {
                // Vale a primeira: antes de a luta começar, só o mestre manda rolar de novo.
                if !mestre && self.combate().is_some_and(|mut k| k.rodada == 0 && k.do_personagem(id).is_some_and(|x| x.iniciativa.is_some())) {
                    return Err("ja_rolou");
                }
                let (soma, vantagem) = self.iniciativa_de(&p);
                let modo = match modo {
                    Modo::Desvantagem if vantagem => Modo::Normal,
                    Modo::Normal if vantagem => Modo::Vantagem,
                    m => m,
                };
                let r = dados::rolar(&bonus(soma - cansaco), modo, false, dado).ok_or("dados_invalidos")?;
                // Depois que a luta começa, só o mestre mexe na ordem.
                if let Some(mut k) = self.combate().filter(|k| k.rodada == 0) {
                    if let Some(x) = k.do_personagem(id) {
                        x.iniciativa = Some(r.total);
                    }
                    self.abrir_se_todos_rolaram(&mut k);
                    self.guardar_combate(Some(k));
                }
                feito.rolagem = Some((nome, "Iniciativa".into(), r));
            }
            AcaoPersonagem::Concentracao { modo } => {
                let mut k = self.combate().ok_or("sem_recurso")?;
                let cd = k.do_personagem(id).filter(|x| !x.testes.is_empty()).map(|x| x.testes.remove(0)).ok_or("sem_recurso")?;
                let r = dados::rolar(&bonus(Self::salvaguarda(&p, "CON")), modo, false, dado).ok_or("dados_invalidos")?;
                self.guardar_combate(Some(k));
                if r.total < cd {
                    self.tirar_condicao(id, CONCENTRANDO);
                    feito.avisos.push(format!("{nome} perdeu a concentração"));
                }
                feito.rolagem = Some((nome, format!("Concentração, CD {cd}"), r));
            }
            AcaoPersonagem::Inventario { texto } | AcaoPersonagem::Anotacoes { texto } if texto.chars().count() > TEXTO_DO_JOGADOR => {
                return Err("mensagem_invalida");
            }
            AcaoPersonagem::Inventario { texto } => self.mudar("personagem", id, |p| p["inventario"] = texto.into()),
            AcaoPersonagem::Anotacoes { texto } => self.mudar("personagem", id, |p| p["anotacoes"] = texto.into()),
            AcaoPersonagem::Bolsa { por, tirar, cobre, anunciar } => return self.mexer_na_bolsa(quem, id, por, tirar, cobre, anunciar),
            AcaoPersonagem::Comprar { loja, item, quantos, preco } => return self.comprar(quem, id, loja, item, quantos, preco),
            AcaoPersonagem::Ficha { mut ficha } => {
                if !ficha.is_object() || ficha.to_string().len() > 60_000 {
                    return Err("pedido_invalido");
                }
                if !mestre && !ligado(&p, "editavel") {
                    ficha = self.so_o_que_e_do_jogo(&p, &ficha)?;
                }
                // O jogador não recebe o item especial antes da entrega: a ficha que ele salva vem sem.
                if !mestre
                    && !ligado(&p["carta"], "entregue")
                    && let Some(f) = ficha.as_object_mut()
                {
                    f.remove("artefato");
                    if let Some(a) = p["ficha"].get("artefato") {
                        f.insert("artefato".into(), a.clone());
                    }
                }
                self.mudar("personagem", id, |p| p["ficha"] = ficha);
            }
            AcaoPersonagem::Foto { arquivo } => self.mudar("personagem", id, |p| p["foto"] = arquivo.into()),
            AcaoPersonagem::DescansoCurto | AcaoPersonagem::DescansoLongo(_) | AcaoPersonagem::Reviver if !mestre => return Err(SEM_PERMISSAO),
            AcaoPersonagem::DescansoCurto => return self.descanso_curto(id, dado),
            AcaoPersonagem::DescansoLongo(d) => return self.descanso_longo(id, d),
            AcaoPersonagem::Abrir { bau } => return self.abrir_bau(quem, id, bau),
            AcaoPersonagem::Destrancar { bau, jeito, modo } => return self.destrancar(quem, id, bau, jeito, modo, dado),
            AcaoPersonagem::Reviver => {
                // Quem morreu de cansaço volta no limite, e não morto de novo.
                self.por_exaustao(id, Self::exaustao(&p).min(5));
                self.mudar("personagem", id, |p| p["ferimento"] = (Self::pv_max(p) - 1).into());
                self.acordar(id);
            }
            AcaoPersonagem::Acender { fonte } => return self.acender(id, &fonte, dado),
            AcaoPersonagem::Conjurar(c) => return self.conjurar_sem_alvo(quem, id, c),
            AcaoPersonagem::Evoluir(evolucao) => return self.evoluir(id, evolucao),
            AcaoPersonagem::SubirNivel { rolar } => return self.subir_de_nivel(quem, id, rolar, dado),
        }
        Ok(feito)
    }

    fn acordar(&mut self, id: Id) {
        self.mudar("personagem", id, |p| (p["sucessos"], p["falhas"], p["testou"]) = (0.into(), 0.into(), false.into()));
        self.tirar_condicao(id, INCONSCIENTE);
    }
    fn curar(&mut self, id: Id, n: i32) {
        let Some(p) = self.doc("personagem", id) else { return };
        if n <= 0 || Self::morto(p) {
            return;
        }
        let caido = Self::pv(p) == 0;
        self.mudar("personagem", id, |p| p["ferimento"] = (inteiro(p, "ferimento").min(Self::pv_max(p)) - n).max(0).into());
        if caido {
            self.acordar(id);
        }
    }
    /// Temporários absorvem primeiro. A 0 PV, cada golpe é uma falha contra a morte (duas no crítico);
    /// se o que passa de zero alcança o máximo de PV, a morte é imediata.
    fn ferir(&mut self, id: Id, n: i32, critico: bool) -> Vec<String> {
        let Some(p) = self.doc("personagem", id).cloned() else { return vec![] };
        if n <= 0 || Self::morto(&p) {
            return vec![];
        }
        let nome = texto(&p, "nome").to_string();
        let (max, antes) = (Self::pv_max(&p), Self::pv(&p));
        let absorvido = n.min(inteiro(&p, "temporarios").max(0));
        let passou = n - absorvido;
        let concentrava = textos(&p, "condicoes").iter().any(|c| c == CONCENTRANDO);
        self.mudar("personagem", id, |p| {
            p["temporarios"] = (inteiro(p, "temporarios").max(0) - absorvido).into();
            if passou == 0 {
                return;
            }
            p["ferimento"] = (max - antes + passou).min(max).into();
            if passou - antes >= max {
                p["falhas"] = 3.into();
            } else if antes == 0 {
                if inteiro(p, "sucessos") >= 3 {
                    p["sucessos"] = 0.into(); // quem estava estável volta a correr perigo
                }
                p["falhas"] = (inteiro(p, "falhas") + if critico { 2 } else { 1 }).min(3).into();
            }
        });
        let depois = self.doc("personagem", id).unwrap();
        let (agora, morreu) = (Self::pv(depois), Self::morto(depois));
        let mut avisos = vec![];
        if agora == 0 {
            if !textos(depois, "condicoes").iter().any(|c| c == INCONSCIENTE) {
                self.condicao_do_personagem(id, INCONSCIENTE);
            }
            if morreu {
                avisos.push(format!("{nome} morreu"));
            } else if antes > 0 {
                avisos.push(format!("{nome} caiu a 0 PV"));
            }
        } else if concentrava && let Some(mut k) = self.combate() {
            let cd = cd_de_concentracao(n);
            if let Some(x) = k.do_personagem(id) {
                x.testes.push(cd);
                avisos.push(format!("{nome} precisa testar a concentração, CD {cd}"));
            }
            self.guardar_combate(Some(k));
        }
        avisos
    }
    /// Liga ou desliga. Uma condição que incapacita leva a concentração junto.
    fn condicao_do_personagem(&mut self, id: Id, condicao: &str) {
        if condicao == EXAUSTO {
            let n = self.doc("personagem", id).map_or(0, Self::exaustao);
            self.por_exaustao(id, i32::from(n == 0));
            return;
        }
        self.trocar_condicao(id, condicao);
    }
    fn trocar_condicao(&mut self, id: Id, condicao: &str) {
        let Some(p) = self.doc("personagem", id) else { return };
        let mut v = textos(p, "condicoes");
        if v.iter().any(|c| c == condicao) {
            return self.tirar_condicao(id, condicao);
        }
        if v.len() >= 30 {
            return;
        }
        v.push(condicao.into());
        self.mudar("personagem", id, |p| p["condicoes"] = json!(v));
        if INCAPACITAM.contains(&condicao) {
            self.tirar_condicao(id, CONCENTRANDO);
        }
    }
    fn tirar_condicao(&mut self, id: Id, condicao: &str) {
        self.mudar("personagem", id, |p| {
            p["condicoes"] = json!(textos(p, "condicoes").into_iter().filter(|c| c != condicao).collect::<Vec<_>>());
            if condicao == EXAUSTO {
                p["exaustao"] = 0.into();
            }
            if condicao == CONCENTRANDO {
                p["concentra"] = Value::Null;
            }
            Self::desfazer_encanto(p, condicao);
        });
        if let Some(mut k) = self.combate() {
            if let Some(x) = k.do_personagem(id) {
                esquecer(x, condicao);
            }
            self.guardar_combate(Some(k));
        }
        if condicao == CONCENTRANDO {
            self.soltar_encantos_de(id);
        }
    }

    // ---------- combate ----------

    pub fn combate(&self) -> Option<Combate> {
        serde_json::from_value(self.doc("combate", 0)?.clone()).ok()
    }
    fn guardar_combate(&mut self, k: Option<Combate>) {
        match k {
            Some(k) => self.por("combate", 0, json!(k)),
            None => self.tirar("combate", 0),
        }
    }
    /// Fora da ordem: morto, derrotado ou grupo sem ninguém de pé.
    fn fora(&self, p: &Participante) -> bool {
        match p.personagem {
            Some(id) => self.doc("personagem", id).is_none_or(Self::morto),
            None => {
                let membros = lista(&p.ficha, "membros");
                p.caiu() || (!membros.is_empty() && membros.iter().all(|m| ligado(m, "fora")))
            }
        }
    }
    /// Falso se ninguém mais pode agir.
    fn passar(&self, k: &mut Combate) -> bool {
        let n = k.participantes.len();
        // Antes da primeira vez, "quem agiu" é o último: passar cai no primeiro e abre a rodada 1.
        let i = k.participantes.iter().position(|p| p.id == k.vez).unwrap_or(n.saturating_sub(1));
        for passo in 1..=n {
            let j = (i + passo) % n;
            if !self.fora(&k.participantes[j]) {
                k.rodada += u32::from(i + passo >= n);
                k.abrir_vez(k.participantes[j].id);
                k.participantes[j].lendarias_gastas = 0;
                return true;
            }
        }
        false
    }
    fn nome_de(&self, p: &Participante) -> String {
        match p.personagem {
            Some(id) => self.doc("personagem", id).map_or(String::new(), |x| texto(x, "nome").into()),
            None => texto(&p.ficha, "nome").into(),
        }
    }
    /// Várias iguais recebem número: Guarda 1, Guarda 2. Reforços continuam a contagem.
    fn incluir(&self, k: &mut Combate, criatura: Id, n: u32) {
        let Some(c) = self.doc("criatura", criatura) else { return };
        let antes = k.participantes.iter().filter(|p| id_em(&p.ficha, "criatura") == Some(criatura)).count() as u32;
        let n = n.min(40);
        for i in antes + 1..=antes + n {
            let mut ficha = c.clone();
            ficha["criatura"] = criatura.into();
            if let Some(fases) = ficha["fases"].as_array_mut() {
                fases.sort_by_key(|f| std::cmp::Reverse(inteiro(f, "pv")));
            }
            if antes + n > 1 {
                for campo in ["nome", "nome_publico"] {
                    if !texto(c, campo).trim().is_empty() {
                        ficha[campo] = format!("{} {i}", texto(c, campo).trim()).into();
                    }
                }
            }
            k.entrar(Participante { ficha, ..Default::default() });
        }
    }

    /// `vez`: quem a pessoa via na vez. Se já passou, o segundo toque não pula ninguém.
    pub fn proximo_turno(&mut self, quem: Papel, vez: Option<Id>, dado: Dado) -> Resposta {
        let mut k = self.combate().filter(|k| k.rodada > 0).ok_or("sem_combate")?;
        if vez.is_some_and(|v| v != k.vez) {
            return Ok(Feito::default());
        }
        if let Papel::Jogador(_) = quem {
            self.conferir_dono(quem, k.personagem_da_vez().ok_or(SEM_PERMISSAO)?)?;
        }
        let mut avisos = vec![];
        let atual = k.vez;
        let mut acabaram = vec![];
        let mut seguravam: Vec<Id> = vec![];
        if let Ok(p) = k.um(atual) {
            p.prazos.iter_mut().for_each(|x| x.rodadas = x.rodadas.saturating_sub(1));
            let nome = self.nome_de(p);
            for x in p.prazos.iter().filter(|x| x.rodadas == 0) {
                avisos.push(format!("{nome}: acabou “{}”", x.condicao));
                acabaram.push(x.condicao.clone());
            }
            p.prazos.retain(|x| x.rodadas > 0);
            if p.personagem.is_none() {
                for c in &acabaram {
                    seguravam.extend(p.magias.get(c).filter(|e| e.concentra).and_then(|e| e.de));
                    Self::acabar_na_criatura(p, c);
                }
            }
        }
        let personagem = k.personagem_da_vez();
        if !self.passar(&mut k) {
            avisos.push("Ninguém mais pode agir. Encerre o combate.".into());
        }
        self.guardar_combate(Some(k));
        if let Some(id) = personagem {
            for c in &acabaram {
                seguravam.extend(self.doc("personagem", id).and_then(|p| Self::quem_segura(p, c)));
                self.acabar_marca(id, c);
            }
        }
        // A magia acabou em todos: quem se concentrava nela não se concentra mais.
        for de in seguravam {
            if !self.ainda_segura(de) {
                self.tirar_condicao(de, CONCENTRANDO);
            }
        }
        let mut feito = Feito { avisos, ..Default::default() };
        self.comeca_a_vez(&mut feito, dado);
        Ok(feito)
    }

    /// Ações do mestre no combate. `agora` entra no diário quando a luta acaba.
    pub fn lutar(&mut self, acao: AcaoCombate, dado: Dado, agora: i64) -> Resposta {
        let mut feito = Feito::default();
        if let AcaoCombate::Montar { nome, encontro, personagens, criaturas, sozinho, arena, clima } = acao {
            self.soltar_pecas(false);
            let musica_antes = self.doc("som", 0).map_or(Value::Null, |s| s["musica"].clone());
            let mut k = Combate { nome, encontro, sozinho, arena, clima, musica_antes, ..Default::default() };
            for id in personagens.into_iter().filter(|id| self.doc("personagem", *id).is_some()).collect::<Vec<_>>() {
                k.entrar(Participante { personagem: Some(id), ..Default::default() });
            }
            criaturas.into_iter().for_each(|(id, n)| self.incluir(&mut k, id, n));
            self.por_no_mapa(&k);
            if sozinho {
                self.rolar_iniciativas(&mut k, false, dado);
                self.abrir_se_todos_rolaram(&mut k);
            }
            self.guardar_combate(Some(k));
            return Ok(feito);
        }
        if let AcaoCombate::Proximo { vez } = acao {
            return self.proximo_turno(Papel::Mestre, vez, dado);
        }
        let mut k = self.combate().ok_or("sem_combate")?;
        let antes = (k.rodada > 0).then_some(k.vez);
        // Vida e condição de um personagem moram no documento dele, e não na luta.
        let personagem = match &acao {
            AcaoCombate::Dano { id, .. } | AcaoCombate::Cura { id, .. } | AcaoCombate::Temporarios { id, .. } | AcaoCombate::Condicao { id, .. } => k.um(*id)?.personagem,
            _ => None,
        };
        if let Some(p) = personagem {
            let acao = match acao {
                AcaoCombate::Dano { n, critico, .. } => AcaoPersonagem::Dano { n, critico },
                AcaoCombate::Cura { n, .. } => AcaoPersonagem::Cura { n },
                AcaoCombate::Temporarios { n, .. } => AcaoPersonagem::Temporarios { n },
                AcaoCombate::Condicao { id, nome, rodadas } => {
                    let tinha = self.doc("personagem", p).is_some_and(|x| textos(x, "condicoes").contains(&nome));
                    if rodadas > 0 && !tinha {
                        k.um(id)?.prazos.push(Prazo { condicao: nome.clone(), rodadas });
                        self.guardar_combate(Some(k));
                    }
                    AcaoPersonagem::Condicao { nome }
                }
                _ => unreachable!(),
            };
            return self.agir(Papel::Mestre, p, acao, dado);
        }
        match acao {
            AcaoCombate::Montar { .. } | AcaoCombate::Proximo { .. } => unreachable!(),
            AcaoCombate::Incluir { criatura, n } => {
                self.incluir(&mut k, criatura, n);
                self.por_no_mapa(&k);
                self.entrar_na_ordem(&mut k, dado);
            }
            AcaoCombate::IncluirPersonagem { personagem } => {
                if k.do_personagem(personagem).is_none() && self.doc("personagem", personagem).is_some() {
                    k.entrar(Participante { personagem: Some(personagem), ..Default::default() });
                    self.por_no_mapa(&k);
                    self.entrar_na_ordem(&mut k, dado);
                }
            }
            AcaoCombate::Iniciativa { id, valor } => {
                k.um(id)?.iniciativa = valor;
                if k.rodada > 0 {
                    k.ordenar();
                } else {
                    self.abrir_se_todos_rolaram(&mut k);
                }
            }
            AcaoCombate::RolarInimigos { todos } => {
                self.rolar_iniciativas(&mut k, todos, dado);
                self.abrir_se_todos_rolaram(&mut k);
            }
            AcaoCombate::Comecar => {
                if k.participantes.is_empty() {
                    return Err("sem_combate");
                }
                self.abrir_luta(&mut k);
            }
            AcaoCombate::Vez { id } => {
                k.um(id)?;
                k.abrir_vez(id);
            }
            AcaoCombate::Ordem { id, passo } => {
                if let Some(i) = k.participantes.iter().position(|p| p.id == id)
                    && let Some(j) = i.checked_add_signed(passo.signum() as isize).filter(|j| *j < k.participantes.len())
                {
                    k.participantes.swap(i, j);
                }
            }
            AcaoCombate::Dano { id, n, .. } => {
                let da_vez = k.personagem_da_vez();
                let p = k.um(id)?;
                if n > 0 && !p.caiu() {
                    let n = n.min(99_999);
                    let absorvido = n.min(p.temporarios);
                    p.temporarios -= absorvido;
                    p.ferimento += n - absorvido;
                    if p.pv_max() > 0 {
                        p.ferimento = p.ferimento.min(p.pv_max());
                    }
                    let nome = texto(&p.ficha, "nome").to_string();
                    if p.caiu() {
                        feito.avisos.push(format!("{nome} caiu"));
                        p.derrubado_por = da_vez;
                        p.condicoes.retain(|c| c != CONCENTRANDO);
                        esquecer(p, CONCENTRANDO);
                    } else if p.condicoes.iter().any(|c| c == CONCENTRANDO) {
                        let cd = cd_de_concentracao(n);
                        p.testes.push(cd);
                        feito.avisos.push(format!("{nome}: teste de Constituição, CD {cd}, para manter a concentração"));
                    }
                    let (pv, max, fase) = (p.pv(), p.pv_max(), p.fase);
                    if let Some(f) = lista(&p.ficha, "fases").get(fase).filter(|f| max > 0 && pv * 100 <= max * inteiro(f, "pv")) {
                        feito.avisos.push(format!("{nome} chegou à fase “{}”", texto(f, "titulo")));
                    }
                }
            }
            AcaoCombate::Cura { id, n } => {
                let p = k.um(id)?;
                p.ferimento = (p.ferimento - n.max(0)).max(0);
            }
            AcaoCombate::Temporarios { id, n } => {
                let p = k.um(id)?;
                p.temporarios = if n <= 0 { 0 } else { p.temporarios.max(n) };
            }
            AcaoCombate::Condicao { id, nome, rodadas } => {
                let p = k.um(id)?;
                if p.condicoes.contains(&nome) {
                    p.condicoes.retain(|c| *c != nome);
                    esquecer(p, &nome);
                } else {
                    if rodadas > 0 {
                        p.prazos.push(Prazo { condicao: nome.clone(), rodadas });
                    }
                    if INCAPACITAM.contains(&nome.as_str()) {
                        p.condicoes.retain(|c| c != CONCENTRANDO);
                        esquecer(p, CONCENTRANDO);
                    }
                    p.condicoes.push(nome);
                }
            }
            AcaoCombate::Concentracao { id, passou } => {
                let p = k.um(id)?;
                if !p.testes.is_empty() {
                    p.testes.remove(0);
                }
                if !passou {
                    p.condicoes.retain(|c| c != CONCENTRANDO);
                    esquecer(p, CONCENTRANDO);
                    if let Some(x) = p.personagem {
                        self.guardar_combate(Some(k));
                        self.tirar_condicao(x, CONCENTRANDO);
                        return Ok(feito);
                    }
                }
            }
            AcaoCombate::Oculto { id } => {
                let p = k.um(id)?;
                p.oculto = !p.oculto;
            }
            AcaoCombate::Lendaria { id, gastas } => k.um(id)?.lendarias_gastas = gastas,
            AcaoCombate::Resistencia { id, gastas } => k.um(id)?.resistencias_gastas = gastas,
            AcaoCombate::Fase { id } => k.um(id)?.fase += 1,
            AcaoCombate::Editar { id, campos } => {
                if let Value::Object(f) = &mut k.um(id)?.ficha {
                    f.extend(campos);
                }
            }
            AcaoCombate::Retirar { id } => {
                if k.rodada > 0 && k.vez == id {
                    self.passar(&mut k);
                }
                if let Some(i) = k.participantes.iter().position(|p| p.id == id) {
                    let p = k.participantes.remove(i);
                    if k.rodada > 0 {
                        k.sairam.push(p);
                    }
                }
                // Pode ser que só faltasse a iniciativa de quem saiu.
                self.abrir_se_todos_rolaram(&mut k);
                let pecas: Vec<Id> = self.todos("peca").filter(|(_, p)| id_em(p, "participante") == Some(id)).map(|x| x.0).collect();
                pecas.into_iter().for_each(|i| self.tirar("peca", i));
            }
            AcaoCombate::SemLimite { ligado } => k.sem_limite = ligado,
            AcaoCombate::Encerrar { xp, limpar } => {
                let mut resumo = self.resumo(&k);
                if let Some(premio) = xp.filter(|x| !x.partes.is_empty()) {
                    let nome = |id: &Id| self.doc("personagem", *id).map_or("", |p| texto(p, "nome")).to_string();
                    let quem: Vec<String> = premio.partes.iter().map(|(id, n)| format!("{} {n:+}", nome(id))).collect();
                    resumo += &format!(" XP: {}.", quem.join(", "));
                    feito = self.premiar(premio, agora)?;
                }
                self.acabar_efeitos(&k);
                self.soltar_pecas(limpar);
                self.voltar_musica(&k, agora);
                if k.rodada > 0 {
                    self.anotar(&resumo, agora);
                }
                self.guardar_combate(None);
                return Ok(feito);
            }
        }
        let abriu = k.rodada > 0 && antes != Some(k.vez);
        self.guardar_combate(Some(k));
        if abriu {
            self.comeca_a_vez(&mut feito, dado);
        }
        Ok(feito)
    }

    fn resumo(&self, k: &Combate) -> String {
        let nomes = |f: &dyn Fn(&Participante) -> bool| k.participantes.iter().filter(|p| f(p)).map(|p| self.nome_de(p)).collect::<Vec<_>>().join(", ");
        let derrotados = nomes(&|p| p.personagem.is_none() && p.caiu());
        let mortos = nomes(&|p| p.personagem.is_some_and(|id| self.doc("personagem", id).is_some_and(Self::morto)));
        let mut t = format!("Combate “{}”: {} {}.", k.nome, k.rodada, if k.rodada == 1 { "rodada" } else { "rodadas" });
        for (rotulo, quem) in [("Derrotados", derrotados), ("Mortos do grupo", mortos)] {
            if !quem.is_empty() {
                t += &format!(" {rotulo}: {quem}.");
            }
        }
        t
    }
    fn anotar(&mut self, texto_da_nota: &str, agora: i64) {
        let sessao = self.todos("sessao").max_by_key(|(_, s)| inteiro(s, "numero")).map(|x| x.0);
        let mut id = agora;
        while self.doc("nota", id).is_some() {
            id += 1;
        }
        self.por("nota", id, json!({ "sessao": sessao, "quando": agora, "marca": "Nota", "texto": texto_da_nota }));
    }
    /// No fim da luta as peças ficam no mapa, com o nome que os jogadores já viam.
    /// Com `limpar`, as dos inimigos derrotados saem.
    fn soltar_pecas(&mut self, limpar: bool) {
        let Some(k) = self.combate() else { return };
        let presas: Vec<(Id, Id)> = self.todos("peca").filter_map(|(i, p)| Some((i, id_em(p, "participante")?))).collect();
        for (peca, participante) in presas {
            let Some(p) = k.participantes.iter().find(|p| p.id == participante) else { continue };
            if limpar && self.fora(p) {
                self.tirar("peca", peca);
                continue;
            }
            let (nome, oculto, retrato, lado) = (p.nome_publico().to_string(), p.oculto, p.ficha["retrato"].clone(), p.ficha["lado"].clone());
            let criatura = p.ficha["criatura"].clone();
            self.mudar("peca", peca, |v| {
                v["participante"] = Value::Null;
                // Quem já lutou não volta ao aviso de "o grupo avistou inimigos".
                v["bando"] = Value::Null;
                v["nome"] = nome.into();
                v["lado"] = lado;
                v["criatura"] = criatura;
                if v["retrato"].is_null() {
                    v["retrato"] = retrato;
                }
                if oculto {
                    v["revelada"] = false.into();
                }
            });
        }
    }

    // ---------- mapa ----------

    fn prop(imagem: &Value) -> f64 {
        let (l, a) = (numero(imagem, "largura"), numero(imagem, "altura"));
        if l > 0.0 && a > 0.0 { a / l } else { 1.0 }
    }
    fn mapa_ativo(&self) -> Option<(Id, &Value)> {
        let id = id_em(self.doc("palco", 0)?, "mapa")?;
        Some((id, self.doc("imagem", id)?))
    }

    /// Os jogadores estão vendo este mapa agora?
    pub fn na_tela(&self, mapa: Id) -> bool {
        self.mapa_ativo().is_some_and(|m| m.0 == mapa) && !self.doc("palco", 0).is_some_and(|p| ligado(p, "escondido"))
    }

    /// Quantos metros quem está na vez pode andar neste turno, contando as corridas.
    fn limite(&self, k: &Combate) -> f64 {
        let Some(p) = k.participantes.iter().find(|p| p.id == k.vez) else { return 0.0 };
        let (ficha, condicoes, exaustao) = match p.personagem.and_then(|id| self.doc("personagem", id)) {
            Some(x) => (&x["ficha"], textos(x, "condicoes"), Self::exaustao(x)),
            None => (&p.ficha, p.condicoes.clone(), 0),
        };
        if condicoes.iter().any(|c| PRENDEM.contains(&c.as_str())) {
            return 0.0;
        }
        // Cada nível de exaustão tira 1,5 m.
        (metros_da_ficha(&ficha["desl"]) - 1.5 * f64::from(exaustao)).max(0.0) * f64::from(1 + k.corridas)
    }
    /// Quem está na vez corre: ganha o deslocamento mais uma vez. Zero desiste.
    pub fn correr(&mut self, quem: Papel, vezes: u32) -> Resposta {
        let mut k = self.combate().filter(|k| k.rodada > 0).ok_or("sem_combate")?;
        if let Papel::Jogador(_) = quem {
            self.conferir_dono(quem, k.personagem_da_vez().ok_or(SEM_PERMISSAO)?)?;
        }
        let mut vezes = vezes.min(3);
        if vezes > k.corridas {
            vezes = k.corridas + 1;
            // Com a ação já gasta, correr só com a ação bônus, e para quem tem um poder que deixa.
            let da_vez = k.participantes.iter().find(|p| p.id == k.vez).ok_or(INEXISTENTE)?;
            let agil = da_vez.personagem.and_then(|id| self.doc("personagem", id)).is_none_or(|p| LIGEIROS.iter().any(|x| self.tem_poder(p, x)));
            let confere = self.confere_regras() && quem != Papel::Mestre;
            if confere && self.parado(da_vez) {
                return Err("caido_nao_age");
            }
            if k.acao.is_empty() {
                k.acao = CORRER.into();
            } else if k.bonus.is_empty() && (agil || !confere) {
                k.bonus = CORRER.into();
            } else if confere {
                return Err("sem_acao");
            }
        } else if vezes < k.corridas {
            let sem = Combate { corridas: vezes, ..k.clone() };
            if quem != Papel::Mestre && k.andou > self.limite(&sem) + 0.1 {
                return Err("ja_andou");
            }
            let onde = if k.bonus == CORRER { &mut k.bonus } else { &mut k.acao };
            if onde == CORRER {
                onde.clear();
            }
        }
        k.corridas = vezes;
        self.guardar_combate(Some(k));
        Ok(Feito::default())
    }

    /// Passar por uma casa com alguém pode; terminar o passo nela, não. Só conta quem o jogador vê:
    /// recusar por causa de um escondido contaria que ele está ali.
    fn casa_ocupada(&self, quem: Papel, peca: Id, em: [f64; 2], grade: &super::nevoa::Grade, prop: f64) -> bool {
        let Papel::Jogador(nome) = quem else { return false };
        let k = self.combate();
        let mapa = self.visao_mapa(nome, k.as_ref());
        let Some(pecas) = mapa["pecas"].as_array() else { return false };
        let lado = |p: &Value| numero(p, "casas").max(1.0);
        let meu = pecas.iter().find(|p| id_em(p, "id") == Some(peca)).map_or(1.0, lado);
        pecas.iter().filter(|p| id_em(p, "id") != Some(peca) && p["caido"] != true).any(|p| {
            grade.encostam((em, meu), ([numero(p, "x"), numero(p, "y")], lado(p)), prop)
        })
    }

    pub fn mover(&mut self, quem: Papel, peca: Id, x: f64, y: f64) -> Resposta {
        if !x.is_finite() || !y.is_finite() {
            return Err("pedido_invalido");
        }
        let (x, y) = (x.clamp(0.0, 1.0), y.clamp(0.0, 1.0));
        let p = self.doc("peca", peca).ok_or(INEXISTENTE)?;
        let personagem = id_em(p, "personagem");
        let de = [numero(p, "x"), numero(p, "y")];
        let mapa = id_em(p, "mapa").and_then(|m| self.doc("imagem", m)).ok_or(INEXISTENTE)?;
        let (desenho, prop) = (Desenho::de(&mapa["desenho"]), Self::prop(mapa));
        let mut k = self.combate().filter(|k| k.rodada > 0);
        let mut rota = None;
        let participante = id_em(p, "participante");
        let na_vez = k.as_ref().is_some_and(|k| if personagem.is_some() { k.personagem_da_vez() == personagem } else { participante == Some(k.vez) });
        let regra = self.config("movimento").as_str().unwrap_or("vez");
        if let Papel::Jogador(_) = quem {
            self.conferir_dono(quem, personagem.ok_or(SEM_PERMISSAO)?)?;
            if self.mapa_ativo().map(|m| m.0) != id_em(p, "mapa") {
                return Err(SEM_PERMISSAO);
            }
            match regra {
                "travado" => return Err("movimento_travado"),
                "vez" if k.is_some() && !na_vez => return Err("fora_da_vez"),
                _ => {}
            }
            if (self.sem_mestre || !desenho.segue()) && !desenho.aberto([x, y], prop) {
                return Err("na_nevoa");
            }
            if regra != "livre" && [x, y] != de && self.casa_ocupada(quem, peca, [x, y], &desenho.grade, prop) {
                return Err("casa_ocupada");
            }
            if regra != "livre" && let Some(m) = id_em(p, "mapa") {
                rota = self.a_pe(m, &desenho, prop, de, [x, y])?;
            }
        }
        // A névoa some em volta de quem é do grupo, no mapa que está na tela.
        let ve = id_em(p, "mapa").filter(|m| personagem.is_some() && self.mapa_ativo().is_some_and(|a| a.0 == *m));
        // O mestre põe a peça onde quer: só conta o caminho se dava para ir andando.
        let pontos = match (&rota, id_em(p, "mapa").and_then(|m| self.muro_da_vista(m, &desenho, prop))) {
            (Some(r), _) => r.pontos.clone(),
            (None, Some(muro)) => muro.rota(de, [x, y], |_| true).filter(|r| r.passos <= r.direto + 2).map_or_else(|| vec![[x, y]], |r| r.pontos),
            (None, None) => vec![de, [x, y]],
        };
        if na_vez && let Some(k) = &mut k {
            // Quem dá a volta numa parede gasta o caminho que fez, e não a linha reta.
            let volta = rota.as_ref().filter(|r| r.passos > r.direto).map_or(0.0, |r| f64::from(r.passos) * CASA_M);
            let andou = k.andou + desenho.grade.metros(de, [x, y], prop).max(volta);
            // A folga é para a conta com vírgula, não para andar mais.
            if regra != "livre" && !k.sem_limite && andou > self.limite(k) + 0.01 {
                return Err("sem_deslocamento");
            }
            k.andou = andou;
            self.guardar_combate(Some(k.clone()));
        }
        self.mudar("peca", peca, |p| (p["x"], p["y"]) = (x.into(), y.into()));
        if let Some(m) = ve {
            self.olhar_de(m, peca, &pontos);
            self.despertar(m);
        }
        Ok(Feito::default())
    }

    // ---------- o que cada jogador vê ----------

    fn mini(&self, imagem: Option<Id>) -> Value {
        imagem.and_then(|i| self.doc("imagem", i)).map_or(Value::Null, |i| i["mini"].clone())
    }
    fn rosto(&self, p: &Value) -> Value {
        if p["foto"].is_i64() { p["foto"].clone() } else { self.mini(id_em(p, "retrato")) }
    }
    /// Arte inteira. Mapa nunca serve de imagem: sairia sem a névoa.
    fn arte(&self, imagem: Option<Id>) -> Value {
        imagem.and_then(|i| self.doc("imagem", i)).filter(|i| texto(i, "tipo") != "Mapa").map_or(Value::Null, |i| i["arquivo"].clone())
    }
    fn liberado(doc: &Value, nome: &str) -> bool {
        match &doc["para"] {
            Value::String(t) => t == "todos",
            Value::Array(l) => l.iter().any(|x| x == nome),
            _ => false,
        }
    }
    /// Passos de 5%: a barra dos companheiros mostra o estado, e não o número.
    fn vida(p: &Value) -> i32 {
        let (pv, max) = (Self::pv(p), Self::pv_max(p));
        if pv == 0 { 0 } else { ((pv * 20 + max / 2) / max * 5).clamp(5, 100) }
    }
    fn morte(p: &Value) -> Value {
        if Self::pv(p) > 0 { Value::Null } else { json!([inteiro(p, "sucessos"), inteiro(p, "falhas")]) }
    }

    /// Tudo o que o jogador recebe, em partes: a rede só leva as que mudaram.
    pub fn visao(&self, nome: &str) -> BTreeMap<&'static str, Value> {
        let combate = self.combate();
        BTreeMap::from([
            ("config", self.visao_config(nome)),
            ("palco", self.visao_palco()),
            ("mapa", self.visao_mapa(nome, combate.as_ref())),
            ("combate", combate.as_ref().map_or(Value::Null, |k| self.visao_combate(k, nome))),
            ("grupo", self.todos("personagem").filter(|(_, p)| !texto(p, "dono").is_empty()).map(|(id, p)| self.visao_companheiro(id, p)).collect()),
            ("meus", self.todos("personagem").filter(|(_, p)| texto(p, "dono") == nome).map(|(id, p)| self.visao_ficha(id, p, combate.as_ref())).collect()),
            ("biblioteca", self.visao_biblioteca(nome)),
            ("itens", self.visao_itens(nome)),
            ("historia", self.visao_historia()),
            ("som", self.visao_som()),
        ])
    }
    fn visao_config(&self, nome: &str) -> Value {
        json!({
            "nivel": self.config("nivel"),
            "movimento": self.config("movimento").as_str().unwrap_or("vez"),
            "criar_personagem": self.pode_criar_personagem(nome),
            "subir_sozinho": self.config("subir_sozinho").as_bool().unwrap_or(true),
        })
    }
    fn visao_palco(&self) -> Value {
        let Some(p) = self.doc("palco", 0).filter(|p| !ligado(p, "escondido")) else {
            return json!({ "modo": "nada" });
        };
        let mut v = json!({ "modo": texto(p, "modo"), "titulo": p["titulo"], "particulas": p["particulas"], "vez": p["vez"] });
        match texto(p, "modo") {
            "imagem" => v["arquivo"] = self.arte(id_em(p, "imagem")),
            "texto" => v["texto"] = p["texto"].clone(),
            "loja" => v["loja"] = self.visao_loja(),
            _ => {}
        }
        v
    }
    /// Só o que é preciso para tocar: o nome de uma música pode entregar a cena.
    fn visao_som(&self) -> Value {
        let Some(s) = self.doc("som", 0) else { return Value::Null };
        let faixa = |f: &Value| json!({ "arquivo": f["arquivo"], "volume": f["volume"], "inicio": f["inicio"] });
        let musica = if s["musica"].is_object() { faixa(&s["musica"]) } else { Value::Null };
        json!({ "musica": musica, "ambientes": lista(s, "ambientes").iter().map(faixa).collect::<Vec<_>>() })
    }
    fn visao_companheiro(&self, id: Id, p: &Value) -> Value {
        json!({
            "id": id, "nome": p["nome"], "epiteto": p["epiteto"], "dono": p["dono"], "cor": p["cor"],
            "nivel": self.nivel(p), "mini": self.rosto(p), "vida": Self::vida(p), "condicoes": p["condicoes"], "morte": Self::morte(p),
        })
    }
    fn visao_ficha(&self, id: Id, p: &Value, k: Option<&Combate>) -> Value {
        let mut v = json!({ "id": id, "mini": self.rosto(p), "arte": self.arte(id_em(p, "retrato")), "nivel": self.nivel(p), "xp": self.xp(p) });
        for campo in [
            "nome", "epiteto", "ganho", "cor", "ficha", "ferimento", "temporarios", "dados_gastos", "gastos", "condicoes",
            "inventario", "dinheiro", "achado", "anotacoes", "sucessos", "falhas", "editavel", "testou",
            "curtos", "exaustao", "fome", "concentra", "conjurou", "magias", "subida", "escolhas",
        ] {
            v[campo] = p[campo].clone();
        }
        // O item especial só existe para o jogador depois que o mestre entrega a carta.
        let entregue = ligado(&p["carta"], "entregue");
        if entregue {
            let lado = |c: &str| self.arte(id_em(&p["carta"], c));
            v["carta"] = json!({ "frente": lado("frente"), "verso": lado("verso") });
        } else if let Some(f) = v["ficha"].as_object_mut() {
            f.remove("artefato");
        }
        let testes = k.and_then(|k| k.participantes.iter().find(|x| x.personagem == Some(id))).map(|x| x.testes.clone());
        v["testes"] = json!(testes.unwrap_or_default());
        v
    }
    fn visao_mapa(&self, nome: &str, k: Option<&Combate>) -> Value {
        let Some((id, m)) = self.mapa_ativo().filter(|_| !self.doc("palco", 0).is_some_and(|p| ligado(p, "escondido"))) else {
            return Value::Null;
        };
        let (desenho, prop) = (Desenho::de(&m["desenho"]), Self::prop(m));
        // Com névoa, só a cópia já coberta sai daqui. Sem ela ainda pronta, o jogador espera.
        let arquivo = if desenho.nevoa { &m["publica"] } else { &m["arquivo"] };
        let aberto = |v: &Value| desenho.aberto([numero(v, "x"), numero(v, "y")], prop);
        let enxerga = self.enxerga(id, &desenho, prop);
        let pecas: Vec<Value> = self
            .todos("peca")
            .filter(|(_, p)| id_em(p, "mapa") == Some(id))
            .filter_map(|(i, p)| {
                let casas = inteiro(p, "casas").max(1) as u32;
                let mut v = json!({ "id": i, "x": p["x"], "y": p["y"], "casas": casas, "nome": p["nome"], "lado": p["lado"], "mini": self.mini(id_em(p, "retrato")) });
                let dono = id_em(p, "personagem").and_then(|x| Some((x, self.doc("personagem", x)?)));
                let minha = dono.is_some_and(|(_, x)| texto(x, "dono") == nome);
                let visivel = desenho.peca_aparece([numero(p, "x"), numero(p, "y")], casas, prop) && ligado(p, "revelada") && (dono.is_some() || enxerga([numero(p, "x"), numero(p, "y")]));
                if !minha && !visivel {
                    return None;
                }
                if let Some((x, personagem)) = dono {
                    v["personagem"] = x.into();
                    v["minha"] = minha.into();
                    v["lado"] = "personagem".into();
                    v["caido"] = (Self::pv(personagem) == 0).into();
                    let alvo = k.and_then(|k| k.participantes.iter().find(|y| y.personagem == Some(x) && !y.oculto));
                    v["alvo"] = alvo.map(|y| y.id).into();
                    for (campo, valor) in [("nome", personagem["nome"].clone()), ("cor", personagem["cor"].clone()), ("mini", self.rosto(personagem))] {
                        v[campo] = valor;
                    }
                    v["ativo"] = (k.and_then(Combate::personagem_da_vez) == Some(x)).into();
                } else if let Some(x) = id_em(p, "participante").and_then(|x| k?.participantes.iter().find(|y| y.id == x)) {
                    if x.oculto {
                        return None;
                    }
                    v["alvo"] = x.id.into();
                    v["nome"] = x.nome_publico().into();
                    v["lado"] = x.ficha["lado"].clone();
                    v["caido"] = x.caiu().into();
                    v["ferido"] = ferido(x).into();
                    v["ativo"] = k.is_some_and(|k| k.rodada > 0 && k.vez == x.id).into();
                    if v["mini"].is_null() {
                        v["mini"] = self.mini(id_em(&x.ficha, "retrato"));
                    }
                }
                Some(v)
            })
            .collect();
        let areas: Vec<Value> = self
            .todos("area")
            .filter(|(_, a)| id_em(a, "mapa") == Some(id) && ligado(a, "revelada"))
            .map(|(i, a)| json!({ "id": i, "forma": a["forma"], "x": a["x"], "y": a["y"], "angulo": a["angulo"], "metros": a["metros"] }))
            .collect();
        let marcadores: Vec<Value> = lista(m, "marcadores")
            .iter()
            .filter(|x| ligado(x, "revelado") && aberto(x))
            .map(|x| json!({ "x": x["x"], "y": x["y"], "nome": x["nome"] }))
            .collect();
        json!({
            "id": id, "nome": m["nome"], "arquivo": arquivo, "ate": m["publicaAte"], "largura": m["largura"], "altura": m["altura"],
            "grade": m["desenho"]["grade"], "pecas": pecas, "areas": areas, "marcadores": marcadores, "baus": self.visao_baus(id, &desenho, prop),
            "paredes": self.paredes_a_vista(id, &desenho, prop), "escuro": self.visao_da_luz(id, &desenho),
        })
    }
    /// Ocultos não entram nem deixam rastro: na vez de um deles, a marca continua em quem agiu antes.
    /// PV, CA e números de iniciativa das criaturas nunca saem daqui.
    fn visao_combate(&self, k: &Combate, nome: &str) -> Value {
        let meu = |p: &Participante| p.personagem.and_then(|id| self.doc("personagem", id)).is_some_and(|x| texto(x, "dono") == nome);
        if k.rodada == 0 {
            let falta: Vec<Id> = k.participantes.iter().filter(|p| meu(p) && p.iniciativa.is_none()).filter_map(|p| p.personagem).collect();
            return json!({ "rodada": 0, "falta_iniciativa": falta, "lista": [] });
        }
        let vez = k.participantes.iter().position(|p| p.id == k.vez);
        let visivel = |i: &usize| !k.participantes[*i].oculto;
        let agiu = |i: &usize| visivel(i) && !self.fora(&k.participantes[*i]);
        let marcado = vez.and_then(|v| (0..=v).rev().find(agiu));
        let (marcado, rodada) = match (marcado, vez) {
            // Só ocultos agiram nesta rodada: para os jogadores, a anterior ainda não acabou.
            (None, Some(v)) if k.rodada > 1 => ((v..k.participantes.len()).rev().find(agiu), k.rodada - 1),
            (m, _) => (m, k.rodada),
        };
        let ordem: Vec<Value> = k
            .participantes
            .iter()
            .enumerate()
            .filter(|(i, _)| visivel(i))
            .map(|(i, p)| {
                let ativo = marcado == Some(i);
                if let Some((id, x)) = p.personagem.and_then(|id| Some((id, self.doc("personagem", id)?))) {
                    let mut v = self.visao_companheiro(id, x);
                    v["personagem"] = id.into();
                    v["alvo"] = p.id.into();
                    v["meu"] = meu(p).into();
                    if meu(p) {
                        v["reagiu"] = k.reagiram.contains(&p.id).into();
                    }
                    v["ativo"] = ativo.into();
                    v["caido"] = Self::morto(x).into();
                    return v;
                }
                json!({
                    "id": format!("c{}", p.id), "alvo": p.id, "nome": p.nome_publico(), "lado": p.ficha["lado"], "ativo": ativo, "ferido": ferido(p),
                    "caido": p.caiu(), "mini": self.mini(id_em(&p.ficha, "retrato")),
                })
            })
            .collect();
        let minha_vez = k.participantes.iter().any(|p| p.id == k.vez && meu(p));
        json!({ "rodada": rodada, "lista": ordem, "minha_vez": minha_vez, "andou": if minha_vez { json!(k.andou) } else { Value::Null },
            "limite": if minha_vez && !k.sem_limite && self.config("movimento") != "livre" { json!(self.limite(k)) } else { Value::Null },
            "corridas": if minha_vez { k.corridas } else { 0 }, "acao": if minha_vez { k.acao.as_str() } else { "" },
            "bonus": if minha_vez { k.bonus.as_str() } else { "" }, "golpes": if minha_vez { k.golpes } else { 0 },
            "vez": if minha_vez { json!(k.vez) } else { Value::Null }, "surto": minha_vez && k.surto,
            "ataques": k.participantes.iter().find(|p| minha_vez && p.id == k.vez).map_or(0, |p| self.golpes_por_acao(p)),
            "furtivo": k.acertou.filter(|_| minha_vez && !k.furtivo).map(|x| x.0) })
    }
    fn visao_biblioteca(&self, nome: &str) -> Value {
        let mut v = vec![];
        for (id, a) in self.todos("arquivo").filter(|(_, a)| Self::liberado(a, nome)) {
            v.push(json!({ "tipo": "arquivo", "id": id, "nome": a["nome"], "arquivo": a["arquivo"], "mime": a["mime"] }));
        }
        for (id, i) in self.todos("imagem").filter(|(_, i)| Self::liberado(i, nome) && texto(i, "tipo") != "Mapa") {
            v.push(json!({ "tipo": "imagem", "id": id, "nome": ou(texto(i, "nome_publico"), texto(i, "nome")), "arquivo": i["arquivo"] }));
        }
        for (id, t) in self.todos("texto").filter(|(_, t)| Self::liberado(t, nome)) {
            v.push(json!({ "tipo": "texto", "id": id, "nome": t["titulo"], "corpo": t["corpo"] }));
        }
        v.into()
    }

    /// Fatias cheias: as marcadas à mão mais as das consequências em curso.
    fn cheias(&self, id: Id, r: &Value) -> i32 {
        let vividos = self.todos("acontecimento").filter(|(_, a)| !a["sessao"].is_null()).flat_map(|(_, a)| lista(a, "consequencias"));
        let tomadas = self.todos("caminho").flat_map(|(_, c)| {
            let escolhas: Vec<&Value> = c["escolhas"].as_object().into_iter().flat_map(Map::values).collect();
            lista(c, "opcoes").iter().filter(move |o| escolhas.contains(&&o["id"])).flat_map(|o| lista(o, "consequencias"))
        });
        let soma: i32 = vividos.chain(tomadas).filter(|c| id_em(c, "relogio") == Some(id)).map(|c| inteiro(c, "fatias")).sum();
        (inteiro(r, "marcas") + soma).clamp(0, inteiro(r, "fatias").max(1))
    }
    fn pessoa_publica(&self, chave: &str) -> Option<Value> {
        let (tipo, id) = chave.split_once(':')?;
        let v = self.doc(tipo, id.parse().ok()?)?;
        match tipo {
            "personagem" => Some(json!({ "chave": chave, "nome": v["nome"], "mini": self.rosto(v), "vivo": !Self::morto(v), "cor": v["cor"] })),
            "npc" if ligado(v, "conhecido") => Some(json!({
                "chave": chave, "nome": ou(texto(v, "nome_publico"), texto(v, "nome")), "mini": self.mini(id_em(v, "retrato")),
                "vivo": v["vivo"].as_bool().unwrap_or(true),
            })),
            _ => None,
        }
    }
    fn visao_historia(&self) -> Value {
        let mut vividos: Vec<&Value> = self.todos("acontecimento").map(|x| x.1).filter(|a| !a["sessao"].is_null()).collect();
        vividos.sort_by_key(|a| (inteiro(a, "ato"), inteiro(a, "ordem")));
        let acontecimentos: Vec<Value> = vividos
            .iter()
            .map(|a| json!({ "ato": a["ato"], "titulo": a["titulo"], "texto": a["publico"], "sessao": a["sessao"], "arquivo": self.arte(id_em(a, "imagem")) }))
            .collect();
        let lacos: Vec<Value> = self
            .todos("laco")
            .filter(|(_, l)| ligado(l, "revelado") && !texto(l, "texto").trim().is_empty())
            .filter(|(_, l)| ["de", "para"].iter().all(|p| self.pessoa_publica(texto(l, p)).is_some()))
            .map(|(_, l)| json!({ "de": l["de"], "para": l["para"], "texto": l["texto"] }))
            .collect();
        let chaves = self.todos("personagem").map(|(i, _)| format!("personagem:{i}")).chain(self.todos("npc").map(|(i, _)| format!("npc:{i}")));
        let pessoas: Vec<Value> = chaves.filter_map(|c| self.pessoa_publica(&c)).collect();
        let relogios: Vec<Value> = self
            .todos("relogio")
            .filter(|(_, r)| ligado(r, "mostrar") && !texto(r, "publico").trim().is_empty())
            .map(|(i, r)| json!({ "nome": r["publico"], "fatias": r["fatias"], "cheias": self.cheias(i, r) }))
            .collect();
        json!({ "acontecimentos": acontecimentos, "pessoas": pessoas, "lacos": lacos, "relogios": relogios })
    }

    /// Os arquivos que este jogador pode baixar: exatamente os que aparecem na visão dele.
    pub fn arquivos_visiveis(&self, nome: &str) -> HashSet<Id> {
        fn catar(v: &Value, achados: &mut HashSet<Id>) {
            match v {
                Value::Object(m) => {
                    for (k, x) in m {
                        match x.as_i64() {
                            Some(n) if ["arquivo", "mini", "arte", "frente", "verso"].contains(&k.as_str()) => drop(achados.insert(n)),
                            _ => catar(x, achados),
                        }
                    }
                }
                Value::Array(l) => l.iter().for_each(|x| catar(x, achados)),
                _ => {}
            }
        }
        let mut achados = HashSet::new();
        for (parte, mut v) in self.visao(nome) {
            // A ficha é escrita pelo jogador: nada dentro dela pode dar acesso a um arquivo.
            if parte == "meus" {
                v.as_array_mut().into_iter().flatten().for_each(|p| p["ficha"] = Value::Null);
            }
            catar(&v, &mut achados);
        }
        // Efeitos sonoros tocam por evento, e não pela visão.
        let efeitos = self.todos("efeito").flat_map(|(_, e)| lista(e, "arquivos").iter().filter_map(Value::as_i64));
        achados.extend(efeitos);
        achados
    }
}

/// Os jogadores veem “Ferido” quando a vida cai à metade.
/// Estica a trilha desta peça ou começa outra. Uma trilha só cresce enquanto nada foi coberto depois dela.
fn andar_na_nevoa(desenho: &mut Value, peca: Id, raio: f64, de: [f64; 2], ate: [f64; 2]) {
    let ponto = |p: [f64; 2]| format!("{:.4},{:.4}", p[0], p[1]);
    if !desenho["passos"].is_array() {
        desenho["passos"] = json!([]);
    }
    let Some(passos) = desenho["passos"].as_array_mut() else { return };
    let livres = passos.iter().rev().take_while(|s| ligado(s, "abre")).count();
    let minha = passos.iter().rposition(|s| id_em(s, "peca") == Some(peca)).filter(|i| i + livres >= passos.len());
    let segue = minha.filter(|i| {
        let s = &passos[*i];
        (numero(s, "raio") - raio).abs() < 1e-9 && texto(s, "pontos").len() < 6000 && texto(s, "pontos").ends_with(&ponto(de))
    });
    let trilha = match segue {
        Some(i) => {
            let mut s = passos.remove(i);
            s["pontos"] = format!("{} {}", texto(&s, "pontos"), ponto(ate)).into();
            s
        }
        None => json!({ "sala": null, "abre": true, "raio": raio, "peca": peca, "pontos": format!("{} {}", ponto(de), ponto(ate)) }),
    };
    passos.push(trilha);
}
fn ferido(p: &Participante) -> bool {
    p.ficha["mostrar_ferido"].as_bool().unwrap_or(true) && p.pv_max() > 0 && p.pv() > 0 && p.pv() * 2 <= p.pv_max()
}
/// `9 m`, `10,5 m, voo 18 m` ou `30 pés`: vale o primeiro número. Sem nada escrito, 9 m.
fn metros_da_ficha(v: &Value) -> f64 {
    if let Some(n) = v.as_f64() {
        return n.max(0.0);
    }
    let t = v.as_str().unwrap_or("").to_lowercase().replace(',', ".");
    let numero: String = t.chars().skip_while(|c| !c.is_ascii_digit()).take_while(|c| c.is_ascii_digit() || *c == '.').collect();
    let resto = t.split_once(&numero).map_or("", |x| x.1).trim_start();
    let em_pes = resto.starts_with("pé") || resto.starts_with("pe") || resto.starts_with("ft");
    numero.trim_end_matches('.').parse::<f64>().map_or(9.0, |n| if em_pes { n * 0.3 } else { n })
}

/// Metade do dano, no mínimo 10 e no máximo 30.
fn cd_de_concentracao(dano: i32) -> i32 {
    (dano / 2).clamp(10, 30)
}
/// O que vai embora junto com a condição.
fn esquecer(p: &mut Participante, condicao: &str) {
    p.prazos.retain(|x| x.condicao != condicao);
    p.magias.remove(condicao);
    if condicao == CONCENTRANDO {
        p.testes.clear();
    }
}

#[cfg(test)]
#[path = "testes.rs"]
mod testes;
