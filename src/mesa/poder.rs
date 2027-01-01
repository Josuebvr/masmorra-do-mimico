//! O que o jogador faz com a própria ficha, conferido aqui: o golpe sai da linha da ficha, a cura sai de um poder,
//! de uma magia ou de uma poção, e ninguém se dá vida, dinheiro ou usos de volta.

use super::*;

/// Recuperar espaços de magia sem o descanso longo.
#[derive(Deserialize, Debug, Clone)]
#[serde(tag = "como", rename_all = "snake_case")]
pub enum Volta {
    /// Recuperação Arcana: círculos somados até metade do nível. `(círculo, quantos)`.
    Arcana { espacos: Vec<(i32, i32)> },
    /// Astúcia Mágica: metade dos espaços de pacto.
    Astucia,
    /// O feiticeiro troca pontos por um espaço.
    Pontos { circulo: i32 },
}

const PONTOS: &str = "Pontos de Feitiçaria";
/// Quanto custa criar um espaço de cada círculo, e desde que nível.
const CUSTO: [(i32, usize); 5] = [(2, 2), (3, 3), (5, 5), (6, 7), (7, 9)];
/// O que vem nos pacotes prontos do SRD. A mesma lista está em `comida.js`.
const PACOTES: [(&str, &[&str]); 5] = [
    ("pacote de explorador", &["Mochila", "Saco de dormir", "2 frascos de óleo", "10 rações para um dia", "Corda", "Caixa de fogo", "10 tochas", "Odre"]),
    ("pacote de masmorra", &["Mochila", "Saco de estrepes", "Pé de cabra", "2 frascos de óleo", "10 rações para um dia", "Corda", "Caixa de fogo", "10 tochas", "Odre"]),
    ("pacote de assaltante", &["Mochila", "Saco de esferas", "Sino", "10 velas", "Pé de cabra", "Lanterna coberta", "7 frascos de óleo", "5 rações para um dia", "Corda", "Caixa de fogo", "Odre"]),
    ("pacote de sacerdote", &["Mochila", "Cobertor", "Água benta", "Lâmpada", "7 rações para um dia", "Manto", "Caixa de fogo"]),
    ("pacote de artista", &["Mochila", "Saco de dormir", "Sino", "Lanterna furta-fogo", "3 fantasias", "Espelho", "8 frascos de óleo", "9 rações para um dia", "Caixa de fogo", "Odre"]),
];

/// "+5" e "−1" são números; "+5 ou +7" não é.
fn bonus_em(v: &Value) -> Option<i32> {
    v.as_str()?.trim().replace('−', "-").parse().ok()
}
/// Quantos há no começo do texto: "3 tochas" são 3.
fn quantos_em(t: &str) -> (i64, &str) {
    let t = t.trim();
    let fim = t.find(|c: char| !c.is_ascii_digit()).unwrap_or(t.len());
    match t[..fim].parse::<i64>() {
        Ok(n) if t[fim..].starts_with(' ') => (n, t[fim..].trim()),
        _ => (1, t),
    }
}
/// "2 tochas" é o que sobra de "3 tochas", e "Tocha" é o que sobra de "2 tochas".
fn sobra_de(tinha: &str, resta: &str) -> bool {
    let ((n, a), (m, b)) = (quantos_em(tinha), quantos_em(resta));
    let comeco = |t: &str| t.to_lowercase().chars().take(3).collect::<String>();
    n > 1 && m == n - 1 && if m > 1 { a == b } else { comeco(a) == comeco(b) && b.chars().count() <= a.chars().count() + 2 }
}
/// Os dados de uma poção de cura do livro.
fn pocao_de_cura(nome: &str) -> Option<&'static str> {
    let t = nome.to_lowercase();
    let e_cura = (t.contains("poção") || t.contains("poções")) && t.contains("cura");
    e_cura.then(|| if t.contains("suprema") { "10d4+20" } else if t.contains("superior") { "8d4+8" } else if t.contains("maior") { "4d4+4" } else { "2d4+2" })
}
/// O dano sem o modificador: a outra mão não soma.
fn sem_bonus(dano: &str) -> String {
    let Some(i) = dano.find('+') else { return dano.into() };
    let resto = dano[i + 1..].trim_start();
    let fim = resto.find(|c: char| !c.is_ascii_digit()).unwrap_or(resto.len());
    // "1d6+1d4" soma outro dado, e esse continua.
    if fim == 0 || resto[fim..].starts_with('d') { dano.into() } else { format!("{}{}", dano[..i].trim_end(), &resto[fim..]) }
}

