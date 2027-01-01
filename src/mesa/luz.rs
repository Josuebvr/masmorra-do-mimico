//! O que o grupo enxerga. As paredes e as portas fechadas tapam a vista. No escuro, cada um vê até onde
//! vai a própria luz ou a visão no escuro, e também o que outra luz alcança.

use super::{fechadura::e_porta, *};
use crate::mesa::{nevoa::P, parede::Casa};

/// Ninguém enxerga além disto, em casas: 36 m, a maior visão no escuro das fichas.
const LONGE: f64 = 24.0;
/// Com luz, a quantas casas se dá por falta de quem espera numa sala.
const AVISTA: f64 = 12.0;

/// Como procurar na bolsa, o nome que aparece na pessoa, até onde ilumina (em casas), quantos minutos dura, e se gasta.
struct Fonte {
    nome: &'static str,
    plural: &'static str,
    acesa: &'static str,
    casas: i32,
    minutos: i32,
    gasta: bool,
}
const FONTES: [Fonte; 4] = [
    Fonte { nome: "tocha", plural: "tochas", acesa: "Tocha acesa", casas: 8, minutos: 60, gasta: true },
    Fonte { nome: "lanterna", plural: "lanternas", acesa: "Lanterna acesa", casas: 12, minutos: 360, gasta: false },
    Fonte { nome: "lâmpada", plural: "lâmpadas", acesa: "Lâmpada acesa", casas: 9, minutos: 360, gasta: false },
    Fonte { nome: "vela", plural: "velas", acesa: "Vela acesa", casas: 2, minutos: 60, gasta: true },
];
/// Os pacotes de aventura que trazem a fonte dentro. Desses não se desconta.
fn no_pacote(fonte: &str) -> &'static [&'static str] {
    match fonte {
        "tocha" => &["pacote de explorador", "pacote de masmorra"],
        "lanterna" => &["pacote de assaltante", "pacote de artista"],
        "lâmpada" => &["pacote de sacerdote"],
        _ => &["pacote de assaltante"],
    }
}

/// “Visão no escuro, 18 m”: 12 casas.
fn visao_no_escuro(p: &Value) -> f64 {
    let sentidos = texto(&p["ficha"], "sentidos").to_lowercase();
    let da_ficha = sentidos.split_once("visão no escuro").map_or(0.0, |(_, resto)| if resto.contains(|c: char| c.is_ascii_digit()) { metros_da_ficha(&resto.into()) / CASA_M } else { 12.0 });
    da_ficha.max(das_magias(p, "visao"))
}
fn das_magias(p: &Value, campo: &str) -> f64 {
    p["magias"].as_object().into_iter().flatten().map(|(_, e)| f64::from(inteiro(e, campo))).fold(0.0, f64::max)
}
/// Uma linha com as casas que passam por ela: de um em um até o fim.
fn a_cada_casa(pontos: &[P], casas: f64, prop: f64) -> Vec<P> {
    let mut v = vec![pontos[0]];
    for t in pontos.windows(2) {
        let (dx, dy) = (t[1][0] - t[0][0], t[1][1] - t[0][1]);
        let n = ((dx * casas).abs().max((dy * prop * casas).abs()).round() as u32).clamp(1, 60);
        v.extend((1..=n).map(|i| f64::from(i) / f64::from(n)).map(|k| [t[0][0] + dx * k, t[0][1] + dy * k]));
    }
    v
}

