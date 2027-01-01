//! XP e níveis, pelas regras de 2024: quem supera um desafio soma XP, e o total de XP diz o
//! nível. O servidor faz a conta; o jogador só pede para subir quando já tem o XP.

use super::*;

/// XP total para estar em cada nível, do 1 ao 20.
const LIMIARES: [i64; 20] = [
    0, 300, 900, 2_700, 6_500, 14_000, 23_000, 34_000, 48_000, 64_000, 85_000, 100_000, 120_000, 140_000, 165_000, 195_000,
    225_000, 265_000, 305_000, 355_000,
];
const XP_DE_UMA_VEZ: i64 = 1_000_000;

fn proficiencia(nivel: usize) -> i32 {
    2 + (nivel as i32 - 1) / 4
}

#[derive(Deserialize, Default, Debug)]
#[serde(default)]
pub struct Premio {
    /// Quem ganha e quanto. Negativo tira.
    pub partes: Vec<(Id, i64)>,
    /// O jogador lê.
    pub motivo: String,
    /// Só o mestre lê.
    pub nota: String,
    /// O que gerou este XP, para poder desfazer junto (`acontecimento:12`).
    pub origem: Option<String>,
}

#[derive(Deserialize, Debug)]
#[serde(tag = "acao", rename_all = "snake_case")]
pub enum AcaoXp {
    Dar(Premio),
    Desfazer { id: Id },
}

impl Nucleo {
    /// Quem ainda não tem nível próprio está no nível do grupo.
    pub(super) fn nivel(&self, p: &Value) -> usize {
        [&p["nivel"], self.config("nivel")].into_iter().filter_map(Value::as_u64).find(|n| *n > 0).unwrap_or(1).min(20) as usize
    }
    /// Quem ainda não ganhou XP tem o mínimo do nível em que está.
    pub(super) fn xp(&self, p: &Value) -> i64 {
        p["xp"].as_f64().map_or(LIMIARES[self.nivel(p) - 1], |x| x as i64)
    }
    fn pode_subir(&self, p: &Value) -> bool {
        LIMIARES.get(self.nivel(p)).is_some_and(|falta| self.xp(p) >= *falta)
    }

    pub fn mexer_no_xp(&mut self, acao: AcaoXp, agora: i64) -> Resposta {
        match acao {
            AcaoXp::Dar(premio) => self.premiar(premio, agora),
            AcaoXp::Desfazer { id } => {
                let partes = lista(self.doc("xp", id).ok_or(INEXISTENTE)?, "partes").to_vec();
                for parte in partes {
                    let (Some(quem), Some(n)) = (parte[0].as_i64(), parte[1].as_i64()) else { continue };
                    let Some(p) = self.doc("personagem", quem) else { continue };
                    let xp = (self.xp(p) - n).max(0);
                    self.mudar("personagem", quem, |p| {
                        p["xp"] = xp.into();
                        if p["ganho"]["quando"] == id {
                            p["ganho"] = Value::Null;
                        }
                    });
                }
                self.tirar("xp", id);
                Ok(Feito::default())
            }
        }
    }

    /// Soma o XP e guarda no histórico quanto cada um ganhou de fato.
    pub(super) fn premiar(&mut self, premio: Premio, agora: i64) -> Resposta {
        let mut id = agora;
        while self.doc("xp", id).is_some() {
            id += 1;
        }
        let motivo: String = premio.motivo.trim().chars().take(200).collect();
        let mut feito = Feito::default();
        let mut partes = vec![];
        for (quem, n) in premio.partes {
            let Some(p) = self.doc("personagem", quem) else { continue };
            let (nivel, antes, podia) = (self.nivel(p), self.xp(p), self.pode_subir(p));
            let depois = (antes + n.clamp(-XP_DE_UMA_VEZ, XP_DE_UMA_VEZ)).max(0);
            if depois == antes {
                continue;
            }
            partes.push(json!([quem, depois - antes]));
            self.mudar("personagem", quem, |p| {
                p["nivel"] = nivel.into();
                p["xp"] = depois.into();
                p["ganho"] = json!({ "n": depois - antes, "motivo": motivo, "quando": id });
            });
            let p = self.doc("personagem", quem).unwrap();
            if !podia && self.pode_subir(p) {
                feito.avisos.push(format!("{} já pode subir para o nível {}", texto(p, "nome"), nivel + 1));
            }
        }
        if partes.is_empty() {
            return Err("pedido_invalido");
        }
        self.por("xp", id, json!({ "quando": agora, "motivo": motivo, "nota": premio.nota, "origem": premio.origem, "partes": partes }));
        Ok(feito)
    }

