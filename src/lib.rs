//! Comunidade e mesas de RPG da Masmorra do Mímico, rodando na Cloudflare.
//!
//! - Os arquivos da interface (pasta `web/`) são servidos direto pela Cloudflare.
//! - `/api/*` e `/ws*` chegam neste Worker, que escolhe o Durable Object:
//!   - `Comunidade` (um só): contas, salas de conversa e a lista de mesas e convites;
//!   - `Mesa` (um por campanha): tudo de uma mesa de RPG online.

mod admin;
mod comunidade;
mod correio;
mod interno;
mod mesa;
mod mesas;
mod recuperacao;
mod regras;
mod seguranca;

use worker::*;

pub use comunidade::Comunidade;
pub use mesa::Mesa;

#[event(fetch)]
async fn fetch(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    let caminho = req.path();
    if let Some(mesa) = interno::mesa_do_caminho(&caminho) {
        return env.durable_object("MESA")?.get_by_name(&mesa)?.fetch_with_request(req).await;
    }
    if caminho.starts_with("/api/") || caminho == "/ws" {
        // Sempre o mesmo objeto ("masmorra"): uma comunidade, um lugar com todos os dados.
        let comunidade = env.durable_object("COMUNIDADE")?.get_by_name("masmorra")?;
        return comunidade.fetch_with_request(req).await;
    }
    Response::error("Página não encontrada", 404)
}