impl Nucleo {
    /// Os personagens que estão neste mapa.
    fn grupo_em(&self, mapa: Id) -> impl Iterator<Item = (Id, &Value)> {
        self.todos("peca").filter(move |(_, p)| id_em(p, "mapa") == Some(mapa) && id_em(p, "personagem").is_some())
    }
    /// Até onde esta peça enxerga sozinha, em casas.
    fn raio_de(&self, peca: &Value, desenho: &Desenho) -> f64 {
        if !desenho.escuro {
            return desenho.visao.unwrap_or(4.0).clamp(1.0, LONGE);
        }
        let p = id_em(peca, "personagem").and_then(|id| self.doc("personagem", id)).unwrap_or(&Value::Null);
        visao_no_escuro(p).max(das_magias(p, "luz")).clamp(1.0, LONGE)
    }
    /// O que está aceso: as luzes do mapa e as que o grupo carrega.
    fn luzes(&self, mapa: Id, desenho: &Desenho) -> Vec<(P, f64)> {
        if !desenho.escuro {
            return vec![];
        }
        let levadas = self.grupo_em(mapa).filter_map(|(_, p)| {
            let luz = das_magias(self.doc("personagem", id_em(p, "personagem")?)?, "luz");
            (luz > 0.0).then_some(([numero(p, "x"), numero(p, "y")], luz.min(LONGE)))
        });
        desenho.luzes.iter().take(200).map(|l| ([l.x, l.y], l.casas.clamp(1.0, LONGE))).chain(levadas).collect()
    }
    /// As paredes que tapam a vista, com as portas fechadas. Por uma grade se enxerga.
    pub(super) fn muro_da_vista(&self, mapa: Id, desenho: &Desenho, prop: f64) -> Option<Muro> {
        let mut muro = Muro::de(&desenho.paredes, prop)?;
        self.fechar_portas(&mut muro, mapa, |b| texto(b, "tipo") == "porta");
        Some(muro)
    }

