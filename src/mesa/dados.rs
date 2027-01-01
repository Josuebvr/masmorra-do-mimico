//! Rolador de dados. Lê “2d6+3” e também textos de dano das fichas, como “3 raios de 2d6 fogo”.

use serde::Deserialize;

#[derive(Deserialize, Clone, Copy, PartialEq, Eq, Debug, Default)]
#[serde(rename_all = "lowercase")]
pub enum Modo {
    #[default]
    Normal,
    Vantagem,
    Desvantagem,
}

#[derive(Clone, PartialEq, Debug, Default)]
pub struct Rolagem {
    /// Cada dado e cada bônus, para conferir a conta.
    pub detalhe: String,
    pub total: i32,
    /// O valor do d20, quando a rolagem é de um d20 só.
    pub natural: Option<u32>,
}

/// Sorteia de 1 até o número de lados.
pub type Dado<'a> = &'a mut dyn FnMut(u32) -> u32;

#[derive(Clone, Copy, PartialEq, Debug)]
enum Termo {
    Dados { sinal: i32, qtd: u32, lados: u32 },
    Fixo(i32),
}

/// Um número solto só conta se vier depois de um sinal: em “3 raios de 2d6+1”, o 3 fica de fora.
fn ler(texto: &str) -> Vec<Termo> {
    let t: Vec<char> = texto.to_lowercase().replace('−', "-").chars().take(200).collect();
    let numero = |mut i: usize| {
        let inicio = i;
        while i < t.len() && t[i].is_ascii_digit() {
            i += 1;
        }
        (t[inicio..i].iter().collect::<String>().parse::<u32>().ok(), i)
    };
    let (mut v, mut i, mut sinal) = (vec![], 0, None);
    while i < t.len() {
        let depois_de_letra = i > 0 && t[i - 1].is_alphanumeric();
        let (n, fim) = numero(i);
        if !depois_de_letra && t.get(fim) == Some(&'d') && t.get(fim + 1).is_some_and(|c| c.is_ascii_digit()) {
            let (lados, fim) = numero(fim + 1);
            if let (qtd @ 1..=100, Some(lados @ 2..=1000)) = (n.unwrap_or(1), lados) {
                v.push(Termo::Dados { sinal: sinal.unwrap_or(1), qtd, lados });
            }
            (i, sinal) = (fim, None);
        } else if fim > i {
            if let (Some(s), Some(n)) = (sinal, n) {
                v.push(Termo::Fixo(s * n.min(100_000) as i32));
            }
            (i, sinal) = (fim, None);
        } else {
            sinal = match t[i] {
                '+' => Some(1),
                '-' => Some(-1),
                ' ' => sinal,
                _ => None,
            };
            i += 1;
        }
    }
    v.truncate(20);
    v
}

/// Quantos dados o texto pede, o maior deles e o que soma por fora. Um número sozinho também soma.
pub fn medir(texto: &str) -> (i32, u32, i32) {
    let termos = ler(texto);
    let (mut dados, mut lados, mut fixo) = (0, 0, 0);
    for t in &termos {
        match *t {
            Termo::Dados { qtd, lados: l, .. } => (dados, lados) = (dados + qtd as i32, lados.max(l)),
            Termo::Fixo(n) => fixo += n,
        }
    }
    if termos.is_empty() {
        fixo = texto.trim().split(|c: char| !c.is_ascii_digit()).next().and_then(|n| n.parse().ok()).unwrap_or(0);
    }
    (dados, lados, fixo)
}

/// Nada, se o texto não tem dados. O acerto crítico dobra os dados, não os bônus.
pub fn rolar(texto: &str, modo: Modo, critico: bool, dado: Dado) -> Option<Rolagem> {
    let termos = ler(texto);
    let dados = termos.iter().filter(|t| matches!(t, Termo::Dados { .. })).count();
    if dados == 0 {
        return None;
    }
    let mut r = Rolagem::default();
    for (k, termo) in termos.iter().enumerate() {
        let (sinal, parte) = match *termo {
            Termo::Fixo(n) => {
                r.total += n;
                (n, n.abs().to_string())
            }
            Termo::Dados { sinal, qtd: 1, lados: 20 } if dados == 1 && !critico => {
                let a = dado(20);
                let (fica, sai) = if modo == Modo::Normal {
                    (a, None)
                } else {
                    let b = dado(20);
                    let (menor, maior) = (a.min(b), a.max(b));
                    if modo == Modo::Vantagem { (maior, Some(menor)) } else { (menor, Some(maior)) }
                };
                r.total += sinal * fica as i32;
                r.natural = Some(fica);
                (sinal, sai.map_or(format!("d20 [{fica}]"), |s| format!("d20 [{fica}, descarta {s}]")))
            }
            Termo::Dados { sinal, qtd, lados } => {
                let qtd = if critico { qtd * 2 } else { qtd };
                let v: Vec<u32> = (0..qtd).map(|_| dado(lados)).collect();
                r.total += sinal * v.iter().sum::<u32>() as i32;
                let lista = v.iter().map(u32::to_string).collect::<Vec<_>>().join(", ");
                (sinal, format!("{qtd}d{lados} [{lista}]"))
            }
        };
        r.detalhe += match (k, sinal < 0) {
            (0, false) => "",
            (0, true) => "−",
            (_, false) => " + ",
            (_, true) => " − ",
        };
        r.detalhe += &parte;
    }
    Some(r)
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn soma_dados_e_bonus() {
        let r = rolar("1d8+5 cortante", Modo::Normal, false, &mut |_| 4).unwrap();
        assert_eq!((r.total, r.detalhe.as_str()), (9, "1d8 [4] + 5"));
        assert_eq!(rolar("3 raios de 2d6 fogo", Modo::Normal, false, &mut |_| 3).unwrap().total, 6);
        assert!(rolar("CD 11 de Destreza", Modo::Normal, false, &mut |_| 1).is_none());
        assert_eq!(rolar("d20 − 1", Modo::Normal, false, &mut |_| 20).unwrap().total, 19);
        // Um número que não cabe não trava a leitura.
        assert!(rolar("99999999999999 + 2d6", Modo::Normal, false, &mut |_| 1).is_some());
    }

    #[test]
    fn vantagem_e_critico() {
        let mut v = [7, 15].into_iter();
        let r = rolar("d20+2", Modo::Vantagem, false, &mut |_| v.next().unwrap()).unwrap();
        assert_eq!((r.total, r.natural), (17, Some(15)));
        let r = rolar("1d6+3", Modo::Normal, true, &mut |_| 2).unwrap();
        assert_eq!((r.total, r.detalhe.as_str()), (7, "2d6 [2, 2] + 3"));
    }
}
