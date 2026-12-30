//! O Durable Object `Comunidade`: banco SQLite + todas as conexões em tempo real.
//!
//! Usa a API de **hibernação** de WebSockets: quando ninguém está falando,
//! a Cloudflare "congela" o objeto e não conta tempo de uso, mas as conexões
//! continuam abertas. Por isso, o que precisa sobreviver à hibernação
//! (quem é o dono de cada conexão) fica preso na própria conexão, como "anexo".
//!
//! Protocolo (JSON com o campo `tipo`):
//! - Navegador -> servidor: `autenticar` (primeira mensagem), `enviar`, `historico`,
//!   `digitando`, `criar_sala`, `apagar`, `remover_membro`, `entrar_voz`, `sair_voz`, `sinal`.
//!   O texto `ping` é respondido com `pong` pela própria Cloudflare, sem acordar o objeto.
//! - Servidor -> navegador: `pronto`, `mensagem`, `historico`, `presenca`, `membro`,
//!   `membro_removido`, `sala`, `apagada`, `digitando`, `voz_entrou`, `voz_estado`,
//!   `sinal`, `erro`.
//!
//! Voz: o áudio NÃO passa pelo servidor. Ele vai direto de navegador para navegador
//! (WebRTC). O servidor só faz a "apresentação": repassa as ofertas, respostas e
//! endereços (`sinal`) entre quem está na mesma sala de voz.

use std::{
    cell::RefCell,
    collections::{HashMap, HashSet, VecDeque},
};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use worker::*;

use crate::{interno::sessao_do_pedido, mesas, recuperacao, regras, seguranca};

const MENSAGENS_POR_PAGINA: i64 = 50;
/// Maior inteiro que o JavaScript representa sem perder precisão.
const MAIOR_ID: i64 = 9_007_199_254_740_991;
const TAMANHO_MAXIMO_PEDIDO: usize = 16 * 1024;
/// Com áudio de navegador para navegador, cada pessoa envia o próprio som para
/// todas as outras. Acima de ~8 pessoas, a internet de quem está na sala não aguenta.
const LIMITE_VOZ: usize = 8;

/// Salas criadas na primeira vez: (nome, tipo, categoria, tópico).
const SALAS_INICIAIS: &[(&str, &str, &str, &str)] = &[
    ("boas-vindas", "texto", "Salas de texto", "Diga oi e conte um pouco sobre você."),
    ("geral", "texto", "Salas de texto", "Conversa sobre qualquer assunto."),
    ("rpg", "texto", "Salas de texto", "Campanhas, sistemas, mesas e dúvidas de RPG."),
    ("games", "texto", "Salas de texto", "O que você está jogando, lançamentos e indicações."),
    ("memes", "texto", "Salas de texto", "Memes e coisas engraçadas."),
    ("Mesa de RPG", "voz", "Salas de voz", ""),
    ("Bate-papo", "voz", "Salas de voz", ""),
];

/// Quem é o dono da conexão. Fica preso no WebSocket e sobrevive à hibernação.
#[derive(Serialize, Deserialize, Clone)]
pub(crate) struct Anexo {
    pub(crate) nome: String,
    admin: bool,
    /// Identifica esta conexão (a mesma pessoa pode ter várias abas abertas).
    #[serde(default)]
    conexao: String,
    /// Sessão (hash do token) usada para entrar. Ao trocar a senha, só ela continua valendo.
    #[serde(default)]
    sessao: String,
    /// Sala de voz em que esta conexão está, se estiver em alguma.
    #[serde(default)]
    voz: Option<i64>,
}

#[derive(Serialize)]
struct Participante {
    conexao: String,
    nome: String,
}

#[derive(Serialize)]
pub(crate) struct Membro {
    pub(crate) nome: String,
    pub(crate) admin: bool,
    /// Pode criar campanhas.
    pub(crate) mestre: bool,
}

#[derive(Deserialize)]
struct LinhaMembro {
    nome: String,
    admin: i64,
    mestre: i64,
}

impl From<LinhaMembro> for Membro {
    fn from(l: LinhaMembro) -> Self {
        Membro { nome: l.nome, admin: l.admin != 0, mestre: l.mestre != 0 }
    }
}

#[derive(Deserialize)]
pub(crate) struct LinhaUsuario {
    pub(crate) nome: String,
    pub(crate) hash: String,
    pub(crate) admin: i64,
    mestre: i64,
}

