//! Envio de e-mail pelo Brevo (https://brevo.com), com dois segredos na Cloudflare:
//! `EMAIL_CHAVE` (chave da API) e `EMAIL_REMETENTE` (endereço confirmado lá).
//! Sem eles o site funciona, só não envia nada.

use serde_json::json;
use worker::*;

const ENDERECO: &str = "https://api.brevo.com/v3/smtp/email";

pub struct Correio {
    chave: String,
    remetente: String,
    endereco: String,
}

pub struct Carta {
    pub para: String,
    pub assunto: &'static str,
    /// Só texto escrito por nós e nomes de conta já validados: vai direto para o HTML.
    pub texto: String,
    pub botao: &'static str,
    pub link: String,
    pub rodape: &'static str,
}

impl Correio {
    pub fn novo(env: &Env) -> Option<Self> {
        let ler = |nome: &str| env.var(nome).ok().map(|v| v.to_string().trim().to_string()).filter(|v| !v.is_empty());
        Some(Correio {
            chave: ler("EMAIL_CHAVE")?,
            remetente: ler("EMAIL_REMETENTE")?,
            // Trocado só nos testes, para um servidor de mentira.
            endereco: ler("EMAIL_ENDERECO").unwrap_or_else(|| ENDERECO.into()),
        })
    }

    pub async fn enviar(self, c: Carta) -> Result<()> {
        let Carta { para, assunto, texto, botao, link, rodape } = c;
        let html = format!(
            "<div style=\"font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1f1933;max-width:480px\">\
             <h1 style=\"font-size:20px\">Masmorra do Mímico</h1><p>{texto}</p>\
             <p><a href=\"{link}\" style=\"display:inline-block;padding:12px 20px;border-radius:8px;background:#6d28d9;color:#ffffff;text-decoration:none;font-weight:bold\">{botao}</a></p>\
             <p style=\"font-size:13px;color:#5b5470\">Se o botão não abrir, copie este endereço:<br>{link}</p>\
             <p style=\"font-size:13px;color:#5b5470\">{rodape}</p></div>"
        );
        let corpo = json!({
            "sender": { "name": "Masmorra do Mímico", "email": self.remetente },
            "to": [{ "email": para }],
            "subject": assunto,
            "htmlContent": html,
            "textContent": format!("{texto}\n\n{link}\n\n{rodape}"),
        });
        let cabecalhos = Headers::new();
        cabecalhos.set("api-key", &self.chave)?;
        cabecalhos.set("Content-Type", "application/json")?;
        let mut init = RequestInit::new();
        init.with_method(Method::Post).with_headers(cabecalhos).with_body(Some(corpo.to_string().into()));
        let mut r = Fetch::Request(Request::new_with_init(&self.endereco, &init)?).send().await?;
        if (200..300).contains(&r.status_code()) {
            return Ok(());
        }
        let detalhe: String = r.text().await.unwrap_or_default().chars().take(300).collect();
        Err(Error::RustError(format!("o serviço de e-mail respondeu {}: {detalhe}", r.status_code())))
    }
}
