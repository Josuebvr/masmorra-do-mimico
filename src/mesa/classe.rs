//! O que cada classe ganha ao subir de nível, pelo SRD 5.2: contadores, dados que crescem, deslocamento
//! e as escolhas que a pessoa ainda precisa fazer. Os contadores espelham `recursos`, em web/mesa/js/classes.js.

use super::*;

const LONGO: &str = "descanso longo";
const CURTO: &str = "descanso curto";
const UM: &str = "1 no curto, todos no longo";
/// Com estas a Destreza vale: as de tiro sempre, as de acuidade quando ela é maior que a Força.
const DE_TIRO: [&str; 8] = ["arco", "besta", "dardo", "funda", "zarabatana", "mosquete", "pistola", "estilingue"];
const ACUIDADE: [&str; 6] = ["adaga", "rapieira", "cimitarra", "chicote", "espada curta", "golpe desarmado"];

#[derive(Deserialize, Debug)]
#[serde(tag = "que", rename_all = "snake_case")]
pub enum Evolucao {
    /// +2 em um atributo ou +1 em dois.
    Atributos { mais: BTreeMap<String, i32> },
    /// Um talento no lugar dos atributos. Muitos dão +1 em um deles.
    Talento { nome: String, #[serde(default)] texto: String, #[serde(default)] atributo: Option<String> },
    Pericias { pericias: Vec<String> },
    /// Estilo de luta, metamágica ou invocação.
    Poder { escolha: String, nome: String, #[serde(default)] texto: String },
    /// A pessoa já fez, ou vai anotar na ficha do jeito dela.
    Dispensar { escolha: String },
}

/// Nome da classe na ficha com um nível só: “Guerreira 4” no nível 4.
pub(super) fn classe_de(f: &Value, nivel: usize) -> Option<String> {
    f["linha"][0].as_str()?.strip_suffix(&format!(" {nivel}")).filter(|c| !c.contains(|x: char| x.is_ascii_digit())).map(String::from)
}
fn pelo_nivel(nivel: usize, degraus: &[(usize, i32)]) -> i32 {
    degraus.iter().rev().find(|(n, _)| nivel >= *n).map_or(0, |(_, v)| *v)
}
fn mod_de(f: &Value, atributo: &str) -> i32 {
    (f["atributos"][atributo].as_f64().unwrap_or(10.0) as i32 - 10).div_euclid(2)
}

fn contadores(classe: &str, nivel: usize, f: &Value) -> Vec<(String, i32, &'static str)> {
    let e = |nome: &str| classe.starts_with(nome);
    let n = |degraus: &[(usize, i32)]| pelo_nivel(nivel, degraus);
    let todos: Vec<(&str, i32, &'static str)> = if e("Bárbar") {
        vec![("Fúria", n(&[(1, 2), (3, 3), (6, 4), (12, 5), (17, 6)]), UM)]
    } else if e("Bard") {
        vec![("Inspiração de Bardo", mod_de(f, "CAR").max(1), if nivel < 5 { LONGO } else { CURTO })]
    } else if e("Clérig") {
        vec![("Canalizar Divindade", n(&[(2, 2), (6, 3), (18, 4)]), UM), ("Intervenção Divina", n(&[(10, 1)]), LONGO)]
    } else if e("Druid") {
        vec![("Forma Selvagem", n(&[(2, 2), (6, 3), (17, 4)]), UM)]
    } else if e("Feiticeir") {
        vec![("Feitiçaria Inata", 2, LONGO), ("Pontos de Feitiçaria", if nivel < 2 { 0 } else { nivel as i32 }, LONGO)]
    } else if e("Guerreir") {
        vec![("Retomar o Fôlego", n(&[(1, 2), (4, 3), (10, 4)]), UM), ("Surto de Ação", n(&[(2, 1), (17, 2)]), CURTO), ("Indomável", n(&[(9, 1), (13, 2), (17, 3)]), LONGO)]
    } else if e("Ladin") {
        vec![("Golpe de Sorte", n(&[(20, 1)]), CURTO)]
    } else if e("Mag") {
        vec![("Recuperação Arcana", 1, LONGO)]
    } else if e("Mong") {
        vec![("Pontos de Foco", if nivel < 2 { 0 } else { nivel as i32 }, CURTO), ("Metabolismo Incomum", n(&[(2, 1)]), LONGO)]
    } else if e("Paladin") {
        vec![("Canalizar Divindade", n(&[(3, 2), (11, 3)]), UM)]
    } else if e("Patrulheir") {
        vec![("Inimigo Favorito", n(&[(1, 2), (5, 3), (9, 4), (13, 5), (17, 6)]), LONGO), ("Incansável", if nivel < 10 { 0 } else { mod_de(f, "SAB").max(1) }, LONGO)]
    } else {
        vec![]
    };
    todos.into_iter().filter(|(_, n, _)| *n > 0).map(|(nome, n, volta)| (nome.to_string(), n, volta)).collect()
}

/// O que a pessoa precisa decidir neste nível: `[tipo, quantas]`.
pub(super) fn a_escolher(classe: &str, nivel: usize) -> Vec<(&'static str, i32)> {
    let e = |nome: &str| classe.starts_with(nome);
    let a_mais = |degraus: &[(usize, i32)]| pelo_nivel(nivel, degraus) - pelo_nivel(nivel - 1, degraus);
    let mut v = vec![];
    if [4, 8, 12, 16].contains(&nivel) || (e("Guerreir") && [6, 14].contains(&nivel)) || (e("Ladin") && nivel == 10) {
        v.push(("atributos", 1));
    }
    if nivel == 19 {
        v.push(("dadiva", 1));
    }
    let pericias = if e("Bard") {
        a_mais(&[(2, 2), (9, 4)])
    } else if e("Ladin") {
        a_mais(&[(1, 2), (6, 4)])
    } else if e("Patrulheir") {
        a_mais(&[(2, 1), (9, 3)])
    } else if e("Mag") {
        a_mais(&[(2, 1)])
    } else {
        0
    };
    let outras = [
        ("pericias", pericias),
        ("estilo", i32::from(nivel == 2 && (e("Paladin") || e("Patrulheir")))),
        ("meta", if e("Feiticeir") { a_mais(&[(2, 2), (10, 4), (17, 6)]) } else { 0 }),
        ("invocacao", if e("Brux") { a_mais(&[(1, 1), (2, 3), (5, 5), (7, 6), (9, 7), (12, 8), (15, 9), (18, 10)]) } else { 0 }),
    ];
    v.extend(outras.into_iter().filter(|(_, n)| *n > 0));
    v
}

/// Põe na ficha os contadores do nível e acerta os que já estão lá. Nunca diminui o que a pessoa escreveu.
fn acertar_contadores(f: &mut Value, classe: &str, nivel: usize) -> Vec<String> {
    let (certos, antes) = (contadores(classe, nivel, f), contadores(classe, nivel.saturating_sub(1), f));
    if !f["recursos"].is_array() {
        f["recursos"] = json!([]);
    }
    let mut chegou = vec![];
    let recursos = f["recursos"].as_array_mut().unwrap();
    for (nome, n, volta) in certos {
        let (cabe, novidade) = (recursos.len() < 60, !antes.iter().any(|(a, m, _)| *a == nome && *m == n));
        match recursos.iter_mut().find(|r| r[0] == nome.as_str()) {
            Some(r) => {
                let tinha = r[1].as_f64().unwrap_or(0.0) as i32;
                if tinha < n {
                    r[1] = n.into();
                    if novidade {
                        chegou.push(format!("{nome}: {n}"));
                    }
                }
                r[2] = volta.into();
            }
            None if cabe => {
                recursos.push(json!([nome, n, volta]));
                if novidade {
                    chegou.push(format!("{nome}: {n}"));
                }
            }
            None => {}
        }
    }
    if classe.starts_with("Paladin") && let Some(r) = recursos.iter_mut().find(|r| r[0].as_str().is_some_and(|n| n.starts_with("Imposição das Mãos:"))) {
        r[0] = format!("Imposição das Mãos: {} pontos", nivel * 5).into();
    }
    chegou
}

/// “+5” vira “+6”. O que não é número fica como está.
fn somar_no_bonus(v: &mut Value, n: i32) {
    if let Some(b) = v.as_str().and_then(|t| t.trim().replace('−', "-").parse::<i32>().ok()) {
        *v = format!("{:+}", b + n).into();
    }
}
/// Muda o primeiro “de” que for um dado inteiro: em “11d6”, “1d6” não conta.
fn trocar_dado(texto: &str, de: &str, para: &str) -> Option<String> {
    let i = texto.match_indices(de).map(|(i, _)| i).find(|i| {
        let fim = texto[i + de.len()..].chars().next();
        !texto[..*i].ends_with(|c: char| c.is_ascii_digit()) && !fim.is_some_and(|c| c.is_ascii_digit() && !de.ends_with('d'))
    })?;
    Some(format!("{}{para}{}", &texto[..i], &texto[i + de.len()..]))
}
/// Soma ao número fixo do dano: “1d8+3 cortante” com 1 vira “1d8+4 cortante”.
fn somar_no_dano(dano: &str, n: i32) -> Option<String> {
    let d = dano.find('d')?;
    let lados = d + 1 + dano[d + 1..].find(|c: char| !c.is_ascii_digit()).unwrap_or(dano.len() - d - 1);
    let resto = &dano[lados..];
    let (fixo, fim) = match resto.strip_prefix(['+', '-']) {
        Some(r) => {
            let fim = r.find(|c: char| !c.is_ascii_digit()).unwrap_or(r.len());
            // “1d8+1d6” soma outro dado, não um número.
            if r[fim..].starts_with('d') {
                (0, 0)
            } else {
                (resto[..=fim].parse::<i32>().ok()?, fim + 1)
            }
        }
        None => (0, 0),
    };
    let novo = fixo + n;
    Some(format!("{}{}{}", &dano[..lados], if novo == 0 { String::new() } else { format!("{novo:+}") }, &resto[fim..]))
}

/// O que muda sozinho na ficha de um nível para o outro, além de PV, magias e espaços. Devolve o que a pessoa vai querer saber.
pub(super) fn crescer(f: &mut Value, prof_a_mais: i32, novo: usize) -> Vec<String> {
    let mut chegou = vec![];
    if prof_a_mais > 0 {
        let antes = inteiro(f, "prof") - prof_a_mais;
        for a in f["ataques"].as_array_mut().into_iter().flatten() {
            somar_no_bonus(&mut a[1], prof_a_mais);
        }
        // O que se usa “tantas vezes quanto a proficiência” ganha um uso.
        let pela_prof: Vec<String> = lista(f, "caracteristicas")
            .iter()
            .filter(|c| c[1].as_str().is_some_and(|t| t.contains("proficiência")))
            .filter_map(|c| c[0].as_str().map(String::from))
            .collect();
        for r in f["recursos"].as_array_mut().into_iter().flatten() {
            let nome = r[0].as_str().unwrap_or("").to_string();
            if r[1].as_f64() == Some(f64::from(antes)) && (nome.starts_with("Sopro ") || pela_prof.contains(&nome)) {
                r[1] = (antes + prof_a_mais).into();
                chegou.push(format!("{nome}: {}", antes + prof_a_mais));
            }
        }
    }
    if [5, 11, 17].contains(&novo) {
        let (de, para) = (pelo_nivel(novo - 1, &[(1, 1), (5, 2), (11, 3)]), pelo_nivel(novo, &[(5, 2), (11, 3), (17, 4)]));
        let truques: Vec<String> = lista(&f["magia"], "lista").iter().filter(|m| m[0] == "Truque" && m[1] != "Rajada Mística").filter_map(|m| m[1].as_str().map(String::from)).collect();
        let cresce = |v: &mut Value| {
            if let Some(t) = v.as_str().and_then(|t| trocar_dado(t, &format!("{de}d"), &format!("{para}d"))) {
                *v = t.into();
            }
        };
        let e_truque = |v: &Value| v.as_str().is_some_and(|n| truques.iter().any(|t| t == n));
        for a in f["ataques"].as_array_mut().into_iter().flatten().filter(|a| e_truque(&a[0])) {
            cresce(&mut a[2]);
        }
        for m in f["magia"]["lista"].as_array_mut().into_iter().flatten().filter(|m| e_truque(&m[1]) && m[2].as_str().is_some_and(|t| t.to_lowercase().contains("causa"))) {
            cresce(&mut m[2]);
        }
    }
    let Some(classe) = classe_de(f, novo) else { return chegou };
    chegou.extend(acertar_contadores(f, &classe, novo));
    let e = |nome: &str| classe.starts_with(nome);
    if e("Ladin") && novo % 2 == 1 {
        let dados = format!("{}d6", novo.div_ceil(2));
        if let Some(a) = f["ataques"].as_array_mut().into_iter().flatten().find(|a| a[0] == "Ataque Furtivo") {
            a[2] = dados.clone().into();
            chegou.push(format!("Ataque Furtivo com {dados}"));
        }
    }
    if e("Mong") && [5, 11, 17].contains(&novo) {
        let dado = |n| format!("1d{}", pelo_nivel(n, &[(1, 6), (5, 8), (11, 10), (17, 12)]));
        for a in f["ataques"].as_array_mut().into_iter().flatten() {
            if !a[0].as_str().is_some_and(|n| DE_TIRO.iter().any(|t| n.to_lowercase().contains(t)))
                && let Some(t) = a[2].as_str().and_then(|t| trocar_dado(t, &dado(novo - 1), &dado(novo)))
            {
                a[2] = t.into();
            }
        }
        chegou.push(format!("golpes com {}", dado(novo)));
    }
    let metros = match novo {
        2 if e("Mong") => 3.0,
        6 | 10 | 14 | 18 if e("Mong") => 1.5,
        5 if e("Bárbar") => 3.0,
        6 if e("Patrulheir") => 3.0,
        _ => 0.0,
    };
    if metros > 0.0 && let Some(m) = texto(f, "desl").trim().strip_suffix(" m").and_then(|t| t.replace(',', ".").parse::<f64>().ok()) {
        let novo = format!("{} m", m + metros).replace('.', ",");
        chegou.push(format!("deslocamento de {novo}"));
        f["desl"] = novo.into();
    }
    chegou
}

/// O atributo que a arma usa.
fn atributo_da_arma(f: &Value, nome: &str, monge: bool) -> &'static str {
    let nome = nome.to_lowercase();
    let tem = |l: &[&str]| l.iter().any(|t| nome.contains(t));
    if tem(&DE_TIRO) || ((monge || tem(&ACUIDADE[..5])) && mod_de(f, "DES") >= mod_de(f, "FOR")) { "DES" } else { "FOR" }
}
fn da_magia(f: &Value) -> Option<&'static str> {
    [("INT", "Intelig"), ("SAB", "Sabed"), ("CAR", "Carism")].into_iter().find(|(a, n)| texto(&f["magia"], "atributo").starts_with(n) || texto(&f["magia"], "atributo") == *a).map(|x| x.0)
}
/// Quanto os atributos somam na CA, pela nota do que a pessoa veste. Nada quando não dá para saber.
fn na_ca(f: &Value, classe: &str) -> Option<i32> {
    let (nota, des) = (texto(f, "caNota"), mod_de(f, "DES"));
    let comeca = |l: &[&str]| l.iter().any(|t| nota.starts_with(t));
    if nota.is_empty() {
        None
    } else if nota.starts_with("Sem armadura") {
        let escudo = nota.contains("escudo");
        let outro = match f["regras"]["ca"].as_str() {
            Some(a) => mod_de(f, a),
            None if classe.starts_with("Bárbar") => mod_de(f, "CON"),
            None if classe.starts_with("Mong") && !escudo => mod_de(f, "SAB"),
            None => 0,
        };
        Some(des + outro)
    } else if comeca(&["Gibão de peles", "Camisão", "Brunea", "Peitoral", "Meia"]) {
        Some(des.min(2))
    } else if comeca(&["Cota de", "Armadura de placas"]) {
        Some(0)
    } else {
        Some(des)
    }
}
/// Sobe atributos e refaz as contas que dependem deles: PV, CA, ataques, CD e contadores. O teto é 20 (30 na dádiva).
fn aumentar(f: &mut Value, mais: &BTreeMap<String, i32>, nivel: usize, teto: i32) -> Result<(), &'static str> {
    const SEIS: [&str; 6] = ["FOR", "DES", "CON", "INT", "SAB", "CAR"];
    let valor = |f: &Value, a: &str| f["atributos"][a].as_f64().unwrap_or(10.0) as i32;
    if mais.iter().any(|(a, n)| !SEIS.contains(&a.as_str()) || !(1..=2).contains(n) || valor(f, a) + n > teto) {
        return Err("pedido_invalido");
    }
    let classe = classe_de(f, nivel).unwrap_or_default();
    let (antes, magia) = (f.clone(), da_magia(f));
    if !f["atributos"].is_object() {
        f["atributos"] = json!({});
    }
    for (a, n) in mais {
        f["atributos"][a] = (valor(f, a) + n).into();
    }
    let a_mais = |f: &Value, a: &str| mod_de(f, a) - mod_de(&antes, a);
    f["pv"] = (inteiro(f, "pv") + a_mais(f, "CON") * nivel as i32).into();
    if let (Some(velha), Some(nova)) = (na_ca(&antes, &classe), na_ca(f, &classe)) {
        f["ca"] = (inteiro(f, "ca") + nova - velha).into();
    }
    let magias: Vec<String> = lista(&f["magia"], "lista").iter().filter_map(|m| m[1].as_str().map(String::from)).collect();
    let depois = f.clone();
    let monge = classe.starts_with("Mong");
    for a in f["ataques"].as_array_mut().into_iter().flatten() {
        let nome = a[0].as_str().unwrap_or("").to_string();
        if magias.contains(&nome) {
            somar_no_bonus(&mut a[1], magia.map_or(0, |m| a_mais(&depois, m)));
            continue;
        }
        let n = mod_de(&depois, atributo_da_arma(&depois, &nome, monge)) - mod_de(&antes, atributo_da_arma(&antes, &nome, monge));
        // Sem bônus de acerto não é golpe de arma: o sopro e o Ataque Furtivo ficam como estão.
        if n != 0 && a[1].as_str().is_some_and(|b| !b.trim().is_empty()) {
            somar_no_bonus(&mut a[1], n);
            if let Some(d) = a[2].as_str().and_then(|d| somar_no_dano(d, n)) {
                a[2] = d.into();
            }
        }
    }
    if let Some(m) = magia {
        let n = a_mais(f, m);
        if n != 0 {
            f["magia"]["cd"] = (inteiro(&f["magia"], "cd") + n).into();
            somar_no_bonus(&mut f["magia"]["ataque"], n);
            let (velho, novo) = (mod_de(&antes, m), mod_de(f, m));
            for l in f["magia"]["lista"].as_array_mut().into_iter().flatten() {
                if let Some(t) = l[2].as_str().filter(|t| l[1] == "Rajada Mística" && t.contains(&format!("1d10+{velho}"))) {
                    l[2] = t.replace(&format!("1d10+{velho}"), &format!("1d10+{novo}")).into();
                }
            }
        }
    }
    if !classe.is_empty() && f["recursos"].is_array() {
        acertar_contadores(f, &classe, nivel);
    }
    Ok(())
}

