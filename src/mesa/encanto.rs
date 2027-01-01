//! O que uma magia deixa em alguém: a marca com o nome dela, a CA que muda, os PV a mais.
//! A marca mora junto das condições. Tirou a marca, o efeito vai embora com ela.

use super::*;

/// Salvaguarda que o alvo faz antes de sofrer a magia.
#[derive(Deserialize, Default, Debug, Clone)]
#[serde(default)]
pub struct Salva {
    /// `DES`, `SAB`…
    pub atributo: String,
    pub cd: i32,
    /// Quem passa ainda leva metade do dano.
    pub metade: bool,
}

#[derive(Serialize, Deserialize, Default, Debug, Clone)]
#[serde(default)]
pub struct Encanto {
    pub magia: String,
    /// Quem conjurou. Se a magia pede concentração e ela acaba, o efeito acaba.
    pub de: Option<Id>,
    pub concentra: bool,
    /// Armadura Arcana: a CA passa a ser isto mais a Destreza.
    pub ca_base: i32,
    pub ca_mais: i32,
    /// Pele de Árvore: a CA nunca fica abaixo disto.
    pub ca_minima: i32,
    /// PV máximos e atuais a mais enquanto dura.
    pub pv: i32,
    /// Até quantas casas ilumina em volta, e quantas a pessoa passa a enxergar no escuro.
    pub luz: i32,
    pub visao: i32,
    /// Em minutos. Zero: some no fim da luta.
    pub dura: i32,
    /// A condição já estava lá antes da magia, e continua depois dela.
    pub ja_tinha: bool,
}

#[derive(Deserialize, Default, Debug, Clone)]
#[serde(default)]
pub struct Marca {
    /// O que aparece no alvo: uma condição da regra ou o nome da magia.
    pub condicao: String,
    /// Dados de PV temporários, que não ficam marcados.
    pub temporarios: String,
    /// Condições que a magia encerra.
    pub tira: Vec<String>,
    /// Na luta, acaba sozinha depois de tantos turnos do alvo.
    pub rodadas: u32,
    pub encanto: Encanto,
}

const ATRIBUTOS: [&str; 6] = ["FOR", "DES", "CON", "INT", "SAB", "CAR"];

/// Os efeitos de magia que alguém carrega agora.
fn encantos(p: &Value) -> Vec<(String, Encanto)> {
    let Some(m) = p["magias"].as_object() else { return vec![] };
    m.iter().filter_map(|(k, v)| Some((k.clone(), serde_json::from_value(v.clone()).ok()?))).collect()
}
fn ca_com<'a>(ca: i32, des: i32, magias: impl Iterator<Item = &'a Encanto>) -> i32 {
    let (mut base, mut mais, mut minima) = (ca, 0, 0);
    for e in magias {
        if e.ca_base > 0 {
            base = base.max(e.ca_base + des);
        }
        mais += e.ca_mais;
        minima = minima.max(e.ca_minima);
    }
    // Sem CA na ficha, quem decide se acertou é o mestre: continua sem.
    if ca <= 0 && base <= 0 { ca } else { (base + mais).max(minima) }
}

impl Marca {
    fn limpa(mut self, magia: &str, de: Id, concentra: bool) -> Marca {
        self.condicao = self.condicao.trim().chars().filter(|c| !c.is_control()).take(40).collect();
        if [CONCENTRANDO, EXAUSTO].contains(&self.condicao.as_str()) {
            self.condicao.clear();
        }
        self.rodadas = self.rodadas.min(100);
        let e = &mut self.encanto;
        (e.magia, e.de, e.concentra) = (magia.into(), Some(de), concentra);
        e.ca_base = e.ca_base.clamp(0, 20);
        e.ca_mais = e.ca_mais.clamp(-10, 10);
        e.ca_minima = e.ca_minima.clamp(0, 25);
        e.pv = e.pv.clamp(0, 100);
        e.luz = e.luz.clamp(0, 24);
        e.visao = e.visao.clamp(0, 24);
        e.dura = e.dura.clamp(0, 1_000_000);
        e.ja_tinha = false;
        self
    }
}