impl From<LinhaUsuario> for Membro {
    fn from(l: LinhaUsuario) -> Self {
        Membro { nome: l.nome, admin: l.admin != 0, mestre: l.mestre != 0 }
    }
}

#[derive(Serialize, Deserialize)]
struct Sala {
    id: i64,
    nome: String,
    tipo: String,
    categoria: String,
    topico: String,
}

#[derive(Serialize, Deserialize)]
struct Mensagem {
    id: i64,
    sala: i64,
    autor: String,
    texto: String,
    criada: i64,
}

#[derive(Deserialize)]
pub(crate) struct Contagem {
    pub(crate) n: i64,
}

#[derive(Deserialize)]
struct Autor {
    autor: String,
}

#[derive(Deserialize)]
struct Credenciais {
    nome: String,
    senha: String,
}

#[derive(Deserialize)]
struct ContaNova {
    nome: String,
    senha: String,
    email: String,
}

#[derive(Deserialize)]
struct TrocaDeSenha {
    atual: String,
    nova: String,
}

#[derive(Deserialize)]
pub(crate) struct LinhaSessao {
    pub(crate) chave: String,
    pub(crate) nome: String,
    pub(crate) hash: String,
}

#[derive(Deserialize)]
#[serde(tag = "tipo", rename_all = "snake_case")]
enum Pedido {
    Autenticar { token: String },
    Enviar { sala: i64, texto: String },
    Historico { sala: i64, antes: Option<i64> },
    Digitando { sala: i64 },
    CriarSala { nome: String },
    Apagar { sala: i64, id: i64 },
    RemoverMembro { nome: String, apagar_mensagens: bool },
    EntrarVoz { sala: i64 },
    SairVoz,
    /// Mensagem do WebRTC (oferta, resposta ou endereço) para outra conexão da sala.
    Sinal { para: String, dados: Value },
}

pub fn agora() -> i64 {
    Date::now().as_millis() as i64
}

fn erro(codigo: &str) -> String {
    json!({ "tipo": "erro", "codigo": codigo }).to_string()
}

pub fn resposta(status: u16, corpo: Value) -> Result<Response> {
    Ok(Response::from_json(&corpo)?.with_status(status))
}

pub fn falha(status: u16, texto: &str) -> Result<Response> {
    resposta(status, json!({ "erro": texto }))
}

fn preparar_banco(sql: &SqlStorage) -> Result<()> {
    for comando in [
        "CREATE TABLE IF NOT EXISTS usuarios (
            chave TEXT PRIMARY KEY,
            nome TEXT NOT NULL,
            hash TEXT NOT NULL,
            admin INTEGER NOT NULL DEFAULT 0,
            criado INTEGER NOT NULL,
            mestre INTEGER NOT NULL DEFAULT 0)",
        "CREATE TABLE IF NOT EXISTS sessoes (
            hash_token TEXT PRIMARY KEY,
            chave TEXT NOT NULL,
            criada INTEGER NOT NULL)",
        // Nomes de contas removidas. Ficam bloqueados para ninguém assumir
        // o nome (e as mensagens antigas) de quem foi removido.
        "CREATE TABLE IF NOT EXISTS nomes_bloqueados (
            chave TEXT PRIMARY KEY,
            quando INTEGER NOT NULL)",
        "CREATE TABLE IF NOT EXISTS salas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nome TEXT NOT NULL,
            tipo TEXT NOT NULL,
            categoria TEXT NOT NULL,
            topico TEXT NOT NULL DEFAULT '')",
        "CREATE TABLE IF NOT EXISTS mensagens (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sala INTEGER NOT NULL,
            autor TEXT NOT NULL,
            texto TEXT NOT NULL,
            criada INTEGER NOT NULL)",
        "CREATE INDEX IF NOT EXISTS mensagens_por_sala ON mensagens (sala, id)",
    ] {
        sql.exec(comando, None)?;
    }
    mesas::preparar(sql)?;
    recuperacao::preparar(sql)?;

    // Bancos de antes da tag de mestre: quem já era admin começa com ela.
    let Contagem { n } =
        sql.exec("SELECT COUNT(*) AS n FROM pragma_table_info('usuarios') WHERE name = 'mestre'", None)?.one()?;
    if n == 0 {
        sql.exec("ALTER TABLE usuarios ADD COLUMN mestre INTEGER NOT NULL DEFAULT 0", None)?;
        sql.exec("UPDATE usuarios SET mestre = 1 WHERE admin = 1", None)?;
    }

    let Contagem { n } = sql.exec("SELECT COUNT(*) AS n FROM salas", None)?.one()?;
    if n == 0 {
        for (nome, tipo, categoria, topico) in SALAS_INICIAIS {
            sql.exec(
                "INSERT INTO salas (nome, tipo, categoria, topico) VALUES (?, ?, ?, ?)",
                vec![(*nome).into(), (*tipo).into(), (*categoria).into(), (*topico).into()],
            )?;
        }
    }
    Ok(())
}