    /// Um nível por vez: mais um dado de vida, os PV dele e a proficiência do nível novo.
    /// O mestre pode subir alguém sem o XP; nesse caso o XP acompanha.
    pub(super) fn subir_de_nivel(&mut self, quem: Papel, id: Id, rolar: bool, dado: Dado) -> Resposta {
        let p = self.doc("personagem", id).ok_or(INEXISTENTE)?.clone();
        let (nivel, nome) = (self.nivel(&p), texto(&p, "nome").to_string());
        if quem != Papel::Mestre && self.config("subir_sozinho") == &Value::Bool(false) {
            return Err(SEM_PERMISSAO);
        }
        if nivel >= 20 || (quem != Papel::Mestre && !self.pode_subir(&p)) {
            return Err("sem_recurso");
        }
        let (novo, xp) = (nivel + 1, self.xp(&p).max(LIMIARES[nivel]));
        let mut feito = Feito { avisos: vec![format!("{nome} subiu para o nível {novo}")], ..Default::default() };
        // Com dados de vida de duas classes não dá para saber qual entra: os PV ficam para a ficha.
        let dv = texto(&p["ficha"], "dv").split_once('d').and_then(|(q, l)| Some((q.trim().parse::<u32>().ok()?, l.trim().parse::<u32>().ok()?)));
        let mut ganho = 0;
        if let Some((_, lados @ 2..=100)) = dv {
            let con = Self::modificador(&p, "CON");
            ganho = lados as i32 / 2 + 1 + con;
            if rolar {
                let r = dados::rolar(&format!("1d{lados}{con:+}"), Modo::Normal, false, dado).ok_or("dados_invalidos")?;
                ganho = r.total;
                feito.rolagem = Some((nome, format!("PV do nível {novo}"), r));
            }
            // O anão e o sangue de dragão ganham mais por nível (`pvNivel`, escrito ao criar o personagem).
            ganho = ganho.max(1) + inteiro(&p["ficha"], "pvNivel").clamp(0, 10);
        }
        let mut novidades = vec![];
        self.mudar("personagem", id, |p| {
            p["nivel"] = novo.into();
            p["xp"] = xp.into();
            if !p["ficha"].is_object() {
                return;
            }
            let pv_antes = inteiro(&p["ficha"], "pv");
            let f = &mut p["ficha"];
            f["prof"] = proficiencia(novo).into();
            if let Some((qtd, lados)) = dv.filter(|_| ganho > 0) {
                f["pv"] = (inteiro(f, "pv") + ganho).into();
                f["dv"] = format!("{}d{lados}", qtd + 1).into();
            }
            // “Guerreira 3” vira “Guerreira 4”. Com duas classes, quem joga escolhe na ficha.
            if let Some(classe) = f["linha"][0].as_str().and_then(|c| c.strip_suffix(&format!(" {nivel}"))).map(|c| format!("{c} {novo}")) {
                f["linha"][0] = classe.into();
            }
            novidades = entregar(f, novo);
            let a_mais = proficiencia(novo) - proficiencia(nivel);
            novidades.extend(classe::crescer(&mut p["ficha"], a_mais, novo));
            novidades.extend(magia::crescer(p, a_mais, novo));
            let mut escolhas = lista(p, "escolhas").to_vec();
            for (tipo, n) in classe::classe_de(&p["ficha"], novo).map(|c| classe::a_escolher(&c, novo)).unwrap_or_default() {
                match escolhas.iter_mut().find(|e| e[0] == tipo) {
                    Some(e) => e[1] = (e[1].as_i64().unwrap_or(0) + i64::from(n)).into(),
                    None => escolhas.push(json!([tipo, n])),
                }
            }
            p["escolhas"] = escolhas.into();
            p["subida"] = json!({ "nivel": novo, "pv": [pv_antes, inteiro(&p["ficha"], "pv")], "prof": a_mais, "novidades": novidades });
        });
        if !novidades.is_empty() {
            feito.avisos[0] += &format!(". Chegou: {}", novidades.join(", "));
        }
        Ok(feito)
    }
}

