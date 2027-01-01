//! Baús, caixotes, barris: o mestre os espalha pelo mapa já com alguma coisa dentro, e quem chega
//! perto abre. O que tem dentro nunca sai na visão do jogador: ele só descobre abrindo.

use super::bolsa::{dizer_moedas, somar};
use super::*;

const CASA_M: f64 = 1.5;

/// Onde a pessoa procurou: "no baú".
fn onde(tipo: &str) -> &'static str {
    match tipo {
        "caixa" => "no caixote",
        "barril" => "no barril",
        "estante" => "na estante",
        "armas" => "no suporte de armas",
        "sarcofago" => "no sarcófago",
        "carroca" => "na carroça",
        _ => "no baú",
    }
}

impl Nucleo {
    pub(super) fn abrir_bau(&mut self, quem: Papel, id: Id, bau: Id) -> Resposta {
        let p = self.conferir_dono(quem, id)?;
        let nome = texto(p, "nome").to_string();
        let b = self.doc("bau", bau).ok_or(INEXISTENTE)?.clone();
        if let Papel::Jogador(_) = quem {
            self.alcanca(id, p, &b)?;
        }
        // Só se descobre que está trancado tentando. Daí em diante, todos veem o cadeado.
        if quem != Papel::Mestre && ligado(&b, "trancado") && !ligado(&b, "aberto") {
            self.mudar("bau", bau, |b| b["sabido"] = true.into());
            return Ok(Feito::default());
        }
        if fechadura::e_porta(&b) {
            return self.mexer_na_porta(bau, &b);
        }
        if ligado(&b, "aberto") {
            return Err("ja_aberto");
        }
        let cobre = b["cobre"].as_i64().unwrap_or(0).max(0);
        // Nome, plural e quantos. Sem plural, cada unidade ocupa a própria linha.
        let itens: Vec<(String, String, i64)> = lista(&b, "itens")
            .iter()
            .map(|x| (texto(x, "nome").trim().to_string(), texto(x, "plural").trim().to_string(), x["n"].as_i64().unwrap_or(1).clamp(1, 99)))
            .filter(|(nome, ..)| !nome.is_empty())
            .collect();
        self.na_bolsa(id, cobre, |bolsa| {
            itens.iter().for_each(|(nome, plural, n)| somar(bolsa, nome, plural, *n));
            Ok(())
        })?;
        let conta = |(nome, plural, n): &(String, String, i64)| match n {
            1 => nome.clone(),
            _ if plural.is_empty() => format!("{n} × {nome}"),
            _ => format!("{n} {plural}"),
        };
        let achou: Vec<String> = (cobre > 0).then(|| dizer_moedas(cobre)).into_iter().chain(itens.iter().map(conta)).collect();
        let onde = onde(texto(&b, "tipo"));
        self.mudar("bau", bau, |b| {
            b["aberto"] = true.into();
            b["por"] = nome.clone().into();
        });
        let junto = achou.join(", ");
        self.mudar("personagem", id, |p| {
            let vez = p["achado"]["n"].as_i64().unwrap_or(0) + 1;
            p["achado"] = json!({ "n": vez, "texto": junto, "onde": onde, "lista": achou });
        });
        let noticia = if junto.is_empty() { format!("{nome} procurou {onde} e não achou nada") } else { format!("{nome} achou {onde}: {junto}") };
        Ok(Feito { noticia: Some(noticia), ..Default::default() })
    }

    /// O jogador só abre o que ele vê, de perto, de pé e, na luta, na própria vez.
    pub(super) fn alcanca(&self, id: Id, p: &Value, b: &Value) -> Result<(), &'static str> {
        let (mapa, m) = self.mapa_ativo().filter(|_| !self.doc("palco", 0).is_some_and(|p| ligado(p, "escondido"))).ok_or(INEXISTENTE)?;
        let (desenho, prop) = (Desenho::de(&m["desenho"]), Self::prop(m));
        let ponto = |v: &Value| [numero(v, "x"), numero(v, "y")];
        if id_em(b, "mapa") != Some(mapa) || ligado(b, "oculto") || !fechadura::a_vista(b, desenho.grade.casas(), prop, desenho.olhar(prop)) {
            return Err(INEXISTENTE);
        }
        if Self::pv(p) == 0 {
            return Err("caido");
        }
        let livre = self.config("movimento") == "livre";
        if !livre && self.combate().is_some_and(|k| k.rodada > 0 && k.personagem_da_vez() != Some(id)) {
            return Err("fora_da_vez");
        }
        let (_, peca) = self.todos("peca").find(|(_, x)| id_em(x, "mapa") == Some(mapa) && id_em(x, "personagem") == Some(id)).ok_or("sem_peca")?;
        // Encostado ou com uma casa de folga, contando o tamanho dos dois.
        let casas = 1.1 + (numero(b, "larg").max(numero(b, "alt")).clamp(1.0, 4.0) + numero(peca, "casas").max(1.0)) / 2.0;
        if desenho.grade.metros(ponto(peca), ponto(b), prop) > casas * CASA_M {
            return Err("longe");
        }
        self.ao_alcance(mapa, &desenho, prop, ponto(peca), b, casas as i32 + 1)
    }

    /// Sem conteúdo. Que está trancado só aparece depois que alguém tentou abrir.
    /// O que está fechado atrás de uma parede ou de uma porta também não aparece: seria contar o que há do outro lado.
    pub(super) fn visao_baus(&self, mapa: Id, desenho: &Desenho, prop: f64) -> Value {
        let ponto = |v: &Value| [numero(v, "x"), numero(v, "y")];
        let aberto = desenho.olhar(prop);
        let a_vista: Vec<_> = self.todos("bau").filter(|(_, b)| id_em(b, "mapa") == Some(mapa) && !ligado(b, "oculto") && fechadura::a_vista(b, desenho.grade.casas(), prop, &aberto)).collect();
        let fechado = |b: &Value| !fechadura::e_porta(b) && !ligado(b, "aberto");
        let chao = if a_vista.iter().any(|(_, b)| fechado(b)) { self.onde_o_grupo_chega(mapa, desenho, prop) } else { None };
        a_vista
            .into_iter()
            .filter(|(_, b)| !fechado(b) || chao.as_ref().is_none_or(|(muro, chao)| muro.ocupa(ponto(b), numero(b, "larg"), numero(b, "alt"), false).iter().any(|c| chao.contains(c))))
            .map(|(i, b)| json!({ "id": i, "tipo": b["tipo"], "x": b["x"], "y": b["y"], "larg": b["larg"], "alt": b["alt"], "solto": b["solto"], "aberto": ligado(b, "aberto"),
                "trancado": ligado(b, "trancado") && ligado(b, "sabido"), "falhas": inteiro(b, "falhas"), "arrombado": ligado(b, "arrombado") }))
            .collect()
    }
}