#[durable_object]
pub struct Comunidade {
    pub(crate) state: State,
    pub(crate) env: Env,
    pub(crate) sql: SqlStorage,
    /// Anti-flood: nome -> horários das últimas mensagens. Fica só na memória:
    /// se o objeto hibernar, zera, o que só acontece quando ninguém está falando.
    janelas: RefCell<HashMap<String, VecDeque<u64>>>,
}

impl DurableObject for Comunidade {
    fn new(state: State, env: Env) -> Self {
        let sql = state.storage().sql();
        preparar_banco(&sql).expect("não consegui preparar o banco");
        // "ping" -> "pong" respondido pela Cloudflare sem acordar o objeto.
        if let Ok(par) = WebSocketRequestResponsePair::new("ping", "pong") {
            state.set_websocket_auto_response(&par);
        }
        Comunidade { state, env, sql, janelas: RefCell::new(HashMap::new()) }
    }

    async fn fetch(&self, req: Request) -> Result<Response> {
        match (req.method(), req.path().as_str()) {
            (Method::Post, "/api/registrar") => self.registrar(req).await,
            (Method::Post, "/api/entrar") => self.entrar(req).await,
            (Method::Post, "/api/sair") => self.sair(&req),
            (Method::Post, "/api/senha") => self.trocar_senha(req).await,
            (Method::Get, "/api/email") => self.meu_email(&req),
            (Method::Post, "/api/email") => self.trocar_email(req).await,
            (Method::Post, "/api/email/confirmar") => self.confirmar_email(req).await,
            (Method::Post, "/api/recuperar/pedir") => self.pedir_recuperacao(req).await,
            (Method::Post, "/api/recuperacao/codigo") => self.gerar_codigo_guardado(req).await,
            (Method::Post, "/api/recuperacao/link") => self.gerar_link(req).await,
            (Method::Post, "/api/recuperar") => self.recuperar_senha(req).await,
            (Method::Get, "/api/admin/contas") => self.listar_contas(&req),
            (Method::Post, "/api/admin/cargo") => self.trocar_cargo(req).await,
            (Method::Get, "/ws") => self.abrir_conexao(&req),
            (_, c) if c == "/api/mesas" || c.starts_with("/api/mesas/") => self.tratar_mesas(req).await,
            (Method::Post, c) if c.starts_with("/interno/") => self.tratar_interno(req).await,
            _ => Response::error("Não encontrado", 404),
        }
    }

    async fn websocket_message(&self, ws: WebSocket, mensagem: WebSocketIncomingMessage) -> Result<()> {
        let WebSocketIncomingMessage::String(texto) = mensagem else {
            return Ok(());
        };
        if texto.len() > TAMANHO_MAXIMO_PEDIDO {
            let _ = ws.close(Some(1009), Some("mensagem grande demais"));
            return Ok(());
        }
        let Ok(pedido) = serde_json::from_str::<Pedido>(&texto) else {
            let _ = ws.send_with_str(erro("pedido_invalido"));
            return Ok(());
        };

        match (ws.deserialize_attachment::<Anexo>()?, pedido) {
            (None, Pedido::Autenticar { token }) => self.autenticar(&ws, &token),
            (None, _) => {
                let _ = ws.send_with_str(erro("sessao_invalida"));
                let _ = ws.close(Some(4001), Some("sessão inválida"));
                Ok(())
            }
            (Some(_), Pedido::Autenticar { .. }) => Ok(()),
            (Some(eu), pedido) => self.tratar(&ws, &eu, pedido).await,
        }
    }

    async fn websocket_close(&self, ws: WebSocket, _codigo: usize, _motivo: String, _limpo: bool) -> Result<()> {
        let _ = ws.close(Some(1000), Some("até mais"));
        self.saiu(&ws);
        Ok(())
    }

