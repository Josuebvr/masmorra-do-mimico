//! E-mail da conta e senha esquecida.
//!
//! A senha nova sai com um código de uso único, digitado ou dentro de um link:
//!
//! - **guardado**: a própria pessoa gera no perfil, confirmando a senha, e guarda. Não vence;
//! - **email**: a pessoa pede em "Esqueci minha senha" e recebe no e-mail confirmado. Vale 1 hora;
//! - **admin**: o admin gera para um membro (que não tem e-mail, por exemplo). Vale 24 horas;
//! - **dono do site**: quem publica o site roda `ferramentas/recuperar-admin.mjs`, que põe o hash de
//!   um código no segredo `RECUPERACAO_DONO`. Serve só para a conta de admin e vale até uma hora.
//!
//! O banco e o segredo guardam só o hash do código, como nos tokens de sessão.
//! O e-mail nunca é mostrado a outras pessoas, nem ao admin.

use serde::Deserialize;
use serde_json::json;
use worker::*;

use crate::{
    comunidade::{Comunidade, Contagem, Membro, agora, falha, resposta},
    correio::{Carta, Correio},
    interno::sessao_do_pedido,
    regras, seguranca,
};

const HORA_MS: i64 = 60 * 60 * 1000;
const DIA_MS: i64 = 24 * HORA_MS;
/// Na prática, não vence.
const SEM_PRAZO_MS: i64 = 100 * 365 * DIA_MS;
/// Contra quem quiser usar o site para encher a caixa de alguém ou gastar a cota (300 por dia no Brevo).
const ESPERA_ENVIO_MS: i64 = 60 * 1000;
const ENVIOS_POR_ENDERECO: i64 = 6;
const ENVIOS_POR_DIA: i64 = 250;

const PEDIDO_INVALIDO: &str = "Pedido inválido.";
const SESSAO_EXPIRADA: &str = "Sua sessão expirou. Entre de novo.";
const ERRO_SERVIDOR: &str = "Erro no servidor. Tente de novo em instantes.";
const LINK_NAO_VALE: &str = "Esse link não vale: pode ter vencido ou já ter sido usado.";
const CODIGO_NAO_VALE: &str = "Esse código não vale: pode estar errado, vencido ou já ter sido usado.";

#[derive(Deserialize)]
struct NovoEmail {
    email: String,
    senha: String,
}
#[derive(Deserialize)]
struct Codigo {
    codigo: String,
}
#[derive(Deserialize)]
struct Quem {
    quem: String,
}
#[derive(Deserialize)]
struct PedidoDeCodigo {
    senha: String,
}
#[derive(Deserialize)]
struct PedidoDeLink {
    nome: String,
}
#[derive(Deserialize)]
struct Recuperar {
    codigo: String,
    nova: String,
}
#[derive(Deserialize)]
struct Chave {
    chave: String,
}
#[derive(Deserialize)]
struct LinhaEmail {
    chave: String,
    /// Confirmado: é o único que recebe link de senha nova.
    email: Option<String>,
    /// Esperando a pessoa abrir o link de confirmação.
    pendente: Option<String>,
}

pub fn preparar(sql: &SqlStorage) -> Result<()> {
    for comando in [
        "CREATE TABLE IF NOT EXISTS emails (
            chave TEXT PRIMARY KEY,
            email TEXT UNIQUE,
            pendente TEXT,
            hash TEXT,
            expira INTEGER NOT NULL DEFAULT 0)",
        // No máximo um código de cada tipo por conta.
        "CREATE TABLE IF NOT EXISTS recuperacoes (
            chave TEXT NOT NULL,
            tipo TEXT NOT NULL,
            hash TEXT NOT NULL UNIQUE,
            expira INTEGER NOT NULL,
            PRIMARY KEY (chave, tipo))",
        "CREATE TABLE IF NOT EXISTS envios (email TEXT NOT NULL, quando INTEGER NOT NULL)",
        "CREATE TABLE IF NOT EXISTS chaves_do_dono_usadas (hash TEXT PRIMARY KEY)",
    ] {
        sql.exec(comando, None)?;
    }
    Ok(())
}

