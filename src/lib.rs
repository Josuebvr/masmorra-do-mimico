//! Comunidade da Masmorra do Mímico, rodando na Cloudflare.
//!
//! - Os arquivos da interface (pasta `web/`) são servidos direto pela Cloudflare.
//! - `/api/*` e `/ws` chegam neste Worker, que repassa tudo para um único
//!   Durable Object, a `Comunidade`: é ele que guarda o banco (SQLite)
//!   e mantém as conexões em tempo real de todo mundo.

mod comunidade;
mod regras;
mod seguranca;

use worker::*;

pub use comunidade::Comunidade;

#[event(fetch)]
async fn fetch(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    let caminho = req.path();
    if caminho.starts_with("/api/") || caminho == "/ws" {
        // Sempre o mesmo objeto ("masmorra"): uma comunidade, um lugar com todos os dados.
        let comunidade = env.durable_object("COMUNIDADE")?.get_by_name("masmorra")?;
        return comunidade.fetch_with_request(req).await;
    }
    Response::error("Página não encontrada", 404)
}
