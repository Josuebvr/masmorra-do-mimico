//! O mapa: névoa, grade e o que cada peça revela.
//!
//! Posições são frações da imagem (0 a 1). `prop` é a altura dividida pela largura,
//! para que as distâncias saiam iguais nos dois sentidos.

use std::collections::HashSet;

use serde::Deserialize;
use serde_json::Value;

use super::parede::{Casa, Paredes};

pub type P = [f64; 2];
/// Lado de uma casa, em metros.
pub const CASA_M: f64 = 1.5;

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct Desenho {
    pub nevoa: bool,
    pub salas: Vec<Sala>,
    /// Do mais antigo ao mais novo: em cada ponto vale o último.
    pub passos: Vec<Passo>,
    pub grade: Grade,
    /// A névoa some em volta de quem anda. Sem nada escolhido, some.
    pub segue: Option<bool>,
    /// Até onde ela some, em casas.
    pub visao: Option<f64>,
    /// Aqui só se enxerga com luz ou com visão no escuro.
    pub escuro: bool,
    pub luzes: Vec<Luz>,
    pub paredes: Paredes,
}
/// Tocha na parede, fogueira, janela: até quantas casas ela alcança.
#[derive(Deserialize, Default)]
#[serde(default)]
pub struct Luz {
    pub x: f64,
    pub y: f64,
    pub casas: f64,
}
#[derive(Deserialize, Default)]
#[serde(default)]
pub struct Sala {
    pub id: i64,
    pub pontos: String,
}
#[derive(Deserialize, Default)]
#[serde(default)]
pub struct Passo {
    pub sala: Option<i64>,
    pub abre: bool,
    pub raio: f64,
    pub pontos: String,
    /// As casas que alguém viu, "x,y,n" em corridas, na grade `g`: casas na largura, x e y.
    pub casas: String,
    pub g: [f64; 3],
}
#[derive(Deserialize)]
#[serde(default)]
pub struct Grade {
    pub ligada: bool,
    pub casas: f64,
    pub x: f64,
    pub y: f64,
}
impl Default for Grade {
    fn default() -> Self {
        Grade { ligada: false, casas: 30.0, x: 0.0, y: 0.0 }
    }
}

/// "0.1,0.2 0.3,0.4"
fn pontos(texto: &str) -> Vec<P> {
    texto
        .split_whitespace()
        .filter_map(|par| {
            let (x, y) = par.split_once(',')?;
            Some([x.parse().ok()?, y.parse().ok()?])
        })
        .collect()
}

fn dentro(v: &[P], [x, y]: P) -> bool {
    let n = v.len();
    let cruzamentos = (0..n).filter(|i| {
        let (a, b) = (v[*i], v[(i + 1) % n]);
        (a[1] > y) != (b[1] > y) && a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]) > x
    });
    cruzamentos.count() % 2 == 1
}

fn distancia(p: P, a: P, b: P, prop: f64) -> f64 {
    let (px, py) = (p[0] - a[0], (p[1] - a[1]) * prop);
    let (dx, dy) = (b[0] - a[0], (b[1] - a[1]) * prop);
    let c = dx * dx + dy * dy;
    let t = if c > 0.0 { ((px * dx + py * dy) / c).clamp(0.0, 1.0) } else { 0.0 };
    (px - t * dx).hypot(py - t * dy)
}

fn casas_vistas(texto: &str) -> HashSet<Casa> {
    let corrida = |t: &str| {
        let mut n = t.split(',').map(|n| n.parse::<i32>().ok());
        let (x, y, q) = (n.next()??, n.next()??, n.next()??.clamp(0, 600));
        Some((0..q).map(move |i| (x + i, y)))
    };
    texto.split([' ', ';']).filter_map(corrida).flatten().collect()
}

enum Forma {
    Sala(Vec<P>),
    Traco(f64, Vec<P>),
    Casas([f64; 3], HashSet<Casa>),
}
/// O desenho com os pontos já lidos, para perguntar por muitos lugares de uma vez.
struct Lido {
    nevoa: bool,
    passos: Vec<(bool, Forma)>,
}
impl Lido {
    fn aberto(&self, p: P, prop: f64) -> bool {
        let atinge = |(_, forma): &&(bool, Forma)| match forma {
            Forma::Sala(v) => dentro(v, p),
            Forma::Traco(raio, v) => {
                let fim = v.len().saturating_sub(1);
                (0..v.len().min(fim.max(1))).any(|i| distancia(p, v[i], v[(i + 1).min(fim)], prop) <= *raio)
            }
            Forma::Casas([c, x, y], v) => v.contains(&((p[0] * c - x + 1e-6).floor() as i32, (p[1] * prop * c - y + 1e-6).floor() as i32)),
        };
        !self.nevoa || self.passos.iter().rev().find(atinge).is_some_and(|s| s.0)
    }
}

