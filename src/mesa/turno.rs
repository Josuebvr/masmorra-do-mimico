//! O que quem está na vez já usou: a ação, a ação bônus e quantos ataques fez.
//! Aqui entra o que não é ataque nem magia: esquivar, ajudar, um poder da classe. Quem confere é o juiz (`juiz.rs`).

use super::*;

const SURTO: &str = "Surto de Ação";
const ESQUIVAR: &str = "Esquivar";

impl Nucleo {
    /// Quem joga marca o que fez. `com` vazio libera de novo: só o mestre, ou o Surto de Ação. `recurso` gasta um uso da ficha.
    pub fn marcar_turno(&mut self, quem: Papel, qual: &str, com: &str, recurso: Option<String>) -> Resposta {
        let k = self.combate().filter(|k| k.rodada > 0).ok_or("sem_combate")?;
        let (vez, mestre) = (k.vez, quem == Papel::Mestre);
        let eu = k.participantes.iter().find(|p| p.id == vez).ok_or(INEXISTENTE)?;
        let nome = match eu.personagem {
            Some(id) => texto(self.conferir_dono(quem, id)?, "nome").to_string(),
            None if mestre => eu.nome_publico().to_string(),
            None => return Err(SEM_PERMISSAO),
        };
        let (personagem, oculto) = (eu.personagem, eu.oculto);
        let com: String = com.trim().chars().filter(|c| !c.is_control()).take(60).collect();
        if !["acao", "bonus"].contains(&qual) {
            return Err("pedido_invalido");
        }
        let surto = recurso.as_deref() == Some(SURTO);
        if surto && (k.surto || qual != "acao") {
            return Err("sem_uso");
        }
        if com.is_empty() && !surto && !mestre {
            return Err("so_o_mestre_libera");
        }
        if self.confere_regras() && !com.is_empty() && !surto {
            // Quem já fez um dos dois ataques não troca o outro por uma ação diferente.
            self.conferir_gasto(&k, vez, qual, false)?;
        } else if surto && self.parado(eu) {
            return Err("caido_nao_age");
        }
        if let Some(r) = &recurso {
            self.gastar_uso(personagem.ok_or(INEXISTENTE)?, r)?;
        }
        let mut k = self.combate().ok_or("sem_combate")?;
        match qual {
            "acao" => (k.acao, k.golpes) = (if surto { String::new() } else { com.clone() }, 0),
            _ => k.bonus = com.clone(),
        }
        k.surto |= surto;
        if com == ESQUIVAR && !k.esquivam.contains(&vez) {
            k.esquivam.push(vez);
        }
        self.guardar_combate(Some(k));
        let noticia = match (com.as_str(), recurso) {
            (_, Some(r)) if surto || com.is_empty() => Some(format!("{nome} usa {r}")),
            ("", _) => None,
            _ if qual == "acao" => Some(format!("{nome} usa a ação: {com}")),
            _ => Some(format!("{nome} usa {com}")),
        };
        Ok(Feito { noticia: noticia.filter(|_| !oculto), ..Default::default() })
    }
}
