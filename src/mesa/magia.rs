//! Conjurar, como no SRD 5.2: cada magia gasta um espaço do círculo dela ou maior, e só um espaço por turno.
//! Truque e ritual não gastam. A concentração é uma só: a magia nova encerra a anterior.

use super::*;

const RECURSOS_DEMAIS: usize = 60;

#[derive(Deserialize, Default, Debug, Clone, Copy, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Como {
    #[default]
    Espaco,
    Truque,
    Ritual,
    /// O uso grátis que a espécie, um talento ou a classe dá.
    Dom,
    /// Outra rolagem da mesma magia: um raio a mais, ou a concentração que continua.
    DeNovo,
}

#[derive(Deserialize, Default, Debug, Clone)]
#[serde(default)]
pub struct Conjuro {
    pub nome: String,
    pub como: Como,
    /// O círculo do espaço gasto. Maior que o da magia, ela fica mais forte.
    pub espaco: i32,
    pub concentra: bool,
    /// "acao", "bonus", "reacao" ou nada, conforme o tempo de conjuração.
    pub gasta: String,
    /// O mestre deixou, mesmo fora das regras.
    pub mesmo_assim: bool,
    /// Alvo que não é ninguém da mesa: “a porta”, “o lobo ao longe”.
    pub em: String,
}

/// O que falta fazer depois de conferir que dá para conjurar.
pub(super) struct Conjurada {
    pub personagem: Id,
    pub magia: String,
    /// O nome em `gastos` do que se gasta.
    gasta: Option<String>,
    de_espaco: bool,
    pub concentra: bool,
    de_novo: bool,
    /// "com um espaço de 3º círculo".
    pub dizer: String,
}

pub(super) fn espaco_de(circulo: i32) -> String {
    format!("Magias de {circulo}º círculo")
}
/// "3º" é 3, e "Truque" é 0.
pub(super) fn circulo_de(t: &str) -> i32 {
    t.trim().split(|c: char| !c.is_ascii_digit()).next().and_then(|n| n.parse().ok()).unwrap_or(0)
}
/// Quantas vezes por descanso longo esta magia da ficha sai sem gastar espaço.
fn usos_do_dom(f: &Value, magia: &Value) -> i32 {
    let t = magia[2].as_str().unwrap_or("").to_lowercase();
    if t.contains("sem gastar espaço") || t.contains("não gasta espaço") {
        return if t.contains("proficiência") { inteiro(f, "prof").max(1) } else { 1 };
    }
    // As duas que a classe deixa sempre prontas, com usos de graça.
    if magia[3] == "extra" {
        match magia[1].as_str() {
            Some("Golpe Divino") => return 1,
            Some("Marca do Caçador") => return inteiro(f, "prof").max(1),
            _ => {}
        }
    }
    // O bruxo não tem espaços de 6º círculo em diante: cada magia dessas sai uma vez por dia (Arcano Místico).
    let pacto = lista(f, "recursos").iter().any(|r| r[0].as_str().is_some_and(|n| n.starts_with("Magias de ")) && r[2].as_str().is_some_and(|v| v.contains("curto")));
    i32::from(pacto && circulo_de(magia[0].as_str().unwrap_or("")) >= 6)
}

