//! O Durable Object `Mesa`: um por campanha, com banco e conexões próprios.
//!
//! Quem é quem (contas, mesas e convites) continua na `Comunidade`; a mesa pergunta a ela.
//! As regras e o que cada um pode ver ficam em `nucleo.rs`. Aqui só há banco, arquivos e rede.
//!
//! Protocolo do `/ws/mesa/<id>` (JSON com o campo `tipo`):
//! - A primeira mensagem é `autenticar {token, ver}`. `ver` é o nome de um jogador: o mestre
//!   abre a tela dele, só para olhar.
//! - Todos: `conversar`, `historico`, `digitando`, `rolar`, `personagem`, `mover`, `apontar`,
//!   `passar_vez`, `entrar_voz`, `sair_voz`, `sinal`.
//! - Só o mestre: `gravar`, `remover`, `combate`, `tocar_efeito`, `trazer`, `remendo`, `expulsar`, `apagar_mensagem`.
//! - O mestre recebe `docs`; o jogador recebe `visao`, só com as partes que mudaram.

mod dados;
mod nevoa;
mod nucleo;
mod parede;

use std::{
    cell::{Cell, RefCell},
    collections::{BTreeMap, HashMap, HashSet, VecDeque},
};

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use worker::*;

use crate::{interno, regras, seguranca};
use dados::Modo;
use nucleo::{AcaoCombate, AcaoPersonagem, AcaoXp, Ataque, Id, NovoPersonagem, Nucleo, Papel};

const MENSAGENS_POR_PAGINA: i64 = 60;
const PEDIDO_DO_JOGADOR: usize = 128 * 1024;
const PEDIDO_DO_MESTRE: usize = 900 * 1024;
/// O banco aceita até 2 MB por linha: arquivos são guardados em pedaços.
const PEDACO: usize = 1024 * 1024;
const ARQUIVO_MAXIMO: i64 = 40 * 1024 * 1024;
/// Os desenhos mais novos da conversa. Os de antes dão lugar a eles.
const DESENHOS_GUARDADOS: i64 = 200;
const FOTO_MAXIMA: i64 = 2 * 1024 * 1024;
const MB: i64 = 1024 * 1024;
/// Tempo entre o fim de um envio e o documento que passa a usar o arquivo.
const FOLGA_DO_ENVIO_MS: i64 = 15 * 60 * 1000;
/// O áudio vai de navegador para navegador, como na comunidade.
const LIMITE_VOZ: usize = 8;

/// Preso na conexão: sobrevive à hibernação.
#[derive(Serialize, Deserialize, Clone)]
struct Anexo {
    nome: String,
    mestre: bool,
    conexao: String,
    sessao: String,
    voz: bool,
    /// O mestre olhando a tela deste jogador. Não conta como presença nem pode agir.
    ver: Option<String>,
}
impl Anexo {
    fn papel(&self) -> Papel<'_> {
        if self.mestre { Papel::Mestre } else { Papel::Jogador(&self.nome) }
    }
    /// De quem é a tela. Nenhum: é a do mestre.
    fn tela(&self) -> Option<&str> {
        self.ver.as_deref().or((!self.mestre).then_some(&self.nome))
    }
}

