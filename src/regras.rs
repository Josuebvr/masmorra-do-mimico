//! Regras da comunidade: o que é um nome válido, uma mensagem válida
//! e quanto alguém pode mandar em pouco tempo.

// Os horários são milissegundos (u64) e não `Instant`: no WebAssembly da
// Cloudflare não existe relógio do sistema, o horário vem de `Date.now()`.
use std::collections::VecDeque;

pub const TAMANHO_MAXIMO: usize = 2000;

/// Anti-flood: no máximo 5 mensagens a cada 5 segundos por pessoa.
pub const LIMITE_FLOOD: usize = 5;
pub const PERIODO_FLOOD_MS: u64 = 5_000;

/// Nome de usuário: 3 a 20 caracteres, letras (com acento), números, `_` ou `-`.
pub fn nome_valido(nome: &str) -> bool {
    let tamanho = nome.chars().count();
    (3..=20).contains(&tamanho) && nome.chars().all(|c| c.is_alphanumeric() || c == '_' || c == '-')
}

/// Senha: 8 a 128 caracteres. O máximo evita que alguém mande um texto gigante
/// só para ocupar o servidor calculando o hash.
pub fn senha_valida(senha: &str) -> bool {
    (8..=128).contains(&senha.chars().count())
}

/// Nome de sala no estilo `minha-sala`: minúsculas, números e hífens, 2 a 24 caracteres.
/// Espaços viram hífen. Devolve `None` se não der para aproveitar o nome.
pub fn nome_sala(nome: &str) -> Option<String> {
    let nome: String = nome
        .trim()
        .to_lowercase()
        .chars()
        .map(|c| if c.is_whitespace() { '-' } else { c })
        .collect();
    let tamanho = nome.chars().count();
    let valido = (2..=24).contains(&tamanho)
        && nome.chars().all(|c| c.is_alphanumeric() || c == '-')
        && !nome.starts_with('-')
        && !nome.ends_with('-');
    valido.then_some(nome)
}

/// Tira espaços das pontas e caracteres invisíveis de controle.
/// Devolve `None` se a mensagem ficar vazia ou passar do tamanho máximo.
pub fn limpar_mensagem(texto: &str) -> Option<String> {
    let limpo: String = texto
        .trim()
        .chars()
        .filter(|c| !c.is_control() || *c == '\n' || *c == '\t')
        .collect();
    let tamanho = limpo.chars().count();
    (tamanho > 0 && tamanho <= TAMANHO_MAXIMO).then_some(limpo)
}

/// Anti-flood: decide se a pessoa pode mandar mais uma mensagem agora.
///
/// `janela` guarda os horários das mensagens recentes dessa pessoa
/// (a mais antiga na frente). Se puder enviar, registre `agora` na janela.
pub fn pode_enviar(janela: &mut VecDeque<u64>, agora: u64) -> bool {
    // Janela deslizante: esquece o que passou do período...
    while janela
        .front()
        .is_some_and(|primeira| agora.saturating_sub(*primeira) > PERIODO_FLOOD_MS)
    {
        janela.pop_front();
    }
    // ...e bloqueia se ainda houver mensagens demais dentro dele.
    // A mensagem bloqueada não entra na janela: quem esperar o período volta a falar.
    if janela.len() >= LIMITE_FLOOD {
        return false;
    }
    janela.push_back(agora);
    true
}