impl Nucleo {
    pub(super) fn conferir_conjuro(&self, quem: Papel, id: Id, c: &Conjuro) -> Result<Conjurada, &'static str> {
        let p = self.conferir_dono(quem, id)?;
        let f = &p["ficha"];
        let mestre = quem == Papel::Mestre;
        let magia = lista(&f["magia"], "lista").iter().find(|m| m[1] == c.nome.as_str()).ok_or("sem_magia")?;
        if !mestre && (Self::pv(p) == 0 || textos(p, "condicoes").iter().any(|x| INCAPACITAM.contains(&x.as_str()))) {
            return Err("nao_conjura");
        }
        let circulo = circulo_de(magia[0].as_str().unwrap_or(""));
        let luta = self.combate().filter(|k| k.rodada > 0);
        let ja_gastou = luta.as_ref().is_some_and(|k| k.gastaram.contains(&id));
        let gastos = |nome: &str| p["gastos"][nome].as_i64().unwrap_or(0) as i32;
        let mut feita = Conjurada { personagem: id, magia: c.nome.clone(), gasta: None, de_espaco: false, concentra: c.concentra, de_novo: false, dizer: String::new() };
        match c.como {
            Como::Truque if circulo > 0 => return Err("sem_espaco"),
            Como::Truque => {}
            Como::Ritual if luta.is_some() => return Err("ritual_na_luta"),
            Como::Ritual => feita.dizer = "como ritual".into(),
            Como::Dom => {
                let nome = format!("Magia: {}", c.nome);
                if gastos(&nome) >= usos_do_dom(f, magia) {
                    return Err("sem_espaco");
                }
                (feita.gasta, feita.dizer) = (Some(nome), "sem gastar espaço".into());
            }
            Como::DeNovo => {
                let segue = p["concentra"]["nome"] == c.nome.as_str() || (ja_gastou && p["conjurou"] == c.nome.as_str());
                if !mestre && !segue {
                    return Err("ja_acabou");
                }
                (feita.de_novo, feita.dizer) = (true, "que continua".into());
            }
            Como::Espaco => {
                let nome = espaco_de(c.espaco);
                let total = lista(f, "recursos").iter().find(|r| r[0] == nome.as_str()).and_then(|r| r[1].as_f64()).unwrap_or(0.0) as i32;
                if circulo == 0 || c.espaco < circulo || gastos(&nome) >= total {
                    return Err("sem_espaco");
                }
                if ja_gastou && !mestre {
                    return Err("um_espaco_por_turno");
                }
                (feita.gasta, feita.de_espaco, feita.dizer) = (Some(nome), true, format!("com um espaço de {}º círculo", c.espaco));
            }
        }
        Ok(feita)
    }

    /// Gasta o que se combinou. Devolve a magia em que a pessoa deixou de se concentrar.
    pub(super) fn conjurar(&mut self, c: &Conjurada) -> Option<String> {
        if c.de_novo {
            return None;
        }
        let id = c.personagem;
        self.mudar("personagem", id, |p| {
            p["conjurou"] = c.magia.as_str().into();
            if let Some(nome) = &c.gasta {
                if !p["gastos"].is_object() {
                    p["gastos"] = json!({});
                }
                p["gastos"][nome] = (p["gastos"][nome].as_i64().unwrap_or(0) + 1).into();
            }
        });
        if c.de_espaco && let Some(mut k) = self.combate().filter(|k| k.rodada > 0) {
            k.gastaram.push(id);
            self.guardar_combate(Some(k));
        }
        if !c.concentra {
            return None;
        }
        let antes = self.doc("personagem", id).and_then(|p| p["concentra"]["nome"].as_str()).filter(|n| *n != c.magia).map(String::from);
        self.tirar_condicao(id, CONCENTRANDO);
        self.trocar_condicao(id, CONCENTRANDO);
        self.mudar("personagem", id, |p| p["concentra"] = json!({ "nome": c.magia }));
        antes
    }

    pub(super) fn conjurar_sem_alvo(&mut self, quem: Papel, id: Id, conjuro: Conjuro) -> Resposta {
        let c = self.conferir_conjuro(quem, id, &conjuro)?;
        let gasto = self.conferir_magia(id, &conjuro, quem == Papel::Mestre && conjuro.mesmo_assim)?;
        let nome = self.doc("personagem", id).map_or("", |p| texto(p, "nome")).to_string();
        let acabou = self.conjurar(&c).map_or(String::new(), |m| format!(". A concentração em {m} acabou"));
        if let Some((quem, gasto)) = gasto {
            self.anotar_gasto(quem, gasto, &c.magia, false);
        }
        let em: String = conjuro.em.trim().chars().filter(|c| !c.is_control()).take(60).collect();
        let em = if em.is_empty() { em } else { format!(" em {em}") };
        Ok(Feito { noticia: Some(format!("{nome} conjura {}{em} {}", c.magia, c.dizer).trim_end().to_string() + &acabou), ..Default::default() })
    }
}

// ---------- subir de nível ----------

