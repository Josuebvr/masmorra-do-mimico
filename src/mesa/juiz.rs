//! O juiz da luta: antes de rolar, confere se as regras do SRD 5.2 deixam. Uma ação, uma ação bônus e uma reação
//! por rodada; quem caiu não ataca; a arma só alcança até onde alcança. Recusar não gasta nada.
//! O mestre pode mandar "mesmo assim", ou desligar a conferência nos Ajustes.

use super::*;

/// De onde sai o que se faz agora.
#[derive(Clone, Copy, PartialEq, Debug)]
pub(super) enum Gasto {
    Acao,
    Bonus,
    Reacao,
    Lendaria,
    Nada,
}

/// Até onde um golpe vai, em metros: corpo a corpo, e atirando (perto, longe).
#[derive(Clone, Copy, PartialEq, Debug, Default)]
pub(super) struct Alcance {
    pub corpo: Option<f64>,
    pub tiro: Option<(f64, f64)>,
}

/// O que as regras dizem de um golpe antes de rolar.
#[derive(Debug)]
pub(super) struct Juizo {
    /// Quem ataca, na luta, e o que gasta.
    pub gasto: Option<(Id, Gasto)>,
    /// Conta como um dos ataques da ação.
    pub golpe: bool,
    /// Um por alvo, na mesma ordem.
    pub pesos: Vec<Peso>,
    pub critico_desde: u32,
    /// O dano extra de uma vez por turno, que entra no golpe que acabou de acertar.
    pub furtivo: bool,
}

/// O que pesa no teste de ataque contra um alvo.
#[derive(Default, Debug)]
pub(super) struct Peso {
    pub favor: Vec<&'static str>,
    pub contra: Vec<&'static str>,
    /// Paralisado ou inconsciente, de perto: se acertar, é crítico.
    pub certeiro: bool,
}
impl Peso {
    /// Vantagem e desvantagem se anulam, não importa quantas.
    pub fn modo(&self, pedido: Modo) -> Modo {
        let favor = pedido == Modo::Vantagem || !self.favor.is_empty();
        let contra = pedido == Modo::Desvantagem || !self.contra.is_empty();
        match (favor, contra) {
            (true, false) => Modo::Vantagem,
            (false, true) => Modo::Desvantagem,
            _ => Modo::Normal,
        }
    }
    /// " (vantagem: alvo caído)", ou nada.
    pub fn dizer(&self, pedido: Modo) -> String {
        match self.modo(pedido) {
            Modo::Vantagem if !self.favor.is_empty() => format!(" (vantagem: {})", self.favor.join(", ")),
            Modo::Desvantagem if !self.contra.is_empty() => format!(" (desvantagem: {})", self.contra.join(", ")),
            _ => String::new(),
        }
    }
}

const TIPOS_DE_DANO: [&str; 13] =
    ["ácid", "contundent", "cortant", "elétric", "energia", "fogo", "frio", "necrótic", "perfurant", "psíquic", "radiant", "trovejant", "venen"];
/// Armas de corpo a corpo que não se arremessam. Sem nota na ficha, valem 1,5 m.
const DE_PERTO: [&str; 15] =
    ["espada", "cimitarra", "rapieira", "maça", "mangual", "cajado", "clava", "picareta", "porrete", "foice", "montante", "desarmado", "garra", "mordida", "pancada"];
const DE_HASTE: [&str; 5] = ["alabarda", "glaive", "chicote", "pique", "lança de montaria"];

/// Os tipos de dano escritos num texto: "1d8+3 cortante" é `cortant`.
fn tipos_em(t: &str) -> BTreeSet<&'static str> {
    let t = t.to_lowercase();
    let palavras: Vec<&str> = t.split(|c: char| !c.is_alphabetic()).collect();
    TIPOS_DE_DANO.into_iter().filter(|tipo| palavras.iter().any(|p| p.starts_with(tipo))).collect()
}
/// O que alguém sofre de cada tipo: 0, 0,5, 1 ou 2. "Resistente a fogo. Imune a veneno", ou só "Fogo, Veneno".
fn quanto_sofre(defesas: &str, tipo: &str) -> f64 {
    let (mut resiste, mut imune, mut fraco) = (false, false, false);
    for frase in defesas.to_lowercase().split(['.', ';', '\n']) {
        // "Vantagem em salvaguardas contra veneno" não é resistência.
        if frase.contains("vantagem") || frase.contains("salvaguarda") {
            continue;
        }
        let mut qual = 'r';
        for palavra in frase.split(|c: char| !c.is_alphabetic()) {
            match palavra {
                p if p.starts_with("imun") => qual = 'i',
                p if p.starts_with("vulner") => qual = 'v',
                p if p.starts_with("resist") => qual = 'r',
                p if p.starts_with(tipo) => match qual {
                    'i' => imune = true,
                    'v' => fraco = true,
                    _ => resiste = true,
                },
                _ => {}
            }
        }
    }
    match (imune, resiste, fraco) {
        (true, ..) => 0.0,
        (_, true, false) => 0.5,
        (_, false, true) => 2.0,
        _ => 1.0,
    }
}