/// O que as escolhas da criação (web/mesa/js/escolhas.js) guardaram para este nível: “Nível 3 · Frenesi” vira “Frenesi”,
/// “Nível 3 · Magia de 1º círculo: Sono” vai para as magias, e o sopro do draconato cresce. Devolve os nomes do que chegou.
fn entregar(f: &mut Value, novo: usize) -> Vec<String> {
    let mut chegou = vec![];
    let (con, car) = (modificador_da(f, "CON"), modificador_da(f, "CAR"));
    let mut magias = vec![];
    let sabe_magia = f["magia"]["lista"].is_array();
    if let Some(caracteristicas) = f["caracteristicas"].as_array_mut() {
        caracteristicas.retain_mut(|c| {
            let nome = c[0].as_str().unwrap_or("");
            let Some(resto) = nome
                .strip_prefix("Nível ")
                .and_then(|r| r.split_once(" · "))
                .filter(|(n, _)| n.parse::<usize>().is_ok_and(|n| n <= novo))
                .map(|(_, r)| r.to_string())
            else {
                return true;
            };
            let magia = resto.strip_prefix("Magia de ").and_then(|r| r.split_once(" círculo: "));
            chegou.push(magia.map_or(resto.as_str(), |(_, m)| m).to_string());
            if let Some((circulo, m)) = magia.filter(|_| sabe_magia) {
                magias.push(json!([circulo, m, c[1]]));
                return false;
            }
            c[0] = resto.into();
            true
        });
    }
    if let Some(lista) = f["magia"].get_mut("lista").and_then(Value::as_array_mut) {
        lista.extend(magias);
    }
    if chegou.iter().any(|n| n == "Resiliência Dracônica") {
        f["pv"] = (inteiro(f, "pv") + 3).into();
        f["pvNivel"] = (inteiro(f, "pvNivel") + 1).into();
        if !f["regras"].is_object() {
            f["regras"] = json!({});
        }
        if f["regras"]["ca"].is_null() {
            f["regras"]["ca"] = "CAR".into();
            if texto(f, "caNota").starts_with("Sem armadura") {
                f["ca"] = (inteiro(f, "ca") + car).into();
            }
        }
    }
    let dados = match novo {
        ..5 => 1,
        5..11 => 2,
        11..17 => 3,
        _ => 4,
    };
    for a in f["ataques"].as_array_mut().into_iter().flatten().filter(|a| a[0].as_str().is_some_and(|n| n.starts_with("Sopro "))) {
        let Some((antes, tipo)) = a[2].as_str().and_then(|d| d.split_once("d10 ")).map(|(n, t)| (n.to_string(), t.to_string())) else { continue };
        if antes != dados.to_string() {
            a[2] = format!("{dados}d10 {tipo}").into();
            chegou.push(format!("{} com {dados}d10", a[0].as_str().unwrap_or("")));
        }
        if let Some((comeco, fim)) = a[3].as_str().and_then(|n| n.split_once("CD ")).and_then(|(c, r)| Some((c.to_string(), r.split_once(':')?.1.to_string()))) {
            a[3] = format!("{comeco}CD {}:{fim}", 8 + proficiencia(novo) + con).into();
        }
    }
    chegou
}
fn modificador_da(f: &Value, atributo: &str) -> i32 {
    (f["atributos"][atributo].as_f64().unwrap_or(10.0) as i32 - 10).div_euclid(2)
}