impl Desenho {
    fn ler(&self) -> Lido {
        let sala = |id: i64| self.salas.iter().find(|x| x.id == id).map(|x| pontos(&x.pontos)).unwrap_or_default();
        let forma = |s: &Passo| match s.sala {
            Some(id) => Forma::Sala(sala(id)),
            None if !s.casas.is_empty() => Forma::Casas(s.g, casas_vistas(&s.casas)),
            None => Forma::Traco(s.raio, pontos(&s.pontos)),
        };
        let passos = self.passos.iter().map(|s| (s.abre, forma(s))).collect();
        Lido { nevoa: self.nevoa, passos }
    }
    pub fn segue(&self) -> bool {
        self.nevoa && self.segue != Some(false)
    }
    /// Falta abrir algo, a tantas casas em volta, para quem anda de `de` até `ate`?
    pub fn abrir_caminho(&self, de: P, ate: P, casas: f64, prop: f64) -> bool {
        let raio = casas / self.grade.casas();
        let (lido, n) = (self.ler(), ((distancia(ate, de, de, prop) / raio * 2.0).ceil() as u32).clamp(1, 60));
        let em_volta = |c: P| {
            (0..24).map(move |k| {
                let (r, a) = (raio * if k % 3 == 0 { 0.5 } else { 0.96 }, f64::from(k) * std::f64::consts::TAU / 24.0);
                [c[0] + r * a.cos(), c[1] + r * a.sin() / prop]
            })
        };
        let no_mapa = |p: &P| p.iter().all(|v| (0.0..=1.0).contains(v));
        (0..=n)
            .map(|i| f64::from(i) / f64::from(n))
            .map(|t| [de[0] + (ate[0] - de[0]) * t, de[1] + (ate[1] - de[1]) * t])
            .any(|c| !lido.aberto(c, prop) || em_volta(c).filter(no_mapa).any(|p| !lido.aberto(p, prop)))
    }
    pub fn de(valor: &Value) -> Desenho {
        // Um desenho que não se entende vira névoa total: na dúvida, nada aparece.
        match valor {
            Value::Null => Desenho::default(),
            v => serde_json::from_value(v.clone()).unwrap_or(Desenho { nevoa: true, ..Default::default() }),
        }
    }

    /// O mesmo que `aberto`, para perguntar por muitos pontos lendo o desenho uma vez só.
    pub fn olhar(&self, prop: f64) -> impl Fn(P) -> bool + use<> {
        let lido = self.ler();
        move |p| lido.aberto(p, prop)
    }
    /// Os jogadores enxergam este ponto?
    pub fn aberto(&self, p: P, prop: f64) -> bool {
        !self.nevoa || self.ler().aberto(p, prop)
    }

    /// Uma peça aparece quando pelo menos metade das casas dela está fora da névoa.
    pub fn peca_aparece(&self, p: P, casas: u32, prop: f64) -> bool {
        let n = casas.clamp(1, 12);
        let casa = 1.0 / self.grade.casas();
        let desvio = |i: u32| (f64::from(i) + 0.5 - f64::from(n) / 2.0) * casa;
        let abertas = (0..n * n)
            .filter(|k| self.aberto([p[0] + desvio(k % n), p[1] + desvio(k / n) / prop], prop))
            .count() as u32;
        abertas * 2 >= n * n
    }
}