impl Nucleo {
    /// PV máximos que as magias somam.
    pub(super) fn pv_de_magia(p: &Value) -> i32 {
        encantos(p).iter().map(|(_, e)| e.pv).sum()
    }
    pub(super) fn ca_de(p: &Value) -> i32 {
        ca_com(p["ficha"]["ca"].as_f64().unwrap_or(0.0) as i32, Self::modificador(p, "DES"), encantos(p).iter().map(|x| &x.1))
    }
    pub(super) fn ca_da_criatura(p: &Participante) -> i32 {
        ca_com(p.ficha["ca"].as_f64().unwrap_or(0.0) as i32, 0, p.magias.values())
    }
    /// O alvo resiste? Devolve se passou e o que mostrar ao mestre.
    pub(super) fn resistir(&self, pessoa: Option<Id>, criatura: Option<&Participante>, s: &Salva, dado: Dado) -> (bool, i32) {
        let bonus = match (pessoa.and_then(|id| self.doc("personagem", id)), criatura) {
            (Some(p), _) => Self::salvaguarda(p, &s.atributo) + Self::cansaco(p),
            (None, Some(c)) => {
                let anotada = ATRIBUTOS.iter().position(|a| *a == s.atributo).and_then(|i| c.ficha["salvas"][i].as_f64());
                anotada.map_or(if s.atributo == "CON" { inteiro(&c.ficha, "con") } else { 0 }, |n| n as i32)
            }
            _ => 0,
        };
        let condicoes = match (pessoa.and_then(|id| self.doc("personagem", id)), criatura) {
            (Some(p), _) => textos(p, "condicoes"),
            (None, Some(c)) => c.condicoes.clone(),
            _ => vec![],
        };
        let tem = |v: &[&str]| condicoes.iter().any(|c| v.contains(&c.as_str()));
        // Paralisado, atordoado e afins falham sozinhos em Força e Destreza; contido tem desvantagem em Destreza.
        if ["FOR", "DES"].contains(&s.atributo.as_str()) && tem(&["Atordoado", INCONSCIENTE, "Paralisado", "Petrificado"]) {
            return (false, 0);
        }
        let mut n = dado(20) as i32;
        if s.atributo == "DES" && tem(&["Contido"]) {
            n = n.min(dado(20) as i32);
        }
        (n + bonus >= s.cd, n + bonus)
    }

    /// Põe a marca em alguém. Conjurar de novo renova, em vez de somar.
    pub(super) fn encantar(&mut self, pessoa: Option<Id>, participante: Option<Id>, marca: &Marca, dado: Dado) -> Option<i32> {
        let temp = dados::rolar(&marca.temporarios, Modo::Normal, false, dado).map(|r| r.total.clamp(0, 9_999));
        if let Some(id) = pessoa {
            for c in &marca.tira {
                self.tirar_condicao(id, c);
            }
            if let Some(n) = temp {
                self.mudar("personagem", id, |p| p["temporarios"] = inteiro(p, "temporarios").max(n).into());
            }
            if marca.condicao.is_empty() {
                return temp;
            }
            // Renovar não cura: a vida fica como estava.
            let dela = self.doc("personagem", id).map(|p| &p["magias"][&marca.condicao]).filter(|e| e.is_object());
            let avulsa = dela.map_or_else(|| self.doc("personagem", id).is_some_and(|p| textos(p, "condicoes").contains(&marca.condicao)), |e| ligado(e, "ja_tinha"));
            let ja_tinha = dela.and(self.doc("personagem", id)).map(|p| inteiro(p, "ferimento"));
            self.tirar_condicao(id, &marca.condicao);
            if let Some(mut k) = self.combate().filter(|k| k.rodada > 0 && marca.rodadas > 0) {
                if let Some(x) = k.do_personagem(id) {
                    x.prazos.push(Prazo { condicao: marca.condicao.clone(), rodadas: marca.rodadas });
                }
                self.guardar_combate(Some(k));
            }
            self.trocar_condicao(id, &marca.condicao);
            // Lista de condições cheia: sem a marca, não fica efeito que ninguém consiga tirar.
            if self.doc("personagem", id).is_some_and(|p| textos(p, "condicoes").contains(&marca.condicao)) {
                self.mudar("personagem", id, |p| {
                    if !p["magias"].is_object() {
                        p["magias"] = json!({});
                    }
                    p["magias"][&marca.condicao] = json!(Encanto { ja_tinha: avulsa, ..marca.encanto.clone() });
                    if let Some(f) = ja_tinha {
                        p["ferimento"] = f.min(Self::pv_max(p)).into();
                    }
                });
            }
            if marca.encanto.luz > 0 || marca.encanto.visao > 0 {
                self.grupo_olha();
            }
            return temp;
        }
        let mut k = self.combate()?;
        let x = k.um(participante?).ok()?;
        for c in &marca.tira {
            x.condicoes.retain(|y| y != c);
            esquecer(x, c);
        }
        if let Some(n) = temp {
            x.temporarios = x.temporarios.max(n);
        }
        if !marca.condicao.is_empty() {
            let ja_tinha = x.magias.get(&marca.condicao).map_or(x.condicoes.contains(&marca.condicao), |e| e.ja_tinha);
            x.condicoes.retain(|c| *c != marca.condicao);
            esquecer(x, &marca.condicao);
            if INCAPACITAM.contains(&marca.condicao.as_str()) {
                x.condicoes.retain(|c| c != CONCENTRANDO);
                esquecer(x, CONCENTRANDO);
            }
            if marca.rodadas > 0 {
                x.prazos.push(Prazo { condicao: marca.condicao.clone(), rodadas: marca.rodadas });
            }
            x.condicoes.push(marca.condicao.clone());
            // PV a mais mexem no máximo, que na criatura é o da ficha: aqui entram só CA e marca.
            x.magias.insert(marca.condicao.clone(), Encanto { pv: 0, ja_tinha, ..marca.encanto.clone() });
        }
        self.guardar_combate(Some(k));
        temp
    }