/// O segredo tem a forma `<hash do código>.<quando vence, em ms>`. Um prazo longe demais
/// não vale: assim um segredo esquecido na Cloudflare nunca vira uma porta aberta.
fn chave_do_dono_vale(segredo: &str, hash: &str, agora: i64) -> bool {
    let Some((guardado, expira)) = segredo.trim().split_once('.') else {
        return false;
    };
    let Ok(expira) = expira.parse::<i64>() else {
        return false;
    };
    guardado.len() == 64 && guardado == hash && expira > agora && expira.saturating_sub(agora) <= HORA_MS
}

/// O endereço do site, para montar os links. A Cloudflare só entrega pedidos dos endereços do próprio site.
pub(crate) fn origem(req: &Request) -> Result<String> {
    Ok(req.url()?.origin().ascii_serialization())
}

impl Comunidade {
    // ---------- e-mail da conta ----------

    /// `GET /api/email`: o e-mail de quem pede.
    pub(crate) fn meu_email(&self, req: &Request) -> Result<Response> {
        let Some(conta) = self.conta_da_sessao(&sessao_do_pedido(req)?.unwrap_or_default())? else {
            return falha(401, SESSAO_EXPIRADA);
        };
        let linha = self.linha_email("chave", &conta.chave)?;
        let (email, pendente) = linha.map_or((None, None), |l| (l.email, l.pendente));
        resposta(200, json!({ "email": email, "pendente": pendente }))
    }

    /// `POST /api/email {email, senha}`: troca o e-mail. O antigo vale até o novo ser confirmado.
    pub(crate) async fn trocar_email(&self, mut req: Request) -> Result<Response> {
        let sessao = sessao_do_pedido(&req)?.unwrap_or_default();
        let origem = origem(&req)?;
        let Ok(pedido) = req.json::<NovoEmail>().await else {
            return falha(400, PEDIDO_INVALIDO);
        };
        let Some(conta) = self.conta_da_sessao(&sessao)? else {
            return falha(401, SESSAO_EXPIRADA);
        };
        let Some(email) = regras::limpar_email(&pedido.email) else {
            return falha(400, "Esse e-mail não parece certo. Confira se não falta nada.");
        };
        // Sem a senha, um computador esquecido aberto bastaria para levar a conta.
        if !seguranca::conferir_senha(&pedido.senha, &conta.hash) {
            return falha(403, "A senha está incorreta.");
        }
        match self.pedir_confirmacao(&conta.chave, &conta.nome, &email, &origem).await? {
            Ok(()) => resposta(200, json!({ "ok": true })),
            Err((status, motivo)) => falha(status, motivo),
        }
    }

    /// Guarda o endereço como pendente e manda o link de confirmação.
    pub(crate) async fn pedir_confirmacao(
        &self,
        chave: &str,
        nome: &str,
        email: &str,
        origem: &str,
    ) -> Result<std::result::Result<(), (u16, &'static str)>> {
        let codigo = seguranca::novo_codigo();
        self.sql.exec(
            "INSERT INTO emails (chave, pendente, hash, expira) VALUES (?, ?, ?, ?)
             ON CONFLICT (chave) DO UPDATE SET pendente = excluded.pendente, hash = excluded.hash, expira = excluded.expira",
            vec![chave.into(), email.into(), seguranca::hash_codigo(&codigo).into(), (agora() + DIA_MS).into()],
        )?;
        let Some(correio) = Correio::novo(&self.env) else {
            return Ok(Err((503, "O site ainda não envia e-mails. Por enquanto, gere um código de recuperação no seu perfil.")));
        };
        if !self.pode_mandar(email)? {
            return Ok(Err((429, "Muitos e-mails em pouco tempo. Espere um minuto e tente de novo.")));
        }
        let carta = Carta {
            para: email.into(),
            assunto: "Confirme seu e-mail",
            texto: format!("Este e-mail foi colocado na conta {nome}. Confirme para poder recuperar a senha por aqui."),
            botao: "Confirmar e-mail",
            link: format!("{origem}/comunidade/#confirmar={codigo}"),
            rodape: "O link vale 24 horas. Se não foi você, ignore esta mensagem.",
        };
        if let Err(e) = correio.enviar(carta).await {
            console_error!("confirmação não enviada: {e}");
            return Ok(Err((502, "Não consegui enviar o e-mail de confirmação agora. Tente de novo mais tarde.")));
        }
        Ok(Ok(()))
    }

