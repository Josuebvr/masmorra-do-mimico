//! A bolsa do personagem: dinheiro e equipamento. O dinheiro é um número só, em peças de cobre
//! (1 PO = 100 PC). O equipamento é a lista de nomes da ficha.

use super::*;

const ITENS: usize = 200;
const LETRAS: usize = 160;
const COFRE: i64 = 100_000_000_000;

/// “15 PO” ou “55 PO, 8 PP”. As fichas novas trazem o dinheiro assim, no meio do equipamento.
pub(super) fn ler_moedas(t: &str) -> Option<i64> {
    t.split(", ").try_fold(0i64, |soma, parte| {
        let (n, moeda) = parte.trim().rsplit_once(' ')?;
        let vale = match moeda {
            "PO" => 100,
            "PP" => 10,
            "PC" => 1,
            _ => return None,
        };
        let n: i64 = n.replace('.', "").parse().ok().filter(|n| (0..=1_000_000_000).contains(n))?;
        Some(soma + n * vale)
    })
}
/// O mesmo texto que as telas mostram.
pub(super) fn dizer_moedas(cobre: i64) -> String {
    let partes = [(cobre / 100, "PO"), (cobre % 100 / 10, "PP"), (cobre % 10, "PC")];
    partes.iter().filter(|(n, _)| *n > 0).map(|(n, m)| format!("{n} {m}")).collect::<Vec<_>>().join(", ")
}

/// O que é igual soma na mesma linha: "Poção de cura" vira "2 poções de cura". Sem plural, cada um na sua.
pub(super) fn somar(itens: &mut Vec<Value>, nome: &str, plural: &str, n: i64) {
    if plural.is_empty() {
        return itens.extend((0..n.clamp(0, 99)).map(|_| Value::from(nome)));
    }
    let igual = |a: &str, b: &str| a.to_lowercase() == b.to_lowercase();
    let conta = |t: &str| if igual(t, nome) { Some(1) } else { t.split_once(' ').filter(|(_, r)| igual(r, plural))?.0.parse::<i64>().ok() };
    let ja = itens.iter().enumerate().find_map(|(i, x)| Some((i, conta(x.as_str()?)?)));
    let soma = n + ja.map_or(0, |(_, n)| n.clamp(0, 100_000));
    let linha = Value::from(if soma == 1 { nome.to_string() } else { format!("{soma} {plural}") });
    match ja {
        Some((i, _)) => itens[i] = linha,
        None => itens.push(linha),
    }
}

impl Nucleo {
    pub(super) fn mexer_na_bolsa(&mut self, quem: Papel, id: Id, por: Vec<String>, tirar: Vec<String>, cobre: i64, anunciar: bool) -> Resposta {
        let p = self.conferir_dono(quem, id)?.clone();
        let limpo = |t: &String| t.trim().chars().filter(|c| !c.is_control()).take(LETRAS).collect::<String>();
        let por: Vec<String> = por.iter().take(ITENS).map(limpo).filter(|t| !t.is_empty()).collect();
        if por.is_empty() && tirar.is_empty() && cobre == 0 {
            return Err("pedido_invalido");
        }
        // Com a ficha fechada, o jogador gasta, usa e vende, mas não se dá coisas.
        if quem != Papel::Mestre && !ligado(&p, "ficha_aberta") && tirar.is_empty() && (cobre > 0 || !por.is_empty()) {
            return Err(SEM_PERMISSAO);
        }
        let ganhou: Vec<String> = (cobre > 0).then(|| dizer_moedas(cobre)).into_iter().chain(por.iter().cloned()).collect();
        let mut feito = Feito::default();
        let do_mestre = quem == Papel::Mestre && tirar.is_empty() && !ganhou.is_empty();
        if do_mestre && anunciar {
            feito.noticia = Some(format!("{} recebeu {}", texto(&p, "nome"), ganhou.join(", ")));
        }
        // Vender para o mercador que está na tela: todos ficam sabendo.
        if quem != Papel::Mestre && cobre > 0 && let (Some((_, l)), Some(t)) = (self.loja_aberta(), tirar.first()) {
            let quanto = if por.is_empty() { "" } else { "1 de " };
            feito.noticia = Some(format!("{} vendeu {quanto}{} por {} em {}", texto(&p, "nome"), limpo(t), dizer_moedas(cobre), ou(texto(l, "nome"), "uma loja")));
        }
        self.trocar_na_bolsa(id, por, tirar, cobre)?;
        if do_mestre {
            let vez = p["achado"]["n"].as_i64().unwrap_or(0) + 1;
            self.mudar("personagem", id, |p| p["achado"] = json!({ "n": vez, "texto": ganhou.join(", ") }));
        }
        Ok(feito)
    }

    /// Tira umas coisas e põe outras no lugar delas.
    pub(super) fn trocar_na_bolsa(&mut self, id: Id, por: Vec<String>, tirar: Vec<String>, cobre: i64) -> Result<(), &'static str> {
        self.na_bolsa(id, cobre, |itens| {
            // O que muda de quantidade continua no mesmo lugar da lista.
            let mut lugar = itens.len();
            for t in &tirar {
                let i = itens.iter().position(|x| x.as_str() == Some(t)).ok_or("sem_recurso")?;
                itens.remove(i);
                lugar = lugar.min(i);
            }
            itens.splice(lugar..lugar, por.iter().map(|t| Value::from(t.as_str())));
            Ok(())
        })
    }

    /// A conta em si, ou inteira ou nada: muda a lista e acerta o dinheiro.
    pub(super) fn na_bolsa(&mut self, id: Id, cobre: i64, muda: impl FnOnce(&mut Vec<Value>) -> Result<(), &'static str>) -> Result<(), &'static str> {
        let p = self.doc("personagem", id).ok_or(INEXISTENTE)?;
        let mut itens: Vec<Value> = lista(&p["ficha"], "equipamento").to_vec();
        // Na primeira vez, o dinheiro que estava escrito no equipamento passa a ser número.
        let tinha = match p["dinheiro"].as_i64() {
            Some(n) => n,
            None => {
                let soma = itens.iter().filter_map(|x| ler_moedas(x.as_str()?)).sum();
                itens.retain(|x| x.as_str().and_then(ler_moedas).is_none());
                soma
            }
        };
        let tem = tinha.checked_add(cobre).filter(|n| *n >= 0).ok_or("sem_dinheiro")?.min(COFRE);
        let antes = itens.len();
        muda(&mut itens)?;
        if itens.len() > ITENS.max(antes) {
            return Err("bolsa_cheia");
        }
        self.mudar("personagem", id, |p| {
            p["dinheiro"] = tem.into();
            if !p["ficha"].is_object() {
                p["ficha"] = json!({});
            }
            p["ficha"]["equipamento"] = itens.into();
        });
        Ok(())
    }
}