    /// O que vai embora com a marca. Os PV a mais saem sem ferir ninguém.
    pub(super) fn desfazer_encanto(p: &mut Value, condicao: &str) {
        let Some(e) = p.get_mut("magias").and_then(Value::as_object_mut).and_then(|m| m.remove(condicao)) else { return };
        let pv = inteiro(&e, "pv");
        if pv > 0 {
            let max = Self::pv_max(p);
            let ferimento = inteiro(p, "ferimento");
            let caido = max + pv - ferimento <= 0;
            p["ferimento"] = if caido { max } else { (ferimento - pv).max(0) }.into();
        }
    }
    /// Acabou a concentração de alguém: o que a magia fazia nos outros também.
    pub(super) fn soltar_encantos_de(&mut self, quem: Id) {
        let presos: Vec<(Id, String)> = self
            .todos("personagem")
            .flat_map(|(id, p)| encantos(p).into_iter().map(move |(nome, e)| (id, nome, e)))
            .filter(|(_, _, e)| e.concentra && e.de == Some(quem))
            .map(|(id, nome, _)| (id, nome))
            .collect();
        for (id, nome) in presos {
            self.acabar_marca(id, &nome);
        }
        if let Some(mut k) = self.combate() {
            let mut mudou = false;
            for x in &mut k.participantes {
                let nomes: Vec<String> = x.magias.iter().filter(|(_, e)| e.concentra && e.de == Some(quem)).map(|(n, _)| n.clone()).collect();
                for nome in nomes {
                    mudou = true;
                    Self::acabar_na_criatura(x, &nome);
                }
            }
            if mudou {
                self.guardar_combate(Some(k));
            }
        }
    }
    /// Passou o tempo: somem os efeitos que duram até tantos minutos.
    pub(super) fn passar_tempo(&mut self, id: Id, minutos: i32) {
        let Some(p) = self.doc("personagem", id) else { return };
        for (nome, _) in encantos(p).into_iter().filter(|(_, e)| e.dura <= minutos) {
            self.acabar_marca(id, &nome);
        }
    }

    /// A magia acabou: a marca sai, a não ser que a condição já estivesse lá por outro motivo.
    pub(super) fn acabar_marca(&mut self, id: Id, nome: &str) {
        if !self.doc("personagem", id).is_some_and(|p| ligado(&p["magias"][nome], "ja_tinha")) {
            return self.tirar_condicao(id, nome);
        }
        self.mudar("personagem", id, |p| Self::desfazer_encanto(p, nome));
        if let Some(mut k) = self.combate() {
            if let Some(x) = k.do_personagem(id) {
                esquecer(x, nome);
            }
            self.guardar_combate(Some(k));
        }
    }
    pub(super) fn acabar_na_criatura(x: &mut Participante, nome: &str) {
        if !x.magias.get(nome).is_some_and(|e| e.ja_tinha) {
            x.condicoes.retain(|c| c != nome);
        }
        esquecer(x, nome);
    }
    /// Alguma magia de concentração desta pessoa ainda segura alguém?
    pub(super) fn ainda_segura(&self, quem: Id) -> bool {
        let dela = |e: &Encanto| e.concentra && e.de == Some(quem);
        self.todos("personagem").any(|(_, p)| encantos(p).iter().any(|(_, e)| dela(e))) || self.combate().is_some_and(|k| k.participantes.iter().any(|x| x.magias.values().any(dela)))
    }
    /// De quem é a concentração que segura esta marca.
    pub(super) fn quem_segura(p: &Value, nome: &str) -> Option<Id> {
        encantos(p).into_iter().find(|(n, e)| n == nome && e.concentra).and_then(|(_, e)| e.de)
    }

    /// No fim da luta somem os efeitos curtos e os dos inimigos. Quem se concentrava só neles para de se concentrar.
    pub(super) fn acabar_efeitos(&mut self, k: &Combate) {
        let presos = |n: &Self| -> Vec<Id> { n.todos("personagem").flat_map(|(_, p)| encantos(p)).filter(|(_, e)| e.concentra).filter_map(|(_, e)| e.de).collect() };
        let mut quem: Vec<Id> = k.participantes.iter().flat_map(|x| x.magias.values()).filter(|e| e.concentra).filter_map(|e| e.de).chain(presos(self)).collect();
        for id in k.participantes.iter().filter_map(|p| p.personagem) {
            self.passar_tempo(id, 1);
        }
        let ainda = presos(self);
        quem.retain(|id| !ainda.contains(id));
        for id in quem {
            self.tirar_condicao(id, CONCENTRANDO);
        }
    }

    /// A parte do golpe que não é dano: quem resistiu, quem ficou com a marca. Devolve o que dizer de cada um.
    pub(super) fn marcar(&mut self, pessoa: Option<Id>, participante: Option<Id>, marca: &Marca, magia: &str, de: Id, concentra: bool, dado: Dado) -> String {
        let marca = marca.clone().limpa(magia, de, concentra);
        let temp = self.encantar(pessoa, participante, &marca, dado);
        let regra = marca.condicao != magia && !marca.condicao.is_empty();
        match temp {
            Some(n) => format!("{n} PV temporários"),
            None if regra => format!("fica {}", marca.condicao.to_lowercase()),
            None => String::new(),
        }
    }
}
