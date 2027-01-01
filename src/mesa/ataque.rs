//! Ataque com alvo: rola, compara com a CA e já tira (ou devolve) a vida de quem foi escolhido.
//! A CA e os PV das criaturas ficam aqui: o jogador só fica sabendo se acertou e quanto causou.

use super::{magia::Conjurada, *};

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
    /// Cura fora da luta: o personagem que recebe.
    pub recebe: Option<Id>,
    /// Magia fora da luta: os personagens em quem ela cai.
    pub gente: Vec<Id>,
    /// O alvo resiste antes de sofrer. Só vale sem teste de ataque.
    pub salva: Option<Salva>,
    /// O que a magia deixa em quem ela pega.
    pub marca: Option<Marca>,
    /// De onde sai um golpe que não é magia: "acao" ou "bonus".
    pub gasta: String,
    /// O golpe é uma magia da ficha: gasta o espaço, se sair.
    pub conjuro: Option<Conjuro>,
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
    /// Para todos: a magia que não rola dano.
    pub noticia: Option<String>,
}

struct Alvo {
    participante: Option<Id>,
    pessoa: Option<Id>,
    parte: f64,
    nome: String,
    ca: i32,
}

fn rolar_efeito(texto: &str, critico: bool, dado: Dado) -> Option<dados::Rolagem> {
    dados::rolar(texto, Modo::Normal, critico, dado).or_else(|| {
        let n: i32 = texto.trim().split(|c: char| !c.is_ascii_digit()).next()?.parse().ok()?;
        Some(dados::Rolagem { detalhe: n.to_string(), total: n, natural: None })
    })
}

fn nome_do_golpe(nome: &str) -> String {
    nome.chars().filter(|c| !c.is_control()).take(120).collect()
}

impl Nucleo {
    /// O bônus de ataque já com o peso da exaustão de quem ataca.
    fn bonus_do_golpe(&self, ataque: &Ataque) -> Option<i32> {
        let cansaco = ataque.personagem.and_then(|id| self.doc("personagem", id)).map_or(0, Self::cansaco);
        ataque.bonus.map(|b| (b + cansaco).clamp(-99, 99))
    }