    /// A névoa some do que a peça vê enquanto anda por `pontos`, ou de onde ela está.
    pub(super) fn olhar_de(&mut self, mapa: Id, peca: Id, pontos: &[P]) {
        let (Some(m), Some(p)) = (self.doc("imagem", mapa), self.doc("peca", peca)) else { return };
        let (desenho, prop) = (Desenho::de(&m["desenho"]), Self::prop(m));
        if self.sem_mestre || !desenho.segue() || pontos.is_empty() {
            return;
        }
        let (raio, luzes) = (self.raio_de(p, &desenho), self.luzes(mapa, &desenho));
        let Some(muro) = self.muro_da_vista(mapa, &desenho, prop) else {
            // Sem paredes, a névoa some em roda.
            let c = desenho.grade.casas();
            let mut trechos: Vec<(Id, P, P, f64)> = if pontos.len() == 1 { vec![(peca, pontos[0], pontos[0], raio)] } else { pontos.windows(2).map(|t| (peca, t[0], t[1], raio)).collect() };
            let aqui = pontos[pontos.len() - 1];
            let perto = |l: P| ((l[0] - aqui[0]) * c).hypot((l[1] - aqui[1]) * prop * c) <= LONGE;
            trechos.extend(luzes.into_iter().filter(|(l, _)| perto(*l)).map(|(l, r)| (-1, l, l, r)));
            trechos.retain(|(_, de, ate, r)| desenho.abrir_caminho(*de, *ate, *r, prop));
            if !trechos.is_empty() {
                self.mudar("imagem", mapa, |v| trechos.into_iter().for_each(|(quem, de, ate, r)| andar_na_nevoa(&mut v["desenho"], quem, r / c, de, ate)));
            }
            return;
        };
        let aberto = desenho.olhar(prop);
        let mut sei: HashMap<Casa, bool> = HashMap::new();
        let mut novas: BTreeSet<(i32, i32)> = BTreeSet::new();
        for de in a_cada_casa(pontos, muro.casas(), prop) {
            muro.vistas(de, raio, &luzes, LONGE, |c| {
                // Deitada, para as corridas saírem prontas.
                if !*sei.entry(c).or_insert_with(|| aberto(muro.meio(c))) {
                    novas.insert((c.1, c.0));
                }
            });
        }
        if novas.is_empty() {
            return;
        }
        let (casas, grade) = (em_corridas(&novas), json!(muro.grade()));
        self.mudar("imagem", mapa, |v| {
            let d = &mut v["desenho"];
            if !d["passos"].is_array() {
                d["passos"] = json!([]);
            }
            let Some(passos) = d["passos"].as_array_mut() else { return };
            // O que cada passo descobriu fica separado por ponto e vírgula, para dar para desfazer o último.
            match passos.last_mut().filter(|s| ligado(s, "abre") && s["casas"].is_string() && s["g"] == grade) {
                Some(s) => s["casas"] = format!("{};{casas}", texto(s, "casas")).into(),
                None => passos.push(json!({ "sala": null, "abre": true, "g": grade, "casas": casas })),
            }
        });
    }
    /// Algo mudou sem ninguém andar: uma porta abriu, uma luz acendeu, alguém chegou.
    pub(super) fn grupo_olha(&mut self) {
        let Some((mapa, _)) = self.mapa_ativo() else { return };
        let gente: Vec<(Id, P)> = self.grupo_em(mapa).map(|(i, p)| (i, [numero(p, "x"), numero(p, "y")])).collect();
        for (peca, onde) in gente {
            self.olhar_de(mapa, peca, &[onde]);
        }
        self.despertar(mapa);
    }
    /// Quem espera numa sala aparece quando alguém do grupo o enxerga, e com ele o bando todo.
    pub(super) fn despertar(&mut self, mapa: Id) {
        let a_espera: Vec<(Id, P, &str)> = self.todos("peca").filter(|(_, p)| id_em(p, "mapa") == Some(mapa) && p["espera"] == true).map(|(i, p)| (i, [numero(p, "x"), numero(p, "y")], texto(p, "bando"))).collect();
        let Some(m) = self.doc("imagem", mapa).filter(|_| !a_espera.is_empty() && !self.sem_mestre) else { return };
        let (desenho, prop) = (Desenho::de(&m["desenho"]), Self::prop(m));
        let olhos: Vec<(P, f64)> = self.grupo_em(mapa).map(|(_, p)| ([numero(p, "x"), numero(p, "y")], if desenho.escuro { self.raio_de(p, &desenho) } else { AVISTA })).collect();
        let (luzes, muro) = (self.luzes(mapa, &desenho), self.muro_da_vista(mapa, &desenho, prop).unwrap_or_else(|| Muro::vazio(desenho.grade.casas(), desenho.grade.x, desenho.grade.y, prop)));
        let viu = |p: P| desenho.aberto(p, prop) && olhos.iter().any(|(de, raio)| muro.alguem_ve(*de, *raio, &luzes, LONGE, muro.casa(p)));
        let bandos: HashSet<&str> = a_espera.iter().filter(|(_, p, _)| viu(*p)).map(|x| x.2).collect();
        let saem: Vec<Id> = a_espera.iter().filter(|x| bandos.contains(x.2)).map(|x| x.0).collect();
        for id in saem {
            self.mudar("peca", id, |p| (p["revelada"], p["espera"]) = (true.into(), false.into()));
        }
    }
    /// Gravar isto muda o que se vê?
    pub(super) fn muda_a_vista(tipo: &str, antes: Option<&Value>, depois: &Value) -> bool {
        let outro = |campo: &str| antes.is_none_or(|a| a[campo] != depois[campo]);
        match tipo {
            "peca" => id_em(depois, "personagem").is_some() && outro("mapa"),
            "palco" => outro("mapa") || outro("escondido"),
            "bau" => e_porta(depois) && ligado(depois, "aberto") && antes.is_some_and(|a| !ligado(a, "aberto")),
            "imagem" => antes.is_some_and(|a| ["escuro", "luzes", "visao"].iter().any(|c| a["desenho"][c] != depois["desenho"][c])),
            _ => false,
        }
    }