impl Nucleo {
    /// Resolve uma das escolhas que o nível deixou em `escolhas`: `[[tipo, quantas]]`.
    pub(super) fn evoluir(&mut self, id: Id, evolucao: Evolucao) -> Resposta {
        let p = self.doc("personagem", id).ok_or(INEXISTENTE)?;
        let (nivel, nome_dele) = (self.nivel(p), texto(p, "nome").to_string());
        let mut f = p["ficha"].clone();
        let pendentes: Vec<(String, i32)> = lista(p, "escolhas").iter().filter_map(|e| Some((e[0].as_str()?.to_string(), e[1].as_i64()? as i32))).collect();
        let falta = |tipo: &str| pendentes.iter().find(|(t, _)| t == tipo).map_or(0, |x| x.1);
        let limpo = |t: &str, max: usize| t.trim().chars().take(max).collect::<String>();
        if !f.is_object() {
            return Err("pedido_invalido");
        }
        let novo_poder = |f: &mut Value, nome: String, texto: String| {
            if !f["caracteristicas"].is_array() {
                f["caracteristicas"] = json!([]);
            }
            f["caracteristicas"].as_array_mut().unwrap().push(json!([nome, texto]));
        };
        let (tipo, feitas, frase) = match evolucao {
            Evolucao::Dispensar { escolha } => (escolha, 99, None),
            Evolucao::Atributos { mais } => {
                if falta("atributos") == 0 || mais.values().sum::<i32>() != 2 {
                    return Err("pedido_invalido");
                }
                aumentar(&mut f, &mais, nivel, 20)?;
                let partes: Vec<String> = mais.iter().map(|(a, n)| format!("+{n} em {a}")).collect();
                ("atributos".into(), 1, Some(partes.join(" e ")))
            }
            Evolucao::Talento { nome, texto, atributo } => {
                let (nome, texto) = (limpo(&nome, 80), limpo(&texto, 800));
                let tipo = if falta("dadiva") > 0 { "dadiva" } else { "atributos" };
                if nome.is_empty() || falta(tipo) == 0 {
                    return Err("pedido_invalido");
                }
                if let Some(a) = atributo {
                    aumentar(&mut f, &BTreeMap::from([(a, 1)]), nivel, if tipo == "dadiva" { 30 } else { 20 })?;
                }
                novo_poder(&mut f, format!("Talento: {nome}"), texto);
                (tipo.into(), 1, Some(format!("o talento {nome}")))
            }
            Evolucao::Pericias { pericias } => {
                let ja = textos(&f, "especialidades");
                let treinadas = textos(&f, "pericias");
                let unicas: BTreeSet<&String> = pericias.iter().collect();
                if pericias.is_empty() || unicas.len() != pericias.len() || pericias.len() as i32 > falta("pericias") || pericias.iter().any(|x| ja.contains(x) || !treinadas.contains(x)) {
                    return Err("pedido_invalido");
                }
                let n = pericias.len() as i32;
                let frase = format!("proficiência em dobro em {}", pericias.join(" e "));
                f["especialidades"] = json!(ja.into_iter().chain(pericias).collect::<Vec<_>>());
                ("pericias".into(), n, Some(frase))
            }
            Evolucao::Poder { escolha, nome, texto: t } => {
                let (nome, t) = (limpo(&nome, 80), limpo(&t, 800));
                if nome.is_empty() || !["estilo", "meta", "invocacao"].contains(&escolha.as_str()) || falta(&escolha) == 0 || lista(&f, "caracteristicas").iter().any(|c| c[0] == nome.as_str()) {
                    return Err("pedido_invalido");
                }
                let regra = match nome.as_str() {
                    "Estilo: Defesa" => "defesa",
                    "Estilo: Arquearia" => "arquearia",
                    _ => "",
                };
                if !regra.is_empty() && !ligado(&f["regras"], regra) {
                    if !f["regras"].is_object() {
                        f["regras"] = json!({});
                    }
                    f["regras"][regra] = true.into();
                    if regra == "defesa" && !texto(&f, "caNota").is_empty() && !texto(&f, "caNota").starts_with("Sem armadura") {
                        f["ca"] = (inteiro(&f, "ca") + 1).into();
                    } else if regra == "arquearia" {
                        for a in f["ataques"].as_array_mut().into_iter().flatten().filter(|a| a[0].as_str().is_some_and(|n| DE_TIRO.iter().any(|t| n.to_lowercase().contains(t)))) {
                            somar_no_bonus(&mut a[1], 2);
                        }
                    }
                }
                let car = mod_de(&f, "CAR");
                if nome == "Explosão Agonizante" && car > 0 {
                    for l in f["magia"]["lista"].as_array_mut().into_iter().flatten().filter(|l| l[1] == "Rajada Mística") {
                        if let Some(t) = l[2].as_str().filter(|t| !t.contains("1d10+")) {
                            l[2] = t.replace("1d10", &format!("1d10+{car}")).into();
                        }
                    }
                }
                let frase = nome.clone();
                novo_poder(&mut f, nome, t);
                (escolha, 1, Some(frase))
            }
        };
        let restam: Vec<Value> = pendentes.into_iter().map(|(t, n)| if t == tipo { (t, n - feitas) } else { (t, n) }).filter(|(_, n)| *n > 0).map(|(t, n)| json!([t, n])).collect();
        self.mudar("personagem", id, |p| {
            p["ficha"] = f;
            p["escolhas"] = json!(restam);
        });
        Ok(Feito { noticia: frase.map(|f| format!("{nome_dele} escolheu {f}")), ..Default::default() })
    }
}