impl Nucleo {
    // ---------- o golpe ----------

    /// O que o jogador mandou vale só até onde a ficha confirma. Devolve o item da bolsa que se gasta junto.
    pub(super) fn pela_ficha(&self, id: Id, a: &mut Ataque) -> Result<Option<String>, &'static str> {
        let p = self.doc("personagem", id).ok_or(INEXISTENTE)?;
        let f = &p["ficha"];
        (a.critico, a.mesmo_assim, a.participante) = (false, false, None);
        if let Some(c) = &a.conjuro {
            let circulo = lista(&f["magia"], "lista").iter().find(|m| m[1] == c.nome.as_str()).map_or(0, |m| magia::circulo_de(m[0].as_str().unwrap_or("")));
            let teto = if circulo == 0 { 5 } else { 4 + 4 * c.espaco.clamp(circulo, 9) };
            let (dados_, lados, fixo) = dados::medir(&a.efeito);
            if dados_ > teto || lados > 12 || fixo > 40 + 10 * circulo {
                return Err("nao_esta_na_ficha");
            }
            if a.bonus.is_some() {
                a.bonus = bonus_em(&f["magia"]["ataque"]).or(a.bonus.map(|b| b.min(15)));
            }
            if let Some(s) = a.salva.as_mut().filter(|_| inteiro(&f["magia"], "cd") > 0) {
                s.cd = inteiro(&f["magia"], "cd");
            }
            // Só os dardos se repartem; o resto cai inteiro em cada um.
            let soma: f64 = a.alvos.iter().map(|x| x.1).sum();
            if soma > 1.01 || a.alvos.len() < 2 {
                a.alvos.iter_mut().for_each(|x| x.1 = 1.0);
            }
            return Ok(None);
        }
        a.alvos.iter_mut().for_each(|x| x.1 = 1.0);
        (a.salva, a.marca) = (None, None);
        if a.cura {
            let item = a.item.clone().filter(|t| lista(f, "equipamento").iter().any(|x| x == t.as_str())).ok_or("cura_sem_fonte")?;
            a.efeito = pocao_de_cura(&item).ok_or("cura_sem_fonte")?.into();
            (a.bonus, a.gasta) = (None, "bonus".into());
            return Ok(Some(item));
        }
        let linha = lista(f, "ataques").iter().chain(lista(&f["artefato"], "ataques")).find(|l| l[0] == a.nome.as_str());
        let (prof, forca) = (inteiro(f, "prof").max(2), Self::modificador(p, "FOR"));
        match linha {
            Some(l) => {
                let (dano, nota) = (l[2].as_str().unwrap_or(""), l[3].as_str().unwrap_or(""));
                // "Com duas mãos, 1d10": quem joga escolhe na hora.
                let com_duas = nota.to_lowercase().split("com duas mãos, ").nth(1).and_then(|d| d.split([',', ' ']).next().map(String::from));
                let duas = com_duas.and_then(|d| Some(dano.replacen(dano.split(['+', ' ', '-', '−']).next().filter(|x| x.contains('d'))?, &d, 1)));
                a.bonus = bonus_em(&l[1]);
                a.efeito = if duas.as_deref() == Some(a.efeito.as_str()) { a.efeito.clone() } else { dano.into() };
                if a.bonus.is_none() {
                    a.salva = juiz::salva_da_linha(&a.nome, nota);
                }
            }
            None if a.nome == "Golpe desarmado" => (a.bonus, a.efeito) = (Some(prof + forca), format!("{} contundente", (1 + forca).max(1))),
            None if a.nome == "Ataque mágico" => (a.bonus, a.efeito) = (Some(bonus_em(&f["magia"]["ataque"]).ok_or("nao_esta_na_ficha")?), String::new()),
            None => return Err("nao_esta_na_ficha"),
        }
        let estilo = self.tem_poder(p, "Estilo: Duas Armas") || self.tem_poder(p, "Estilo: Luta com Duas Armas");
        if a.gasta == "bonus" && !estilo && !a.nome.to_lowercase().contains("desarmado") {
            a.efeito = sem_bonus(&a.efeito);
        }
        Ok(None)
    }

    /// Uma a menos do que se gastou: "3 Poções de cura" viram 2.
    pub(super) fn gastar_item(&mut self, id: Id, item: &str) -> Result<(), &'static str> {
        let (n, nome) = quantos_em(item);
        let por = match n {
            ..=1 => vec![],
            2 => vec![nome.replacen("Poções", "Poção", 1).replacen("poções", "Poção", 1)],
            _ => vec![format!("{} {nome}", n - 1)],
        };
        self.trocar_na_bolsa(id, por, vec![item.into()], 0)
    }

    // ---------- a bolsa ----------

    /// O jogador tira, usa, vende e abre pacote. Ganhar, só do mestre, da loja ou de um baú.
    pub(super) fn troca_honesta(&self, por: &[String], tirar: &[String], cobre: i64) -> Result<(), &'static str> {
        let (Some(t), 1) = (tirar.first(), tirar.len()) else {
            return if por.is_empty() && cobre <= 0 { Ok(()) } else { Err("so_o_mestre_da") };
        };
        let pacote = || PACOTES.iter().any(|(nome, itens)| t.trim().to_lowercase() == *nome && por.iter().all(|x| itens.contains(&x.as_str())) && por.len() <= itens.len());
        if !(por.is_empty() || (por.len() == 1 && sobra_de(t, &por[0])) || (cobre <= 0 && pacote())) {
            return Err("so_o_mestre_da");
        }
        if cobre > 0 && !self.loja_aberta().is_some_and(|(_, l)| numero(l, "compra") > 0.0) {
            return Err("so_na_loja");
        }
        Ok(())
    }

    // ---------- a ficha ----------

    /// Com a ficha fechada, o jogador ainda escolhe as magias, veste o que tem e põe as armas da bolsa nos ataques.
    /// O resto da ficha que ele mandou é ignorado.
    pub(super) fn so_o_que_e_do_jogo(&self, p: &Value, nova: &Value) -> Result<Value, &'static str> {
        let velha = &p["ficha"];
        let mut f = velha.clone();
        let prof = inteiro(velha, "prof").max(2);
        let maior = ["FOR", "DES", "CON", "INT", "SAB", "CAR"].iter().map(|a| Self::modificador(p, a)).max().unwrap_or(0);
        if nova["magia"]["lista"].as_array().is_some_and(|l| l.len() <= 150) {
            if velha["magia"].is_object() {
                f["magia"]["lista"] = nova["magia"]["lista"].clone();
            } else if inteiro(&nova["magia"], "cd") <= 8 + prof + maior && bonus_em(&nova["magia"]["ataque"]).unwrap_or(0) <= prof + maior {
                f["magia"] = nova["magia"].clone();
            }
        }
        if let Some(ataques) = nova["ataques"].as_array().filter(|l| l.len() <= 40) {
            let vale = |l: &Value| {
                let (dados_, lados, fixo) = dados::medir(l[2].as_str().unwrap_or(""));
                let na_bolsa = lista(velha, "equipamento").iter().filter_map(Value::as_str).any(|x| quantos_em(x).1.to_lowercase().starts_with(&l[0].as_str().unwrap_or("?").to_lowercase()));
                lista(velha, "ataques").contains(l) || (na_bolsa && dados_ <= 2 && lados <= 12 && fixo <= maior + 3 && bonus_em(&l[1]).is_some_and(|b| b <= prof + maior + 5))
            };
            f["ataques"] = ataques.iter().filter(|l| vale(l)).cloned().collect();
        }
        if nova["ca"] != velha["ca"] && (1..=18 + 3 + 2 + 3 + 5).contains(&inteiro(&nova, "ca")) && nova["caNota"].is_string() {
            (f["ca"], f["caNota"]) = (nova["ca"].clone(), nova["caNota"].clone());
        }
        if f == *velha { Err(SEM_PERMISSAO) } else { Ok(f) }
    }

    // ---------- usos e espaços ----------

    fn usos(p: &Value, nome: &str) -> (i32, i32) {
        let total = lista(&p["ficha"], "recursos").iter().find(|r| r[0] == nome).and_then(|r| r[1].as_f64()).unwrap_or(0.0) as i32;
        (p["gastos"][nome].as_i64().unwrap_or(0) as i32, total)
    }
    fn por_gasto(&mut self, id: Id, nome: &str, gasto: i32) {
        self.mudar("personagem", id, |p| {
            if !p["gastos"].is_object() {
                p["gastos"] = json!({});
            }
            p["gastos"][nome] = gasto.max(0).into();
        });
    }
    pub(super) fn tem_uso(&self, id: Id, nome: &str) -> bool {
        self.doc("personagem", id).map(|p| Self::usos(p, nome)).is_some_and(|(gasto, total)| gasto < total)
    }
    /// Gasta um uso do recurso, se houver.
    pub(super) fn gastar_uso(&mut self, id: Id, nome: &str) -> Result<(), &'static str> {
        let (gasto, total) = Self::usos(self.doc("personagem", id).ok_or(INEXISTENTE)?, nome);
        if gasto >= total {
            return Err("sem_uso");
        }
        self.por_gasto(id, nome, gasto + 1);
        Ok(())
    }

    pub(super) fn recuperar(&mut self, id: Id, volta: Volta) -> Resposta {
        let p = self.doc("personagem", id).ok_or(INEXISTENTE)?.clone();
        let (nome, nivel) = (texto(&p, "nome").to_string(), self.nivel(&p));
        let na_luta = self.combate().is_some_and(|k| k.rodada > 0);
        let dizer = match volta {
            _ if na_luta && !matches!(volta, Volta::Pontos { .. }) => return Err("so_no_descanso"),
            Volta::Arcana { espacos } => {
                let soma: i32 = espacos.iter().map(|(c, n)| c * n).sum();
                let cabe = espacos.iter().all(|(c, n)| (1..=5).contains(c) && *n > 0 && Self::usos(&p, &magia::espaco_de(*c)).0 >= *n);
                if espacos.is_empty() || !cabe || soma > (nivel as i32 + 1) / 2 {
                    return Err("pedido_invalido");
                }
                self.gastar_uso(id, "Recuperação Arcana")?;
                for (c, n) in espacos {
                    let espaco = magia::espaco_de(c);
                    self.por_gasto(id, &espaco, Self::usos(&p, &espaco).0 - n);
                }
                "recupera espaços com a Recuperação Arcana".to_string()
            }
            Volta::Astucia => {
                let bruxo = classe::classe_de(&p["ficha"], nivel).is_some_and(|c| c.starts_with("Brux"));
                let (c, gasto, total) = (1..=5).map(|c| (c, Self::usos(&p, &magia::espaco_de(c)))).find(|(_, u)| u.0 > 0).map(|(c, u)| (c, u.0, u.1)).ok_or("sem_recurso")?;
                if !bruxo || nivel < 2 || Self::usos(&p, "Astúcia Mágica").0 > 0 {
                    return Err("sem_uso");
                }
                let volta = if nivel >= 20 { total } else { (total + 1) / 2 };
                self.por_gasto(id, "Astúcia Mágica", 1);
                self.por_gasto(id, &magia::espaco_de(c), gasto - volta);
                "recupera espaços com a Astúcia Mágica".into()
            }
            Volta::Pontos { circulo } => {
                let (custo, desde) = *CUSTO.get((circulo - 1).max(0) as usize).filter(|_| circulo > 0).ok_or("pedido_invalido")?;
                let (gastos, tem) = Self::usos(&p, PONTOS);
                let (gasto, _) = Self::usos(&p, &magia::espaco_de(circulo));
                if nivel < desde || gastos + custo > tem || gasto < 1 {
                    return Err("sem_uso");
                }
                let gasta = self.conferir_poder(id, "bonus")?;
                self.por_gasto(id, PONTOS, gastos + custo);
                self.por_gasto(id, &magia::espaco_de(circulo), gasto - 1);
                if let Some((quem, g)) = gasta {
                    self.anotar_gasto(quem, g, "Criar espaço de magia", false);
                }
                format!("troca {custo} pontos de feitiçaria por um espaço de {circulo}º círculo")
            }
        };
        Ok(Feito { noticia: Some(format!("{nome} {dizer}")), ..Default::default() })
    }

    // ---------- poderes que curam ou protegem ----------

    /// Na luta, um poder é na própria vez e gasta a ação ou a ação bônus. Fora dela, nada a conferir.
    fn conferir_poder(&self, id: Id, gasta: &str) -> Result<Option<(Id, juiz::Gasto)>, &'static str> {
        let Some(k) = self.combate().filter(|k| k.rodada > 0) else { return Ok(None) };
        let Some(quem) = k.participantes.iter().find(|p| p.personagem == Some(id)).map(|p| p.id) else { return Ok(None) };
        if k.vez != quem {
            return Err("fora_da_vez");
        }
        if !self.confere_regras() {
            return Ok(Some((quem, if gasta == "acao" { juiz::Gasto::Acao } else { juiz::Gasto::Bonus })));
        }
        Ok(Some((quem, self.conferir_gasto(&k, quem, gasta, false)?)))
    }

    /// `em`: o personagem que recebe. `quanto`: pontos da Imposição das Mãos.
    pub(super) fn usar_poder(&mut self, id: Id, poder: &str, em: Option<Id>, quanto: i32, dado: Dado) -> Resposta {
        let p = self.doc("personagem", id).ok_or(INEXISTENTE)?.clone();
        let (nome, nivel, sab) = (texto(&p, "nome").to_string(), self.nivel(&p), Self::modificador(&p, "SAB"));
        let em = em.unwrap_or(id);
        let outro = self.doc("personagem", em).filter(|o| em == id || !texto(o, "dono").is_empty()).ok_or(INEXISTENTE)?.clone();
        let (gasta, recurso, dados_, alcance): (&str, String, String, f64) = match poder {
            "Retomar o Fôlego" => ("bonus", poder.into(), format!("1d10+{nivel}"), 0.0),
            "Imposição das Mãos" => ("bonus", String::new(), String::new(), 1.5),
            "Surto de Adrenalina" => ("bonus", poder.into(), String::new(), 0.0),
            "Fúria" => ("bonus", poder.into(), String::new(), 0.0),
            "Centelha Divina" => ("acao", "Canalizar Divindade".into(), format!("{}d8{sab:+}", [1, 2, 3, 4][(usize::from(nivel >= 7)) + usize::from(nivel >= 13) + usize::from(nivel >= 18)]), 9.0),
            "Integridade Corporal" => ("bonus", String::new(), format!("1d{}{sab:+}", if nivel < 5 { 6 } else if nivel < 11 { 8 } else if nivel < 17 { 10 } else { 12 }), 0.0),
            "Incansável" => ("acao", poder.into(), format!("1d8{sab:+}"), 0.0),
            _ => return Err("pedido_invalido"),
        };
        if em != id && alcance == 0.0 {
            return Err("pedido_invalido");
        }
        let cura = !["Surto de Adrenalina", "Fúria", "Incansável"].contains(&poder);
        if cura && Self::morto(&outro) {
            return Err("esta_morto");
        }
        if cura && inteiro(&outro, "ferimento") <= 0 {
            return Err("vida_cheia");
        }
        let gasto = self.conferir_poder(id, gasta)?;
        if let Some((quem, _)) = gasto.filter(|_| em != id && self.confere_regras()) {
            let k = self.combate().ok_or("sem_combate")?;
            let alvo = k.participantes.iter().find(|x| x.personagem == Some(em)).ok_or("fora_da_luta")?.id;
            self.conferir_alcance(&k, quem, alvo, juiz::Alcance { corpo: Some(alcance), tiro: None })?;
        }
        // A reserva tem o total no nome: "Imposição das Mãos: 15 pontos".
        let mut pontos = 0;
        match poder {
            "Imposição das Mãos" => {
                let r = lista(&p["ficha"], "recursos").iter().filter_map(|r| r[0].as_str()).find(|n| n.starts_with("Imposição das Mãos:")).ok_or("nao_esta_na_ficha")?.to_string();
                let total: i32 = r.split(|c: char| !c.is_ascii_digit()).filter(|t| !t.is_empty()).find_map(|t| t.parse().ok()).unwrap_or(0);
                let gastos = Self::usos(&p, &r).0;
                pontos = quanto.clamp(1, 999).min(total - gastos).min(inteiro(&outro, "ferimento"));
                if pontos < 1 {
                    return Err("sem_uso");
                }
                self.por_gasto(id, &r, gastos + pontos);
            }
            "Integridade Corporal" => {
                let gastos = Self::usos(&p, poder).0;
                if !self.tem_poder(&p, poder) {
                    return Err("nao_esta_na_ficha");
                }
                if gastos >= sab.max(1) {
                    return Err("sem_uso");
                }
                self.por_gasto(id, poder, gastos + 1);
            }
            _ => self.gastar_uso(id, &recurso)?,
        }
        let mut feito = Feito::default();
        let rolada = dados::rolar(&dados_, Modo::Normal, false, dado);
        let n = rolada.as_ref().map_or(pontos, |r| r.total.max(1));
        let em_quem = if em == id { String::new() } else { format!(" em {}", texto(&outro, "nome")) };
        match poder {
            "Fúria" => {
                let marca = Marca { condicao: FURIA.into(), rodadas: 100, encanto: Encanto { dura: 1, ..Default::default() }, ..Default::default() };
                self.tirar_condicao(id, CONCENTRANDO);
                self.encantar(Some(id), None, &marca, dado);
            }
            "Surto de Adrenalina" | "Incansável" => {
                let n = if poder == "Incansável" { n } else { inteiro(&p["ficha"], "prof").max(2) };
                self.mudar("personagem", id, |p| p["temporarios"] = inteiro(p, "temporarios").max(n).into());
                feito.noticia = Some(format!("{nome} usa {poder} e ganha {n} PV temporários"));
            }
            _ => self.curar(em, n),
        }
        match rolada {
            Some(r) => feito.rolagem = Some((nome, format!("{poder}{em_quem}"), r)),
            None if pontos > 0 => feito.noticia = Some(format!("{nome} usa {poder}{em_quem}: {pontos} PV")),
            None if feito.noticia.is_none() => feito.noticia = Some(format!("{nome} usa {poder}")),
            None => {}
        }
        if let Some((quem, g)) = gasto {
            self.anotar_gasto(quem, g, poder, false);
            if poder == "Surto de Adrenalina" && let Some(mut k) = self.combate() {
                k.corridas += 1;
                self.guardar_combate(Some(k));
            }
        }
        Ok(feito)
    }

    // ---------- teste contra a morte ----------

    /// Um teste. O 20 acorda com 1 PV, o 1 vale por duas falhas.
    pub(super) fn testar_morte(&mut self, id: Id, dado: Dado) -> Option<(String, String, Rolagem)> {
        let p = self.doc("personagem", id)?;
        if Self::pv(p) > 0 || Self::morto(p) || inteiro(p, "sucessos") >= 3 {
            return None;
        }
        let (nome, cansaco) = (texto(p, "nome").to_string(), Self::cansaco(p));
        let r = dados::rolar(&if cansaco == 0 { "d20".into() } else { format!("d20{cansaco:+}") }, Modo::Normal, false, dado)?;
        let marcar = |campo: &'static str, n: i32| move |p: &mut Value| p[campo] = (inteiro(p, campo) + n).min(3).into();
        let mut foi = match r.natural.unwrap_or(0) {
            20 => {
                self.curar(id, 1);
                "20, acorda com 1 PV"
            }
            _ if r.total >= 10 => {
                self.mudar("personagem", id, marcar("sucessos", 1));
                "sucesso"
            }
            n => {
                self.mudar("personagem", id, marcar("falhas", if n == 1 { 2 } else { 1 }));
                if n == 1 { "1, duas falhas" } else { "falha" }
            }
        };
        let p = self.doc("personagem", id)?;
        if Self::morto(p) {
            foi = "terceira falha, morreu";
        } else if inteiro(p, "sucessos") >= 3 {
            foi = "terceiro sucesso, está estável";
        }
        Some((nome, format!("Teste contra a morte: {foi}"), r))
    }
    /// Começou a vez de alguém: quem está a 0 PV testa na hora, uma vez só.
    pub(super) fn comeca_a_vez(&mut self, feito: &mut Feito, dado: Dado) {
        if let Some(id) = self.combate().and_then(|k| k.personagem_da_vez()) {
            feito.rolagem = self.testar_morte(id, dado);
        }
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn reconhece_o_que_sobra_e_a_pocao() {
        assert!(sobra_de("3 tochas", "2 tochas") && sobra_de("2 tochas", "Tocha") && sobra_de("2 Poções de cura", "Poção de cura"));
        assert!(!sobra_de("3 tochas", "3 tochas") && !sobra_de("Tocha", "Tocha") && !sobra_de("2 tochas", "Espada vorpal"));
        assert_eq!([pocao_de_cura("2 Poções de cura maior"), pocao_de_cura("Poção de cura"), pocao_de_cura("Tocha")], [Some("4d4+4"), Some("2d4+2"), None]);
        assert_eq!([sem_bonus("1d6+3 perfurante"), sem_bonus("1d6 perfurante"), sem_bonus("1d6+1d4 fogo")], ["1d6 perfurante", "1d6 perfurante", "1d6+1d4 fogo"]);
    }
}
