//! Voltar atrás: o mestre desfaz a última coisa que mexeu na luta ou nas fichas.
//! Só volta o que aquela ação mudou, campo por campo; o resto, feito depois, continua.

use super::*;
use std::collections::VecDeque;

type Antes = BTreeMap<(String, Id), Option<Value>>;

/// A memória da mesa some quando ela descansa: cada ação feita também vai para o banco.
#[derive(Default)]
pub struct Historico {
    /// Como estava cada documento que a ação em curso já mudou.
    agora: Option<Antes>,
    feitas: VecDeque<Feita>,
}
#[derive(Serialize, Deserialize)]
struct Feita {
    nome: String,
    /// Os campos de antes. Nenhum: o documento não existia. Inteiro: foi removido pela ação.
    docs: Vec<(String, Id, Volta)>,
}
#[derive(Serialize, Deserialize)]
enum Volta {
    Nova,
    Inteiro(Value),
    /// Nulo: o campo não existia, e volta a não existir.
    Campos(Map<String, Value>),
}

impl Nucleo {
    /// Chamado antes de cada mudança de documento.
    pub(super) fn lembrar(&mut self, tipo: &str, id: Id) {
        let Some(chave) = self.historico.agora.as_ref().map(|_| (tipo.to_string(), id)) else { return };
        let antes = self.doc(tipo, id).cloned();
        if let Some(a) = &mut self.historico.agora {
            a.entry(chave).or_insert(antes);
        }
    }
    pub fn comecar_acao(&mut self) {
        self.historico.agora = Some(Antes::new());
    }
    /// Deu certo. Com nome, entra na lista do que dá para desfazer. Devolve se entrou.
    pub fn fechar_acao(&mut self, nome: Option<String>) -> bool {
        let (Some(antes), Some(nome)) = (self.historico.agora.take(), nome) else { return false };
        let mut docs = vec![];
        for ((tipo, id), velho) in antes {
            let volta = match (velho, self.doc(&tipo, id)) {
                (None, Some(_)) => Volta::Nova,
                (Some(v), None) => Volta::Inteiro(v),
                (Some(Value::Object(v)), Some(Value::Object(n))) => {
                    let chaves: BTreeSet<&String> = v.keys().chain(n.keys()).collect();
                    let mudou = chaves.into_iter().filter(|c| v.get(*c) != n.get(*c));
                    let campos: Map<String, Value> = mudou.map(|c| (c.clone(), v.get(c).cloned().unwrap_or(Value::Null))).collect();
                    if campos.is_empty() {
                        continue;
                    }
                    Volta::Campos(campos)
                }
                (Some(v), Some(n)) if v != *n => Volta::Inteiro(v),
                _ => continue,
            };
            docs.push((tipo, id, volta));
        }
        if docs.is_empty() {
            return false;
        }
        self.historico.feitas.push_back(Feita { nome, docs });
        if self.historico.feitas.len() > DESFAZER {
            self.historico.feitas.pop_front();
        }
        true
    }
    /// Foi recusada no meio: nada fica pela metade.
    pub fn largar_acao(&mut self) {
        for ((tipo, id), velho) in self.historico.agora.take().unwrap_or_default() {
            match velho {
                Some(v) => self.por(&tipo, id, v),
                None => self.tirar(&tipo, id),
            }
        }
    }
    /// O nome da última ação que dá para desfazer.
    pub fn ultima_acao(&self) -> Option<&str> {
        self.historico.feitas.back().map(|f| f.nome.as_str())
    }
    /// A última ação feita, como vai para o banco.
    pub fn acao_para_guardar(&self) -> Option<String> {
        self.historico.feitas.back().and_then(|f| serde_json::to_string(f).ok())
    }
    /// Da mais antiga para a mais nova, ao acordar.
    pub fn devolver_acao(&mut self, guardada: &str) {
        if let Ok(f) = serde_json::from_str(guardada) {
            self.historico.feitas.push_back(f);
        }
    }
    pub fn desfazer(&mut self) -> Resposta {
        let feita = self.historico.feitas.pop_back().ok_or("nada_para_desfazer")?;
        for (tipo, id, volta) in feita.docs {
            match volta {
                Volta::Nova => self.tirar(&tipo, id),
                Volta::Inteiro(v) => self.por(&tipo, id, v),
                Volta::Campos(campos) => self.mudar(&tipo, id, |v| {
                    if let Value::Object(m) = v {
                        for (campo, antes) in campos {
                            if antes.is_null() {
                                m.remove(&campo);
                            } else {
                                m.insert(campo, antes);
                            }
                        }
                    }
                }),
            }
        }
        // O nome pode ser de quem está oculto: esse só o mestre lê.
        Ok(Feito { avisos: vec![format!("Desfeito: {}", feita.nome)], noticia: Some("O mestre desfez a última ação".into()), ..Default::default() })
    }