    /// `POST /api/email/confirmar {codigo}`: aberto pelo link, talvez em outro aparelho, sem sessão.
    pub(crate) async fn confirmar_email(&self, mut req: Request) -> Result<Response> {
        let Ok(pedido) = req.json::<Codigo>().await else {
            return falha(400, PEDIDO_INVALIDO);
        };
        let linhas: Vec<LinhaEmail> = self
            .sql
            .exec(
                "SELECT chave, email, pendente FROM emails WHERE hash = ? AND expira > ?",
                vec![seguranca::hash_codigo(&pedido.codigo).into(), agora().into()],
            )?
            .to_array()?;
        let Some(LinhaEmail { chave, pendente: Some(email), .. }) = linhas.into_iter().next() else {
            return falha(403, LINK_NAO_VALE);
        };
        if self.linha_email("email", &email)?.is_some_and(|l| l.chave != chave) {
            return falha(409, "Esse e-mail já está em outra conta.");
        }
        self.sql.exec(
            "UPDATE emails SET email = pendente, pendente = NULL, hash = NULL, expira = 0 WHERE chave = ?",
            vec![chave.clone().into()],
        )?;
        // Um link de senha que tenha ido para o endereço antigo deixa de valer.
        self.sql.exec("DELETE FROM recuperacoes WHERE chave = ? AND tipo = 'email'", vec![chave.into()])?;
        resposta(200, json!({ "ok": true }))
    }

    /// `campo` é sempre um nome de coluna escrito aqui no código.
    fn linha_email(&self, campo: &str, valor: &str) -> Result<Option<LinhaEmail>> {
        let linhas: Vec<LinhaEmail> = self
            .sql
            .exec(&format!("SELECT chave, email, pendente FROM emails WHERE {campo} = ?"), vec![valor.into()])?
            .to_array()?;
        Ok(linhas.into_iter().next())
    }

    /// Confere os limites e já conta este envio.
    fn pode_mandar(&self, email: &str) -> Result<bool> {
        let agora = agora();
        self.sql.exec("DELETE FROM envios WHERE quando < ?", vec![(agora - DIA_MS).into()])?;
        let contar = |filtro: &str, valores: Vec<SqlStorageValue>| -> Result<i64> {
            let Contagem { n } = self.sql.exec(&format!("SELECT COUNT(*) AS n FROM envios {filtro}"), valores)?.one()?;
            Ok(n)
        };
        if contar("", vec![])? >= ENVIOS_POR_DIA
            || contar("WHERE email = ?", vec![email.into()])? >= ENVIOS_POR_ENDERECO
            || contar("WHERE email = ? AND quando > ?", vec![email.into(), (agora - ESPERA_ENVIO_MS).into()])? > 0
        {
            return Ok(false);
        }
        self.sql.exec("INSERT INTO envios (email, quando) VALUES (?, ?)", vec![email.into(), agora.into()])?;
        Ok(true)
    }

    // ---------- senha esquecida ----------