impl Grade {
    pub fn casas(&self) -> f64 {
        self.casas.clamp(4.0, 300.0)
    }
    /// Duas peças (centro e casas de lado) ocupam alguma casa em comum? Sem a grade, basta não ficar por cima.
    pub fn encostam(&self, a: (P, f64), b: (P, f64), prop: f64) -> bool {
        let (dx, dy) = ((a.0[0] - b.0[0]).abs() * self.casas(), (a.0[1] - b.0[1]).abs() * prop * self.casas());
        let meias = (a.1 + b.1) / 2.0;
        if self.ligada { dx < meias - 0.05 && dy < meias - 0.05 } else { dx.hypot(dy) < meias / 2.0 }
    }
    /// O lugar livre mais perto de `perto_de`, encaixado nas casas, para uma peça de `n` casas de lado.
    pub fn vaga(&self, perto_de: P, n: f64, prop: f64, ocupadas: &[(P, f64)], serve: impl Fn(P) -> bool) -> Option<P> {
        let c = self.casas();
        let encaixe = |v: f64, desvio: f64| if n as i64 % 2 == 1 { (v - desvio).floor() + 0.5 + desvio } else { (v - desvio).round() + desvio };
        let centro = [encaixe(perto_de[0] * c, self.x), encaixe(perto_de[1] * prop * c, self.y)];
        let (largura, altura, meia) = (c, c * prop, n / 2.0);
        let mut candidatos: Vec<P> = (-20..=20).flat_map(|i| (-20..=20).map(move |j| [f64::from(i), f64::from(j)])).collect();
        candidatos.sort_by(|a, b| a[0].hypot(a[1]).total_cmp(&b[0].hypot(b[1])));
        let para_fracao = |v: P| [(v[0] / largura).clamp(0.0, 1.0), (v[1] / altura).clamp(0.0, 1.0)];
        candidatos
            .into_iter()
            .map(|d| [centro[0] + d[0], centro[1] + d[1]])
            .filter(|v| v[0] >= meia && v[1] >= meia && v[0] <= largura - meia && v[1] <= altura - meia)
            .find(|v| {
                let livre = |(o, m): &(P, f64)| {
                    let folga = meia + m / 2.0 - 0.05;
                    (o[0] * largura - v[0]).abs() >= folga || (o[1] * altura - v[1]).abs() >= folga
                };
                ocupadas.iter().all(livre) && serve(para_fracao(*v))
            })
            .map(para_fracao)
    }
    /// Em metros. Com a grade ligada conta casas, e a diagonal vale uma (regras de 2024).
    pub fn metros(&self, a: P, b: P, prop: f64) -> f64 {
        let em_casas = |p: P| [p[0] * self.casas() - self.x, p[1] * prop * self.casas() - self.y];
        let (a, b) = (em_casas(a), em_casas(b));
        // Uma peça de tamanho par fica em cima da linha: sem a folga, o arredondamento a põe ora numa casa, ora na outra.
        let casa = |v: f64| (v + 1e-6).floor();
        let casas = if self.ligada {
            (casa(a[0]) - casa(b[0])).abs().max((casa(a[1]) - casa(b[1])).abs())
        } else {
            (a[0] - b[0]).hypot(a[1] - b[1])
        };
        casas * CASA_M
    }
    /// Entre duas peças de `na` e `nb` casas de lado, da beirada de uma à outra: encostadas, 1,5 m.
    pub fn entre(&self, a: P, na: f64, b: P, nb: f64, prop: f64) -> f64 {
        let vao = |i: usize, escala: f64| (a[i] - b[i]).abs() * escala * self.casas() - (na + nb) / 2.0;
        let casas = vao(0, 1.0).max(vao(1, prop)) + 1.0;
        (if self.ligada { casas.round() } else { casas }).max(0.0) * CASA_M
    }
}

#[cfg(test)]
mod testes {
    use super::*;
    use serde_json::json;

    fn mapa() -> Desenho {
        Desenho::de(&json!({
            "nevoa": true,
            "salas": [{ "id": 1, "pontos": "0,0 0.5,0 0.5,1 0,1" }, { "id": 2, "pontos": "0.5,0 1,0 1,1 0.5,1" }],
            "passos": [{ "sala": 1, "abre": true }, { "sala": null, "abre": false, "raio": 0.05, "pontos": "0.2,0.5" }],
            "grade": { "ligada": true, "casas": 10, "x": 0, "y": 0 }
        }))
    }

    #[test]
    fn vale_o_ultimo_gesto() {
        let m = mapa();
        assert!(m.aberto([0.1, 0.1], 1.0));
        assert!(!m.aberto([0.2, 0.52], 1.0), "o pincel cobriu depois");
        assert!(!m.aberto([0.8, 0.5], 1.0), "sala nunca aberta");
    }

    #[test]
    fn desenho_ilegivel_cobre_tudo() {
        assert!(!Desenho::de(&json!({ "salas": 5 })).aberto([0.5, 0.5], 1.0));
        assert!(Desenho::de(&Value::Null).aberto([0.5, 0.5], 1.0));
    }

    #[test]
    fn o_caminho_so_abre_o_que_falta() {
        let m = mapa();
        assert!(m.abrir_caminho([0.55, 0.5], [0.8, 0.5], 4.0, 1.0));
        assert!(m.abrir_caminho([0.4, 0.9], [0.4, 0.8], 4.0, 1.0), "alcança a sala coberta");
        let perto = Desenho { visao: Some(1.0), ..mapa() };
        assert!(!perto.abrir_caminho([0.1, 0.05], [0.35, 0.05], 1.0, 1.0), "tudo em volta já estava aberto");
        assert!(perto.abrir_caminho([0.1, 0.5], [0.35, 0.5], 1.0, 1.0), "o pincel cobriu no meio do caminho");
    }

    #[test]
    fn peca_grande_precisa_de_metade_aberta() {
        let m = mapa();
        assert!(m.peca_aparece([0.5, 0.1], 2, 1.0));
        assert!(!m.peca_aparece([0.6, 0.1], 2, 1.0));
    }

    #[test]
    fn diagonal_vale_uma_casa() {
        assert_eq!(mapa().grade.metros([0.05, 0.05], [0.35, 0.25], 1.0), 4.5);
    }
}