    // ---------- o nome de cada ação ----------

    fn de_quem(&self, id: Id) -> &str {
        self.doc("personagem", id).map_or("alguém", |p| texto(p, "nome"))
    }
    fn na_luta(&self, id: Id) -> String {
        self.combate().and_then(|k| k.participantes.iter().find(|p| p.id == id).map(|p| self.nome_de(p))).unwrap_or_else(|| "alguém".into())
    }
    /// Anotações, foto e luz não entram: não são lances do jogo.
    pub fn nome_da_acao(&self, id: Id, a: &AcaoPersonagem) -> Option<String> {
        use AcaoPersonagem as A;
        let q = self.de_quem(id);
        Some(match a {
            A::Dano { n, .. } => format!("{n} de dano em {q}"),
            A::Cura { n } => format!("{n} de cura em {q}"),
            A::Temporarios { .. } => format!("PV temporários de {q}"),
            A::Recurso { nome, .. } | A::Poder { nome, .. } => format!("{nome} de {q}"),
            A::Condicao { nome } => format!("{nome} em {q}"),
            A::DadoDeVida => format!("dado de vida de {q}"),
            A::Morte => format!("teste contra a morte de {q}"),
            A::Recuperar(_) => format!("espaços de magia de {q}"),
            A::Iniciativa { .. } => format!("iniciativa de {q}"),
            A::Concentracao { .. } => format!("concentração de {q}"),
            A::Bolsa { .. } => format!("bolsa de {q}"),
            A::Comprar { .. } => format!("compra de {q}"),
            A::Abrir { .. } | A::Destrancar { .. } => format!("o que {q} abriu"),
            A::Conjurar(c) => format!("{} de {q}", c.nome),
            A::Exaustao { .. } => format!("exaustão de {q}"),
            _ => return None,
        })
    }
    pub fn nome_do_ataque(&self, a: &Ataque) -> String {
        let quem = match (a.personagem, a.participante) {
            (Some(id), _) => self.de_quem(id).to_string(),
            (_, Some(id)) => self.na_luta(id),
            _ => "alguém".into(),
        };
        format!("{} de {quem}", a.conjuro.as_ref().map_or(a.nome.as_str(), |c| c.nome.as_str()))
    }
    pub fn nome_na_luta(&self, a: &AcaoCombate) -> String {
        use AcaoCombate as A;
        match a {
            A::Dano { id, n, .. } => format!("{n} de dano em {}", self.na_luta(*id)),
            A::Cura { id, n } => format!("{n} de cura em {}", self.na_luta(*id)),
            A::Condicao { id, nome, .. } => format!("{nome} em {}", self.na_luta(*id)),
            A::Retirar { id } => format!("{} fora da luta", self.na_luta(*id)),
            A::Proximo { .. } | A::Vez { .. } => "a passagem da vez".into(),
            A::Comecar => "o começo da luta".into(),
            A::Encerrar { .. } => "o fim da luta".into(),
            A::Montar { .. } => "a luta montada".into(),
            _ => "a mudança na luta".into(),
        }
    }
}
