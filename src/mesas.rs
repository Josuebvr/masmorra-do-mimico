//! As mesas de RPG vistas pela Comunidade: quem criou, quem participa e os convites.
//! O conteúdo de cada campanha fica no Durable Object `Mesa` dela.

use serde::{Deserialize, Serialize};
use serde_json::json;
use worker::*;

use crate::{
    comunidade::{Comunidade, agora, falha, resposta},
    interno::{self, Acesso},
    seguranca,
};

/// O espaço da Cloudflare é um só para todos: por isso o limite pequeno.
const MESAS_POR_PESSOA: i64 = 2;
const MESAS_DO_ADMIN: i64 = 20;
const MEGAS: i64 = 100;
const MEGAS_DO_ADMIN: i64 = 1500;
const JOGADORES_POR_MESA: i64 = 12;

#[derive(Deserialize)]
struct Quem {
    chave: String,
    nome: String,
    admin: i64,
    /// Tem a tag de mestre: pode criar campanhas.
    mestre: i64,
}
#[derive(Serialize, Deserialize)]
struct LinhaMesa {
    id: String,
    nome: String,
    convite: String,
    mestre: String,
    /// A pessoa que pergunta é a mestre?
    minha: i64,
}
#[derive(Deserialize)]
struct Contagem {
    n: i64,
}
#[derive(Deserialize)]
struct LinhaId {
    id: String,
}
#[derive(Deserialize)]
struct NomeDaMesa {
    nome: String,
}
#[derive(Deserialize)]
struct Convite {
    convite: String,
}
#[derive(Deserialize)]
struct Qual {
    id: String,
}

pub fn preparar(sql: &SqlStorage) -> Result<()> {
    for comando in [
        "CREATE TABLE IF NOT EXISTS mesas (
            id TEXT PRIMARY KEY,
            nome TEXT NOT NULL,
            dono TEXT NOT NULL,
            convite TEXT NOT NULL UNIQUE,
            criada INTEGER NOT NULL)",
        "CREATE TABLE IF NOT EXISTS mesa_jogadores (
            mesa TEXT NOT NULL,
            chave TEXT NOT NULL,
            PRIMARY KEY (mesa, chave))",
    ] {
        sql.exec(comando, None)?;
    }
    Ok(())
}

fn novo_convite() -> String {
    seguranca::novo_token()[..12].to_string()
}
fn nome_da_mesa(nome: &str) -> Option<String> {
    let nome: String = nome.trim().chars().filter(|c| !c.is_control()).collect();
    (2..=60).contains(&nome.chars().count()).then_some(nome)
}

impl Comunidade {
    fn quem_e(&self, sessao: &str) -> Result<Option<Quem>> {
        let v: Vec<Quem> = self
            .sql
            .exec(
                "SELECT u.chave AS chave, u.nome AS nome, u.admin AS admin, u.mestre AS mestre
                 FROM sessoes s JOIN usuarios u ON u.chave = s.chave WHERE s.hash_token = ?",
                vec![sessao.into()],
            )?
            .to_array()?;
        Ok(v.into_iter().next())
    }

    /// Tudo o que começa com `/api/mesas`.
    pub async fn tratar_mesas(&self, mut req: Request) -> Result<Response> {
        let caminho = req.path();
        let sessao = interno::sessao_do_pedido(&req)?.unwrap_or_default();
        let corpo = if req.method() == Method::Post { req.text().await? } else { String::new() };
        // Depois do `await`, para não usar uma sessão que acabou no meio.
        let Some(eu) = self.quem_e(&sessao)? else {
            return falha(401, "Sua sessão expirou. Entre de novo.");
        };
        match (req.method(), caminho.as_str()) {
            (Method::Get, "/api/mesas") => self.minhas_mesas(&eu),
            (Method::Post, "/api/mesas") => self.criar_mesa(&eu, &corpo),
            (Method::Post, "/api/mesas/entrar") => self.aceitar_convite(&eu, &corpo),
            (Method::Post, "/api/mesas/sair") => self.sair_da_mesa(&eu, &corpo).await,
            (Method::Post, "/api/mesas/nome") => self.renomear_mesa(&eu, &corpo),
            (Method::Post, "/api/mesas/convite") => self.trocar_convite(&eu, &corpo),
            (Method::Post, "/api/mesas/apagar") => self.apagar_mesa(&eu, &corpo).await,
            _ => falha(404, "Não encontrado."),
        }
    }

