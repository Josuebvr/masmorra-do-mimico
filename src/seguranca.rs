//! Senhas e tokens de sessão.

use argon2::{
    Argon2,
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
};
use sha2::{Digest, Sha256};

fn bytes_aleatorios<const N: usize>() -> [u8; N] {
    let mut bytes = [0u8; N];
    getrandom::getrandom(&mut bytes).expect("o runtime sempre fornece números aleatórios");
    bytes
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// Argon2 é lento de propósito: dificulta quem tenta adivinhar senhas copiando o banco.
pub fn gerar_hash(senha: &str) -> Result<String, argon2::password_hash::Error> {
    let sal = SaltString::encode_b64(&bytes_aleatorios::<16>())?;
    Ok(Argon2::default().hash_password(senha.as_bytes(), &sal)?.to_string())
}

pub fn conferir_senha(senha: &str, hash: &str) -> bool {
    PasswordHash::new(hash)
        .map(|h| Argon2::default().verify_password(senha.as_bytes(), &h).is_ok())
        .unwrap_or(false)
}

/// Token novo de sessão (vai para o navegador).
pub fn novo_token() -> String {
    hex(&bytes_aleatorios::<32>())
}

/// O banco guarda só o hash do token: quem copiar o banco não consegue
/// usar as sessões para entrar na conta de ninguém.
pub fn hash_token(token: &str) -> String {
    hex(&Sha256::digest(token.as_bytes()))
}

/// Letras e números que não se confundem ao copiar à mão (sem I, L, O e U).
const LETRAS_CODIGO: &[u8; 32] = b"0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/// Código de recuperação, como `7K2M-9QXA-...`: 20 caracteres, 100 bits. Não dá para adivinhar tentando.
pub fn novo_codigo() -> String {
    let letras: Vec<char> = bytes_aleatorios::<20>().iter().map(|b| LETRAS_CODIGO[(b % 32) as usize] as char).collect();
    letras.chunks(4).map(|g| g.iter().collect::<String>()).collect::<Vec<_>>().join("-")
}

/// Hash do código, sem ligar para maiúsculas, hífens, espaços ou letras parecidas.
/// `ferramentas/recuperar-admin.mjs` faz a mesma conta: mude os dois juntos.
pub fn hash_codigo(codigo: &str) -> String {
    let limpo: String = codigo
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .map(|c| match c.to_ascii_uppercase() {
            'O' => '0',
            'I' | 'L' => '1',
            outra => outra,
        })
        .collect();
    hash_token(&format!("recuperar:{limpo}"))
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn codigo_aceita_o_jeito_que_a_pessoa_digita() {
        let c = novo_codigo();
        assert_eq!(c.len(), 24);
        assert_ne!(c, novo_codigo());
        assert_eq!(hash_codigo(&c), hash_codigo(&format!(" {} ", c.to_lowercase().replace('-', " "))));
        assert_eq!(hash_codigo("10AB"), hash_codigo("lo-ab"));
        assert_ne!(hash_codigo("10AB"), hash_codigo("10AC"));
        // Mesmo valor conferido em ferramentas/recuperar-admin.mjs.
        assert_eq!(hash_codigo("ABCD"), hash_token("recuperar:ABCD"));
    }
}
