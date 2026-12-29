//! Ataque com alvo: rola, compara com a CA e já tira (ou devolve) a vida de quem foi escolhido.
//! A CA e os PV das criaturas ficam aqui: o jogador só fica sabendo se acertou e quanto causou.

use super::*;

const ALVOS_DE_UMA_VEZ: usize = 30;

#[derive(Deserialize, Default, Debug)]
#[serde(default)]
pub struct Ataque {
    /// Quem ataca: um personagem ou, para o mestre, alguém da luta.
    pub personagem: Option<Id>,
    pub participante: Option<Id>,
    pub nome: String,
    /// Sem bônus não há teste de ataque: o efeito vale direto, com os mesmos dados para todos.
    pub bonus: Option<i32>,
    /// `2d6+3 cortante`, ou um número só.
    pub efeito: String,
    pub cura: bool,
    pub critico: bool,
    pub modo: Modo,
    /// Número na luta e quanto do efeito a pessoa leva: 0,5 se resistiu, 2 se é vulnerável.
    pub alvos: Vec<(Id, f64)>,
}

#[derive(Default, Debug)]
pub struct Golpe {
    pub como: String,
    /// Tem alguém oculto no meio: só o mestre pode ler.
    pub secreto: bool,
    pub rolagens: Vec<(String, dados::Rolagem)>,
    pub avisos: Vec<String>,
    /// Para quem atacou.
    pub resumo: String,
}

fn rolar_efeito(texto: &str, critico: bool, dado: Dado) -> Option<dados::Rolagem> {
    dados::rolar(texto, Modo::Normal, critico, dado).or_else(|| {
        let n: i32 = texto.trim().split(|c: char| !c.is_ascii_digit()).next()?.parse().ok()?;
        Some(dados::Rolagem { detalhe: n.to_string(), total: n, natural: None })
    })
}

impl Nucleo {
    pub fn atacar(&mut self, quem: Papel, ataque: Ataque, dado: Dado) -> Result<Golpe, &'static str> {
        let k = self.combate().filter(|k| k.rodada > 0).ok_or("sem_combate")?;
        let publico = |p: &Participante| if p.personagem.is_some() { self.nome_de(p) } else { p.nome_publico().to_string() };
        let mut golpe = Golpe::default();
        match (ataque.personagem, ataque.participante) {
            (Some(id), _) => golpe.como = texto(self.conferir_dono(quem, id)?, "nome").into(),
            (None, Some(id)) if quem == Papel::Mestre => {
                let p = k.participantes.iter().find(|p| p.id == id).ok_or(INEXISTENTE)?;
                (golpe.como, golpe.secreto) = (publico(p), p.oculto);
            }
            _ => return Err(SEM_PERMISSAO),
        }
        let mut alvos: Vec<(Id, f64, String, i32)> = vec![];
        for (id, parte) in &ataque.alvos {
            let p = k.participantes.iter().find(|p| p.id == *id && (quem == Papel::Mestre || !p.oculto)).ok_or(INEXISTENTE)?;
            let ca = p.personagem.and_then(|x| self.doc("personagem", x)).map_or(&p.ficha["ca"], |x| &x["ficha"]["ca"]);
            golpe.secreto |= p.oculto;
            if !alvos.iter().any(|(i, ..)| i == id) {
                alvos.push((*id, if [0.5, 2.0].contains(parte) { *parte } else { 1.0 }, publico(p), ca.as_f64().unwrap_or(0.0) as i32));
            }
        }
        if alvos.is_empty() || alvos.len() > ALVOS_DE_UMA_VEZ {
            return Err("pedido_invalido");
        }
        let nome: String = ataque.nome.chars().filter(|c| !c.is_control()).take(80).collect();
        let quanto = if ataque.cura { "PV recuperados por" } else { "de dano em" };
        let quantia = |r: &dados::Rolagem, parte: f64| (f64::from(r.total.clamp(0, 9_999)) * parte) as i32;
        let mut resumo = vec![];
        let mut aplicar = vec![];
        if let Some(bonus) = ataque.bonus {
            for (id, parte, alvo, ca) in alvos {
                let r = dados::rolar(&format!("1d20{:+}", bonus.clamp(-99, 99)), ataque.modo, false, dado).ok_or("dados_invalidos")?;
                // 20 sempre acerta, 1 sempre erra. Sem CA anotada, quem decide é o mestre: conta como acerto.
                let critico = r.natural == Some(20);
                let acertou = critico || (r.natural != Some(1) && (ca <= 0 || r.total >= ca));
                let como_foi = if critico { "crítico!" } else if acertou { "acertou" } else { "errou" };
                golpe.rolagens.push((format!("{nome} em {alvo}: {como_foi}"), r));
                let efeito = if acertou { rolar_efeito(&ataque.efeito, critico, dado) } else { None };
                resumo.push(match efeito {
                    Some(r) => {
                        let n = quantia(&r, parte);
                        golpe.rolagens.push((format!("{nome}: {n} {quanto} {alvo}"), r));
                        aplicar.push((id, n, critico));
                        format!("{alvo}: {como_foi}, {n}")
                    }
                    None => format!("{alvo}: {como_foi}"),
                });
            }
        } else {
            let r = rolar_efeito(&ataque.efeito, ataque.critico, dado).ok_or("dados_invalidos")?;
            for (id, parte, alvo, _) in alvos {
                let n = quantia(&r, parte);
                resumo.push(format!("{n} {quanto} {alvo}"));
                aplicar.push((id, n, ataque.critico));
            }
            golpe.rolagens.push((format!("{nome}: {}", resumo.join(", ")), r));
        }
        golpe.resumo = resumo.join(". ");
        for (id, n, critico) in aplicar {
            let ja_caido = self.combate().is_none_or(|mut k| k.um(id).is_ok_and(|p| p.caiu()));
            let acao = if ataque.cura { AcaoCombate::Cura { id, n } } else { AcaoCombate::Dano { id, n, critico } };
            golpe.avisos.extend(self.lutar(acao, dado, 0)?.avisos);
            // Quem atacou vale mais do que o palpite pela vez: pode ter sido uma reação.
            if let Some(mut k) = self.combate().filter(|_| !ja_caido)
                && let Ok(p) = k.um(id)
                && p.personagem.is_none()
                && p.caiu()
            {
                p.derrubado_por = ataque.personagem;
                self.guardar_combate(Some(k));
            }
        }
        Ok(golpe)
    }
}
