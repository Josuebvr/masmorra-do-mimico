# Masmorra do Mímico

Site e comunidade da Masmorra do Mímico: RPG, games e cultura nerd.
Tudo roda num único projeto na **Cloudflare** (plano grátis).

**No ar:** https://masmorra-do-mimico.josuebvrios.workers.dev

| Endereço        | O que é |
|-----------------|---------|
| `/`             | Página inicial: cartas no estilo TCG, o Mímico e as redes |
| `/comunidade/`  | Chat da comunidade, no estilo Discord: salas, tempo real, membros online |

## Como funciona

```
navegador ──► Cloudflare
               ├─ arquivos de web/ (site e interfaces, servidos direto)
               └─ /api/* e /ws ──► Worker em Rust (src/lib.rs)
                                     └─► Durable Object "Comunidade" (src/comunidade.rs)
                                           ├─ banco SQLite (contas, sessões, salas, mensagens)
                                           └─ conexões WebSocket de todo mundo (com hibernação)
```

## Pastas

```
web/                 tudo que o navegador baixa
  index.html         página inicial
  style.css
  script.js          cartas (PORTAIS), redes (SINAIS), animações e o Mímico
  assets/            ícones e imagens
  comunidade/        interface do chat (index.html, estilo.css, app.js)
src/                 servidor em Rust
  lib.rs             entrada: repassa /api e /ws para a Comunidade
  comunidade.rs      banco, contas, conexões e protocolo do chat
  seguranca.rs       senhas (Argon2) e tokens de sessão (guardados como hash)
  regras.rs          nomes, mensagens e anti-flood (5 mensagens a cada 5 s)
wrangler.toml        configuração da Cloudflare
```

## Adicionar uma página nova

1. Crie a pasta em `web/`, por exemplo `web/eventos/index.html`.
2. Ela fica disponível em `/eventos/`.
3. Para abrir a carta correspondente na página inicial, troque `link: null`
   por `link: "/eventos/"` no `PORTAIS` em `web/script.js`.
   Cartas com `link: null` aparecem seladas com correntes. O mesmo vale
   para as redes sociais na lista `SINAIS`.

## Rodar no computador (Windows)

Pré-requisitos:

- Rust (`stable-x86_64-pc-windows-gnu`) com `rustup target add wasm32-unknown-unknown`
- WinLibs (MinGW-w64): `winget install BrechtSanders.WinLibs.POSIX.UCRT`
- `cargo install worker-build`
- Node.js (para o `npx wrangler`)

```powershell
npx wrangler dev
```

Abra http://127.0.0.1:8787. A primeira conta criada na comunidade vira administradora.

> Se a pasta do projeto tiver um caminho muito longo, o Windows pode dar erro de
> compilação (`dlltool`) ou de banco (`SQLITE_CANTOPEN`). Use uma pasta de caminho
> curto, defina `$env:CARGO_TARGET_DIR = "C:\alvo-masmorra"` e rode
> `npx wrangler dev --persist-to C:/estado-masmorra` (com barras normais).

## Publicar

```powershell
npx wrangler login    # só na primeira vez
npx wrangler deploy
```

## Contas

- Clicar no próprio nome abre o perfil (`/comunidade/#perfil`), onde fica a troca de senha.
  Trocar a senha encerra as sessões dos outros aparelhos (`POST /api/senha {atual, nova}`).
- O admin remove contas pela lista de membros, com a opção de apagar as mensagens.
  O nome removido fica bloqueado (tabela `nomes_bloqueados`).
- Contas de admin não podem ser removidas. Ainda não existe recuperação de senha esquecida.

## Protocolo do chat (`/ws`)

A primeira mensagem precisa ser `{"tipo":"autenticar","token":"..."}`.
O texto `ping` é respondido com `pong` pela própria Cloudflare, sem acordar o servidor.

| Navegador → servidor | Servidor → navegador |
|---|---|
| `enviar {sala, texto}` | `pronto {usuario, salas, membros, online}` |
| `historico {sala, antes}` | `mensagem {mensagem}` |
| `digitando {sala}` | `historico {sala, antes, mensagens, fim}` |
| `remover_membro {nome, apagar_mensagens}` (admin) | `membro_removido {nome, apagar_mensagens}` |
| `entrar_voz {sala}` · `sair_voz` | `voz_entrou {sala, conexao, participantes}` · `voz_estado {sala, participantes}` |
| `sinal {para, dados}` (negociação WebRTC) | `sinal {de, nome, dados}` |
| `criar_sala {nome}` (admin) | `presenca {nome, online}` · `membro {membro}` |
| `apagar {sala, id}` (autor ou admin) | `sala {sala}` · `apagada {sala, id}` · `digitando {sala, nome}` |
| | `erro {codigo}` |
