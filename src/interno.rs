//! Conversa entre os dois Durable Objects. A `Comunidade` sabe quem é quem; a `Mesa` pergunta.
//!
//! Os caminhos `/interno/*` só existem de um objeto para o outro: o Worker (`lib.rs`)
//! nunca repassa um pedido de fora para eles.

use serde::{Deserialize, Serialize, de::DeserializeOwned};
use serde_json::{Value, json};
use worker::*;

use crate::seguranca;

/// O que a Comunidade diz sobre uma pessoa numa mesa.
#[derive(Serialize, Deserialize, Clone)]
pub struct Acesso {
    /// Número da mesa.
    pub id: String,
    pub nome: String,
    pub mestre: bool,
    /// Nome da conta de quem criou a mesa.
    pub dono: String,
    /// Nome da mesa.
    pub mesa: String,
    /// Espaço para arquivos.
    pub megas: i64,
}
#[derive(Serialize, Deserialize)]
pub struct PerguntaDeAcesso {
    pub sessao: String,
    pub mesa: String,
}
#[derive(Serialize, Deserialize)]
pub struct Expulsao {
    /// Sessão do mestre que está expulsando.
    pub sessao: String,
    pub mesa: String,
    pub nome: String,
}
/// Fecha as conexões de alguém numa mesa, menos as da sessão `manter`.
/// Com `saiu`, a pessoa deixou a mesa e também sai da lista de jogadores.
#[derive(Serialize, Deserialize)]
pub struct Desligar {
    pub nome: String,
    pub manter: Option<String>,
    #[serde(default)]
    pub saiu: bool,
}

/// Hash do token enviado em `Authorization: Bearer ...`, se houver.
pub fn sessao_do_pedido(req: &Request) -> Result<Option<String>> {
    let cabecalho = req.headers().get("Authorization")?.unwrap_or_default();
    Ok(cabecalho.strip_prefix("Bearer ").map(seguranca::hash_token))
}

/// O número da mesa em `/api/mesa/<id>/...` ou `/ws/mesa/<id>`.
pub fn mesa_do_caminho(caminho: &str) -> Option<String> {
    let id = caminho.strip_prefix("/api/mesa/").or_else(|| caminho.strip_prefix("/ws/mesa/"))?.split('/').next()?;
    (id.len() == 16 && id.bytes().all(|b| b.is_ascii_hexdigit())).then(|| id.to_string())
}

async fn pedir(alvo: Stub, caminho: &str, corpo: Value) -> Result<Response> {
    let mut init = RequestInit::new();
    init.with_method(Method::Post).with_body(Some(corpo.to_string().into()));
    alvo.fetch_with_request(Request::new_with_init(&format!("https://interno{caminho}"), &init)?).await
}
async fn comunidade<T: DeserializeOwned>(env: &Env, caminho: &str, corpo: Value) -> Result<T> {
    pedir(env.durable_object("COMUNIDADE")?.get_by_name("masmorra")?, caminho, corpo).await?.json().await
}

pub async fn acesso(env: &Env, sessao: &str, mesa: &str) -> Result<Option<Acesso>> {
    comunidade(env, "/interno/acesso", json!(PerguntaDeAcesso { sessao: sessao.into(), mesa: mesa.into() })).await
}
pub async fn expulsar(env: &Env, sessao: &str, nome: &str, mesa: &str) -> Result<bool> {
    comunidade(env, "/interno/expulsar", json!(Expulsao { sessao: sessao.into(), mesa: mesa.into(), nome: nome.into() })).await
}
/// Pede algo a uma mesa. Uma falha aqui não pode impedir o que a pessoa estava fazendo na conta.
pub async fn avisar_mesa(env: &Env, mesa: &str, caminho: &str, corpo: Value) {
    let enviar = async { pedir(env.durable_object("MESA")?.get_by_name(mesa)?, caminho, corpo).await };
    if let Err(e) = enviar.await {
        console_error!("a mesa {mesa} não respondeu a {caminho}: {e}");
    }
}

#[cfg(test)]
mod testes {
    use super::mesa_do_caminho;

    #[test]
    fn so_aceita_numero_de_mesa_de_verdade() {
        assert_eq!(mesa_do_caminho("/api/mesa/0123456789abcdef/arquivos/3").as_deref(), Some("0123456789abcdef"));
        assert_eq!(mesa_do_caminho("/ws/mesa/0123456789abcdef").as_deref(), Some("0123456789abcdef"));
        for ruim in ["/api/mesa/", "/api/mesa/masmorra", "/ws/mesa/0123456789abcdeg", "/api/mesas", "/interno/apagar"] {
            assert_eq!(mesa_do_caminho(ruim), None, "{ruim}");
        }
    }
}
