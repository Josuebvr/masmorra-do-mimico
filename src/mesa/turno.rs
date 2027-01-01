//! O que quem está na vez já usou: a ação, a ação bônus e quantos ataques fez.
//! É só uma anotação para a tela: quem decide o que vale é a mesa, então nada aqui barra ninguém.

use super::*;

impl Nucleo {
    /// Anota depois que a coisa aconteceu. Fora da vez é reação, e não conta.
    pub(super) fn usou(&mut self, personagem: Option<Id>, gasta: &str, com: &str, golpe: bool) {
        let Some(mut k) = self.combate().filter(|k| k.rodada > 0 && personagem.is_some() && k.personagem_da_vez() == personagem) else { return };
        let com: String = com.chars().take(60).collect();
        match gasta {
            "acao" => {
                k.golpes += u32::from(golpe);
                k.acao = com;
            }
            "bonus" => k.bonus = com,
            _ => return,
        }
        self.guardar_combate(Some(k));
    }

    /// Quem joga marca o que fez, ou libera de novo com `com` vazio. `recurso` gasta um uso da ficha junto.
    pub fn marcar_turno(&mut self, quem: Papel, qual: &str, com: &str, recurso: Option<String>) -> Resposta {
        let mut k = self.combate().filter(|k| k.rodada > 0).ok_or("sem_combate")?;
        let id = k.personagem_da_vez().ok_or(SEM_PERMISSAO)?;
        let p = self.conferir_dono(quem, id)?;
        let nome = texto(p, "nome").to_string();
        let com: String = com.trim().chars().filter(|c| !c.is_control()).take(60).collect();
        if let Some(r) = &recurso {
            let total = lista(&p["ficha"], "recursos").iter().find(|x| x[0] == r.as_str()).and_then(|x| x[1].as_i64()).ok_or(INEXISTENTE)?;
            let gasto = p["gastos"][r.as_str()].as_i64().unwrap_or(0);
            if gasto >= total {
                return Err("sem_uso");
            }
            self.mudar("personagem", id, |p| {
                if !p["gastos"].is_object() {
                    p["gastos"] = json!({});
                }
                p["gastos"][r.as_str()] = (gasto + 1).into();
            });
        }
        match qual {
            "acao" => (k.acao, k.golpes) = (com.clone(), 0),
            "bonus" => k.bonus = com.clone(),
            _ => return Err("pedido_invalido"),
        }
        self.guardar_combate(Some(k));
        let noticia = match (com.as_str(), recurso) {
            ("", Some(r)) => Some(format!("{nome} usa {r}")),
            ("", None) => None,
            _ if qual == "acao" => Some(format!("{nome} usa a ação: {com}")),
            _ => Some(format!("{nome} usa {com}")),
        };
        Ok(Feito { noticia, ..Default::default() })
    }
}
