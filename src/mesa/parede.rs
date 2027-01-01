//! Paredes do mapa: linhas entre casas que ninguém atravessa. Quem arrasta a peça para trás de uma
//! quina não precisa ir aos pedaços: aqui se procura o caminho a pé, e é ele que conta no deslocamento.
//!
//! As mesmas contas estão em web/mesa/js/paredes.js, para a tela mostrar o caminho antes de soltar.

use std::collections::{BTreeSet, HashMap, HashSet, VecDeque};

use serde::Deserialize;
use serde_json::{Value, json};

use super::nevoa::P;

const LINHAS_DE_UMA_VEZ: usize = 20_000;

/// Como fica guardado no desenho do mapa. `linhas`: "v3,4,6 h2,1,9", em pé ou deitada, onde começa e quantas casas tem.
#[derive(Deserialize, Default)]
#[serde(default)]
pub struct Paredes {
    /// A grade em que foram desenhadas. Mudar a grade do mapa depois não as tira do lugar.
    pub casas: f64,
    pub x: f64,
    pub y: f64,
    pub linhas: String,
    /// O mestre desligou: ficam desenhadas, mas não seguram.
    pub soltas: bool,
}

pub type Casa = (i32, i32);
/// Em pé, fica à esquerda da casa; deitada, em cima dela.
type Linha = (i32, i32, bool);

#[derive(Clone)]
pub struct Muro {
    casas: f64,
    x: f64,
    y: f64,
    prop: f64,
    linhas: BTreeSet<Linha>,
}

pub struct Rota {
    pub passos: u32,
    /// Quantos seriam sem nada no caminho.
    pub direto: u32,
    /// De onde sai, onde vira e aonde chega.
    pub pontos: Vec<P>,
}