    /// Sem alvo, dentro ou fora da luta: rola o ataque e o dano de uma vez. O 20 já dobra os dados.
    fn golpe_solto(&self, quem: Papel, ataque: Ataque, dado: Dado) -> Result<Golpe, &'static str> {
        let mut golpe = Golpe::default();
        match (ataque.personagem, ataque.participante) {
            (Some(id), _) => golpe.como = texto(self.conferir_dono(quem, id)?, "nome").into(),
            (None, Some(id)) if quem == Papel::Mestre => {
                let mut k = self.combate().ok_or("sem_combate")?;
                let p = k.um(id)?;
                (golpe.como, golpe.secreto) = (p.nome_publico().to_string(), p.oculto);
            }
            _ => return Err(SEM_PERMISSAO),
        }
        let nome = nome_do_golpe(&ataque.nome);
        let mut critico = ataque.critico;
        if let Some(bonus) = self.bonus_do_golpe(&ataque) {
            let r = dados::rolar(&format!("1d20{bonus:+}"), ataque.modo, false, dado).ok_or("dados_invalidos")?;
            critico = r.natural == Some(20);
            let como_foi = if critico { ": crítico!" } else { "" };
            golpe.rolagens.push((format!("{nome}{como_foi}"), r));
        }
        let efeito = if ataque.cura { "cura" } else { "dano" };
        if let Some(r) = rolar_efeito(&ataque.efeito, critico, dado) {
            golpe.rolagens.push((format!("{nome}: {efeito}"), r));
        }
        if golpe.rolagens.is_empty() { Err("dados_invalidos") } else { Ok(golpe) }
    }

    pub fn atacar(&mut self, quem: Papel, ataque: Ataque, dado: Dado) -> Result<Golpe, &'static str> {
        let (gasta, com, arma) = ataque.conjuro.as_ref().map_or_else(|| (ataque.gasta.clone(), nome_do_golpe(&ataque.nome).to_string(), true), |c| (c.gasta.clone(), c.nome.clone(), false));
        let pessoa = ataque.personagem;
        let golpe = self.desferir(quem, ataque, dado)?;
        self.usou(pessoa, &gasta, &com, arma);
        Ok(golpe)
    }
    fn desferir(&mut self, quem: Papel, mut ataque: Ataque, dado: Dado) -> Result<Golpe, &'static str> {
        let conjurada = match (ataque.conjuro.take(), ataque.personagem) {
            (Some(c), Some(id)) => Some(self.conferir_conjuro(quem, id, &c)?),
            _ => None,
        };
        if let Some(c) = conjurada.as_ref().filter(|c| !c.dizer.is_empty() && !ataque.efeito.trim().is_empty()) {
            ataque.nome = format!("{} ({})", nome_do_golpe(&ataque.nome), c.dizer);
        }
        let marca = ataque.marca.take().filter(|_| conjurada.is_some());
        let alvos = self.alvos_de(quem, &ataque)?;
        if alvos.is_empty() && (!ataque.cura || ataque.recebe.is_none()) && (quem != Papel::Mestre || ataque.efeito.trim().is_empty()) {
            // Jogador sem alvo não ataca: nada é rolado. O mestre pode rolar solto.
            self.conferir_dono(quem, ataque.personagem.ok_or(SEM_PERMISSAO)?)?;
            return Err("sem_alvo");
        }
        if alvos.is_empty() {
            let mut golpe = self.golpe_solto(quem, ataque, dado)?;
            self.gastar(conjurada.as_ref(), &mut golpe);
            return Ok(golpe);
        }
        let (como, secreto) = self.quem_ataca(quem, &ataque)?;
        let mut golpe = Golpe { como, secreto: secreto || self.tem_oculto(&alvos), ..Default::default() };
        // A concentração antiga acaba antes de a nova deixar a sua marca. Errar também gasta.
        let pegou = self.golpear(&ataque, &alvos, &mut golpe, conjurada.as_ref(), dado)?;
        self.gastar(conjurada.as_ref(), &mut golpe);
        let Some(c) = conjurada else { return Ok(golpe) };
        let magia = c.magia.as_str();
        let mut dizer = vec![];
        for (a, pegou) in alvos.iter().zip(&pegou) {
            let salvou = ataque.salva.is_some() && ataque.bonus.is_none();
            let fica = marca.as_ref().filter(|_| *pegou).map(|m| self.marcar(a.pessoa, a.participante, m, magia, c.personagem, c.concentra, dado)).unwrap_or_default();
            dizer.push(match (salvou, *pegou, fica.is_empty()) {
                (true, false, _) => format!("{} resistiu", a.nome),
                (true, true, true) => format!("{} não resistiu", a.nome),
                (_, _, false) => format!("{} {fica}", a.nome),
                _ => String::new(),
            });
        }
        dizer.retain(|d| !d.is_empty());
        if ataque.efeito.trim().is_empty() {
            let nomes: Vec<String> = alvos.iter().map(|a| if a.pessoa == Some(c.personagem) { "si".into() } else { a.nome.clone() }).collect();
            let fim = if dizer.is_empty() { String::new() } else { format!(": {}", dizer.join(", ")) };
            let t = format!("{} conjura {magia} em {} {}", golpe.como, em_lista(&nomes), c.dizer).trim_end().to_string() + &fim + &golpe.resumo;
            golpe.resumo = String::new();
            if golpe.secreto { golpe.avisos.push(t) } else { golpe.noticia = Some(t) }
        } else if marca.is_some() && !dizer.is_empty() {
            golpe.resumo += &format!(". {}", dizer.join(", "));
        }
        Ok(golpe)
    }

    /// O espaço vai embora ao conjurar.
    fn gastar(&mut self, conjurada: Option<&Conjurada>, golpe: &mut Golpe) {
        if let Some(m) = conjurada.and_then(|c| self.conjurar(c)) {
            golpe.resumo += &format!(". A concentração em {m} acabou");
        }
    }
    fn quem_ataca(&self, quem: Papel, ataque: &Ataque) -> Result<(String, bool), &'static str> {
        match (ataque.personagem, ataque.participante) {
            (Some(id), _) => Ok((texto(self.conferir_dono(quem, id)?, "nome").into(), false)),
            (None, Some(id)) if quem == Papel::Mestre => {
                let mut k = self.combate().ok_or("sem_combate")?;
                let p = k.um(id)?;
                Ok((self.nome_publico_de(p), p.oculto))
            }
            _ => Err(SEM_PERMISSAO),
        }
    }
    fn nome_publico_de(&self, p: &Participante) -> String {
        if p.personagem.is_some() { self.nome_de(p) } else { p.nome_publico().to_string() }
    }
    fn tem_oculto(&self, alvos: &[Alvo]) -> bool {
        self.combate().is_some_and(|k| k.participantes.iter().any(|p| p.oculto && alvos.iter().any(|a| a.participante == Some(p.id))))
    }

    /// Em quem o golpe cai. Vazio: ninguém foi escolhido.
    fn alvos_de(&self, quem: Papel, ataque: &Ataque) -> Result<Vec<Alvo>, &'static str> {
        let mut alvos: Vec<Alvo> = vec![];
        if ataque.alvos.is_empty() {
            let gente = if ataque.gente.is_empty() { ataque.recebe.filter(|_| ataque.cura).into_iter().collect() } else { ataque.gente.clone() };
            // Fora da luta ninguém fere ninguém: isso o mestre resolve.
            if quem != Papel::Mestre && !gente.is_empty() && !ataque.cura && !ataque.efeito.trim().is_empty() {
                return Err("sem_alvo");
            }
            for id in gente {
                // O jogador só alcança quem ele vê no grupo.
                let p = self.doc("personagem", id).filter(|p| quem == Papel::Mestre || !texto(p, "dono").is_empty()).ok_or(INEXISTENTE)?;
                if !alvos.iter().any(|a| a.pessoa == Some(id)) {
                    alvos.push(Alvo { participante: None, pessoa: Some(id), parte: 1.0, nome: texto(p, "nome").into(), ca: Self::ca_de(p) });
                }
            }
        } else {
            let k = self.combate().filter(|k| k.rodada > 0).ok_or("sem_combate")?;
            for (id, parte) in &ataque.alvos {
                let p = k.participantes.iter().find(|p| p.id == *id && (quem == Papel::Mestre || !p.oculto)).ok_or(INEXISTENTE)?;
                let ca = p.personagem.and_then(|x| self.doc("personagem", x)).map_or_else(|| Self::ca_da_criatura(p), Self::ca_de);
                if !alvos.iter().any(|a| a.participante == Some(*id)) {
                    let parte = if *parte > 0.0 && *parte <= 2.0 { *parte } else { 1.0 };
                    alvos.push(Alvo { participante: Some(*id), pessoa: p.personagem, parte, nome: self.nome_publico_de(p), ca });
                }
            }
        }
        if alvos.len() > ALVOS_DE_UMA_VEZ { Err("pedido_invalido") } else { Ok(alvos) }
    }

    /// Rola, fere e cura. Devolve, na ordem dos alvos, em quem a magia pegou.
    fn golpear(&mut self, ataque: &Ataque, alvos: &[Alvo], golpe: &mut Golpe, conjurada: Option<&Conjurada>, dado: Dado) -> Result<Vec<bool>, &'static str> {
        let nome = nome_do_golpe(&ataque.nome);
        let quanto = if ataque.cura { "PV recuperados por" } else { "de dano em" };
        // Metade arredonda para baixo, como no livro. Dardos divididos (um terço, um quarto) vão ao mais perto, para a soma fechar.
        let quantia = |r: &dados::Rolagem, parte: f64| {
            let n = f64::from(r.total.clamp(0, 9_999)) * parte;
            (if (parte * 2.0).fract() == 0.0 { n } else { n.round() }) as i32
        };
        let so_marca = ataque.efeito.trim().is_empty() && conjurada.is_some();
        let (mut resumo, mut aplicar, mut pegou) = (vec![], vec![], vec![]);
        if let Some(bonus) = self.bonus_do_golpe(ataque) {
            for a in alvos {
                let r = dados::rolar(&format!("1d20{bonus:+}"), ataque.modo, false, dado).ok_or("dados_invalidos")?;
                // 20 sempre acerta, 1 sempre erra. Sem CA anotada, quem decide é o mestre: conta como acerto.
                let critico = r.natural == Some(20);
                let acertou = critico || (r.natural != Some(1) && (a.ca <= 0 || r.total >= a.ca));
                let como_foi = if critico { "crítico!" } else if acertou { "acertou" } else { "errou" };
                golpe.rolagens.push((format!("{nome} em {}: {como_foi}", a.nome), r));
                pegou.push(acertou);
                let efeito = if acertou { rolar_efeito(&ataque.efeito, critico, dado) } else { None };
                resumo.push(match efeito {
                    Some(r) => {
                        let n = quantia(&r, a.parte);
                        golpe.rolagens.push((format!("{nome}: {n} {quanto} {}", a.nome), r));
                        aplicar.push((a, n, critico));
                        format!("{}: {como_foi}, {n}", a.nome)
                    }
                    None => format!("{}: {como_foi}", a.nome),
                });
            }
        } else {
            let salva = ataque.salva.as_ref().filter(|s| !ataque.cura && s.cd > 0);
            let k = self.combate();
            for a in alvos {
                let criatura = k.as_ref().and_then(|k| k.participantes.iter().find(|p| a.pessoa.is_none() && Some(p.id) == a.participante));
                let (passou, total) = salva.map_or((false, 0), |s| self.resistir(a.pessoa, criatura, s, dado));
                if let Some(s) = salva {
                    let como_foi = if passou { "passou" } else { "não passou" };
                    golpe.avisos.push(format!("{}: {total} na salvaguarda de {}, CD {}: {como_foi}", a.nome, s.atributo, s.cd));
                }
                pegou.push(!passou);
            }
            if !so_marca {
                let r = rolar_efeito(&ataque.efeito, ataque.critico, dado).ok_or("dados_invalidos")?;
                for (a, pegou) in alvos.iter().zip(&pegou) {
                    let metade = salva.is_some_and(|s| s.metade);
                    let n = if *pegou { quantia(&r, a.parte) } else if metade { quantia(&r, a.parte * 0.5) } else { 0 };
                    let resistiu = if *pegou { "" } else { " (resistiu)" };
                    resumo.push(format!("{n} {quanto} {}{resistiu}", a.nome));
                    aplicar.push((a, n, ataque.critico));
                }
                golpe.rolagens.push((format!("{nome}: {}", resumo.join(", ")), r));
            }
        }
        golpe.resumo = resumo.join(". ");
        for (a, n, critico) in aplicar {
            let Some(id) = a.participante else {
                let pessoa = a.pessoa.ok_or(INEXISTENTE)?;
                if ataque.cura { self.curar(pessoa, n) } else { golpe.avisos.extend(self.ferir(pessoa, n, critico)) }
                continue;
            };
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
        Ok(pegou)
    }
}

/// "Ana, Bia e Caio".
fn em_lista(nomes: &[String]) -> String {
    match nomes {
        [] => String::new(),
        [um] => um.clone(),
        [v @ .., fim] => format!("{} e {fim}", v.join(", ")),
    }
}
