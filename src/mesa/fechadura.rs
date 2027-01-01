//! Portas, grades e tudo o que está trancado, como no SRD 5.2: ferramentas de ladrão com Destreza
//! (Prestidigitação), ou o braço, com Força (Atletismo), que é mais difícil. A CD só o mestre vê.

use std::collections::HashSet;

use crate::mesa::parede::Casa;
use super::*;

const CD_COMUM: i32 = 15;
/// Arrombar é mais difícil que abrir a fechadura com calma.
const NO_BRACO: i32 = 5;
/// Desta CD em diante não há teste: só o mestre abre.
const NAO_CEDE: i32 = 40;
/// Quantas casas a mais que a linha reta dá para andar por onde ainda não se vê.
const FOLGA_NO_ESCURO: u32 = 2;

#[derive(Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "snake_case")]
pub enum Jeito {
    Ferramentas,
    Forca,
}

pub(super) fn e_porta(b: &Value) -> bool {
    matches!(texto(b, "tipo"), "porta" | "grade")
}
/// Alguma parte dele está fora da névoa? A porta fica em cima da linha: basta ver um dos lados.
pub(super) fn a_vista(b: &Value, casas: f64, prop: f64, aberto: impl Fn([f64; 2]) -> bool) -> bool {
    let (larg, alt) = (numero(b, "larg"), numero(b, "alt"));
    let folga = |n: f64| (n / 2.0 - 0.25).clamp(0.0, 10.0);
    let (dx, dy) = match e_porta(b) {
        true if larg <= alt => (0.4, 0.0),
        true => (0.0, 0.4),
        false => (folga(larg), folga(alt)),
    };
    let meio = [numero(b, "x"), numero(b, "y")];
    [(0.0, 0.0), (-dx, -dy), (dx, dy), (-dx, dy), (dx, -dy)].into_iter().any(|(x, y)| aberto([meio[0] + x / casas, meio[1] + y / casas / prop]))
}
fn o_que_e(b: &Value) -> &'static str {
    match texto(b, "tipo") {
        "porta" => "a porta",
        "grade" => "a grade",
        "caixa" => "o caixote",
        "barril" => "o barril",
        "estante" => "a estante",
        "armas" => "o suporte de armas",
        "sarcofago" => "o sarcófago",
        "carroca" => "a carroça",
        _ => "o baú",
    }
}
/// Os pacotes de aventura que trazem um pé de cabra dentro.
const PE_DE_CABRA: &[&str] = &["pé de cabra", "pe de cabra", "pacote de masmorra", "pacote de assaltante"];

/// Bônus, vantagem por treino ou ferramenta, e com o que se tenta.
struct Teste {
    bonus: i32,
    vantagem: bool,
    com: &'static str,
}