    /// `POST /api/recuperar/pedir {quem}`: manda o link para o e-mail confirmado da conta.
    /// A resposta é sempre a mesma, para ninguém descobrir por aqui quem tem conta ou e-mail.
    pub(crate) async fn pedir_recuperacao(&self, mut req: Request) -> Result<Response> {
        let origem = origem(&req)?;
        let Ok(pedido) = req.json::<Quem>().await else {
            return falha(400, PEDIDO_INVALIDO);
        };
        let Some(correio) = Correio::novo(&self.env) else {
            return falha(503, "O site ainda não envia e-mails. Use seu código de recuperação ou peça ao admin um link de senha nova.");
        };
        let quem = pedido.quem.trim().to_lowercase();
        let linha = self.linha_email(if quem.contains('@') { "email" } else { "chave" }, &quem)?;
        if let Some(LinhaEmail { chave, email: Some(email), .. }) = linha
            && let Some(usuario) = self.usuario(&chave)?
            && self.pode_mandar(&email)?
        {
            let codigo = self.criar_codigo(&chave, "email", HORA_MS)?;
            let carta = Carta {
                para: email,
                assunto: "Escolha uma senha nova",
                texto: format!("Pediram uma senha nova para a conta {}.", usuario.nome),
                botao: "Escolher senha nova",
                link: format!("{origem}/comunidade/#recuperar={codigo}"),
                rodape: "O link vale 1 hora e só uma vez. Se não foi você, ignore: sua senha continua a mesma.",
            };
            // Depois da resposta, para o tempo de espera também não contar nada.
            self.state.wait_until(async move {
                if let Err(e) = correio.enviar(carta).await {
                    console_error!("link de senha não enviado: {e}");
                }
            });
        }
        resposta(200, json!({ "ok": true }))
    }

    /// `POST /api/recuperacao/codigo {senha}`: código para a própria pessoa guardar.
    pub(crate) async fn gerar_codigo_guardado(&self, mut req: Request) -> Result<Response> {
        let sessao = sessao_do_pedido(&req)?.unwrap_or_default();
        let Ok(pedido) = req.json::<PedidoDeCodigo>().await else {
            return falha(400, PEDIDO_INVALIDO);
        };
        let Some(conta) = self.conta_da_sessao(&sessao)? else {
            return falha(401, SESSAO_EXPIRADA);
        };
        if !seguranca::conferir_senha(&pedido.senha, &conta.hash) {
            return falha(403, "A senha está incorreta.");
        }
        resposta(200, json!({ "codigo": self.criar_codigo(&conta.chave, "guardado", SEM_PRAZO_MS)? }))
    }

    /// `POST /api/recuperacao/link {nome}`: o admin gera um código para um membro.
    pub(crate) async fn gerar_link(&self, mut req: Request) -> Result<Response> {
        let sessao = sessao_do_pedido(&req)?.unwrap_or_default();
        let Ok(pedido) = req.json::<PedidoDeLink>().await else {
            return falha(400, PEDIDO_INVALIDO);
        };
        let Some(conta) = self.conta_da_sessao(&sessao)? else {
            return falha(401, SESSAO_EXPIRADA);
        };
        if !self.usuario(&conta.chave)?.is_some_and(|u| u.admin != 0) {
            return falha(403, "Só o admin pode fazer isso.");
        }
        let chave = pedido.nome.trim().to_lowercase();
        match self.usuario(&chave)? {
            None => falha(404, "Essa conta não existe mais."),
            // Senão, uma sessão de admin roubada viraria a posse da conta.
            Some(u) if u.admin != 0 => falha(403, "Contas de admin não usam link."),
            Some(_) => resposta(200, json!({ "codigo": self.criar_codigo(&chave, "admin", DIA_MS)? })),
        }
    }

    fn criar_codigo(&self, chave: &str, tipo: &str, validade: i64) -> Result<String> {
        let codigo = seguranca::novo_codigo();
        self.sql.exec(
            "INSERT OR REPLACE INTO recuperacoes (chave, tipo, hash, expira) VALUES (?, ?, ?, ?)",
            vec![chave.into(), tipo.into(), seguranca::hash_codigo(&codigo).into(), (agora() + validade).into()],
        )?;
        Ok(codigo)
    }