/// "alcance 1,5 m ou distância 9/36 m", "Arremesso, 6/18 m", "24/96 m". Sem nada escrito, a arma conhecida vale 1,5 m.
pub(super) fn alcance_de(nome: &str, nota: &str) -> Option<Alcance> {
    let nota = nota.to_lowercase();
    let t: Vec<char> = nota.chars().collect();
    let numero = |mut i: usize| {
        let inicio = i;
        while i < t.len() && (t[i].is_ascii_digit() || (t[i] == ',' && t.get(i + 1).is_some_and(char::is_ascii_digit))) {
            i += 1;
        }
        (t[inicio..i].iter().collect::<String>().replace(',', ".").parse::<f64>().ok(), i)
    };
    let (mut a, mut i) = (Alcance::default(), 0);
    while i < t.len() {
        let (Some(n), fim) = numero(i) else {
            i += 1;
            continue;
        };
        let antes: String = t[i.saturating_sub(12)..i].iter().collect();
        let longe = if t.get(fim) == Some(&'/') { numero(fim + 1) } else { (None, fim) };
        let metros = t.get(longe.1) == Some(&' ') && t.get(longe.1 + 1) == Some(&'m') && !t.get(longe.1 + 2).is_some_and(|c| c.is_alphabetic() && *c != 'e');
        i = longe.1.max(i + 1);
        if !metros {
            continue;
        }
        match longe.0 {
            Some(l) => a.tiro = Some((n, l)),
            None if antes.ends_with("distância ") => a.tiro = Some((n, n)),
            None if antes.ends_with("alcance ") => a.corpo = Some(n),
            None => {}
        }
    }
    if nota.contains("arremesso") && a.tiro.is_some() {
        a.corpo = a.corpo.or(Some(1.5));
    }
    if a == Alcance::default() {
        let nome = nome.to_lowercase();
        let tem = |v: &[&str]| v.iter().any(|x| nome.contains(x));
        a.corpo = if tem(&DE_HASTE) { Some(3.0) } else if tem(&DE_PERTO) { Some(1.5) } else { None };
    }
    (a != Alcance::default()).then_some(a)
}

/// Quantos ataques um texto dá: "realiza dois ataques", "Ataca três vezes".
fn golpes_no_texto(t: &str) -> u32 {
    let t = t.to_lowercase();
    let palavras: Vec<&str> = t.split(|c: char| !c.is_alphanumeric()).filter(|p| !p.is_empty()).collect();
    let vale = |p: &str| ["um", "dois", "três", "quatro", "cinco", "seis"].iter().position(|x| *x == p || (p == "duas" && *x == "dois")).map(|i| i as u32 + 1);
    palavras.windows(2).filter(|d| d[1].starts_with("ataque") || (d[1] == "vezes" && t.contains("ataca"))).filter_map(|d| vale(d[0])).max().unwrap_or(1)
}

/// O teste que o golpe pede de quem o sofre: "Sopro ácido (DES CD 14)" ou "Destreza CD 12: quem passa sofre metade".
pub(super) fn salva_da_linha(nome: &str, nota: &str) -> Option<Salva> {
    let t = format!("{nome} {nota}");
    let i = t.find(" CD ")?;
    let cd = t[i + 4..].split(|c: char| !c.is_ascii_digit()).next()?.parse().ok()?;
    let antes = t[..i].rsplit(|c: char| !c.is_alphabetic()).next()?;
    let atributo = [("FOR", "Força"), ("DES", "Destreza"), ("CON", "Constituição"), ("INT", "Inteligência"), ("SAB", "Sabedoria"), ("CAR", "Carisma")]
        .into_iter()
        .find(|(sigla, inteiro)| antes == *sigla || antes == *inteiro)?;
    Some(Salva { atributo: atributo.0.into(), cd, metade: t.contains("metade") })
}