    async fn websocket_error(&self, ws: WebSocket, _erro: Error) -> Result<()> {
        self.saiu(&ws);
        Ok(())
    }
}

impl Comunidade {
    // ---------- contas ----------

    async fn registrar(&self, mut req: Request) -> Result<Response> {
        let origem = recuperacao::origem(&req)?;
        let Ok(c) = req.json::<ContaNova>().await else {
            return falha(400, "Pedido inválido. Recarregue a página e tente de novo.");
        };
        let nome = c.nome.trim().to_string();
        if !regras::nome_valido(&nome) {
            return falha(400, "O nome precisa ter de 3 a 20 caracteres: letras, números, _ ou -.");
        }
        if !regras::senha_valida(&c.senha) {
            return falha(400, "A senha precisa ter de 8 a 128 caracteres.");
        }
        let Some(email) = regras::limpar_email(&c.email) else {
            return falha(400, "Esse e-mail não parece certo. Confira se não falta nada.");
        };
        let chave = nome.to_lowercase();
        if self.usuario(&chave)?.is_some() || self.nome_bloqueado(&chave)? {
            return falha(409, "Esse nome já está em uso.");
        }
        let Ok(hash) = seguranca::gerar_hash(&c.senha) else {
            return falha(500, "Erro no servidor. Tente de novo em instantes.");
        };

        // Daqui até o INSERT não há nenhum `await`: o Durable Object processa
        // um evento por vez, então ninguém consegue "furar a fila" e pegar o mesmo nome.
        let Contagem { n } = self.sql.exec("SELECT COUNT(*) AS n FROM usuarios", None)?.one()?;
        let primeira = n == 0; // a primeira conta vira administradora e mestre
        self.sql.exec(
            "INSERT INTO usuarios (chave, nome, hash, admin, criado, mestre) VALUES (?, ?, ?, ?, ?, ?)",
            vec![
                chave.clone().into(),
                nome.clone().into(),
                hash.into(),
                i64::from(primeira).into(),
                agora().into(),
                i64::from(primeira).into(),
            ],
        )?;

        let membro = Membro { nome: nome.clone(), admin: primeira, mestre: primeira };
        self.anunciar(&json!({ "tipo": "membro", "membro": &membro }));
        // Se o envio falhar, a conta já existe: a pessoa entra e pede outra confirmação no perfil.
        let aviso = self.pedir_confirmacao(&chave, &nome, &email, &origem).await?.err().map(|(_, motivo)| motivo);
        self.abrir_sessao(&chave, membro, aviso)
    }

    async fn entrar(&self, mut req: Request) -> Result<Response> {
        let Ok(c) = req.json::<Credenciais>().await else {
            return falha(400, "Pedido inválido.");
        };
        let chave = c.nome.trim().to_lowercase();
        let Some(usuario) = self.usuario(&chave)? else {
            return falha(401, "Nome ou senha incorretos.");
        };
        if !seguranca::conferir_senha(&c.senha, &usuario.hash) {
            return falha(401, "Nome ou senha incorretos.");
        }
        self.abrir_sessao(&chave, usuario.into(), None)
    }

    fn sair(&self, req: &Request) -> Result<Response> {
        if let Some(sessao) = sessao_do_pedido(req)? {
            self.sql.exec("DELETE FROM sessoes WHERE hash_token = ?", vec![sessao.into()])?;
        }
        resposta(200, json!({ "ok": true }))
    }

    /// Troca a senha e desconecta os outros aparelhos: quem tiver entrado
    /// com a senha antiga perde o acesso na hora.
    async fn trocar_senha(&self, mut req: Request) -> Result<Response> {
        let sessao = sessao_do_pedido(&req)?.unwrap_or_default();
        let Ok(pedido) = req.json::<TrocaDeSenha>().await else {
            return falha(400, "Pedido inválido.");
        };
        // A sessão é conferida depois do `await`, para não usar um dado que mudou no meio.
        let Some(usuario) = self.conta_da_sessao(&sessao)? else {
            return falha(401, "Sua sessão expirou. Entre de novo.");
        };
        if !regras::senha_valida(&pedido.nova) {
            return falha(400, "A senha nova precisa ter de 8 a 128 caracteres.");
        }
        if !seguranca::conferir_senha(&pedido.atual, &usuario.hash) {
            return falha(403, "A senha atual está incorreta.");
        }
        if pedido.nova == pedido.atual {
            return falha(400, "A senha nova precisa ser diferente da atual.");
        }
        let Ok(hash) = seguranca::gerar_hash(&pedido.nova) else {
            return falha(500, "Erro no servidor. Tente de novo em instantes.");
        };

        self.gravar_senha(&usuario.chave, hash)?;
        self.sql.exec(
            "DELETE FROM sessoes WHERE chave = ? AND hash_token <> ?",
            vec![usuario.chave.clone().into(), sessao.clone().into()],
        )?;
        self.desconectar("sessao_invalida", |a| a.nome == usuario.nome && a.sessao != sessao);
        self.desligar_das_mesas(&usuario.chave, &usuario.nome, Some(&sessao), false).await?;
        resposta(200, json!({ "ok": true }))
    }