    fn minhas_mesas(&self, eu: &Quem) -> Result<Response> {
        let mesas: Vec<LinhaMesa> = self
            .sql
            .exec(
                "SELECT m.id AS id, m.nome AS nome, m.convite AS convite, COALESCE(u.nome, m.dono) AS mestre, m.dono = ? AS minha
                 FROM mesas m LEFT JOIN usuarios u ON u.chave = m.dono
                 WHERE m.dono = ? OR m.id IN (SELECT mesa FROM mesa_jogadores WHERE chave = ?)
                 ORDER BY m.criada DESC",
                vec![eu.chave.clone().into(), eu.chave.clone().into(), eu.chave.clone().into()],
            )?
            .to_array()?;
        // O convite só interessa a quem pode convidar.
        let lista: Vec<_> = mesas
            .into_iter()
            .map(|m| json!({ "id": m.id, "nome": m.nome, "mestre": m.mestre, "minha": m.minha != 0, "convite": (m.minha != 0).then_some(m.convite) }))
            .collect();
        resposta(200, json!({ "usuario": eu.nome, "pode_criar": eu.mestre != 0, "mesas": lista }))
    }

    fn criar_mesa(&self, eu: &Quem, corpo: &str) -> Result<Response> {
        if eu.mestre == 0 {
            return falha(403, "Só mestres criam campanhas. Peça a tag de mestre a um admin.");
        }
        let Some(nome) = serde_json::from_str::<NomeDaMesa>(corpo).ok().and_then(|n| nome_da_mesa(&n.nome)) else {
            return falha(400, "O nome da mesa precisa ter de 2 a 60 caracteres.");
        };
        let Contagem { n } = self.sql.exec("SELECT COUNT(*) AS n FROM mesas WHERE dono = ?", vec![eu.chave.clone().into()])?.one()?;
        let limite = if eu.admin != 0 { MESAS_DO_ADMIN } else { MESAS_POR_PESSOA };
        if n >= limite {
            return falha(409, &format!("Você já tem {limite} mesas. Apague uma para criar outra."));
        }
        let (id, convite) = (seguranca::novo_token()[..16].to_string(), novo_convite());
        self.sql.exec(
            "INSERT INTO mesas (id, nome, dono, convite, criada) VALUES (?, ?, ?, ?, ?)",
            vec![id.clone().into(), nome.into(), eu.chave.clone().into(), convite.into(), agora().into()],
        )?;
        resposta(200, json!({ "id": id }))
    }

    fn aceitar_convite(&self, eu: &Quem, corpo: &str) -> Result<Response> {
        let convite = serde_json::from_str::<Convite>(corpo).map(|c| c.convite.trim().to_lowercase()).unwrap_or_default();
        let achadas: Vec<LinhaId> = self.sql.exec("SELECT id FROM mesas WHERE convite = ?", vec![convite.into()])?.to_array()?;
        let Some(LinhaId { id }) = achadas.into_iter().next() else {
            return falha(404, "Esse convite não existe ou foi trocado. Peça outro ao mestre.");
        };
        // Quem já está na mesa, ou é o mestre dela, só segue o link.
        if self.acesso(eu, &id)?.is_none() {
            let Contagem { n } = self.sql.exec("SELECT COUNT(*) AS n FROM mesa_jogadores WHERE mesa = ?", vec![id.clone().into()])?.one()?;
            if n >= JOGADORES_POR_MESA {
                return falha(409, "Essa mesa está cheia.");
            }
            self.sql.exec("INSERT OR IGNORE INTO mesa_jogadores (mesa, chave) VALUES (?, ?)", vec![id.clone().into(), eu.chave.clone().into()])?;
        }
        resposta(200, json!({ "id": id }))
    }

    fn qual(&self, eu: &Quem, corpo: &str) -> Result<Option<Acesso>> {
        match serde_json::from_str::<Qual>(corpo) {
            Ok(q) => self.acesso(eu, &q.id),
            Err(_) => Ok(None),
        }
    }

    async fn sair_da_mesa(&self, eu: &Quem, corpo: &str) -> Result<Response> {
        let Some(a) = self.qual(eu, corpo)?.filter(|a| !a.mestre) else {
            return falha(404, "Você não está nessa mesa.");
        };
        self.tirar_da_mesa(&a.id, &eu.chave)?;
        interno::avisar_mesa(&self.env, &a.id, "/interno/desligar", json!({ "nome": eu.nome, "manter": null, "saiu": true })).await;
        resposta(200, json!({ "ok": true }))
    }

    fn renomear_mesa(&self, eu: &Quem, corpo: &str) -> Result<Response> {
        let Some(a) = self.qual(eu, corpo)?.filter(|a| a.mestre) else {
            return falha(403, "Só o mestre muda o nome da mesa.");
        };
        let Some(nome) = serde_json::from_str::<NomeDaMesa>(corpo).ok().and_then(|n| nome_da_mesa(&n.nome)) else {
            return falha(400, "O nome da mesa precisa ter de 2 a 60 caracteres.");
        };
        self.sql.exec("UPDATE mesas SET nome = ? WHERE id = ?", vec![nome.clone().into(), a.id.into()])?;
        resposta(200, json!({ "nome": nome }))
    }