/// Espaços por nível de quem vive de magia: 1º ao 9º círculo.
const CHEIO: [&str; 20] = [
    "2", "3", "42", "43", "432", "433", "4331", "4332", "43331", "43332", "433321", "433321", "4333211", "4333211", "43332111",
    "43332111", "433321111", "433331111", "433332111", "433332211",
];

/// Os espaços de uma classe neste nível: (círculo, quantos). O bruxo tem todos do mesmo círculo.
fn espacos(classe: &str, nivel: usize) -> Vec<(i32, i32)> {
    let de = |nomes: &[&str]| nomes.iter().any(|n| classe.starts_with(n));
    if de(&["Brux"]) {
        let quantos = match nivel {
            1 => 1,
            2..11 => 2,
            11..17 => 3,
            _ => 4,
        };
        return vec![((nivel as i32 + 1) / 2).min(5)].into_iter().map(|c| (c, quantos)).collect();
    }
    let nivel = if de(&["Paladin", "Patrulheir"]) {
        nivel.div_ceil(2)
    } else if de(&["Mag", "Feiticeir", "Clérig", "Druid", "Bard"]) {
        nivel
    } else {
        return vec![];
    };
    CHEIO[nivel - 1].bytes().enumerate().map(|(i, n)| (i as i32 + 1, i32::from(n - b'0'))).collect()
}

/// Os espaços, a CD e o ataque mágico do nível novo. Com duas classes na mesma linha, quem joga acerta na ficha.
/// Devolve os círculos que chegaram.
pub(super) fn crescer(p: &mut Value, prof_a_mais: i32, novo: usize) -> Vec<String> {
    let f = &mut p["ficha"];
    if !f["magia"].is_object() {
        return vec![];
    }
    if prof_a_mais != 0 {
        if let Some(cd) = f["magia"]["cd"].as_f64() {
            f["magia"]["cd"] = (cd as i32 + prof_a_mais).into();
        }
        if let Some(n) = f["magia"]["ataque"].as_str().and_then(|t| t.trim().replace('−', "-").parse::<i32>().ok()) {
            f["magia"]["ataque"] = format!("{:+}", n + prof_a_mais).into();
        }
    }
    let Some(classe) = f["linha"][0].as_str().and_then(|c| c.strip_suffix(&format!(" {novo}"))).filter(|c| !c.contains(|x: char| x.is_ascii_digit())).map(String::from) else {
        return vec![];
    };
    let novos = espacos(&classe, novo);
    let Some(recursos) = f["recursos"].as_array_mut().filter(|r| !novos.is_empty() && r.len() < RECURSOS_DEMAIS) else { return vec![] };
    if classe.starts_with("Feiticeir") {
        match recursos.iter_mut().find(|r| r[0] == "Pontos de Feitiçaria") {
            Some(r) => r[1] = novo.into(),
            None => recursos.push(json!(["Pontos de Feitiçaria", novo, "descanso longo"])),
        }
    }
    let e_espaco = |r: &Value| r[0].as_str().is_some_and(|n| n.starts_with("Magias de "));
    let pacto = classe.starts_with("Brux");
    let mut chegou = vec![];
    let mut trocou = None;
    for (circulo, quantos) in novos {
        let nome = espaco_de(circulo);
        if let Some(r) = recursos.iter_mut().find(|r| r[0] == nome.as_str()) {
            r[1] = (r[1].as_f64().unwrap_or(0.0) as i32).max(quantos).into();
            continue;
        }
        chegou.push(format!("espaços de {circulo}º círculo"));
        let ultimo = recursos.iter().rposition(e_espaco);
        match ultimo {
            // Os espaços do bruxo sobem todos juntos, e os gastos continuam gastos.
            Some(i) if pacto => {
                trocou = recursos[i][0].as_str().map(|velho| (velho.to_string(), nome.clone()));
                recursos[i] = json!([nome, quantos, recursos[i][2]]);
            }
            _ => recursos.insert(ultimo.map_or(recursos.len(), |i| i + 1), json!([nome, quantos, if pacto { "descanso curto" } else { "descanso longo" }])),
        }
    }
    if let Some((velho, nome)) = trocou && let Some(g) = p["gastos"].as_object_mut() && let Some(n) = g.remove(&velho) {
        g.insert(nome, n);
    }
    chegou
}