impl Nucleo {
    /// O mestre pode desligar a conferência nos Ajustes.
    pub(super) fn confere_regras(&self) -> bool {
        self.config("regras").as_bool().unwrap_or(true)
    }

    // ---------- poderes da ficha ----------

    /// Quem tem este poder agora. Os dos níveis seguintes ficam na ficha como "Nível 5 · Nome".
    pub(super) fn tem_poder(&self, p: &Value, nome: &str) -> bool {
        let nivel = self.nivel(p);
        lista(&p["ficha"], "caracteristicas").iter().any(|c| {
            let titulo = c[0].as_str().unwrap_or("");
            let (chegou, titulo) = match titulo.strip_prefix("Nível ").and_then(|t| t.split_once(" · ")) {
                Some((n, t)) => (n.parse::<usize>().is_ok_and(|n| n <= nivel), t),
                None => (true, titulo),
            };
            // O talento do antecedente vem no texto: "Alerta: soma a proficiência…".
            chegou && (titulo == nome || (titulo.starts_with("Talento de ") && c[1].as_str().is_some_and(|t| t.starts_with(&format!("{nome}:")))))
        })
    }
    fn e_da_classe(&self, p: &Value, classes: &[&str], desde: usize) -> bool {
        let nivel = self.nivel(p);
        nivel >= desde && classe::classe_de(&p["ficha"], nivel).is_some_and(|c| classes.iter().any(|x| c.starts_with(x)))
    }
    /// Quantos ataques cabem numa ação de Atacar.
    pub(super) fn golpes_por_acao(&self, p: &Participante) -> u32 {
        let Some(x) = p.personagem.and_then(|id| self.doc("personagem", id)) else {
            return match inteiro(&p.ficha, "golpes") {
                n if n > 0 => n.min(10) as u32,
                _ => golpes_no_texto(texto(&p.ficha, "notas")),
            };
        };
        let guerreiro = |n| self.e_da_classe(x, &["Guerreir"], n);
        if self.tem_poder(x, "Três Ataques Extras") || guerreiro(20) {
            4
        } else if self.tem_poder(x, "Dois Ataques Extras") || guerreiro(11) {
            3
        } else if self.tem_poder(x, "Ataque Extra") || self.e_da_classe(x, &["Guerreir", "Bárbar", "Mong", "Paladin", "Patrulheir"], 5) {
            2
        } else {
            1
        }
    }
    /// O menor número do d20 que já é crítico com arma.
    pub(super) fn critico_desde(&self, p: &Value) -> u32 {
        if self.tem_poder(p, "Crítico Superior") {
            18
        } else if self.tem_poder(p, "Crítico Aprimorado") {
            19
        } else {
            20
        }
    }
    /// O bônus de iniciativa, e se rola com vantagem.
    pub(super) fn iniciativa_de(&self, p: &Value) -> (i32, bool) {
        let alerta = if self.tem_poder(p, "Alerta") { inteiro(&p["ficha"], "prof") } else { 0 };
        let vantagem = self.tem_poder(p, "Atleta Notável") || self.tem_poder(p, "Instinto Selvagem") || self.e_da_classe(p, &["Bárbar"], 7);
        (Self::modificador(p, "DES") + alerta + Self::cansaco(p), vantagem)
    }

    // ---------- ação, bônus e reação ----------

    pub(super) fn condicoes_de(&self, p: &Participante) -> Vec<String> {
        match p.personagem.and_then(|id| self.doc("personagem", id)) {
            Some(x) => {
                let mut v = textos(x, "condicoes");
                if Self::pv(x) == 0 && !v.iter().any(|c| c == INCONSCIENTE) {
                    v.push(INCONSCIENTE.into());
                }
                v
            }
            None => p.condicoes.clone(),
        }
    }
    /// Caído a 0 PV, morto ou com uma condição que tira as ações.
    pub(super) fn parado(&self, p: &Participante) -> bool {
        self.fora(p) || self.condicoes_de(p).iter().any(|c| INCAPACITAM.contains(&c.as_str()))
    }