    /// `POST /api/recuperar {codigo, nova}`: troca a senha, desconecta os outros aparelhos e já entra.
    pub(crate) async fn recuperar_senha(&self, mut req: Request) -> Result<Response> {
        let Ok(pedido) = req.json::<Recuperar>().await else {
            return falha(400, PEDIDO_INVALIDO);
        };
        if !regras::senha_valida(&pedido.nova) {
            return falha(400, "A senha nova precisa ter de 8 a 128 caracteres.");
        }
        let hash = seguranca::hash_codigo(&pedido.codigo);
        // Daqui até gastar o código não há nenhum `await`: ele não pode ser usado duas vezes.
        let do_dono = self.conta_do_dono(&hash)?;
        let chave = match &do_dono {
            Some(chave) => Some(chave.clone()),
            None => {
                let linhas: Vec<Chave> = self
                    .sql
                    .exec(
                        "SELECT chave FROM recuperacoes WHERE hash = ? AND expira > ?",
                        vec![hash.clone().into(), agora().into()],
                    )?
                    .to_array()?;
                linhas.into_iter().next().map(|l| l.chave)
            }
        };
        let conta = match chave {
            Some(chave) => self.usuario(&chave)?.map(|u| (chave, u)),
            None => None,
        };
        let Some((chave, usuario)) = conta else {
            return falha(403, CODIGO_NAO_VALE);
        };
        let Ok(novo_hash) = seguranca::gerar_hash(&pedido.nova) else {
            return falha(500, ERRO_SERVIDOR);
        };
        if do_dono.is_some() {
            self.sql.exec("INSERT INTO chaves_do_dono_usadas (hash) VALUES (?)", vec![hash.into()])?;
        }
        self.gravar_senha(&chave, novo_hash)?;
        self.sql.exec("DELETE FROM sessoes WHERE chave = ?", vec![chave.clone().into()])?;
        self.desconectar("sessao_invalida", |a| a.nome == usuario.nome);
        self.desligar_das_mesas(&chave, &usuario.nome, None, false).await?;
        self.abrir_sessao(&chave, Membro { nome: usuario.nome, admin: usuario.admin != 0 }, None)
    }

    /// A conta de admin mais antiga, se o código for o que o dono do site acabou de criar.
    fn conta_do_dono(&self, hash: &str) -> Result<Option<String>> {
        let Ok(segredo) = self.env.var("RECUPERACAO_DONO") else {
            return Ok(None);
        };
        if !chave_do_dono_vale(&segredo.to_string(), hash, agora()) {
            return Ok(None);
        }
        let Contagem { n } = self
            .sql
            .exec("SELECT COUNT(*) AS n FROM chaves_do_dono_usadas WHERE hash = ?", vec![hash.into()])?
            .one()?;
        if n > 0 {
            return Ok(None);
        }
        let admins: Vec<Chave> =
            self.sql.exec("SELECT chave FROM usuarios WHERE admin = 1 ORDER BY criado LIMIT 1", None)?.to_array()?;
        Ok(admins.into_iter().next().map(|a| a.chave))
    }

    /// Senha nova: os links antigos deixam de valer.
    pub(crate) fn gravar_senha(&self, chave: &str, hash: String) -> Result<()> {
        self.sql.exec("UPDATE usuarios SET hash = ? WHERE chave = ?", vec![hash.into(), chave.into()])?;
        self.sql.exec("DELETE FROM recuperacoes WHERE chave = ?", vec![chave.into()])?;
        Ok(())
    }

    /// Conta removida: não sobra e-mail nem link.
    pub(crate) fn esquecer_recuperacao(&self, chave: &str) -> Result<()> {
        self.sql.exec("DELETE FROM recuperacoes WHERE chave = ?", vec![chave.into()])?;
        self.sql.exec("DELETE FROM emails WHERE chave = ?", vec![chave.into()])?;
        Ok(())
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn chave_do_dono_so_vale_no_prazo() {
        let hash = seguranca::hash_codigo("ABCD-EFGH-JKMN-PQRS-TVWX");
        let agora = 1_000_000_000;
        let segredo = |expira: i64| format!("{hash}.{expira}\n");
        assert!(chave_do_dono_vale(&segredo(agora + 1000), &hash, agora));
        assert!(!chave_do_dono_vale(&segredo(agora), &hash, agora), "vencida");
        assert!(!chave_do_dono_vale(&segredo(agora + HORA_MS + 1), &hash, agora), "prazo longo demais");
        assert!(!chave_do_dono_vale(&segredo(agora + 1000), &seguranca::hash_codigo("outro"), agora));
        for ruim in ["", ".", "abc", "abc.999999999999"] {
            assert!(!chave_do_dono_vale(ruim, "", agora), "{ruim}");
        }
    }
}
