//! A página dos admins (`/comunidade/#admin`): quem é admin e quem pode mestrar.
//!
//! - **admin**: cuida da comunidade e abre esta página;
//! - **mestre**: cria campanhas. Sem a tag, quem já tem campanhas continua com elas, mas não cria outras.
//!
//! A conta principal é a de admin mais antiga, de quem criou o site. Ela sempre é admin e os outros
//! não geram senha nova para ela: um admin colocado aqui nunca consegue tomar o site.

use serde::Deserialize;
use serde_json::json;
use worker::*;

use crate::{
    comunidade::{Comunidade, LinhaSessao, falha, resposta},
    interno::sessao_do_pedido,
};

#[derive(Deserialize, Clone, Copy, PartialEq)]
#[serde(rename_all = "snake_case")]
enum Cargo {
    Admin,
    Mestre,
}
#[derive(Deserialize)]
struct TrocaDeCargo {
    nome: String,
    cargo: Cargo,
    ligado: bool,
}
#[derive(Deserialize)]
struct Conta {
    chave: String,
    nome: String,
    admin: i64,
    mestre: i64,
    criado: i64,
    mesas: i64,
}
#[derive(Deserialize)]
struct Chave {
    chave: String,
}

impl Comunidade {
    /// Quem pede, se for admin. Senão, o status e o motivo da recusa.
    pub(crate) fn exigir_admin(&self, sessao: &str) -> Result<std::result::Result<LinhaSessao, (u16, &'static str)>> {
        let Some(conta) = self.conta_da_sessao(sessao)? else {
            return Ok(Err((401, "Sua sessão expirou. Entre de novo.")));
        };
        if !self.usuario(&conta.chave)?.is_some_and(|u| u.admin != 0) {
            return Ok(Err((403, "Só um admin pode fazer isso.")));
        }
        Ok(Ok(conta))
    }

    pub(crate) fn conta_principal(&self) -> Result<Option<String>> {
        let v: Vec<Chave> =
            self.sql.exec("SELECT chave FROM usuarios WHERE admin = 1 ORDER BY criado, rowid LIMIT 1", None)?.to_array()?;
        Ok(v.into_iter().next().map(|c| c.chave))
    }

    /// `GET /api/admin/contas`
    pub(crate) fn listar_contas(&self, req: &Request) -> Result<Response> {
        if let Err((status, motivo)) = self.exigir_admin(&sessao_do_pedido(req)?.unwrap_or_default())? {
            return falha(status, motivo);
        }
        let principal = self.conta_principal()?;
        let contas: Vec<Conta> = self
            .sql
            .exec(
                "SELECT chave, nome, admin, mestre, criado,
                        (SELECT COUNT(*) FROM mesas m WHERE m.dono = u.chave) AS mesas
                 FROM usuarios u",
                None,
            )?
            .to_array()?;
        let lista: Vec<_> = contas
            .into_iter()
            .map(|c| {
                json!({
                    "nome": c.nome, "admin": c.admin != 0, "mestre": c.mestre != 0, "criado": c.criado, "mesas": c.mesas,
                    "principal": principal.as_deref() == Some(c.chave.as_str()),
                })
            })
            .collect();
        resposta(200, json!({ "contas": lista }))
    }

    /// `POST /api/admin/cargo {nome, cargo, ligado}`: põe ou tira `admin` ou `mestre`.
    pub(crate) async fn trocar_cargo(&self, mut req: Request) -> Result<Response> {
        let sessao = sessao_do_pedido(&req)?.unwrap_or_default();
        let Ok(pedido) = req.json::<TrocaDeCargo>().await else {
            return falha(400, "Pedido inválido.");
        };
        // Depois do `await`, para não valer um admin que acabou de deixar de ser.
        if let Err((status, motivo)) = self.exigir_admin(&sessao)? {
            return falha(status, motivo);
        }
        let chave = pedido.nome.trim().to_lowercase();
        if self.usuario(&chave)?.is_none() {
            return falha(404, "Essa conta não existe mais.");
        }
        if pedido.cargo == Cargo::Admin && !pedido.ligado && self.conta_principal()?.as_deref() == Some(chave.as_str()) {
            return falha(403, "A conta principal do site sempre é admin.");
        }
        let comando = match pedido.cargo {
            Cargo::Admin => "UPDATE usuarios SET admin = ? WHERE chave = ?",
            Cargo::Mestre => "UPDATE usuarios SET mestre = ? WHERE chave = ?",
        };
        self.sql.exec(comando, vec![i64::from(pedido.ligado).into(), chave.clone().into()])?;
        self.avisar_cargo(&chave)?;
        resposta(200, json!({ "ok": true }))
    }
}
