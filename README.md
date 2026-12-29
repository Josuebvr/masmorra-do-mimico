# Masmorra do Mímico

Site e comunidade da Masmorra do Mímico: RPG, games e cultura nerd.
Tudo roda num único projeto na **Cloudflare** (plano grátis).

**No ar:** https://masmorra-do-mimico.josuebvrios.workers.dev

| Endereço        | O que é |
|-----------------|---------|
| `/`             | Página inicial: cartas no estilo TCG, o Mímico e as redes |
| `/comunidade/`  | Chat da comunidade, no estilo Discord: salas, tempo real, membros online |
| `/mesa/`        | Mesas de RPG online: tela do mestre e tela do jogador, com mapa, turnos, fichas, sons, voz e conversa |

## Como funciona

```
navegador ──► Cloudflare
               ├─ arquivos de web/ (site e interfaces, servidos direto)
               └─ /api/* e /ws ──► Worker em Rust (src/lib.rs)
                                     ├─► Durable Object "Comunidade" (src/comunidade.rs)
                                     │     ├─ banco SQLite (contas, sessões, salas, mensagens, lista de mesas)
                                     │     └─ conexões WebSocket de todo mundo (com hibernação)
                                     └─► um Durable Object "Mesa" por mesa (src/mesa/)
                                           └─ banco SQLite próprio (campanha, conversa, imagens, PDFs e sons)
```

## Pastas

```
web/                 tudo que o navegador baixa
  index.html         página inicial
  style.css
  script.js          cartas (PORTAIS), redes (SINAIS), animações e o Mímico
  assets/            ícones, imagens e base.css (estilo comum da comunidade e das mesas)
  comunidade/        interface do chat (index.html, estilo.css, app.js)
  mesa/              mesas de RPG (index.html, estilo.css, js/ e o pdf.js em vendor/)
src/                 servidor em Rust
  lib.rs             entrada: repassa /api e /ws para a Comunidade
  comunidade.rs      banco, contas, conexões e protocolo do chat
  mesas.rs           criar mesa, convites, quem é mestre e quem joga
  interno.rs         conversa entre a Comunidade e as Mesas (nunca exposta para fora)
  mesa/mod.rs        conexões, arquivos e protocolo de uma mesa
  mesa/nucleo.rs     regras: fichas, combate, movimento e o que cada jogador pode ver
  mesa/nevoa.rs      névoa e grade do mapa
  mesa/dados.rs      rolagem de dados (feita no servidor)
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

## Mesas de RPG (`/mesa/`)

- Quem cria a mesa é o mestre. Os jogadores entram pelo link de convite (aba Ajustes), com a conta da comunidade.
- **O que é segredo fica no servidor.** O mestre recebe a campanha inteira; cada jogador recebe só a visão dele,
  montada em `Nucleo::visao` (`src/mesa/nucleo.rs`). Campo novo só chega ao jogador se for posto ali.
  O mapa com névoa que o jogador baixa já vem pintado: o original nunca é enviado.
- **A campanha não entra neste repositório.** Tudo em `web/` é público. O mestre traz o conteúdo pela aba
  Ajustes, "Trazer da Mesa do Mestre", escolhendo a pasta do aplicativo. É uma via só: nada volta para lá.
- Limites (`src/mesas.rs` e `src/mesa/mod.rs`): 2 mesas e 100 MB por pessoa; 20 mesas e 1500 MB para o admin;
  12 jogadores por mesa; 40 MB por arquivo.
- A voz vai direto de um navegador para o outro (WebRTC, até 8 pessoas). Sem servidor TURN, algumas redes
  de empresa ou de celular podem não conectar.
- Testes das regras: `cargo test --lib`.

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