    /// De quem é a sessão (hash do token), se ela ainda valer.
    pub(crate) fn conta_da_sessao(&self, sessao: &str) -> Result<Option<LinhaSessao>> {
        let linhas: Vec<LinhaSessao> = self
            .sql
            .exec(
                "SELECT u.chave AS chave, u.nome AS nome, u.hash AS hash
                 FROM sessoes s JOIN usuarios u ON u.chave = s.chave
                 WHERE s.hash_token = ?",
                vec![sessao.into()],
            )?
            .to_array()?;
        Ok(linhas.into_iter().next())
    }

    fn nome_bloqueado(&self, chave: &str) -> Result<bool> {
        let Contagem { n } = self
            .sql
            .exec("SELECT COUNT(*) AS n FROM nomes_bloqueados WHERE chave = ?", vec![chave.into()])?
            .one()?;
        Ok(n > 0)
    }

    pub(crate) fn usuario(&self, chave: &str) -> Result<Option<LinhaUsuario>> {
        let linhas: Vec<LinhaUsuario> = self
            .sql
            .exec("SELECT nome, hash, admin, mestre FROM usuarios WHERE chave = ?", vec![chave.into()])?
            .to_array()?;
        Ok(linhas.into_iter().next())
    }

    pub(crate) fn abrir_sessao(&self, chave: &str, membro: Membro, aviso: Option<&str>) -> Result<Response> {
        let token = seguranca::novo_token();
        self.sql.exec(
            "INSERT INTO sessoes (hash_token, chave, criada) VALUES (?, ?, ?)",
            vec![seguranca::hash_token(&token).into(), chave.into(), agora().into()],
        )?;
        resposta(200, json!({ "token": token, "usuario": membro, "aviso": aviso }))
    }

    // ---------- conexões ----------

    fn abrir_conexao(&self, req: &Request) -> Result<Response> {
        if req.headers().get("Upgrade")?.as_deref() != Some("websocket") {
            return Response::error("Esperava uma conexão WebSocket", 426);
        }
        let par = WebSocketPair::new()?;
        self.state.accept_web_socket(&par.server);
        Response::from_websocket(par.client)
    }

    fn autenticar(&self, ws: &WebSocket, token: &str) -> Result<()> {
        let sessao = seguranca::hash_token(token);
        let linhas: Vec<LinhaMembro> = self
            .sql
            .exec(
                "SELECT u.nome AS nome, u.admin AS admin, u.mestre AS mestre
                 FROM sessoes s JOIN usuarios u ON u.chave = s.chave
                 WHERE s.hash_token = ?",
                vec![sessao.clone().into()],
            )?
            .to_array()?;
        let Some(membro) = linhas.into_iter().next().map(Membro::from) else {
            let _ = ws.send_with_str(erro("sessao_invalida"));
            let _ = ws.close(Some(4001), Some("sessão inválida"));
            return Ok(());
        };

        let ja_estava_online = self.online(None).contains(&membro.nome);
        let conexao = seguranca::novo_token()[..16].to_string();
        ws.serialize_attachment(Anexo {
            nome: membro.nome.clone(),
            admin: membro.admin,
            conexao: conexao.clone(),
            sessao,
            voz: None,
        })?;

        ws.send_with_str(
            json!({
                "tipo": "pronto",
                "usuario": &membro,
                "conexao": conexao,
                "salas": self.salas()?,
                "membros": self.membros()?,
                "online": self.online(None),
                "voz": self.voz_de_todas(),
            })
            .to_string(),
        )?;
        if !ja_estava_online {
            self.anunciar(&json!({ "tipo": "presenca", "nome": membro.nome, "online": true }));
        }
        Ok(())
    }