impl Nucleo {
    pub(super) fn carrega(p: &Value, nomes: &[&str]) -> bool {
        let soltos = texto(p, "inventario").to_lowercase();
        let bolsa = textos(&p["ficha"], "equipamento").into_iter().map(|t| t.to_lowercase());
        bolsa.chain([soltos]).any(|t| nomes.iter().any(|n| t.contains(n)))
    }
    fn teste_de_abrir(p: &Value, porta: bool, jeito: Jeito) -> Result<Teste, &'static str> {
        let f = &p["ficha"];
        let sabe = |campo: &str, pericia: &str| textos(f, campo).iter().any(|x| x == pericia);
        let prof = inteiro(f, "prof").clamp(0, 10);
        let treino = |pericia: &str| if sabe("especialidades", pericia) { 2 * prof } else if sabe("pericias", pericia) { prof } else { 0 };
        if jeito == Jeito::Forca {
            let (cabra, ariete) = (Self::carrega(p, PE_DE_CABRA), porta && Self::carrega(p, &["aríete", "ariete"]));
            let com = if cabra { ", com pé de cabra" } else if ariete { ", com aríete" } else { "" };
            let extra = if ariete && !cabra { 4 } else { 0 };
            return Ok(Teste { bonus: Self::modificador(p, "FOR") + treino("Atletismo") + extra, vantagem: cabra, com });
        }
        if !Self::carrega(p, &["ferramentas de ladr", "ferramenta de ladr", "gazua"]) {
            return Err("sem_ferramentas");
        }
        // Treino na ferramenta ou na perícia soma a proficiência; nos dois, ainda dá vantagem.
        let ferramenta = texto(f, "proficiencias").to_lowercase().contains("ladr") || textos(f, "linha").iter().any(|l| l == "Criminoso");
        let mao = treino("Prestidigitação");
        let bonus = Self::modificador(p, "DES") + if ferramenta { mao.max(prof) } else { mao };
        Ok(Teste { bonus, vantagem: ferramenta && mao > 0, com: "" })
    }

    /// Um teste para abrir o que está trancado. Na luta gasta a ação: um por turno.
    pub(super) fn destrancar(&mut self, quem: Papel, id: Id, alvo: Id, jeito: Jeito, modo: Modo, dado: Dado) -> Resposta {
        let p = self.conferir_dono(quem, id)?;
        let nome = texto(p, "nome").to_string();
        let b = self.doc("bau", alvo).ok_or(INEXISTENTE)?;
        if let Papel::Jogador(_) = quem {
            self.alcanca(id, p, b)?;
        }
        if ligado(b, "aberto") {
            return Err("ja_aberto");
        }
        if !ligado(b, "trancado") {
            return self.abrir_bau(quem, id, alvo);
        }
        let (porta, coisa) = (e_porta(b), o_que_e(b));
        let cd = b["cd"].as_i64().map_or(CD_COMUM, |n| n.clamp(1, 99) as i32);
        if cd >= NAO_CEDE {
            return Err("nao_cede");
        }
        let t = Self::teste_de_abrir(p, porta, jeito)?;
        let bonus = t.bonus + Self::cansaco(p);
        let modo = match (modo, t.vantagem) {
            (Modo::Desvantagem, true) => Modo::Normal,
            (Modo::Normal, true) => Modo::Vantagem,
            (m, _) => m,
        };
        if let Some(mut k) = self.combate().filter(|k| k.personagem_da_vez() == Some(id) && quem != Papel::Mestre && self.config("movimento") != "livre") {
            if k.tentou {
                return Err("ja_tentou");
            }
            if self.confere_regras() && !k.acao.is_empty() {
                return Err("sem_acao");
            }
            k.tentou = true;
            k.acao = "Abrir uma tranca".into();
            self.guardar_combate(Some(k));
        }
        let r = dados::rolar(&if bonus == 0 { "d20".into() } else { format!("d20{bonus:+}") }, modo, false, dado).ok_or("dados_invalidos")?;
        let forca = jeito == Jeito::Forca;
        let abriu = r.total >= if forca { cd + NO_BRACO } else { cd };
        let rotulo = format!("{} {coisa}{}: {}", if forca { "Arrombar" } else { "Destrancar" }, t.com, if abriu { "conseguiu" } else { "não cedeu" });
        self.mudar("bau", alvo, |b| {
            b["sabido"] = true.into();
            if abriu {
                b["trancado"] = false.into();
                b["arrombado"] = forca.into();
            } else {
                b["falhas"] = (inteiro(b, "falhas") + 1).into();
            }
        });
        // Se a bolsa estiver cheia, fica destrancado para outra pessoa abrir.
        let mut feito = if abriu { self.abrir_bau(Papel::Mestre, id, alvo).unwrap_or_default() } else { Feito::default() };
        feito.rolagem = Some((nome, rotulo, r));
        Ok(feito)
    }

    /// Uma porta se abre e se fecha; arrombada, não fecha mais.
    pub(super) fn mexer_na_porta(&mut self, id: Id, b: &Value) -> Resposta {
        let aberta = ligado(b, "aberto");
        if aberta && ligado(b, "arrombado") {
            return Err("arrombada");
        }
        self.mudar("bau", id, |b| {
            b["aberto"] = (!aberta).into();
            b["trancado"] = false.into();
        });
        if !aberta {
            self.grupo_olha();
        }
        Ok(Feito::default())
    }

    /// Entre a peça e o baú, ou a porta em que se vai mexer, não pode haver parede nem outra porta fechada.
    pub(super) fn ao_alcance(&self, mapa: Id, desenho: &Desenho, prop: f64, de: [f64; 2], b: &Value, ate: i32) -> Result<(), &'static str> {
        let (alvo, larg, alt) = ([numero(b, "x"), numero(b, "y")], numero(b, "larg"), numero(b, "alt"));
        let Some(mut muro) = Muro::de(&desenho.paredes, prop) else {
            // Sem paredes desenhadas, a porta vale por um pedaço da parede em volta dela.
            let tapa = !e_porta(b) && self.porta_no_caminho(mapa, desenho, prop, de, alvo, 2.0);
            return if tapa { Err("porta_fechada") } else { Ok(()) };
        };
        let casas = muro.ocupa(alvo, larg, alt, e_porta(b));
        self.fechar_portas(&mut muro, mapa, |b| ligado(b, "oculto"));
        let mut com_portas = muro.clone();
        self.fechar_portas(&mut com_portas, mapa, |b| !ligado(b, "oculto"));
        match () {
            _ if com_portas.encosta(de, &casas, ate) => Ok(()),
            _ if muro.encosta(de, &casas, ate) => Err("porta_fechada"),
            _ => Err("parede"),
        }
    }
    /// As casas a que alguém do grupo chega sem abrir nada. Por uma grade se enxerga, então ela não conta.
    /// Nada, se o mapa não tem paredes ou se ninguém do grupo está nele.
    pub(super) fn onde_o_grupo_chega(&self, mapa: Id, desenho: &Desenho, prop: f64) -> Option<(Muro, HashSet<Casa>)> {
        let mut muro = Muro::de(&desenho.paredes, prop)?;
        self.fechar_portas(&mut muro, mapa, |b| ligado(b, "oculto") || texto(b, "tipo") == "porta");
        let mut chao: Option<HashSet<Casa>> = None;
        for (_, p) in self.todos("peca").filter(|(_, p)| id_em(p, "mapa") == Some(mapa) && id_em(p, "personagem").is_some()) {
            let (de, chao) = ([numero(p, "x"), numero(p, "y")], chao.get_or_insert_default());
            if !chao.contains(&muro.casa(de)) {
                chao.extend(muro.alcance(de));
            }
        }
        Some((muro, chao?))
    }

    /// As portas fechadas do mapa, das que `servem`.
    pub(super) fn fechar_portas(&self, muro: &mut Muro, mapa: Id, servem: impl Fn(&Value) -> bool) {
        for (_, b) in self.todos("bau").filter(|(_, b)| e_porta(b) && id_em(b, "mapa") == Some(mapa) && !ligado(b, "aberto") && servem(b)) {
            muro.fechar([numero(b, "x"), numero(b, "y")], numero(b, "larg"), numero(b, "alt"));
        }
    }
    /// Por onde o jogador anda para chegar lá. Nada, se o mapa não tem paredes e o caminho reto está livre.
    /// Pelo que já conhece, pode dar quantas voltas quiser; névoa adentro, só quase em linha reta.
    pub(super) fn a_pe(&self, mapa: Id, desenho: &Desenho, prop: f64, de: [f64; 2], ate: [f64; 2]) -> Result<Option<Rota>, &'static str> {
        let Some(mut muro) = Muro::de(&desenho.paredes, prop) else {
            return if self.porta_no_caminho(mapa, desenho, prop, de, ate, 0.5) { Err("porta_fechada") } else { Ok(None) };
        };
        let aberto = desenho.olhar(prop);
        let rota = |m: &Muro| {
            let conhecida = if aberto(ate) { m.rota(de, ate, |c| aberto(m.meio(c))) } else { None };
            conhecida.or_else(|| m.rota(de, ate, |_| true).filter(|r| r.passos <= r.direto + FOLGA_NO_ESCURO))
        };
        // A porta secreta segura como parede, e o aviso é o mesmo: dizer mais entregaria o segredo.
        self.fechar_portas(&mut muro, mapa, |b| ligado(b, "oculto"));
        let mut com_portas = muro.clone();
        self.fechar_portas(&mut com_portas, mapa, |b| !ligado(b, "oculto"));
        match rota(&com_portas) {
            Some(r) => Ok(Some(r)),
            None if rota(&muro).is_some() => Err("porta_fechada"),
            None => Err("parede"),
        }
    }
    pub(super) fn paredes_a_vista(&self, mapa: Id, desenho: &Desenho, prop: f64) -> Value {
        let Some(mut muro) = Muro::de(&desenho.paredes, prop).filter(|_| self.config("movimento") != "livre") else { return Value::Null };
        self.fechar_portas(&mut muro, mapa, |b| ligado(b, "oculto"));
        muro.a_vista(desenho.olhar(prop))
    }

    /// Alguma porta fechada, que o jogador conhece, no caminho reto entre os dois pontos?
    /// `metade`: até quantas casas para cada lado do meio dela ainda conta.
    fn porta_no_caminho(&self, mapa: Id, desenho: &Desenho, prop: f64, de: [f64; 2], ate: [f64; 2], metade: f64) -> bool {
        let c = desenho.grade.casas();
        let casa = |p: [f64; 2]| [p[0] * c, p[1] * prop * c];
        let (a, z) = (casa(de), casa(ate));
        self.todos("bau").any(|(_, b)| {
            if !e_porta(b) || id_em(b, "mapa") != Some(mapa) || ligado(b, "aberto") || ligado(b, "oculto") {
                return false;
            }
            let meio = casa([numero(b, "x"), numero(b, "y")]);
            // `i` é o eixo que atravessa a porta; `j`, o que corre ao longo dela.
            let (i, j) = if numero(b, "larg") > numero(b, "alt") { (1, 0) } else { (0, 1) };
            let (antes, depois) = (a[i] - meio[i], z[i] - meio[i]);
            if antes * depois >= 0.0 {
                return false;
            }
            let onde = a[j] + (z[j] - a[j]) * antes / (antes - depois);
            (onde - meio[j]).abs() <= metade
        })
    }
}