impl Muro {
    /// Nada, se o mapa não tem paredes ou se elas não estão segurando.
    pub fn de(p: &Paredes, prop: f64) -> Option<Muro> {
        if p.soltas || p.linhas.trim().is_empty() || !(4.0..=300.0).contains(&p.casas) || prop <= 0.0 {
            return None;
        }
        let trecho = |t: &str| {
            let em_pe = t.starts_with('v');
            let mut n = t.get(1..)?.split(',').map(|n| n.parse::<i32>().ok());
            let (x, y, q) = (n.next()??, n.next()??, n.next()??.clamp(0, 600));
            Some((0..q).map(move |i| if em_pe { (x, y + i, true) } else { (x + i, y, false) }))
        };
        let linhas = p.linhas.split_whitespace().filter_map(trecho).flatten().filter(|l| l.0.abs() < 1000 && l.1.abs() < 100_000).take(LINHAS_DE_UMA_VEZ).collect();
        Some(Muro { casas: p.casas, x: p.x, y: p.y, prop, linhas })
    }
    pub fn vazio(casas: f64, x: f64, y: f64, prop: f64) -> Muro {
        Muro { casas, x, y, prop, linhas: BTreeSet::new() }
    }
    pub fn casas(&self) -> f64 {
        self.casas
    }
    pub fn grade(&self) -> [f64; 3] {
        [self.casas, self.x, self.y]
    }
    fn em_casas(&self, p: P) -> P {
        [p[0] * self.casas - self.x, p[1] * self.prop * self.casas - self.y]
    }
    /// A folga é a mesma da grade: peça de tamanho par fica em cima da linha.
    pub fn casa(&self, p: P) -> Casa {
        let [x, y] = self.em_casas(p);
        ((x + 1e-6).floor() as i32, (y + 1e-6).floor() as i32)
    }
    pub fn meio(&self, (x, y): Casa) -> P {
        [(f64::from(x) + 0.5 + self.x) / self.casas, (f64::from(y) + 0.5 + self.y) / self.casas / self.prop]
    }
    /// Fecha a linha onde há uma porta.
    pub fn fechar(&mut self, meio: P, larg: f64, alt: f64) {
        let ([x, y], em_pe) = (self.em_casas(meio), larg <= alt);
        let n = larg.max(alt).round().clamp(1.0, 20.0);
        for i in 0..n as i32 {
            self.linhas.insert(if em_pe { (x.round() as i32, (y - n / 2.0).round() as i32 + i, true) } else { ((x - n / 2.0).round() as i32 + i, y.round() as i32, false) });
        }
    }
    /// As casas que uma coisa ocupa, com uma folga nas beiradas. A porta fica em cima da linha: valem os dois lados.
    pub fn ocupa(&self, meio: P, larg: f64, alt: f64, porta: bool) -> Vec<Casa> {
        let [x, y] = self.em_casas(meio);
        let vao = |v: f64, tamanho: f64, atravessa: bool| {
            let metade = if atravessa { 0.5 } else { (tamanho / 2.0 - 0.25).clamp(0.0, 10.0) };
            ((v - metade + 1e-6).floor() as i32, (v + metade - 1e-6).max(v - metade + 1e-6).floor() as i32)
        };
        let ((x0, x1), (y0, y1)) = (vao(x, larg, porta && larg <= alt), vao(y, alt, porta && larg > alt));
        (y0..=y1).flat_map(|y| (x0..=x1).map(move |x| (x, y))).collect()
    }
    /// Dá para chegar a uma dessas casas em poucos passos, sem atravessar nada?
    pub fn encosta(&self, de: P, alvo: &[Casa], ate: i32) -> bool {
        let a = self.casa(de);
        let longe = self.passos(a, None, |c| (c.0 - a.0).abs().max((c.1 - a.1).abs()) <= ate);
        alvo.iter().any(|c| longe.get(c).is_some_and(|n| *n as i32 <= ate))
    }
    fn no_mapa(&self, c: Casa) -> bool {
        self.meio(c).iter().all(|v| (0.0..=1.0).contains(v))
    }
    /// Um passo para a casa do lado. Na diagonal, a quina não pode ter parede (regras de 2024).
    fn passa(&self, (x, y): Casa, (dx, dy): Casa) -> bool {
        let lado = |x: i32, y: i32| !self.linhas.contains(&(x + (dx > 0) as i32, y, true));
        let altura = |x: i32, y: i32| !self.linhas.contains(&(x, y + (dy > 0) as i32, false));
        (dx == 0 || (lado(x, y) && (dy == 0 || lado(x, y + dy)))) && (dy == 0 || (altura(x, y) && (dx == 0 || altura(x + dx, y))))
    }
    /// A quantos passos cada casa está de `de`, indo só por onde `serve` deixa.
    fn passos(&self, de: Casa, ate: Option<Casa>, serve: impl Fn(Casa) -> bool) -> HashMap<Casa, u32> {
        let (mut longe, mut fila) = (HashMap::from([(de, 0)]), VecDeque::from([de]));
        while let Some(c) = fila.pop_front() {
            if ate == Some(c) {
                break;
            }
            let n = longe[&c] + 1;
            for d in VIZINHAS {
                let v = (c.0 + d.0, c.1 + d.1);
                if !longe.contains_key(&v) && self.passa(c, d) && self.no_mapa(v) && serve(v) {
                    longe.insert(v, n);
                    fila.push_back(v);
                }
            }
        }
        longe
    }
    /// Aonde dá para chegar a pé saindo daqui, com as portas abertas.
    pub fn alcance(&self, de: P) -> HashSet<Casa> {
        self.passos(self.casa(de), None, |_| true).into_keys().collect()
    }
    /// O caminho mais curto por onde `serve` deixa. Entre os iguais, o mais perto da linha reta.
    pub fn rota(&self, de: P, ate: P, serve: impl Fn(Casa) -> bool) -> Option<Rota> {
        let (a, z) = (self.casa(de), self.casa(ate));
        let direto = (a.0 - z.0).unsigned_abs().max((a.1 - z.1).unsigned_abs());
        // Conta a partir do fim: assim cada passo sabe qual vizinha está mais perto de chegar.
        let longe = self.passos(z, Some(a), |c| c == a || serve(c));
        let passos = *longe.get(&a)?;
        let (dx, dy) = (f64::from(z.0 - a.0), f64::from(z.1 - a.1));
        let desvio = |c: Casa| (f64::from(c.0 - a.0) * dy - f64::from(c.1 - a.1) * dx).abs();
        let (mut pontos, mut aqui, mut rumo) = (vec![de], a, None);
        for falta in (0..passos).rev() {
            let d = VIZINHAS
                .into_iter()
                .filter(|d| self.passa(aqui, *d) && longe.get(&(aqui.0 + d.0, aqui.1 + d.1)) == Some(&falta))
                .min_by(|p, q| desvio((aqui.0 + p.0, aqui.1 + p.1)).total_cmp(&desvio((aqui.0 + q.0, aqui.1 + q.1))))?;
            if rumo.is_some_and(|r| r != d) {
                pontos.push(self.meio(aqui));
            }
            (aqui, rumo) = ((aqui.0 + d.0, aqui.1 + d.1), Some(d));
        }
        pontos.push(ate);
        Some(Rota { passos, direto, pontos })
    }
    /// Nenhuma parede corta a linha reta entre os dois pontos, em casas.
    fn livre(&self, a: P, b: P) -> bool {
        let entre = |p: f64, q: f64| (p.min(q).floor() as i32 + 1)..=(p.max(q).ceil() as i32 - 1);
        let onde = |i: usize, n: i32| (a[1 - i] + (b[1 - i] - a[1 - i]) * (f64::from(n) - a[i]) / (b[i] - a[i])).floor() as i32;
        entre(a[0], b[0]).all(|x| !self.linhas.contains(&(x, onde(0, x), true))) && entre(a[1], b[1]).all(|y| !self.linhas.contains(&(onde(1, y), y, false)))
    }
    /// Dali se vê alguma parte desta casa? Os pontos são tortos de propósito: a linha nunca passa bem em cima de uma quina.
    fn ve(&self, de: P, (x, y): Casa) -> bool {
        let alvo = |[i, j]: P| [f64::from(x) + i, f64::from(y) + j];
        [[0.51, 0.47], [0.2, 0.23], [0.8, 0.17], [0.17, 0.8], [0.83, 0.77]].into_iter().any(|p| self.livre(de, alvo(p)))
    }
    /// De um ponto do mapa se vê alguma casa de uma peça de `casas` de lado?
    pub fn se_veem(&self, de: P, ate: P, casas: f64) -> bool {
        let (olho, meio) = (self.em_casas(de), self.em_casas(ate));
        let n = casas.round().max(1.0) as i32;
        let canto = |v: f64| (v - f64::from(n) / 2.0 + 0.5 + 1e-6).floor() as i32;
        (0..n).any(|i| (0..n).any(|j| self.ve(olho, (canto(meio[0]) + i, canto(meio[1]) + j))))
    }
    /// De `de`, com `raio` casas de alcance, ou mais longe onde uma luz bate, se vê esta casa?
    pub fn alguem_ve(&self, de: P, raio: f64, luzes: &[(P, f64)], longe: f64, c: Casa) -> bool {
        let (olho, meio) = (self.em_casas(de), [f64::from(c.0) + 0.5, f64::from(c.1) + 0.5]);
        // Meia casa de folga: a roda fica redonda e pega quem está na beirada.
        let ate = |p: P, r: f64| (p[0] - meio[0]).hypot(p[1] - meio[1]) <= r + 0.5;
        let acesa = || luzes.iter().any(|(l, r)| { let l = self.em_casas(*l); ate(l, *r) && self.ve(l, c) });
        (ate(olho, raio) || (ate(olho, longe) && acesa())) && self.ve(olho, c)
    }
    /// Todas as casas do mapa que se veem dali.
    pub fn vistas(&self, de: P, raio: f64, luzes: &[(P, f64)], longe: f64, mut viu: impl FnMut(Casa)) {
        let (a, n) = (self.casa(de), if luzes.is_empty() { raio } else { longe }.ceil() as i32 + 1);
        for c in (-n..=n).flat_map(|y| (-n..=n).map(move |x| (a.0 + x, a.1 + y))) {
            if self.no_mapa(c) && self.alguem_ve(de, raio, luzes, longe, c) {
                viu(c);
            }
        }
    }
    /// Só as linhas que encostam em casas à vista: o resto entregaria o mapa debaixo da névoa.
    pub fn a_vista(&self, aberto: impl Fn(P) -> bool) -> Value {
        let mut vistas: HashMap<Casa, bool> = HashMap::new();
        let mut ve = |c: Casa| *vistas.entry(c).or_insert_with(|| self.no_mapa(c) && aberto(self.meio(c)));
        let v: BTreeSet<Linha> = self.linhas.iter().copied().filter(|&(x, y, em_pe)| ve((x, y)) || ve(if em_pe { (x - 1, y) } else { (x, y - 1) })).collect();
        json!({ "casas": self.casas, "x": self.x, "y": self.y, "linhas": escrever(&v) })
    }
}

