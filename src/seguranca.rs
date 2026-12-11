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
