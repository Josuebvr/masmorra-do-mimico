//! Descansos, comida e exaustão, como no SRD 5.2. Entre dois descansos longos cabem dois curtos.
//! Quem não bebe ganha um nível de exaustão no mesmo dia; quem não come, do quinto dia em diante.

use super::*;

pub(super) const EXAUSTO: &str = "Exausto";
const CURTOS: i32 = 2;
const DIAS_SEM_COMER: i32 = 5;
const MORRE_DE_CANSACO: i32 = 6;

#[derive(Deserialize, Debug)]
#[serde(default)]
pub struct Diaria {
    /// O que sai da bolsa, o que sobra e volta para ela, e quanto custou em peças de cobre.
    pub tirar: Vec<String>,
    pub por: Vec<String>,
    pub custo: i64,
    pub comeu: bool,
    pub bebeu: bool,
}
impl Default for Diaria {
    fn default() -> Self {
        Diaria { tirar: vec![], por: vec![], custo: 0, comeu: true, bebeu: true }
    }
}

impl Nucleo {
    pub(super) fn exaustao(p: &Value) -> i32 {
        inteiro(p, "exaustao").clamp(0, MORRE_DE_CANSACO)
    }
    /// Cada nível tira 2 de todo teste de d20.
    pub(super) fn cansaco(p: &Value) -> i32 {
        -2 * Self::exaustao(p)
    }
    /// O número manda, e a condição acompanha para aparecer nas listas.
    pub(super) fn por_exaustao(&mut self, id: Id, n: i32) -> Vec<String> {
        let n = n.clamp(0, MORRE_DE_CANSACO);
        let Some(p) = self.doc("personagem", id) else { return vec![] };
        let nome = texto(p, "nome").to_string();
        let marcado = textos(p, "condicoes").iter().any(|c| c == EXAUSTO);
        self.mudar("personagem", id, |p| p["exaustao"] = n.into());
        if marcado != (n > 0) {
            self.trocar_condicao(id, EXAUSTO);
        }
        if n < MORRE_DE_CANSACO {
            return vec![];
        }
        self.mudar("personagem", id, |p| {
            p["ferimento"] = Self::pv_max(p).into();
            p["falhas"] = 3.into();
        });
        vec![format!("{nome} morreu de exaustão")]
    }

    pub(super) fn descanso_curto(&mut self, id: Id) -> Resposta {
        let p = self.doc("personagem", id).ok_or(INEXISTENTE)?;
        if Self::pv(p) == 0 {
            return Err("caido");
        }
        if inteiro(p, "curtos") >= CURTOS {
            return Err("sem_descanso_curto");
        }
        self.mudar("personagem", id, |p| {
            p["curtos"] = (inteiro(p, "curtos") + 1).into();
            p["respiro"] = true.into();
            let recursos = lista(&p["ficha"], "recursos").to_vec();
            for r in recursos {
                let (nome, volta) = (r[0].as_str().unwrap_or(""), r[2].as_str().unwrap_or(""));
                let gasto = p["gastos"][nome].as_i64().unwrap_or(0);
                if gasto > 0 && volta.contains("curto") {
                    p["gastos"][nome] = if volta.starts_with("1 no curto") { gasto - 1 } else { 0 }.into();
                }
            }
        });
        Ok(Feito::default())
    }

    pub(super) fn descanso_longo(&mut self, id: Id, d: Diaria) -> Resposta {
        let p = self.doc("personagem", id).ok_or(INEXISTENTE)?;
        if Self::morto(p) {
            return Ok(Feito::default());
        }
        let nome = texto(p, "nome").to_string();
        let (antes, fome) = (Self::exaustao(p), if d.comeu { 0 } else { inteiro(p, "fome").max(0) + 1 });
        if !d.tirar.is_empty() || !d.por.is_empty() || d.custo != 0 {
            self.trocar_na_bolsa(id, d.por, d.tirar, -d.custo.max(0))?;
        }
        self.mudar("personagem", id, |p| {
            p["gastos"] = json!({});
            for campo in ["ferimento", "temporarios", "dados_gastos", "curtos"] {
                p[campo] = 0.into();
            }
            p["respiro"] = false.into();
            p["fome"] = fome.into();
        });
        self.acordar(id);
        let piorou = i32::from(!d.bebeu) + i32::from(fome >= DIAS_SEM_COMER);
        let agora = if d.comeu && d.bebeu { antes - 1 } else { antes + piorou };
        let mut avisos = self.por_exaustao(id, agora);
        if avisos.is_empty() && piorou > 0 {
            avisos.push(format!("{nome} está com exaustão {agora}"));
        }
        Ok(Feito { avisos, ..Default::default() })
    }
}