const VIZINHAS: [Casa; 8] = [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)];

fn escrever(linhas: &BTreeSet<Linha>) -> String {
    let mut v: Vec<Linha> = linhas.iter().copied().collect();
    v.sort_by_key(|&(x, y, em_pe)| if em_pe { (0, x, y) } else { (1, y, x) });
    let mut trechos: Vec<(Linha, i32)> = vec![];
    for (x, y, em_pe) in v {
        match trechos.last_mut() {
            Some(((a, b, e), n)) if *e == em_pe && (if em_pe { (*a, *b + *n) } else { (*a + *n, *b) }) == (x, y) => *n += 1,
            _ => trechos.push(((x, y, em_pe), 1)),
        }
    }
    trechos.iter().map(|((x, y, e), n)| format!("{}{x},{y},{n}", if *e { 'v' } else { 'h' })).collect::<Vec<_>>().join(" ")
}

#[cfg(test)]
mod testes {
    use super::*;

    /// Dez casas de lado, uma parede em pé no meio com uma passagem na linha 7.
    fn muro() -> Muro {
        Muro::de(&Paredes { casas: 10.0, linhas: "v5,0,7 v5,8,2".into(), ..Default::default() }, 1.0).unwrap()
    }

    #[test]
    fn a_parede_tapa_a_vista() {
        let m = muro();
        let vistas = |de, raio, luzes: &[(P, f64)]| {
            let mut v = HashSet::new();
            m.vistas(de, raio, luzes, 24.0, |c| { v.insert(c); });
            v
        };
        let v = vistas([0.45, 0.15], 3.0, &[]);
        assert!(v.contains(&(4, 1)) && v.contains(&(2, 1)) && v.contains(&(4, 4)) && !v.contains(&(4, 5)));
        assert!(!v.contains(&(5, 1)) && !v.contains(&(6, 2)), "atrás da parede");
        let v = vistas([0.35, 0.75], 4.0, &[]);
        assert!(v.contains(&(5, 7)) && v.contains(&(7, 7)) && !v.contains(&(5, 3)), "pela passagem, só o que está na linha dela");
        // No escuro, uma luz do outro lado aparece de longe. Atrás da parede, não.
        let v = vistas([0.05, 0.75], 1.0, &[([0.85, 0.75], 1.0), ([0.85, 0.15], 1.0)]);
        assert!(v.contains(&(0, 7)) && v.contains(&(8, 7)) && !v.contains(&(5, 7)) && !v.contains(&(8, 1)));
    }
    #[test]
    fn da_a_volta_e_conta_os_passos() {
        let m = muro();
        let r = m.rota([0.45, 0.55], [0.55, 0.55], |_| true).unwrap();
        // Desce duas, atravessa em linha reta e sobe duas: a quina não deixa cortar na diagonal.
        assert_eq!((r.passos, r.direto), (5, 1));
        assert_eq!(r.pontos.len(), 4);
        assert!(m.rota([0.45, 0.55], [0.55, 0.55], |c| c.1 < 7).is_none(), "a passagem está na névoa");
        let reto = m.rota([0.05, 0.05], [0.35, 0.05], |_| true).unwrap();
        assert_eq!((reto.passos, reto.pontos.len()), (3, 2));
    }

    #[test]
    fn porta_fechada_tapa_a_passagem() {
        let mut m = muro();
        m.fechar([0.5, 0.75], 0.5, 1.0);
        assert!(m.rota([0.45, 0.75], [0.55, 0.75], |_| true).is_none());
        assert_eq!(m.alcance([0.05, 0.05]).len(), 50);
        // Tapada, a parede é uma linha só: quem recebe não sabe que ali há porta.
        assert_eq!(m.a_vista(|_| true)["linhas"], "v5,0,10");
        assert_eq!(m.a_vista(|p| p[1] < 0.2)["linhas"], "v5,0,2");
    }

    #[test]
    fn sem_linhas_nao_ha_muro() {
        assert!(Muro::de(&Paredes::default(), 1.0).is_none());
        assert!(Muro::de(&Paredes { casas: 10.0, linhas: "v5,0,7".into(), soltas: true, ..Default::default() }, 1.0).is_none());
        assert!(Muro::de(&Paredes { casas: 10.0, linhas: "lixo v1 h,,".into(), ..Default::default() }, 1.0).unwrap().linhas.is_empty());
    }
}