    /// No escuro, quem não é do grupo só aparece se alguém o enxerga agora.
    pub(super) fn enxerga(&self, mapa: Id, desenho: &Desenho, prop: f64) -> impl Fn(P) -> bool {
        let olhos: Vec<(P, f64)> = if desenho.escuro { self.grupo_em(mapa).map(|(_, p)| ([numero(p, "x"), numero(p, "y")], self.raio_de(p, desenho))).collect() } else { vec![] };
        let (luzes, muro) = (self.luzes(mapa, desenho), self.muro_da_vista(mapa, desenho, prop).unwrap_or_else(|| Muro::vazio(desenho.grade.casas(), desenho.grade.x, desenho.grade.y, prop)));
        move |p| olhos.is_empty() || olhos.iter().any(|(de, raio)| muro.alguem_ve(*de, *raio, &luzes, LONGE, muro.casa(p)))
    }
    /// Para a tela do jogador escurecer o que ninguém está vendo.
    pub(super) fn visao_da_luz(&self, mapa: Id, desenho: &Desenho) -> Value {
        if !desenho.escuro {
            return Value::Null;
        }
        let olhos: Vec<Value> = self.grupo_em(mapa).map(|(_, p)| json!([p["x"], p["y"], self.raio_de(p, desenho)])).collect();
        json!({ "olhos": olhos, "luzes": self.luzes(mapa, desenho).into_iter().map(|(p, r)| json!([p[0], p[1], r])).collect::<Vec<_>>() })
    }

    /// Acende o que a pessoa traz na bolsa. Apagar é tirar a marca.
    pub(super) fn acender(&mut self, id: Id, fonte: &str, dado: Dado) -> Resposta {
        let f = FONTES.iter().find(|f| f.nome == fonte).ok_or("pedido_invalido")?;
        let p = self.doc("personagem", id).ok_or(INEXISTENTE)?;
        let nome = texto(p, "nome").to_string();
        if Self::pv(p) == 0 {
            return Err("caido");
        }
        let itens = textos(&p["ficha"], "equipamento");
        // "Tocha", "10 tochas", "Lanterna coberta".
        let conta = |t: &str| {
            let t = t.to_lowercase();
            match t.split_once(' ') {
                Some((n, resto)) if resto.starts_with(f.plural) => n.parse::<i64>().ok().filter(|n| *n > 0),
                _ => (t.starts_with(f.nome) && !t.starts_with(f.plural)).then_some(1),
            }
        };
        let tem = itens.iter().find_map(|t| Some((t.clone(), conta(t)?)));
        if tem.is_none() && !Self::carrega(p, no_pacote(f.nome)) {
            return Err("sem_recurso");
        }
        if f.gasta && let Some((linha, n)) = tem {
            let mut letras = f.nome.chars();
            let uma = letras.next().map_or(String::new(), |c| c.to_uppercase().collect::<String>() + letras.as_str());
            let sobra = match n {
                1 => vec![],
                2 => vec![uma],
                _ => vec![format!("{} {}", n - 1, f.plural)],
            };
            self.trocar_na_bolsa(id, sobra, vec![linha], 0)?;
        }
        // Uma luz por vez nas mãos.
        for outra in FONTES.iter().filter(|o| o.acesa != f.acesa) {
            self.tirar_condicao(id, outra.acesa);
        }
        let encanto = Encanto { luz: f.casas, dura: f.minutos, ..Default::default() };
        self.encantar(Some(id), None, &Marca { condicao: f.acesa.into(), encanto, ..Default::default() }, dado);
        let artigo = if f.nome == "vela" || f.nome == "tocha" { "uma" } else { "a" };
        Ok(Feito { noticia: Some(format!("{nome} acende {artigo} {}", f.nome)), ..Default::default() })
    }
}

/// "x,y,n": a casa em que começa e quantas seguem na mesma linha. Entra por linha e depois por coluna.
fn em_corridas(casas: &BTreeSet<(i32, i32)>) -> String {
    let mut v: Vec<(i32, i32, i32)> = vec![];
    for &(y, x) in casas {
        match v.last_mut() {
            Some((a, b, n)) if *b == y && *a + *n == x => *n += 1,
            _ => v.push((x, y, 1)),
        }
    }
    v.iter().map(|(x, y, n)| format!("{x},{y},{n}")).collect::<Vec<_>>().join(" ")
}