    fn saiu(&self, ws: &WebSocket) {
        let Ok(Some(eu)) = ws.deserialize_attachment::<Anexo>() else {
            return;
        };
        // Só some da lista se não tiver outra aba ou aparelho conectado.
        if !self.online(Some(ws)).contains(&eu.nome) {
            self.anunciar(&json!({ "tipo": "presenca", "nome": eu.nome, "online": false }));
        }
        if let Some(sala) = eu.voz {
            self.anunciar_voz(sala, Some(ws));
        }
    }

    /// Desconecta na hora as conexões escolhidas e avisa quem ficou.
    pub(crate) fn desconectar(&self, codigo: &str, escolher: impl Fn(&Anexo) -> bool) {
        let mut sairam = Vec::new();
        for ws in self.state.get_websockets() {
            let Ok(Some(a)) = ws.deserialize_attachment::<Anexo>() else {
                continue;
            };
            if !escolher(&a) {
                continue;
            }
            let _ = ws.send_with_str(erro(codigo));
            // Sem anexo, a conexão deixa de contar como autenticada: nada mais que ela
            // mande é aceito, mesmo que o navegador demore para fechar.
            let _ = ws.serialize_attachment(None::<Anexo>);
            let _ = ws.close(Some(4001), Some("sessão encerrada"));
            sairam.push(a);
        }

        let online = self.online(None);
        let nomes: HashSet<&String> = sairam.iter().map(|a| &a.nome).collect();
        for nome in nomes.into_iter().filter(|n| !online.contains(*n)) {
            self.anunciar(&json!({ "tipo": "presenca", "nome": nome, "online": false }));
        }
        let salas: HashSet<i64> = sairam.iter().filter_map(|a| a.voz).collect();
        for sala in salas {
            self.anunciar_voz(sala, None);
        }
    }

    /// O cargo de alguém mudou: vale já nas conexões abertas, e todos veem a tag nova.
    pub(crate) fn avisar_cargo(&self, chave: &str) -> Result<()> {
        let Some(membro) = self.usuario(chave)?.map(Membro::from) else {
            return Ok(());
        };
        for ws in self.state.get_websockets() {
            if let Ok(Some(a)) = ws.deserialize_attachment::<Anexo>()
                && a.nome == membro.nome
            {
                ws.serialize_attachment(Anexo { admin: membro.admin, ..a })?;
            }
        }
        self.anunciar(&json!({ "tipo": "membro", "membro": membro }));
        Ok(())
    }

    // ---------- voz ----------

    /// Quem está na sala de voz (opcionalmente ignorando uma conexão que está saindo).
    fn participantes(&self, sala: i64, ignorar: Option<&WebSocket>) -> Vec<Participante> {
        self.state
            .get_websockets()
            .into_iter()
            .filter(|ws| Some(ws) != ignorar)
            .filter_map(|ws| ws.deserialize_attachment::<Anexo>().ok().flatten())
            .filter(|a| a.voz == Some(sala))
            .map(|a| Participante { conexao: a.conexao, nome: a.nome })
            .collect()
    }

    /// Sala de voz -> participantes, para quem acabou de entrar ver quem está em cada uma.
    fn voz_de_todas(&self) -> HashMap<i64, Vec<Participante>> {
        let mut salas: HashMap<i64, Vec<Participante>> = HashMap::new();
        for ws in self.state.get_websockets() {
            if let Ok(Some(a)) = ws.deserialize_attachment::<Anexo>() {
                if let Some(sala) = a.voz {
                    salas.entry(sala).or_default().push(Participante { conexao: a.conexao, nome: a.nome });
                }
            }
        }
        salas
    }

    fn anunciar_voz(&self, sala: i64, ignorar: Option<&WebSocket>) {
        self.anunciar(&json!({
            "tipo": "voz_estado",
            "sala": sala,
            "participantes": self.participantes(sala, ignorar),
        }));
    }

    /// Nomes de quem tem pelo menos uma conexão autenticada.
    fn online(&self, ignorar: Option<&WebSocket>) -> HashSet<String> {
        self.state
            .get_websockets()
            .into_iter()
            .filter(|ws| Some(ws) != ignorar)
            .filter_map(|ws| ws.deserialize_attachment::<Anexo>().ok().flatten())
            .map(|a| a.nome)
            .collect()
    }