    /// Dá para gastar isto agora? `golpe`: é um ataque, e cabe mais de um na ação.
    pub(super) fn conferir_gasto(&self, k: &Combate, quem: Id, gasta: &str, golpe: bool) -> Result<Gasto, &'static str> {
        let p = k.participantes.iter().find(|p| p.id == quem).ok_or(INEXISTENTE)?;
        if self.parado(p) {
            return Err("caido_nao_age");
        }
        let reage = || if k.reagiram.contains(&quem) { Err("sem_reacao") } else { Ok(Gasto::Reacao) };
        if k.vez != quem {
            let lendarias = inteiro(&p.ficha, "lendarias").max(0) as u32;
            return if p.personagem.is_none() && p.lendarias_gastas < lendarias { Ok(Gasto::Lendaria) } else { reage() };
        }
        match gasta {
            "acao" if k.acao.is_empty() => Ok(Gasto::Acao),
            "acao" if golpe && k.golpes > 0 && k.golpes < self.golpes_por_acao(p) => Ok(Gasto::Acao),
            "acao" => Err("sem_acao"),
            "bonus" if k.bonus.is_empty() => Ok(Gasto::Bonus),
            "bonus" => Err("sem_bonus"),
            "reacao" => reage(),
            _ => Ok(Gasto::Nada),
        }
    }
    /// Uma magia na luta: na própria vez, ou como reação se for dela.
    pub(super) fn conferir_magia(&self, id: Id, c: &Conjuro, mesmo_assim: bool) -> Result<Option<(Id, Gasto)>, &'static str> {
        let Some(k) = self.combate().filter(|k| k.rodada > 0) else { return Ok(None) };
        let Some(eu) = k.participantes.iter().find(|p| p.personagem == Some(id)).map(|p| p.id) else { return Ok(None) };
        if mesmo_assim || !self.confere_regras() {
            return Ok(Some((eu, Self::gasto_livre(&k, eu, &c.gasta))));
        }
        if k.vez != eu && c.gasta != "reacao" {
            return Err("fora_da_vez");
        }
        if k.surto && c.gasta == "acao" {
            return Err("surto_sem_magia");
        }
        // Fora da vez, um personagem não tem ações lendárias: é sempre a reação.
        self.conferir_gasto(&k, eu, &c.gasta, false).map(|g| Some((eu, g)))
    }
    /// Sem conferir: só o que fica anotado.
    fn gasto_livre(k: &Combate, eu: Id, gasta: &str) -> Gasto {
        match gasta {
            _ if k.vez != eu => Gasto::Reacao,
            "acao" => Gasto::Acao,
            "bonus" => Gasto::Bonus,
            "reacao" => Gasto::Reacao,
            _ => Gasto::Nada,
        }
    }

    /// Confere um golpe inteiro: quem ataca, com o quê e em quem. `alvos` são os números na luta.
    pub(super) fn julgar(&self, quem: Papel, a: &Ataque, alvos: &[Option<Id>]) -> Result<Juizo, &'static str> {
        let pessoa = a.personagem.and_then(|id| self.doc("personagem", id));
        let arma = a.conjuro.is_none() && !a.cura;
        let critico_desde = pessoa.filter(|_| arma).map_or(20, |p| self.critico_desde(p));
        let mut j = Juizo { gasto: None, golpe: arma, pesos: alvos.iter().map(|_| Peso::default()).collect(), critico_desde, furtivo: false };
        let Some(k) = self.combate().filter(|k| k.rodada > 0) else { return Ok(j) };
        let eu = k.participantes.iter().find(|p| match a.personagem {
            Some(id) => p.personagem == Some(id),
            None => Some(p.id) == a.participante,
        });
        let Some(eu) = eu else {
            return if quem != Papel::Mestre && alvos.iter().any(Option::is_some) { Err("fora_da_luta") } else { Ok(j) };
        };
        let confere = self.confere_regras() && !a.mesmo_assim;
        // O Ataque Furtivo não é outro ataque: soma no que acabou de acertar.
        if arma && a.bonus.is_none() && a.nome == "Ataque Furtivo" {
            j.furtivo = true;
            j.golpe = false;
            j.gasto = Some((eu.id, Gasto::Nada));
            let serve = k.acertou.is_some_and(|(alvo, _)| alvos == [Some(alvo)]) && !k.furtivo;
            return if serve || !confere { Ok(j) } else { Err("furtivo_depois") };
        }
        // Sopro e afins de criatura ocupam a ação toda.
        let em_area = a.participante.is_some() && a.bonus.is_none() && (a.alcance.is_none() && a.nota.trim_start().to_lowercase().starts_with("cada"));
        j.golpe = arma && !em_area;
        j.gasto = match &a.conjuro {
            Some(c) => self.conferir_magia(a.personagem.ok_or(INEXISTENTE)?, c, a.mesmo_assim)?,
            None if confere => {
                if arma && a.bonus.is_some() && alvos.len() > 1 {
                    return Err("um_alvo");
                }
                let desarmado = a.nome.to_lowercase().contains("desarmado");
                if arma && a.gasta == "bonus" && k.vez == eu.id && k.golpes == 0 && pessoa.is_some() && !desarmado && !pessoa.is_some_and(|p| self.tem_poder(p, "Artes Marciais")) {
                    return Err("bonus_depois");
                }
                Some((eu.id, self.conferir_gasto(&k, eu.id, if a.gasta.is_empty() { "acao" } else { &a.gasta }, j.golpe)?))
            }
            None => Some((eu.id, Self::gasto_livre(&k, eu.id, if a.gasta.is_empty() { "acao" } else { &a.gasta }))),
        };
        if !self.confere_regras() {
            return Ok(j);
        }
        // Numa área, quem está dentro já foi escolhido no mapa.
        let alcance = match (arma, a.alcance) {
            (true, _) if a.bonus.is_some() => alcance_de(&a.nome, &a.nota),
            (true, _) => None,
            (false, Some(m)) if m <= 1.5 => Some(Alcance { corpo: Some(1.5), tiro: None }),
            (false, Some(m)) => Some(Alcance { corpo: None, tiro: Some((m, m)) }),
            (false, None) if a.cura && a.conjuro.is_none() => Some(Alcance { corpo: Some(1.5), tiro: None }),
            _ => None,
        };
        for (peso, alvo) in j.pesos.iter_mut().zip(alvos) {
            let Some(alvo) = *alvo else { continue };
            let (mut de_longe, mut longe) = (false, false);
            match alcance {
                Some(alcance) => match self.conferir_alcance(&k, eu.id, alvo, alcance) {
                    Ok(v) => (de_longe, longe) = v,
                    Err(e) if confere => return Err(e),
                    Err(_) => de_longe = alcance.corpo.is_none(),
                },
                None if confere && a.bonus.is_some() && self.entre(&k, eu.id, alvo).is_some_and(|(_, tapado)| tapado) => return Err("parede_no_meio"),
                None => {}
            }
            if a.bonus.is_some() {
                *peso = self.pesar(&k, eu.id, alvo, de_longe, longe);
            }
        }
        Ok(j)
    }

    /// Anota depois que a coisa aconteceu.
    pub(super) fn anotar_gasto(&mut self, quem: Id, gasto: Gasto, com: &str, golpe: bool) {
        let Some(mut k) = self.combate().filter(|k| k.rodada > 0) else { return };
        let com: String = com.chars().take(60).collect();
        match gasto {
            Gasto::Acao => {
                k.golpes += u32::from(golpe);
                k.acao = com;
            }
            Gasto::Bonus => k.bonus = com,
            Gasto::Reacao if !k.reagiram.contains(&quem) => k.reagiram.push(quem),
            Gasto::Lendaria => {
                if let Ok(p) = k.um(quem) {
                    p.lendarias_gastas += 1;
                }
            }
            _ => return,
        }
        self.guardar_combate(Some(k));
    }

    // ---------- no mapa ----------

    /// A distância entre dois da luta, em metros, e se há parede ou porta fechada no meio. Nada se um deles não está no mapa.
    pub(super) fn entre(&self, k: &Combate, a: Id, b: Id) -> Option<(f64, bool)> {
        let (mapa, imagem) = self.mapa_ativo()?;
        let peca = |id: Id| {
            let p = k.participantes.iter().find(|p| p.id == id)?;
            let e_dela = |x: &Value| match p.personagem {
                Some(q) => id_em(x, "personagem") == Some(q),
                None => id_em(x, "participante") == Some(id),
            };
            let x = self.todos("peca").map(|x| x.1).find(|x| id_em(x, "mapa") == Some(mapa) && e_dela(x))?;
            Some(([numero(x, "x"), numero(x, "y")], numero(x, "casas").clamp(1.0, 6.0)))
        };
        let ((pa, ca), (pb, cb)) = (peca(a)?, peca(b)?);
        let (desenho, prop) = (Desenho::de(&imagem["desenho"]), Self::prop(imagem));
        let tapado = self.muro_da_vista(mapa, &desenho, prop).is_some_and(|m| !m.se_veem(pa, pb, cb));
        Some((desenho.grade.entre(pa, ca, pb, cb, prop), tapado))
    }
    /// A arma chega lá? Devolve se o golpe é de longe e se passou do alcance normal.
    pub(super) fn conferir_alcance(&self, k: &Combate, quem: Id, alvo: Id, a: Alcance) -> Result<(bool, bool), &'static str> {
        let Some((metros, tapado)) = self.entre(k, quem, alvo) else { return Ok((a.corpo.is_none(), false)) };
        if quem != alvo && tapado {
            return Err("parede_no_meio");
        }
        // A folga é para a conta com vírgula.
        let ate = |m: f64| metros <= m + 0.1;
        match (a.corpo, a.tiro) {
            (Some(c), _) if ate(c) => Ok((false, false)),
            (_, Some((perto, _))) if ate(perto) => Ok((true, false)),
            (_, Some((_, longe))) if ate(longe) => Ok((true, true)),
            _ => Err("longe_demais"),
        }
    }

    /// Vantagem e desvantagem pelas condições dos dois lados.
    pub(super) fn pesar(&self, k: &Combate, quem: Id, alvo: Id, de_longe: bool, longe_demais: bool) -> Peso {
        let mut peso = Peso::default();
        let achar = |id: Id| k.participantes.iter().find(|p| p.id == id);
        let (Some(eu), Some(ele)) = (achar(quem), achar(alvo)) else { return peso };
        let (meu, dele) = (self.condicoes_de(eu), self.condicoes_de(ele));
        let tem = |v: &[String], c: &str| v.iter().any(|x| x == c);
        for (c, dizer) in [("Envenenado", "envenenado"), ("Caído", "caído no chão"), ("Cego", "cego"), ("Contido", "contido"), ("Amedrontado", "com medo")] {
            if tem(&meu, c) {
                peso.contra.push(dizer);
            }
        }
        if tem(&meu, "Invisível") {
            peso.favor.push("invisível");
        }
        for (c, dizer) in [
            ("Atordoado", "alvo atordoado"), ("Cego", "alvo cego"), ("Contido", "alvo contido"), (INCONSCIENTE, "alvo inconsciente"),
            ("Paralisado", "alvo paralisado"), ("Petrificado", "alvo petrificado"),
        ] {
            if tem(&dele, c) {
                peso.favor.push(dizer);
            }
        }
        if tem(&dele, "Invisível") {
            peso.contra.push("alvo invisível");
        }
        let perto = self.entre(k, quem, alvo).map_or(!de_longe, |(m, _)| m <= 1.6);
        if tem(&dele, "Caído") {
            if perto { peso.favor.push("alvo caído") } else { peso.contra.push("alvo caído e longe") }
        }
        if k.esquivam.contains(&alvo) && !self.parado(ele) {
            peso.contra.push("alvo se esquiva");
        }
        if longe_demais {
            peso.contra.push("alcance longo");
        }
        if de_longe && self.encostado(k, eu) {
            peso.contra.push("inimigo encostado");
        }
        peso.certeiro = perto && (tem(&dele, "Paralisado") || tem(&dele, INCONSCIENTE));
        peso
    }
    fn do_grupo(p: &Participante) -> bool {
        p.personagem.is_some() || texto(&p.ficha, "lado") == "Aliado"
    }
    /// Atirar com um inimigo ao lado atrapalha. O escondido não conta, para não se entregar.
    fn encostado(&self, k: &Combate, eu: &Participante) -> bool {
        k.participantes.iter().any(|p| Self::do_grupo(p) != Self::do_grupo(eu) && !p.oculto && !self.parado(p) && self.entre(k, eu.id, p.id).is_some_and(|(m, tapado)| m <= 1.6 && !tapado))
    }

    /// Quanto do dano a pessoa sofre, pelo tipo escrito no golpe. Com mais de um tipo, só se todos derem no mesmo.
    pub(super) fn sofre(&self, pessoa: Option<Id>, criatura: Option<&Participante>, golpe: &str) -> f64 {
        let (defesas, condicoes) = match (pessoa.and_then(|id| self.doc("personagem", id)), criatura) {
            (Some(p), _) => (texto(&p["ficha"], "resistencias").to_string(), textos(p, "condicoes")),
            (None, Some(c)) => (texto(&c.ficha, "defesas").to_string(), c.condicoes.clone()),
            _ => return 1.0,
        };
        let tem = |c: &str| condicoes.iter().any(|x| x == c);
        let um = |t: &str| {
            let n = quanto_sofre(&defesas, t);
            let resiste = tem("Petrificado") || (tem(FURIA) && ["contundent", "cortant", "perfurant"].contains(&t));
            // Duas resistências não somam; resistência e vulnerabilidade se anulam.
            if resiste && n >= 1.0 { n * 0.5 } else { n }
        };
        let partes: Vec<f64> = tipos_em(golpe).into_iter().map(um).collect();
        match partes.first() {
            Some(n) if partes.iter().all(|x| x == n) => *n,
            None if tem("Petrificado") => 0.5,
            _ => 1.0,
        }
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn le_o_alcance_da_nota() {
        let a = |nome: &str, nota: &str| alcance_de(nome, nota).unwrap_or_default();
        assert_eq!(a("Cimitarra", "alcance 1,5 m"), Alcance { corpo: Some(1.5), tiro: None });
        assert_eq!(a("Azagaia", "alcance 1,5 m ou distância 9/36 m"), Alcance { corpo: Some(1.5), tiro: Some((9.0, 36.0)) });
        assert_eq!(a("Adaga", "Arremesso, 6/18 m"), Alcance { corpo: Some(1.5), tiro: Some((6.0, 18.0)) });
        assert_eq!(a("Arco longo", "45/180 m, duas mãos"), Alcance { corpo: None, tiro: Some((45.0, 180.0)) });
        assert_eq!(a("Raio", "distância 18 m"), Alcance { corpo: None, tiro: Some((18.0, 18.0)) });
        assert_eq!(a("Espada longa", "Com duas mãos, 1d10").corpo, Some(1.5));
        assert_eq!(a("Alabarda", "").corpo, Some(3.0));
        assert_eq!(alcance_de("Sopro", "Cone de 4,5 m ou linha de 9 m"), None);
    }
    #[test]
    fn le_as_defesas() {
        let d = "Vulnerável a fogo. Resistente a frio e elétrico. Imune a necrótico e veneno.";
        assert_eq!(["fogo", "frio", "elétric", "necrótic", "venen", "cortant"].map(|t| quanto_sofre(d, t)), [2.0, 0.5, 0.5, 0.0, 0.0, 1.0]);
        assert_eq!(quanto_sofre("Veneno", "venen"), 0.5);
        assert_eq!(quanto_sofre("Vantagem em salvaguardas contra veneno", "venen"), 1.0);
        assert_eq!(tipos_em("1d8+3 cortante").into_iter().collect::<Vec<_>>(), ["cortant"]);
        assert!(tipos_em("o alvo fica envenenado").is_empty());
    }
    #[test]
    fn conta_os_golpes_e_acha_a_salvaguarda() {
        assert_eq!([golpes_no_texto("Ataca duas vezes."), golpes_no_texto("O chefe realiza dois ataques, usando…"), golpes_no_texto("faz três ataques"), golpes_no_texto("foge")], [2, 2, 3, 1]);
        let s = salva_da_linha("Sopro ácido (DES CD 14)", "Cada criatura em uma Linha; metade se passar").unwrap();
        assert_eq!((s.atributo.as_str(), s.cd, s.metade), ("DES", 14, true));
        let s = salva_da_linha("Sopro de Fogo", "Cone de 4,5 m. Destreza CD 12: quem passa sofre metade").unwrap();
        assert_eq!((s.atributo.as_str(), s.cd, s.metade), ("DES", 12, true));
        assert!(salva_da_linha("Espada", "alcance 1,5 m").is_none());
    }
}
