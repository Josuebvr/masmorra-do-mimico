//! O mercador. O mestre monta a loja e a põe na tela dos jogadores; aqui se confere a compra:
//! loja aberta, preço, estoque e moedas, tudo de uma vez.

use super::bolsa::dizer_moedas;
use super::*;

const DE_UMA_VEZ: i64 = 99;

impl Nucleo {
    /// A loja que está agora na tela dos jogadores.
    pub(super) fn loja_aberta(&self) -> Option<(Id, &Value)> {
        let p = self.doc("palco", 0).filter(|p| !ligado(p, "escondido") && texto(p, "modo") == "loja")?;
        let id = id_em(p, "loja")?;
        Some((id, self.doc("loja", id)?))
    }
    pub(super) fn visao_loja(&self) -> Value {
        let Some((id, l)) = self.loja_aberta() else { return Value::Null };
        let itens: Vec<Value> = lista(l, "itens")
            .iter()
            .map(|x| json!({ "k": x["k"], "id": x["id"], "nome": x["nome"], "preco": x["preco"], "qtd": x["qtd"], "raridade": x["raridade"], "lote": x["lote"] }))
            .collect();
        json!({ "id": id, "nome": l["nome"], "tipo": l["tipo"], "fala": l["fala"], "compra": l["compra"], "itens": itens })
    }
    /// Os itens que o mestre criou e este jogador já pode ler: os da loja aberta e os da bolsa dele.
    pub(super) fn visao_itens(&self, nome: &str) -> Value {
        let vende: Vec<&str> = self.loja_aberta().map(|(_, l)| lista(l, "itens").iter().map(|x| texto(x, "id")).collect()).unwrap_or_default();
        let bolsas: Vec<String> = self
            .todos("personagem")
            .filter(|(_, p)| texto(p, "dono") == nome)
            .flat_map(|(_, p)| lista(&p["ficha"], "equipamento"))
            .filter_map(|x| x.as_str().map(str::to_lowercase))
            .collect();
        self.todos("item")
            .filter(|(id, x)| {
                let chama = texto(x, "nome").trim().to_lowercase();
                vende.contains(&format!("meu-{id}").as_str()) || (!chama.is_empty() && bolsas.iter().any(|b| b.contains(&chama)))
            })
            .map(|(id, x)| {
                json!({
                    "id": id, "nome": x["nome"], "grupo": x["grupo"], "raridade": x["raridade"], "preco": x["preco"], "sintonia": x["sintonia"],
                    "base": x["base"], "bonus": x["bonus"], "texto": x["texto"], "arte": self.arte(id_em(x, "retrato")),
                })
            })
            .collect()
    }

    pub(super) fn comprar(&mut self, quem: Papel, id: Id, loja: Id, item: Id, quantos: i64, preco: i64) -> Resposta {
        let p = self.conferir_dono(quem, id)?;
        let comprador = texto(p, "nome").to_string();
        let equipamento: Vec<String> = textos(&p["ficha"], "equipamento");
        let (_, l) = self.loja_aberta().filter(|(i, _)| *i == loja).ok_or("loja_fechada")?;
        let x = lista(l, "itens").iter().find(|x| id_em(x, "k") == Some(item)).ok_or("sem_estoque")?;
        let nome = texto(x, "nome").trim().to_string();
        if !(1..=DE_UMA_VEZ).contains(&quantos) || nome.is_empty() {
            return Err("pedido_invalido");
        }
        // O mestre pode ter mudado o preço enquanto a pessoa decidia.
        if x["preco"].as_i64().filter(|n| *n >= 0) != Some(preco) {
            return Err("preco_mudou");
        }
        if x["qtd"].as_i64().is_some_and(|tem| tem < quantos) {
            return Err("sem_estoque");
        }
        let total = preco.checked_mul(quantos).ok_or("pedido_invalido")?;
        let varios = texto(x, "plural").trim().to_string();
        let unidades = quantos * x["lote"].as_i64().unwrap_or(1).clamp(1, 1000);
        // O que é igual soma na mesma linha: "Poção de cura" vira "2 poções de cura".
        let (tirar, por) = if varios.is_empty() {
            (vec![], vec![nome.clone(); unidades.min(DE_UMA_VEZ) as usize])
        } else {
            let conta = |t: &str| {
                if t.to_lowercase() == nome.to_lowercase() { Some(1) } else { t.split_once(' ').filter(|(_, r)| r.to_lowercase() == varios.to_lowercase())?.0.parse::<i64>().ok() }
            };
            let ja = equipamento.into_iter().find_map(|t| conta(&t).map(|n| (t, n)));
            let soma = unidades + ja.as_ref().map_or(0, |(_, n)| (*n).clamp(0, 100_000));
            (ja.into_iter().map(|(t, _)| t).collect(), vec![if soma == 1 { nome.clone() } else { format!("{soma} {varios}") }])
        };
        let o_que = if unidades == 1 { nome.clone() } else if varios.is_empty() { format!("{quantos} × {nome}") } else { format!("{unidades} {varios}") };
        let por_quanto = if total == 0 { "de graça".into() } else { format!("por {}", dizer_moedas(total)) };
        let aviso = format!("{comprador} comprou {o_que} {por_quanto} em {}", ou(texto(l, "nome"), "uma loja"));
        self.trocar_na_bolsa(id, por, tirar, -total)?;
        self.mudar("loja", loja, |l| {
            if let Some(x) = l["itens"].as_array_mut().and_then(|v| v.iter_mut().find(|x| id_em(x, "k") == Some(item)))
                && let Some(tem) = x["qtd"].as_i64()
            {
                x["qtd"] = (tem - quantos).into();
            }
        });
        Ok(Feito { noticia: Some(aviso), ..Default::default() })
    }
}