    /// Envia o evento para todas as conexões autenticadas.
    fn anunciar(&self, evento: &Value) {
        let texto = evento.to_string();
        for ws in self.state.get_websockets() {
            if let Ok(Some(_)) = ws.deserialize_attachment::<Anexo>() {
                let _ = ws.send_with_str(&texto);
            }
        }
    }

    // ---------- consultas ----------

    fn salas(&self) -> Result<Vec<Sala>> {
        self.sql
            .exec("SELECT id, nome, tipo, categoria, topico FROM salas ORDER BY id", None)?
            .to_array()
    }

    fn sala(&self, id: i64) -> Result<Option<Sala>> {
        let salas: Vec<Sala> = self
            .sql
            .exec("SELECT id, nome, tipo, categoria, topico FROM salas WHERE id = ?", vec![id.into()])?
            .to_array()?;
        Ok(salas.into_iter().next())
    }

    fn membros(&self) -> Result<Vec<Membro>> {
        let linhas: Vec<LinhaMembro> = self.sql.exec("SELECT nome, admin, mestre FROM usuarios", None)?.to_array()?;
        Ok(linhas.into_iter().map(Membro::from).collect())
    }

    fn pode_enviar(&self, nome: &str) -> bool {
        let mut janelas = self.janelas.borrow_mut();
        let janela = janelas.entry(nome.to_string()).or_default();
        regras::pode_enviar(janela, agora() as u64)
    }

    // ---------- pedidos de quem já entrou ----------