#[derive(Deserialize)]
#[serde(tag = "tipo", rename_all = "snake_case")]
enum Pedido {
    Autenticar { token: String, ver: Option<String> },
    Conversar { texto: String, para: Option<String>, como: Option<String> },
    /// Um desenho feito na mesa, que já subiu como arquivo de quem manda.
    Desenho { arquivo: Id, para: Option<String> },
    Historico { antes: Option<i64> },
    Digitando,
    Rolar {
        rotulo: String,
        texto: String,
        #[serde(default)]
        modo: Modo,
        #[serde(default)]
        critico: bool,
        #[serde(default)]
        secreta: bool,
        personagem: Option<Id>,
    },
    Personagem { id: Id, #[serde(flatten)] acao: AcaoPersonagem },
    Mover { peca: Id, x: f64, y: f64 },
    Apontar { mapa: Id, x: f64, y: f64 },
    /// `vez`: quem estava na vez quando a pessoa tocou no botão.
    PassarVez { #[serde(default)] vez: Option<Id> },
    Correr { vezes: u32 },
    Turno { qual: String, com: String, recurso: Option<String> },
    Atacar(Ataque),
    CriarPersonagem(NovoPersonagem),
    Gravar { docs: Vec<Gravacao> },
    Remover { docs: Vec<Alvo> },
    Combate { #[serde(flatten)] acao: AcaoCombate },
    Xp { #[serde(flatten)] acao: AcaoXp },
    TocarEfeito { arquivo: Id, volume: f64, inicio: f64, fim: f64 },
    Trazer { x: f64, y: f64, largura: f64 },
    /// Só o pedaço do mapa em que a névoa mudou, já coberto. A cópia inteira vem depois, com calma.
    Remendo { mapa: Id, n: i64, x: f64, y: f64, larg: f64, alt: f64, dados: String },
    Expulsar { nome: String },
    ApagarMensagem { id: i64 },
    Desfazer,
    EntrarVoz,
    SairVoz,
    Sinal { para: String, dados: Value },
}
#[derive(Deserialize)]
struct Gravacao {
    doc: String,
    id: Id,
    campos: Map<String, Value>,
}
#[derive(Deserialize)]
struct Alvo {
    doc: String,
    id: Id,
}

#[derive(Deserialize)]
struct LinhaDoc {
    tipo: String,
    id: Id,
    corpo: String,
}
#[derive(Deserialize)]
struct LinhaNome {
    nome: String,
}
#[derive(Serialize, Deserialize)]
struct Mensagem {
    id: i64,
    especie: String,
    autor: String,
    como: Option<String>,
    para: Option<String>,
    texto: String,
    dados: Option<String>,
    criada: i64,
}
#[derive(Deserialize)]
struct NovoArquivo {
    nome: String,
    mime: String,
    tamanho: i64,
}
#[derive(Deserialize)]
struct LinhaArquivo {
    id: Id,
    mime: String,
    tamanho: i64,
    pronto: i64,
    dono: String,
}
#[derive(Deserialize)]
struct Soma {
    n: Option<i64>,
}

fn agora() -> i64 {
    Date::now().as_millis() as i64
}
fn dado(lados: u32) -> u32 {
    // Descarta a sobra para que todas as faces tenham a mesma chance.
    let limite = u32::MAX - u32::MAX % lados;
    loop {
        let mut b = [0u8; 4];
        getrandom::getrandom(&mut b).expect("o runtime sempre fornece números aleatórios");
        let n = u32::from_le_bytes(b);
        if n < limite {
            return n % lados + 1;
        }
    }
}
fn erro(codigo: &str) -> String {
    json!({ "tipo": "erro", "codigo": codigo }).to_string()
}
fn falha(status: u16, texto: &str) -> Result<Response> {
    Ok(Response::from_json(&json!({ "erro": texto }))?.with_status(status))
}
/// Só o que as telas sabem abrir. HTML e SVG ficam de fora porque podem trazer código.
fn mime_aceito(mime: &str) -> bool {
    matches!(mime, "image/jpeg" | "image/png" | "image/webp" | "image/gif" | "application/pdf")
        || matches!(mime, "audio/mpeg" | "audio/ogg" | "audio/wav" | "audio/flac" | "audio/mp4" | "audio/webm" | "audio/aac")
}

#[durable_object]
pub struct Mesa {
    state: State,
    env: Env,
    sql: SqlStorage,
    aberta: Cell<bool>,
    nucleo: RefCell<Nucleo>,
    /// O que cada jogador já tem na tela, por parte. Se o objeto hibernar, vai tudo de novo.
    vistas: RefCell<HashMap<String, BTreeMap<&'static str, String>>>,
    /// Sessão -> acesso conferido há pouco, para não perguntar à Comunidade a cada imagem.
    acessos: RefCell<HashMap<String, (interno::Acesso, i64)>>,
    janelas: RefCell<HashMap<String, VecDeque<u64>>>,
    /// Desde quando e quantas vezes cada um moveu, apontou ou digitou.
    toques: RefCell<HashMap<String, (i64, u32)>>,
}

impl DurableObject for Mesa {
    fn new(state: State, env: Env) -> Self {
        let sql = state.storage().sql();
        if let Ok(par) = WebSocketRequestResponsePair::new("ping", "pong") {
            state.set_websocket_auto_response(&par);
        }
        Mesa {
            state,
            env,
            sql,
            aberta: Cell::new(false),
            nucleo: Default::default(),
            vistas: Default::default(),
            acessos: Default::default(),
            janelas: Default::default(),
            toques: Default::default(),
        }
    }

    async fn fetch(&self, mut req: Request) -> Result<Response> {
        let caminho = req.path();
        // Só a Comunidade chama estes: o Worker nunca repassa /interno/ de fora.
        match caminho.as_str() {
            "/interno/desligar" => {
                let quem: interno::Desligar = req.json().await?;
                self.acessos.borrow_mut().clear();
                self.abrir()?;
                if quem.saiu {
                    self.sql.exec("DELETE FROM jogadores WHERE nome = ?", vec![quem.nome.as_str().into()])?;
                }
                // Quem só saiu da mesa continua na conta: "sessao_invalida" derrubaria o login das outras abas.
                let codigo = if quem.saiu { "sem_acesso" } else { "sessao_invalida" };
                self.desconectar(codigo, |a| a.nome == quem.nome && Some(&a.sessao) != quem.manter.as_ref());
                self.presenca(None)?;
                return Response::ok("");
            }
            "/interno/apagar" => {
                self.desconectar("mesa_apagada", |_| true);
                self.aberta.set(false);
                self.nucleo.take();
                self.vistas.take();
                self.acessos.take();
                self.state.storage().delete_all().await?;
                return Response::ok("");
            }
            _ => {}
        }
        if caminho.starts_with("/ws/") {
            if req.headers().get("Upgrade")?.as_deref() != Some("websocket") {
                return Response::error("Esperava uma conexão WebSocket", 426);
            }
            let par = WebSocketPair::new()?;
            self.state.accept_web_socket(&par.server);
            // A mesa só confia no próprio número depois de perguntar à Comunidade.
            par.server.serialize_attachment(Entrando { mesa: interno::mesa_do_caminho(&caminho).unwrap_or_default() })?;
            return Response::from_websocket(par.client);
        }

        let Some(sessao) = interno::sessao_do_pedido(&req)? else {
            return falha(401, "Entre na sua conta.");
        };
        let mesa = interno::mesa_do_caminho(&caminho).unwrap_or_default();
        let Some(acesso) = self.acesso(&sessao, &mesa).await? else {
            return falha(403, "Você não faz parte desta mesa.");
        };
        self.abrir()?;
        let partes: Vec<&str> = caminho.split('/').skip(4).collect(); // "", api, mesa, <id>, ...
        match (req.method(), partes.as_slice()) {
            (Method::Post, ["arquivos"]) => self.criar_arquivo(&mut req, &acesso).await,
            (Method::Put, ["arquivos", id, n]) => match (id.parse(), n.parse()) {
                (Ok(id), Ok(n)) => self.receber_pedaco(&mut req, &acesso, id, n).await,
                _ => falha(400, "Pedido inválido."),
            },
            (Method::Get, ["arquivos", id]) => match id.parse() {
                Ok(id) => self.entregar_arquivo(&acesso, id),
                Err(_) => falha(400, "Pedido inválido."),
            },
            _ => falha(404, "Não encontrado."),
        }
    }

    async fn websocket_message(&self, ws: WebSocket, mensagem: WebSocketIncomingMessage) -> Result<()> {
        let WebSocketIncomingMessage::String(texto) = mensagem else {
            return Ok(());
        };
        let eu = ws.deserialize_attachment::<Anexo>().ok().flatten();
        let limite = if eu.as_ref().is_some_and(|a| a.mestre) { PEDIDO_DO_MESTRE } else { PEDIDO_DO_JOGADOR };
        if texto.len() > limite {
            let _ = ws.send_with_str(erro("grande_demais"));
            return Ok(());
        }
        let Ok(pedido) = serde_json::from_str::<Pedido>(&texto) else {
            let _ = ws.send_with_str(erro("pedido_invalido"));
            return Ok(());
        };
        let resultado = match (eu, pedido) {
            (None, Pedido::Autenticar { token, ver }) => return self.autenticar(&ws, &token, ver).await,
            (None, _) => {
                let _ = ws.close(Some(4001), Some("sessão inválida"));
                return Ok(());
            }
            (Some(_), Pedido::Autenticar { .. }) => return Ok(()),
            (Some(eu), Pedido::Expulsar { nome }) => return self.expulsar(&ws, &eu, &nome).await,
            (Some(eu), pedido) => {
                self.abrir()?;
                self.tratar(&ws, &eu, pedido)?
            }
        };
        if let Err(codigo) = resultado {
            let _ = ws.send_with_str(erro(codigo));
        }
        self.difundir()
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

/// Anexo de quem abriu a conexão e ainda não se identificou.
#[derive(Serialize, Deserialize)]
struct Entrando {
    mesa: String,
}

impl Mesa {
    // ---------- abrir ----------

    /// Prepara o banco e traz a campanha para a memória. Só acontece para quem tem acesso,
    /// e por isso um número de mesa inventado não ocupa espaço.
    fn abrir(&self) -> Result<()> {
        if self.aberta.get() {
            return Ok(());
        }
        for comando in [
            // O número da mesa e o nome da conta do mestre.
            "CREATE TABLE IF NOT EXISTS fatos (chave TEXT PRIMARY KEY, valor TEXT NOT NULL)",
            "CREATE TABLE IF NOT EXISTS docs (tipo TEXT NOT NULL, id INTEGER NOT NULL, corpo TEXT NOT NULL, PRIMARY KEY (tipo, id))",
            "CREATE TABLE IF NOT EXISTS mensagens (
                id INTEGER PRIMARY KEY AUTOINCREMENT, especie TEXT NOT NULL, autor TEXT NOT NULL,
                como TEXT, para TEXT, texto TEXT NOT NULL, dados TEXT, criada INTEGER NOT NULL)",
            "CREATE TABLE IF NOT EXISTS jogadores (nome TEXT PRIMARY KEY)",
            "CREATE TABLE IF NOT EXISTS arquivos (
                id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, mime TEXT NOT NULL, tamanho INTEGER NOT NULL,
                pronto INTEGER NOT NULL DEFAULT 0, dono TEXT NOT NULL, criado INTEGER NOT NULL)",
            "CREATE TABLE IF NOT EXISTS desfazer (n INTEGER PRIMARY KEY, feita TEXT NOT NULL)",
            "CREATE TABLE IF NOT EXISTS pedacos (arquivo INTEGER NOT NULL, n INTEGER NOT NULL, dados BLOB NOT NULL, PRIMARY KEY (arquivo, n))",
        ] {
            self.sql.exec(comando, None)?;
        }
        let linhas: Vec<LinhaDoc> = self.sql.exec("SELECT tipo, id, corpo FROM docs", None)?.to_array()?;
        let mut n = self.nucleo.borrow_mut();
        for l in linhas {
            if let Ok(corpo) = serde_json::from_str(&l.corpo) {
                n.carregar(&l.tipo, l.id, corpo);
            }
        }
        for l in self.sql.exec("SELECT feita AS nome FROM desfazer ORDER BY n", None)?.to_array::<LinhaNome>()? {
            n.devolver_acao(&l.nome);
        }
        self.aberta.set(true);
        Ok(())
    }

    async fn acesso(&self, sessao: &str, mesa: &str) -> Result<Option<interno::Acesso>> {
        if let Some((a, quando)) = self.acessos.borrow().get(sessao)
            && agora() - quando < 60_000
        {
            return Ok(Some(a.clone()));
        }
        let achado = interno::acesso(&self.env, sessao, mesa).await?;
        if let Some(a) = &achado {
            let mut guardados = self.acessos.borrow_mut();
            guardados.retain(|_, (_, quando)| agora() - *quando < 60_000);
            guardados.insert(sessao.into(), (a.clone(), agora()));
        }
        Ok(achado)
    }

    async fn autenticar(&self, ws: &WebSocket, token: &str, ver: Option<String>) -> Result<()> {
        let recusar = |codigo: &str| {
            let _ = ws.send_with_str(erro(codigo));
            let _ = ws.close(Some(4001), Some("sem acesso"));
            Ok(())
        };
        let Some(Entrando { mesa }) = ws.deserialize_attachment::<Entrando>().ok().flatten() else {
            return recusar("sessao_invalida");
        };
        let sessao = seguranca::hash_token(token);
        // Entrar sempre pergunta de novo: um acesso retirado não vale nem por um minuto.
        self.acessos.borrow_mut().remove(&sessao);
        let Some(acesso) = self.acesso(&sessao, &mesa).await? else {
            return recusar("sem_acesso");
        };
        self.abrir()?;
        let ver = ver.filter(|_| acesso.mestre);
        for (chave, valor) in [("mesa", &acesso.id), ("mestre", &acesso.dono)] {
            self.sql.exec("INSERT OR REPLACE INTO fatos (chave, valor) VALUES (?, ?)", vec![chave.into(), valor.as_str().into()])?;
        }
        if !acesso.mestre {
            self.sql.exec("INSERT OR IGNORE INTO jogadores (nome) VALUES (?)", vec![acesso.nome.clone().into()])?;
        }
        let conexao = seguranca::novo_token()[..16].to_string();
        let ja_estava = self.online(None).contains(&acesso.nome);
        let eu = Anexo { nome: acesso.nome, mestre: acesso.mestre, conexao: conexao.clone(), sessao, voz: false, ver };
        ws.serialize_attachment(&eu)?;

        let mut pronto = json!({
            "tipo": "pronto", "agora": agora(), "conexao": conexao, "nome": eu.nome, "mestre": eu.mestre, "ver": eu.ver,
            "mesa": { "nome": acesso.mesa, "mestre": acesso.dono },
            "jogadores": self.jogadores()?, "online": self.online(None), "voz": self.na_voz(None),
            "mensagens": self.mensagens(&eu, None)?,
        });
        match eu.tela() {
            None => {
                pronto["docs"] = self.nucleo.borrow().tudo().into();
                pronto["ultima"] = json!(self.nucleo.borrow().ultima_acao());
                pronto["espaco"] = json!({ "usado": self.ocupado()?, "total": acesso.megas * MB });
            }
            Some(nome) => pronto["visao"] = json!(self.nucleo.borrow().visao(nome)),
        }
        ws.send_with_str(pronto.to_string())?;
        if eu.ver.is_none() && !ja_estava {
            self.presenca(None)?;
        }
        Ok(())
    }

    async fn expulsar(&self, ws: &WebSocket, eu: &Anexo, nome: &str) -> Result<()> {
        if !eu.mestre || eu.ver.is_some() || nome == eu.nome {
            let _ = ws.send_with_str(erro("sem_permissao"));
            return Ok(());
        }
        self.abrir()?;
        if !interno::expulsar(&self.env, &eu.sessao, nome, &self.fato("mesa")?).await? {
            let _ = ws.send_with_str(erro("sem_permissao"));
            return Ok(());
        }
        self.sql.exec("DELETE FROM jogadores WHERE nome = ?", vec![nome.into()])?;
        self.acessos.borrow_mut().clear();
        self.desconectar("fora_da_mesa", |a| a.nome == nome);
        self.presenca(None)
    }
    /// Anotados quando alguém entra: o número da mesa e o nome do mestre.
    fn fato(&self, chave: &str) -> Result<String> {
        let v: Vec<LinhaNome> = self.sql.exec("SELECT valor AS nome FROM fatos WHERE chave = ?", vec![chave.into()])?.to_array()?;
        Ok(v.into_iter().next().map(|l| l.nome).unwrap_or_default())
    }

    // ---------- conexões ----------

    fn conexoes(&self) -> Vec<(WebSocket, Anexo)> {
        let com_anexo = |ws: WebSocket| ws.deserialize_attachment::<Anexo>().ok().flatten().map(|a| (ws, a));
        self.state.get_websockets().into_iter().filter_map(com_anexo).collect()
    }
    fn online(&self, ignorar: Option<&WebSocket>) -> HashSet<String> {
        self.conexoes().into_iter().filter(|(ws, a)| Some(ws) != ignorar && a.ver.is_none()).map(|(_, a)| a.nome).collect()
    }
    fn jogadores(&self) -> Result<Vec<String>> {
        let v: Vec<LinhaNome> = self.sql.exec("SELECT nome FROM jogadores ORDER BY nome", None)?.to_array()?;
        Ok(v.into_iter().map(|l| l.nome).collect())
    }
    fn anunciar(&self, evento: &Value, quem: impl Fn(&Anexo) -> bool) {
        let texto = evento.to_string();
        for (ws, _) in self.conexoes().into_iter().filter(|(_, a)| quem(a)) {
            let _ = ws.send_with_str(&texto);
        }
    }
    fn presenca(&self, ignorar: Option<&WebSocket>) -> Result<()> {
        let evento = json!({ "tipo": "presenca", "online": self.online(ignorar), "jogadores": self.jogadores()? });
        self.anunciar(&evento, |_| true);
        Ok(())
    }
    fn saiu(&self, ws: &WebSocket) {
        let Ok(Some(eu)) = ws.deserialize_attachment::<Anexo>() else { return };
        if !self.online(Some(ws)).contains(&eu.nome) && self.abrir().is_ok() {
            let _ = self.presenca(Some(ws));
        }
        if eu.voz {
            self.anunciar_voz(Some(ws));
        }
    }
    fn desconectar(&self, codigo: &str, escolher: impl Fn(&Anexo) -> bool) {
        let mut havia_voz = false;
        for (ws, a) in self.conexoes().into_iter().filter(|(_, a)| escolher(a)) {
            havia_voz |= a.voz;
            let _ = ws.send_with_str(erro(codigo));
            // Sem anexo, nada mais que ela mande é aceito.
            let _ = ws.serialize_attachment(None::<Anexo>);
            let _ = ws.close(Some(4001), Some("desconectado"));
        }
        if havia_voz {
            self.anunciar_voz(None);
        }
    }

    // ---------- gravar e avisar ----------

    /// Leva ao banco o que mudou e manda a cada um o que lhe cabe.
    fn difundir(&self) -> Result<()> {
        let mudancas = self.nucleo.borrow_mut().colher();
        if mudancas.is_empty() {
            return Ok(());
        }
        for (tipo, id, corpo) in &mudancas {
            match corpo {
                Some(c) => self.sql.exec(
                    "INSERT OR REPLACE INTO docs (tipo, id, corpo) VALUES (?, ?, ?)",
                    vec![tipo.as_str().into(), (*id).into(), c.to_string().into()],
                )?,
                None => self.sql.exec("DELETE FROM docs WHERE tipo = ? AND id = ?", vec![tipo.as_str().into(), (*id).into()])?,
            };
        }
        let docs: Vec<Value> = mudancas.iter().map(|(t, i, c)| json!({ "tipo": t, "id": i, "corpo": c })).collect();
        self.anunciar(&json!({ "tipo": "docs", "docs": docs }), |a| a.tela().is_none());

        let conexoes = self.conexoes();
        let telas: HashSet<&str> = conexoes.iter().filter_map(|(_, a)| a.tela()).collect();
        let mut vistas = self.vistas.borrow_mut();
        vistas.retain(|nome, _| telas.contains(nome.as_str()));
        for nome in telas {
            let anterior = vistas.entry(nome.into()).or_default();
            let mut novas = Map::new();
            for (parte, valor) in self.nucleo.borrow().visao(nome) {
                let texto = valor.to_string();
                if anterior.get(parte) != Some(&texto) {
                    anterior.insert(parte, texto);
                    novas.insert(parte.into(), valor);
                }
            }
            if novas.is_empty() {
                continue;
            }
            let evento = json!({ "tipo": "visao", "visao": novas }).to_string();
            for (ws, _) in conexoes.iter().filter(|(_, a)| a.tela() == Some(nome)) {
                let _ = ws.send_with_str(&evento);
            }
        }
        Ok(())
    }

    // ---------- conversa ----------

    fn mensagens(&self, eu: &Anexo, antes: Option<i64>) -> Result<Value> {
        // Um cochicho só existe para as duas pontas. O mestre não lê o que os jogadores cochicham entre si,
        // nem quando abre a tela de um deles: aí vem só o que é de todos.
        let campos = "SELECT id, especie, autor, como, para, texto, dados, criada FROM mensagens";
        let nome = if eu.ver.is_some() { "" } else { eu.nome.as_str() };
        let linhas: Vec<Mensagem> = self
            .sql
            .exec(
                &format!("SELECT * FROM ({campos} WHERE id < ? AND (para IS NULL OR para = ? OR autor = ?) ORDER BY id DESC LIMIT ?) ORDER BY id"),
                vec![antes.unwrap_or(9_007_199_254_740_991).into(), nome.into(), nome.into(), MENSAGENS_POR_PAGINA.into()],
            )?
            .to_array()?;
        Ok(json!({ "lista": linhas, "fim": (linhas.len() as i64) < MENSAGENS_POR_PAGINA }))
    }
    fn publicar(&self, especie: &str, autor: &str, como: Option<String>, para: Option<String>, texto: &str, dados: Option<Value>) -> Result<()> {
        let nulo = |t: Option<String>| t.map_or(SqlStorageValue::Null, SqlStorageValue::from);
        let m: Mensagem = self
            .sql
            .exec(
                "INSERT INTO mensagens (especie, autor, como, para, texto, dados, criada) VALUES (?, ?, ?, ?, ?, ?, ?)
                 RETURNING id, especie, autor, como, para, texto, dados, criada",
                vec![especie.into(), autor.into(), nulo(como), nulo(para.clone()), texto.into(), nulo(dados.map(|d| d.to_string())), agora().into()],
            )?
            .one()?;
        let evento = json!({ "tipo": "mensagem", "mensagem": m });
        // Quem espia a tela de um jogador vê só o que é de todos.
        self.anunciar(&evento, |a| para.is_none() || (a.ver.is_none() && (para.as_ref() == Some(&a.nome) || a.nome == autor)));
        Ok(())
    }
    /// Recado só para alguém: tem de ser outra pessoa desta mesa.
    fn pode_receber(&self, eu: &Anexo, para: Option<&String>) -> Result<bool> {
        let Some(p) = para else { return Ok(true) };
        Ok(*p != eu.nome && (*p == self.fato("mestre")? || self.jogadores()?.contains(p)))
    }
    fn pode_falar(&self, nome: &str) -> bool {
        regras::pode_enviar(self.janelas.borrow_mut().entry(nome.into()).or_default(), agora() as u64)
    }

    /// Mover, apontar e digitar: até 40 a cada 2 segundos. Um dedo arrastando a peça não chega perto disso.
    fn pode_mexer(&self, nome: &str) -> bool {
        let mut todos = self.toques.borrow_mut();
        let (desde, n) = todos.entry(nome.into()).or_insert((0, 0));
        if agora() - *desde > 2_000 {
            (*desde, *n) = (agora(), 0);
        }
        *n += 1;
        *n <= 40
    }

    // ---------- pedidos ----------

    /// Recusado no meio, nada fica pela metade. Aceito, o mestre pode desfazer.
    fn tratar(&self, ws: &WebSocket, eu: &Anexo, pedido: Pedido) -> Result<std::result::Result<(), &'static str>> {
        let nome = {
            let n = self.nucleo.borrow();
            match &pedido {
                Pedido::Personagem { id, acao } => n.nome_da_acao(*id, acao),
                Pedido::Atacar(a) => Some(n.nome_do_ataque(a)),
                Pedido::Combate { acao } => Some(n.nome_na_luta(acao)),
                Pedido::PassarVez { .. } => Some("a passagem da vez".into()),
                Pedido::Correr { .. } => Some("a corrida".into()),
                Pedido::Turno { com, .. } => Some(if com.is_empty() { "a ação liberada".into() } else { com.chars().take(60).collect() }),
                Pedido::Xp { .. } => Some("a experiência".into()),
                _ => None,
            }
        };
        let desfez = matches!(pedido, Pedido::Desfazer);
        self.nucleo.borrow_mut().comecar_acao();
        let feito = self.cumprir(ws, eu, pedido);
        let mudou = match &feito {
            Ok(Ok(())) => self.nucleo.borrow_mut().fechar_acao(nome),
            _ => {
                self.nucleo.borrow_mut().largar_acao();
                false
            }
        };
        if mudou {
            self.guardar_acao()?;
        } else if desfez && matches!(feito, Ok(Ok(()))) {
            self.sql.exec("DELETE FROM desfazer WHERE n = (SELECT MAX(n) FROM desfazer)", None)?;
        }
        if mudou || desfez {
            let ultima = self.nucleo.borrow().ultima_acao().map(String::from);
            self.anunciar(&json!({ "tipo": "ultima", "nome": ultima }), |a| a.tela().is_none());
        }
        feito
    }
    /// Uma ação grande demais para uma linha do banco fica só na memória.
    fn guardar_acao(&self) -> Result<()> {
        let Some(feita) = self.nucleo.borrow().acao_para_guardar() else { return Ok(()) };
        // Sem esta, as de antes não podem voltar depois dela.
        if feita.len() > 1_500_000 {
            self.sql.exec("DELETE FROM desfazer", None)?;
            return Ok(());
        }
        self.sql.exec("INSERT INTO desfazer (feita) VALUES (?)", vec![feita.into()])?;
        self.sql.exec("DELETE FROM desfazer WHERE n <= (SELECT MAX(n) FROM desfazer) - ?", vec![(nucleo::DESFAZER as i64).into()])?;
        Ok(())
    }
    fn cumprir(&self, ws: &WebSocket, eu: &Anexo, pedido: Pedido) -> Result<std::result::Result<(), &'static str>> {
        if eu.ver.is_some() && !matches!(pedido, Pedido::Historico { .. }) {
            return Ok(Err("so_olhando"));
        }
        let papel = eu.papel();
        let feito = match pedido {
            Pedido::Autenticar { .. } | Pedido::Expulsar { .. } => return Ok(Ok(())),

            Pedido::Conversar { texto, para, como } => {
                let Some(texto) = regras::limpar_mensagem(&texto) else { return Ok(Err("mensagem_invalida")) };
                if !eu.mestre && !self.pode_falar(&eu.nome) {
                    return Ok(Err("devagar"));
                }
                if !self.pode_receber(eu, para.as_ref())? {
                    return Ok(Err("inexistente"));
                }
                // O mestre fala como quem quiser. O jogador, só como um personagem dele.
                let como = como.map(|c| c.trim().chars().take(60).collect::<String>()).filter(|c| !c.is_empty());
                let meu = |c: &String| self.nucleo.borrow().visao(&eu.nome)["meus"].as_array().is_some_and(|v| v.iter().any(|p| p["nome"] == *c));
                let como = como.filter(|c| eu.mestre || meu(c));
                self.publicar("fala", &eu.nome, como, para, &texto, None)?;
                return Ok(Ok(()));
            }
            Pedido::Desenho { arquivo, para } => {
                if !eu.mestre && !self.pode_falar(&eu.nome) {
                    return Ok(Err("devagar"));
                }
                if !self.pode_receber(eu, para.as_ref())? {
                    return Ok(Err("inexistente"));
                }
                if !self.arquivo(arquivo)?.is_some_and(|a| a.pronto != 0 && a.dono == eu.nome && a.mime.starts_with("image/")) {
                    return Ok(Err("sem_permissao"));
                }
                self.publicar("desenho", &eu.nome, None, para, "", Some(json!({ "arquivo": arquivo })))?;
                return Ok(Ok(()));
            }
            Pedido::Historico { antes } => {
                let mut v = self.mensagens(eu, antes)?;
                v["tipo"] = "historico".into();
                ws.send_with_str(v.to_string())?;
                return Ok(Ok(()));
            }
            Pedido::Digitando => {
                if !self.pode_mexer(&eu.nome) {
                    return Ok(Ok(()));
                }
                self.anunciar(&json!({ "tipo": "digitando", "nome": eu.nome }), |a| a.nome != eu.nome);
                return Ok(Ok(()));
            }
            Pedido::Rolar { rotulo, texto, modo, critico, secreta, personagem } => {
                if !eu.mestre && !self.pode_falar(&eu.nome) {
                    return Ok(Err("devagar"));
                }
                let Some(r) = dados::rolar(&texto, modo, critico, &mut dado) else { return Ok(Err("dados_invalidos")) };
                let nome = personagem.and_then(|id| {
                    let n = self.nucleo.borrow();
                    let p = n.doc("personagem", id)?;
                    (eu.mestre || p["dono"] == eu.nome).then(|| p["nome"].as_str().unwrap_or("").to_string())
                });
                let rotulo: String = rotulo.chars().filter(|c| !c.is_control()).take(120).collect();
                self.publicar_rolagem(eu, nome, &rotulo, r, secreta)?;
                return Ok(Ok(()));
            }

            Pedido::Personagem { id, acao } => {
                if let AcaoPersonagem::Foto { arquivo } = acao
                    && !self.arquivo(arquivo)?.is_some_and(|a| a.pronto != 0 && a.dono == eu.nome && a.mime.starts_with("image/"))
                {
                    return Ok(Err("sem_permissao"));
                }
                let trocou_foto = matches!(acao, AcaoPersonagem::Foto { .. });
                let feito = self.nucleo.borrow_mut().agir(papel, id, acao, &mut dado);
                if trocou_foto && feito.is_ok() {
                    self.varrer()?;
                }
                feito
            }
            Pedido::Mover { peca, x, y } => {
                if !eu.mestre && !self.pode_mexer(&eu.nome) {
                    ws.send_with_str(json!({ "tipo": "peca_volta", "peca": peca }).to_string())?;
                    return Ok(Err("devagar"));
                }
                let sem_mestre = !self.conexoes().iter().any(|(_, a)| a.mestre && a.ver.is_none());
                self.nucleo.borrow_mut().sem_mestre = sem_mestre;
                let feito = self.nucleo.borrow_mut().mover(papel, peca, x, y);
                if feito.is_err() {
                    // A tela já mostrou a peça no lugar novo: diz para voltar.
                    ws.send_with_str(json!({ "tipo": "peca_volta", "peca": peca }).to_string())?;
                }
                feito
            }
            Pedido::PassarVez { vez } => self.nucleo.borrow_mut().proximo_turno(papel, vez, &mut dado),
            Pedido::Correr { vezes } => self.nucleo.borrow_mut().correr(papel, vezes),
            Pedido::Turno { qual, com, recurso } => self.nucleo.borrow_mut().marcar_turno(papel, &qual, &com, recurso),
            Pedido::Atacar(ataque) => {
                if !eu.mestre && !self.pode_falar(&eu.nome) {
                    return Ok(Err("devagar"));
                }
                let golpe = match self.nucleo.borrow_mut().atacar(papel, ataque, &mut dado) {
                    Ok(g) => g,
                    Err(e) => return Ok(Err(e)),
                };
                for (rotulo, r) in golpe.rolagens {
                    self.publicar_rolagem(eu, Some(golpe.como.clone()), &rotulo, r, golpe.secreto)?;
                }
                if !golpe.resumo.is_empty() {
                    ws.send_with_str(json!({ "tipo": "aviso", "texto": golpe.resumo }).to_string())?;
                }
                Ok(nucleo::Feito { avisos: golpe.avisos, noticia: golpe.noticia, ..Default::default() })
            }
            Pedido::CriarPersonagem(novo) => {
                if eu.mestre {
                    return Ok(Err("sem_permissao"));
                }
                if !self.pode_falar(&eu.nome) {
                    return Ok(Err("devagar"));
                }
                self.nucleo.borrow_mut().criar_personagem(&eu.nome, novo, agora())
            }
            Pedido::Apontar { mapa, x, y } => {
                if !self.pode_mexer(&eu.nome) {
                    return Ok(Ok(()));
                }
                self.anunciar(&json!({ "tipo": "apontar", "mapa": mapa, "x": x, "y": y, "nome": eu.nome }), |_| true);
                return Ok(Ok(()));
            }

            Pedido::EntrarVoz | Pedido::SairVoz | Pedido::Sinal { .. } => return self.tratar_voz(ws, eu, pedido),

            // ---------- daqui para baixo, só o mestre ----------
            _ if !eu.mestre => return Ok(Err("sem_permissao")),

            Pedido::Gravar { docs } => {
                if !docs.iter().all(|d| Nucleo::aceita(&d.doc, d.id)) {
                    return Ok(Err("pedido_invalido"));
                }
                let mut trocou_arquivo = false;
                for d in docs {
                    trocou_arquivo |= ["publica", "mini", "arquivo", "foto"].iter().any(|c| d.campos.contains_key(*c));
                    if let Err(e) = self.nucleo.borrow_mut().gravar(&d.doc, d.id, d.campos) {
                        return Ok(Err(e));
                    }
                }
                if trocou_arquivo {
                    self.varrer()?;
                }
                return Ok(Ok(()));
            }
            Pedido::Remover { docs } => {
                for d in docs {
                    if let Err(e) = self.nucleo.borrow_mut().remover(&d.doc, d.id) {
                        return Ok(Err(e));
                    }
                }
                self.varrer()?;
                return Ok(Ok(()));
            }
            Pedido::Combate { acao } => self.nucleo.borrow_mut().lutar(acao, &mut dado, agora()),
            Pedido::Desfazer => self.nucleo.borrow_mut().desfazer(),
            Pedido::Xp { acao } => self.nucleo.borrow_mut().mexer_no_xp(acao, agora()),
            Pedido::TocarEfeito { arquivo, volume, inicio, fim } => {
                self.anunciar(&json!({ "tipo": "efeito", "arquivo": arquivo, "volume": volume, "inicio": inicio, "fim": fim }), |_| true);
                return Ok(Ok(()));
            }
            Pedido::Trazer { x, y, largura } => {
                self.anunciar(&json!({ "tipo": "trazer", "x": x, "y": y, "largura": largura }), |a| a.tela().is_some());
                return Ok(Ok(()));
            }
            Pedido::Remendo { mapa, n, x, y, larg, alt, dados } => {
                if dados.starts_with("data:image/") && self.nucleo.borrow().na_tela(mapa) {
                    self.anunciar(&json!({ "tipo": "remendo", "mapa": mapa, "n": n, "x": x, "y": y, "larg": larg, "alt": alt, "dados": dados }), |a| a.tela().is_some());
                }
                return Ok(Ok(()));
            }
            Pedido::ApagarMensagem { id } => {
                self.sql.exec("DELETE FROM mensagens WHERE id = ?", vec![id.into()])?;
                self.anunciar(&json!({ "tipo": "mensagem_apagada", "id": id }), |_| true);
                return Ok(Ok(()));
            }
        };
        let feito = match feito {
            Ok(f) => f,
            Err(e) => return Ok(Err(e)),
        };
        for aviso in &feito.avisos {
            self.anunciar(&json!({ "tipo": "aviso", "texto": aviso }), |a| a.tela().is_none());
        }
        if let Some((nome, rotulo, r)) = feito.rolagem {
            self.publicar_rolagem(eu, Some(nome), &rotulo, r, false)?;
        }
        if let Some(texto) = feito.noticia {
            self.publicar("noticia", &eu.nome, None, None, &texto, None)?;
        }
        Ok(Ok(()))
    }

    fn publicar_rolagem(&self, eu: &Anexo, nome: Option<String>, rotulo: &str, r: dados::Rolagem, secreta: bool) -> Result<()> {
        // Secreta do mestre: só ele vê. Secreta do jogador: ele e o mestre.
        let para = if secreta { Some(self.fato("mestre")?) } else { None };
        let dados = json!({ "total": r.total, "detalhe": r.detalhe, "natural": r.natural });
        self.publicar("rolagem", &eu.nome, nome, para, rotulo, Some(dados))
    }

    // ---------- voz ----------

    fn na_voz(&self, ignorar: Option<&WebSocket>) -> Vec<Value> {
        let quem = self.conexoes().into_iter().filter(|(ws, a)| a.voz && Some(ws) != ignorar);
        quem.map(|(_, a)| json!({ "conexao": a.conexao, "nome": a.nome, "mestre": a.mestre })).collect()
    }
    fn anunciar_voz(&self, ignorar: Option<&WebSocket>) {
        self.anunciar(&json!({ "tipo": "voz_estado", "participantes": self.na_voz(ignorar) }), |_| true);
    }
    fn tratar_voz(&self, ws: &WebSocket, eu: &Anexo, pedido: Pedido) -> Result<std::result::Result<(), &'static str>> {
        match pedido {
            Pedido::EntrarVoz => {
                let presentes = self.na_voz(Some(ws));
                if presentes.len() >= LIMITE_VOZ {
                    return Ok(Err("sala_cheia"));
                }
                ws.serialize_attachment(Anexo { voz: true, ..eu.clone() })?;
                // Quem chega liga para quem já está: ninguém liga um para o outro ao mesmo tempo.
                ws.send_with_str(json!({ "tipo": "voz_entrou", "participantes": presentes }).to_string())?;
                self.anunciar_voz(None);
            }
            Pedido::SairVoz if eu.voz => {
                ws.serialize_attachment(Anexo { voz: false, ..eu.clone() })?;
                self.anunciar_voz(None);
            }
            Pedido::Sinal { para, dados } if eu.voz => {
                if let Some((destino, _)) = self.conexoes().into_iter().find(|(_, a)| a.conexao == para && a.voz) {
                    let _ = destino.send_with_str(json!({ "tipo": "sinal", "de": eu.conexao, "nome": eu.nome, "dados": dados }).to_string());
                }
            }
            _ => {}
        }
        Ok(Ok(()))
    }

    // ---------- arquivos ----------

    fn ocupado(&self) -> Result<i64> {
        Ok(self.sql.exec("SELECT SUM(tamanho) AS n FROM arquivos", None)?.one::<Soma>()?.n.unwrap_or(0))
    }
    fn arquivo(&self, id: Id) -> Result<Option<LinhaArquivo>> {
        let v: Vec<LinhaArquivo> = self.sql.exec("SELECT id, mime, tamanho, pronto, dono FROM arquivos WHERE id = ?", vec![id.into()])?.to_array()?;
        Ok(v.into_iter().next())
    }
    async fn criar_arquivo(&self, req: &mut Request, quem: &interno::Acesso) -> Result<Response> {
        let Ok(novo) = req.json::<NovoArquivo>().await else { return falha(400, "Pedido inválido.") };
        let foto = novo.mime.starts_with("image/") && novo.tamanho <= FOTO_MAXIMA;
        if !quem.mestre && !foto {
            return falha(403, "Só o mestre envia arquivos. Fotos e desenhos podem ter até 2 MB.");
        }
        if !mime_aceito(&novo.mime) || !(1..=ARQUIVO_MAXIMO).contains(&novo.tamanho) {
            return falha(400, "Envie imagens, PDFs ou áudios de até 40 MB.");
        }
        self.varrer()?;
        if self.ocupado()? + novo.tamanho > quem.megas * MB {
            return falha(413, "O espaço desta mesa acabou. Apague algum arquivo para enviar outro.");
        }
        let nome: String = novo.nome.chars().take(200).collect();
        let l: LinhaId = self
            .sql
            .exec(
                "INSERT INTO arquivos (nome, mime, tamanho, dono, criado) VALUES (?, ?, ?, ?, ?) RETURNING id",
                vec![nome.into(), novo.mime.into(), novo.tamanho.into(), quem.nome.clone().into(), agora().into()],
            )?
            .one()?;
        Response::from_json(&json!({ "id": l.id, "pedaco": PEDACO }))
    }
    async fn receber_pedaco(&self, req: &mut Request, quem: &interno::Acesso, id: Id, n: i64) -> Result<Response> {
        let dados = req.bytes().await?;
        let Some(a) = self.arquivo(id)?.filter(|a| a.dono == quem.nome && a.pronto == 0) else {
            return falha(404, "Esse envio não existe mais.");
        };
        let total = (a.tamanho + PEDACO as i64 - 1) / PEDACO as i64;
        let esperado = if n + 1 == total { a.tamanho - n * PEDACO as i64 } else { PEDACO as i64 };
        if !(0..total).contains(&n) || dados.len() as i64 != esperado {
            return falha(400, "Pedaço fora do lugar.");
        }
        self.sql.exec("INSERT OR REPLACE INTO pedacos (arquivo, n, dados) VALUES (?, ?, ?)", vec![id.into(), n.into(), dados.into()])?;
        let vieram = self.sql.exec("SELECT COUNT(*) AS n FROM pedacos WHERE arquivo = ?", vec![id.into()])?.one::<Soma>()?.n;
        if vieram == Some(total) {
            self.sql.exec("UPDATE arquivos SET pronto = 1 WHERE id = ?", vec![id.into()])?;
        }
        Response::from_json(&json!({ "pronto": vieram == Some(total) }))
    }
    /// Veio num desenho da conversa, para todos ou só para esta pessoa.
    fn recebeu(&self, nome: &str, id: Id) -> Result<bool> {
        let v: Vec<LinhaId> = self
            .sql
            .exec(
                "SELECT id FROM mensagens WHERE especie = 'desenho' AND json_extract(dados, '$.arquivo') = ? AND (para IS NULL OR para = ?) LIMIT 1",
                vec![id.into(), nome.into()],
            )?
            .to_array()?;
        Ok(!v.is_empty())
    }
    fn entregar_arquivo(&self, quem: &interno::Acesso, id: Id) -> Result<Response> {
        let Some(a) = self.arquivo(id)?.filter(|a| a.pronto != 0) else { return falha(404, "Arquivo não encontrado.") };
        if !quem.mestre && a.dono != quem.nome && !self.nucleo.borrow().arquivos_visiveis(&quem.nome).contains(&id) && !self.recebeu(&quem.nome, id)? {
            return falha(403, "Este arquivo não foi mostrado a você.");
        }
        let mut dados = Vec::with_capacity(a.tamanho as usize);
        for linha in self.sql.exec("SELECT dados FROM pedacos WHERE arquivo = ? ORDER BY n", vec![a.id.into()])?.raw() {
            if let Some(SqlStorageValue::Blob(mut b)) = linha?.into_iter().next() {
                dados.append(&mut b);
            }
        }
        let mut r = Response::from_bytes(dados)?;
        let h = r.headers_mut();
        h.set("Content-Type", &a.mime)?;
        h.set("X-Content-Type-Options", "nosniff")?;
        h.set("Content-Disposition", "attachment")?;
        // O número de um arquivo nunca é reaproveitado: pode ficar guardado no navegador.
        h.set("Cache-Control", "private, max-age=31536000, immutable")?;
        Ok(r)
    }
    /// Apaga arquivos que nenhum documento usa mais. Os recentes ficam, porque o envio vem antes do uso.
    fn varrer(&self) -> Result<()> {
        let mut em_uso = self.nucleo.borrow().arquivos_em_uso();
        let desenhos: Vec<LinhaId> = self
            .sql
            .exec(
                "SELECT json_extract(dados, '$.arquivo') AS id FROM mensagens WHERE especie = 'desenho' ORDER BY mensagens.id DESC LIMIT ?",
                vec![DESENHOS_GUARDADOS.into()],
            )?
            .to_array()?;
        em_uso.extend(desenhos.into_iter().map(|d| d.id));
        let limite = agora() - FOLGA_DO_ENVIO_MS;
        let velhos: Vec<LinhaId> = self.sql.exec("SELECT id FROM arquivos WHERE criado < ?", vec![limite.into()])?.to_array()?;
        for a in velhos.into_iter().filter(|a| !em_uso.contains(&a.id)) {
            self.sql.exec("DELETE FROM pedacos WHERE arquivo = ?", vec![a.id.into()])?;
            self.sql.exec("DELETE FROM arquivos WHERE id = ?", vec![a.id.into()])?;
        }
        Ok(())
    }
}

#[derive(Deserialize)]
struct LinhaId {
    id: Id,
}