    /// O link antigo deixa de funcionar. Quem já entrou continua.
    fn trocar_convite(&self, eu: &Quem, corpo: &str) -> Result<Response> {
        let Some(a) = self.qual(eu, corpo)?.filter(|a| a.mestre) else {
            return falha(403, "Só o mestre troca o convite.");
        };
        let convite = novo_convite();
        self.sql.exec("UPDATE mesas SET convite = ? WHERE id = ?", vec![convite.clone().into(), a.id.into()])?;
        resposta(200, json!({ "convite": convite }))
    }

    async fn apagar_mesa(&self, eu: &Quem, corpo: &str) -> Result<Response> {
        let Some(a) = self.qual(eu, corpo)?.filter(|a| a.mestre) else {
            return falha(403, "Só o mestre apaga a mesa.");
        };
        self.sql.exec("DELETE FROM mesa_jogadores WHERE mesa = ?", vec![a.id.clone().into()])?;
        self.sql.exec("DELETE FROM mesas WHERE id = ?", vec![a.id.clone().into()])?;
        interno::avisar_mesa(&self.env, &a.id, "/interno/apagar", json!({})).await;
        resposta(200, json!({ "ok": true }))
    }

    fn tirar_da_mesa(&self, mesa: &str, chave: &str) -> Result<()> {
        self.sql.exec("DELETE FROM mesa_jogadores WHERE mesa = ? AND chave = ?", vec![mesa.into(), chave.into()])?;
        Ok(())
    }

    fn acesso(&self, eu: &Quem, mesa: &str) -> Result<Option<Acesso>> {
        #[derive(Deserialize)]
        struct Linha {
            nome: String,
            dono: String,
            mestre: Option<String>,
            admin: Option<i64>,
            joga: i64,
        }
        let v: Vec<Linha> = self
            .sql
            .exec(
                "SELECT m.nome AS nome, m.dono AS dono, u.nome AS mestre, u.admin AS admin,
                        EXISTS (SELECT 1 FROM mesa_jogadores j WHERE j.mesa = m.id AND j.chave = ?) AS joga
                 FROM mesas m LEFT JOIN usuarios u ON u.chave = m.dono WHERE m.id = ?",
                vec![eu.chave.clone().into(), mesa.into()],
            )?
            .to_array()?;
        Ok(v.into_iter().next().filter(|l| l.dono == eu.chave || l.joga != 0).map(|l| Acesso {
            id: mesa.into(),
            nome: eu.nome.clone(),
            mestre: l.dono == eu.chave,
            dono: l.mestre.unwrap_or(l.dono),
            mesa: l.nome,
            megas: if l.admin == Some(1) { MEGAS_DO_ADMIN } else { MEGAS },
        }))
    }

    /// Perguntas das mesas. O Worker nunca repassa estes caminhos de fora.
    pub async fn tratar_interno(&self, mut req: Request) -> Result<Response> {
        match req.path().as_str() {
            "/interno/acesso" => {
                let p: interno::PerguntaDeAcesso = req.json().await?;
                let achado = match self.quem_e(&p.sessao)? {
                    Some(eu) => self.acesso(&eu, &p.mesa)?,
                    None => None,
                };
                Response::from_json(&achado)
            }
            "/interno/expulsar" => {
                let p: interno::Expulsao = req.json().await?;
                let mestre = match self.quem_e(&p.sessao)? {
                    Some(eu) => self.acesso(&eu, &p.mesa)?.is_some_and(|a| a.mestre),
                    None => false,
                };
                if mestre {
                    self.tirar_da_mesa(&p.mesa, &p.nome.to_lowercase())?;
                }
                Response::from_json(&mestre)
            }
            _ => falha(404, "Não encontrado."),
        }
    }

    /// Fecha as conexões da pessoa em todas as mesas dela, menos as da sessão `manter`.
    /// `saiu`: a conta acabou, e o nome sai das listas de jogadores.
    pub async fn desligar_das_mesas(&self, chave: &str, nome: &str, manter: Option<&str>, saiu: bool) -> Result<()> {
        let mesas: Vec<LinhaId> = self
            .sql
            .exec("SELECT id FROM mesas WHERE dono = ? UNION SELECT mesa AS id FROM mesa_jogadores WHERE chave = ?", vec![chave.into(), chave.into()])?
            .to_array()?;
        for m in mesas {
            interno::avisar_mesa(&self.env, &m.id, "/interno/desligar", json!({ "nome": nome, "manter": manter, "saiu": saiu })).await;
        }
        Ok(())
    }
}