    async fn tratar(&self, ws: &WebSocket, eu: &Anexo, pedido: Pedido) -> Result<()> {
        let responder = |codigo: &str| {
            let _ = ws.send_with_str(erro(codigo));
            Ok(())
        };

        match pedido {
            Pedido::Autenticar { .. } => {}

            Pedido::Enviar { sala, texto } => {
                let Some(s) = self.sala(sala)? else {
                    return responder("sala_inexistente");
                };
                if s.tipo != "texto" {
                    return responder("sala_de_voz");
                }
                let Some(texto) = regras::limpar_mensagem(&texto) else {
                    return responder("mensagem_invalida");
                };
                if !self.pode_enviar(&eu.nome) {
                    return responder("devagar");
                }
                let mensagem: Mensagem = self
                    .sql
                    .exec(
                        "INSERT INTO mensagens (sala, autor, texto, criada) VALUES (?, ?, ?, ?)
                         RETURNING id, sala, autor, texto, criada",
                        vec![sala.into(), eu.nome.clone().into(), texto.into(), agora().into()],
                    )?
                    .one()?;
                self.anunciar(&json!({ "tipo": "mensagem", "mensagem": mensagem }));
            }

            Pedido::Historico { sala, antes } => {
                let mensagens: Vec<Mensagem> = self
                    .sql
                    .exec(
                        "SELECT * FROM (
                            SELECT id, sala, autor, texto, criada FROM mensagens
                            WHERE sala = ? AND id < ? ORDER BY id DESC LIMIT ?
                         ) ORDER BY id ASC",
                        vec![sala.into(), antes.unwrap_or(MAIOR_ID).into(), MENSAGENS_POR_PAGINA.into()],
                    )?
                    .to_array()?;
                let fim = (mensagens.len() as i64) < MENSAGENS_POR_PAGINA;
                ws.send_with_str(
                    json!({ "tipo": "historico", "sala": sala, "antes": antes, "mensagens": mensagens, "fim": fim })
                        .to_string(),
                )?;
            }

            Pedido::Digitando { sala } => {
                self.anunciar(&json!({ "tipo": "digitando", "sala": sala, "nome": eu.nome }));
            }

            Pedido::CriarSala { nome } => {
                if !eu.admin {
                    return responder("sem_permissao");
                }
                let Some(nome) = regras::nome_sala(&nome) else {
                    return responder("nome_sala_invalido");
                };
                let sala: Sala = self
                    .sql
                    .exec(
                        "INSERT INTO salas (nome, tipo, categoria, topico) VALUES (?, 'texto', 'Salas de texto', '')
                         RETURNING id, nome, tipo, categoria, topico",
                        vec![nome.into()],
                    )?
                    .one()?;
                self.anunciar(&json!({ "tipo": "sala", "sala": sala }));
            }

            Pedido::Apagar { sala, id } => {
                let autores: Vec<Autor> = self
                    .sql
                    .exec("SELECT autor FROM mensagens WHERE id = ? AND sala = ?", vec![id.into(), sala.into()])?
                    .to_array()?;
                let Some(Autor { autor }) = autores.into_iter().next() else {
                    return Ok(());
                };
                if autor != eu.nome && !eu.admin {
                    return responder("sem_permissao");
                }
                self.sql.exec("DELETE FROM mensagens WHERE id = ?", vec![id.into()])?;
                self.anunciar(&json!({ "tipo": "apagada", "sala": sala, "id": id }));
            }

            Pedido::RemoverMembro { nome, apagar_mensagens } => {
                if !eu.admin {
                    return responder("sem_permissao");
                }
                let chave = nome.to_lowercase();
                let Some(alvo) = self.usuario(&chave)? else {
                    return responder("membro_inexistente");
                };
                // Vale também para a própria conta: a comunidade nunca fica sem admin.
                if alvo.admin != 0 {
                    return responder("nao_remove_admin");
                }
                self.sql.exec("DELETE FROM sessoes WHERE chave = ?", vec![chave.clone().into()])?;
                self.sql.exec("DELETE FROM usuarios WHERE chave = ?", vec![chave.clone().into()])?;
                self.esquecer_recuperacao(&chave)?;
                // Sem a sessão, ninguém novo entra; as conexões abertas nas mesas também caem.
                self.desligar_das_mesas(&chave, &alvo.nome, None, true).await?;
                self.sql.exec("DELETE FROM mesa_jogadores WHERE chave = ?", vec![chave.clone().into()])?;
                self.sql.exec(
                    "INSERT OR REPLACE INTO nomes_bloqueados (chave, quando) VALUES (?, ?)",
                    vec![chave.into(), agora().into()],
                )?;
                if apagar_mensagens {
                    self.sql.exec("DELETE FROM mensagens WHERE autor = ?", vec![alvo.nome.clone().into()])?;
                }
                self.janelas.borrow_mut().remove(&alvo.nome);
                self.desconectar("conta_removida", |a| a.nome == alvo.nome);
                self.anunciar(&json!({
                    "tipo": "membro_removido",
                    "nome": alvo.nome,
                    "apagar_mensagens": apagar_mensagens,
                }));
            }

            Pedido::EntrarVoz { sala } => {
                let Some(s) = self.sala(sala)? else {
                    return responder("sala_inexistente");
                };
                if s.tipo != "voz" {
                    return responder("sala_de_texto");
                }
                // Quem já está lá (sem contar esta conexão, caso esteja trocando de sala).
                let presentes = self.participantes(sala, Some(ws));
                if presentes.len() >= LIMITE_VOZ {
                    return responder("sala_cheia");
                }
                let sala_anterior = eu.voz;
                ws.serialize_attachment(Anexo { voz: Some(sala), ..eu.clone() })?;

                // Quem chega é quem "liga" para os que já estão: assim duas pessoas
                // nunca ligam uma para a outra ao mesmo tempo.
                ws.send_with_str(
                    json!({ "tipo": "voz_entrou", "sala": sala, "conexao": eu.conexao, "participantes": presentes })
                        .to_string(),
                )?;
                if let Some(anterior) = sala_anterior.filter(|a| *a != sala) {
                    self.anunciar_voz(anterior, None);
                }
                self.anunciar_voz(sala, None);
            }

            Pedido::SairVoz => {
                if let Some(sala) = eu.voz {
                    ws.serialize_attachment(Anexo { voz: None, ..eu.clone() })?;
                    self.anunciar_voz(sala, None);
                }
            }

            Pedido::Sinal { para, dados } => {
                let Some(sala) = eu.voz else {
                    return Ok(());
                };
                // Só repassa para alguém que está na MESMA sala de voz.
                let destino = self.state.get_websockets().into_iter().find(|outro| {
                    matches!(
                        outro.deserialize_attachment::<Anexo>(),
                        Ok(Some(a)) if a.conexao == para && a.voz == Some(sala)
                    )
                });
                if let Some(destino) = destino {
                    let _ = destino.send_with_str(
                        json!({ "tipo": "sinal", "de": eu.conexao, "nome": eu.nome, "dados": dados }).to_string(),
                    );
                }
            }
        }
        Ok(())
    }
}
