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

    /// Os dados de vida da ficha, na ordem em que se gastam: “3d8”, ou “3d8 + 2d6” com duas classes.
    fn dados_de_vida(p: &Value) -> Vec<u32> {
        let par = |t: &str| t.split_once('d').and_then(|(q, l)| Some((q.trim().parse::<usize>().ok()?, l.trim().parse::<u32>().ok()?)));
        texto(&p["ficha"], "dv").split('+').filter_map(par).flat_map(|(q, l)| vec![l.clamp(2, 100); q.min(40)]).collect()
    }

    /// Rola até `quantos` dados de vida, um por um, e para quando a vida enche.
    /// Cada dado soma a Constituição e devolve ao menos 1 PV.
    pub(super) fn usar_dados_de_vida(&mut self, id: Id, quantos: usize, dado: Dado) -> Option<Rolagem> {
        let p = self.doc("personagem", id).filter(|p| !Self::morto(p))?;
        let (con, falta, gastos) = (Self::modificador(p, "CON"), Self::pv_max(p) - Self::pv(p), inteiro(p, "dados_gastos").max(0));
        let (mut total, mut puro, mut rolados): (i32, i32, Vec<(u32, Vec<String>)>) = (0, 0, vec![]);
        let mut usados = 0;
        for lados in Self::dados_de_vida(p).into_iter().skip(gastos as usize).take(quantos) {
            if total >= falta {
                break;
            }
            let n = dado(lados);
            total += (n as i32 + con).max(1);
            puro += n as i32 + con;
            usados += 1;
            match rolados.last_mut() {
                Some((l, v)) if *l == lados => v.push(n.to_string()),
                _ => rolados.push((lados, vec![n.to_string()])),
            }
        }
        if usados == 0 {
            return None;
        }
        let mut detalhe = rolados.iter().map(|(l, v)| format!("{}d{l} [{}]", v.len(), v.join(", "))).collect::<Vec<_>>().join(" + ");
        if con != 0 {
            detalhe += &format!(" {} {}", if con < 0 { '−' } else { '+' }, (con * usados).abs());
        }
        if total != puro {
            detalhe += ", mínimo 1 por dado";
        }
        // Traço do antecedente Robusto.
        if lista(&p["ficha"], "caracteristicas").iter().any(|c| c[0] == "Mesa Farta") {
            let prof = inteiro(&p["ficha"], "prof").clamp(0, 10);
            total += prof;
            detalhe += &format!(" + {prof} da Mesa Farta");
        }
        self.curar(id, total);
        self.mudar("personagem", id, |p| p["dados_gastos"] = (gastos + usados).into());
        Some(Rolagem { detalhe, total, natural: None })
    }

    /// Voltam os recursos, e quem está ferido já rola os dados de vida.
    pub(super) fn descanso_curto(&mut self, id: Id, dado: Dado) -> Resposta {
        let p = self.doc("personagem", id).ok_or(INEXISTENTE)?;
        if Self::pv(p) == 0 {
            return Err("caido");
        }
        if inteiro(p, "curtos") >= CURTOS {
            return Err("sem_descanso_curto");
        }
        let nome = texto(p, "nome").to_string();
        self.mudar("personagem", id, |p| {
            p["curtos"] = (inteiro(p, "curtos") + 1).into();
            let recursos = lista(&p["ficha"], "recursos").to_vec();
            for r in recursos {
                let (nome, volta) = (r[0].as_str().unwrap_or(""), r[2].as_str().unwrap_or(""));
                let gasto = p["gastos"][nome].as_i64().unwrap_or(0);
                if gasto > 0 && volta.contains("curto") {
                    p["gastos"][nome] = if volta.starts_with("1 no curto") { gasto - 1 } else { 0 }.into();
                }
            }
        });
        self.passar_tempo(id, 60);
        let rolagem = self.usar_dados_de_vida(id, usize::MAX, dado).map(|r| (nome, "Dados de vida do descanso curto".into(), r));
        Ok(Feito { rolagem, ..Default::default() })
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
            p["fome"] = fome.into();
        });
        self.acordar(id);
        self.tirar_condicao(id, CONCENTRANDO);
        self.passar_tempo(id, 8 * 60);
        // O que é passageiro não atravessa uma noite de sono.
        for c in PASSAGEIRAS {
            self.tirar_condicao(id, c);
        }
        let piorou = i32::from(!d.bebeu) + i32::from(fome >= DIAS_SEM_COMER);
        let agora = if d.comeu && d.bebeu { antes - 1 } else { antes + piorou };
        let mut avisos = self.por_exaustao(id, agora);
        if avisos.is_empty() && piorou > 0 {
            avisos.push(format!("{nome} está com exaustão {agora}"));
        }
        Ok(Feito { avisos, ..Default::default() })
    }
}
