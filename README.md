# Masmorra do Mímico

Site e comunidade da Masmorra do Mímico: RPG, games e cultura nerd.
Tudo roda num único projeto na **Cloudflare** (plano grátis).

**No ar:** https://masmorra-do-mimico.josuebvrios.workers.dev

<a href="https://josuebvr.github.io/opificio/"><img src="marca/op0011-bold-monograma-cobre.svg" width="96" alt="Op. 0011" /></a>

Op. 0011 do [Opifício](https://josuebvr.github.io/opificio/). A marca está em `marca/` e, sem fundo, em `web/assets/op0011*.svg`.

| Endereço        | O que é |
|-----------------|---------|
| `/`             | Página inicial: cartas no estilo TCG, o Mímico e as redes |
| `/comunidade/`  | Chat da comunidade, no estilo Discord: salas, tempo real, membros online |
| `/mesa/`        | Mesas de RPG online: tela do mestre e tela do jogador, com mapa, turnos, fichas, sons, voz e conversa |
| `/mapas/`       | Gerador de mapas: masmorras, cavernas, florestas, estradas, acampamentos, tavernas, casas e cidades para baixar ou usar na mesa. Funciona sem conta |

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
  script.js          cartas (PORTAIS), redes (SINAIS) e animações
  assets/            ícones, base.css (estilo comum da comunidade e das mesas) e o Mímico (mimico.js e mimico.css)
  comunidade/        interface do chat (index.html, estilo.css, app.js)
  mesa/              mesas de RPG (index.html, estilo.css, js/, a aventura de exemplo em exemplo/ e o pdf.js em vendor/)
  mapas/             gerador de mapas (index.html, estilo.css, js/)
src/                 servidor em Rust
  lib.rs             entrada: repassa /api e /ws para a Comunidade
  comunidade.rs      banco, contas, conexões e protocolo do chat
  mesas.rs           criar mesa, convites, quem é mestre e quem joga
  interno.rs         conversa entre a Comunidade e as Mesas (nunca exposta para fora)
  mesa/mod.rs        conexões, arquivos e protocolo de uma mesa
  mesa/nucleo.rs     regras: fichas, combate, movimento e o que cada jogador pode ver
  mesa/progresso.rs  XP e níveis pelas regras de 2024
  mesa/ataque.rs     ataque com alvo: rola, compara com a CA e tira a vida
  mesa/juiz.rs       o que cabe no turno: ação, ação bônus, reação, alcance, paredes e resistências
  mesa/turno.rs      o que já foi usado na vez, e o teste contra a morte no começo dela
  mesa/poder.rs      poderes, poções e golpes conferidos com a ficha
  mesa/desfazer.rs   voltar atrás nas últimas ações
  mesa/nevoa.rs      névoa e grade do mapa
  mesa/arena.rs      começar a luta em um clique: peças no mapa, iniciativa e música
  mesa/dados.rs      rolagem de dados (feita no servidor)
  recuperacao.rs     e-mail da conta e senha esquecida
  correio.rs         envio de e-mail (Brevo)
  seguranca.rs       senhas (Argon2), tokens de sessão e códigos (guardados como hash)
  regras.rs          nomes, mensagens e anti-flood (5 mensagens a cada 5 s)
ferramentas/         recuperar-admin.mjs: senha nova para o admin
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
- **Administração** (`/comunidade/#admin`, o escudo na barra da esquerda, só para admins): põe e tira as tags de
  admin e de mestre e gera o link de senha nova de qualquer conta (`src/admin.rs`). As mudanças valem na hora.
- **Mestre** é quem pode criar campanhas. Tirar a tag não mexe nas campanhas que a pessoa já tem. Admin não é mestre
  por tabela: são duas tags. A primeira conta do site nasce com as duas.
- **Conta principal** é a de admin mais antiga. Ela sempre é admin, e outro admin não gera senha nova para ela.
- O admin remove contas pela lista de membros, com a opção de apagar as mensagens.
  O nome removido fica bloqueado (tabela `nomes_bloqueados`).
- Contas de admin não podem ser removidas: tire o admin antes.

### Senha esquecida

A senha nova sai por um link com código de uso único (só o hash fica no banco):

- **E-mail:** cada conta tem um, pedido ao criar a conta ou posto no perfil, e só vale depois de confirmado.
  "Esqueci minha senha" manda o link, que vale 1 hora. O e-mail não aparece para ninguém, nem para o admin.
- **Código guardado:** cada pessoa gera o seu no perfil, confirmando a senha. Não vence e não depende de e-mail.
- **Link do admin:** "Senha nova", na página de administração. Vale 24 horas. Não serve para
  a própria conta nem para a principal.
- **Admin sem senha, e-mail ou código:** quem tem acesso à conta da Cloudflare roda o comando abaixo e abre o
  endereço que aparecer. Vale 30 minutos, só para a conta principal.

```powershell
node ferramentas/recuperar-admin.mjs
```

Trocar a senha, por qualquer caminho, cancela os códigos e links anteriores da conta e desconecta os outros aparelhos.

### Envio de e-mail

Quem envia é o [Brevo](https://www.brevo.com) (plano grátis: 300 por dia; o site para em 250). Crie a conta, confirme
o endereço remetente em "Senders", gere uma chave de API e guarde os dois na Cloudflare. Cada comando pede o valor:

```powershell
npx wrangler secret put EMAIL_CHAVE
npx wrangler secret put EMAIL_REMETENTE
```

Sem isso o site funciona, mas não confirma e-mails nem manda links. Limites em `src/recuperacao.rs`: um e-mail
por minuto e seis por dia para cada endereço.

## Mesas de RPG (`/mesa/`)

- Só quem tem a tag de mestre cria mesas, e quem cria é o mestre dela. Os jogadores entram pelo link de convite (aba Ajustes), com a conta da comunidade.
- **O que é segredo fica no servidor.** O mestre recebe a campanha inteira; cada jogador recebe só a visão dele,
  montada em `Nucleo::visao` (`src/mesa/nucleo.rs`). Campo novo só chega ao jogador se for posto ali.
  O mapa com névoa que o jogador baixa já vem pintado: o original nunca é enviado.
- A névoa some em volta das peças do grupo conforme elas andam no mapa que está na tela (`mover`, em `src/mesa/nucleo.rs`, põe a trilha em `desenho.passos`).
  Quem refaz a cópia coberta é o navegador do mestre; por isso, sem ele na mesa, ninguém entra na névoa. Paredes não seguram a visão.
  A cada passo vai só o pedaço que mudou (`remendo`), direto para quem está na mesa. A cópia inteira sobe depois, quando o grupo para.
  O alcance e o botão de desligar ficam na aba Mapa, em Peças e névoa.
- **A campanha não entra neste repositório.** Tudo em `web/` é público. O mestre traz o conteúdo pela aba
  Ajustes, "Trazer da Mesa do Mestre", escolhendo a pasta do aplicativo. É uma via só: nada volta para lá.
- XP e nível seguem as regras de 2024: o XP das criaturas vencidas é dividido igual entre quem participou. O mestre dá
  XP em Gente, Nível e XP, pela estrela no alto da tela ou pela estrela numa mensagem do jogador, e tudo pode ser desfeito.
  "Quem derruba ganha em dobro" é uma opção da mesa e vem desligada.
- **A luta segue as regras, e quem confere é o servidor** (`src/mesa/juiz.rs`). Cada vez tem uma ação, uma ação bônus e uma reação; uma ação rende mais de um
  ataque só para quem tem isso na ficha (campo `golpes` da criatura, poder ou classe do personagem). O jogador só ataca com o que está na ficha dele, e não mexe
  na própria vida. Quando algo é barrado, o mestre pode "Permitir mesmo assim"; em Ajustes, "Conferir as regras da luta" desliga tudo (`config.regras`).
- "Desfazer" volta as últimas 20 ações, uma por vez. Elas ficam na tabela `desfazer`, porque a memória da mesa some quando ela descansa.
- A aba Aventura (`js/mestre-cenas.js`) é onde o mestre escreve. Cada cena é uma página com "Ler para os jogadores" (campo `ler`),
  "Só para mim" (`notas`) e o que a cena usa: combates (documentos `encontro` com o campo `cena`), mapa, personagens (`npcs`), tesouros e música.
  O texto se salva sozinho. A cena inteira só vai para o mestre. As abas Aventura e Diário se chamam `cenas` e `historia` no código.
- A mesa nova mostra os primeiros passos e pode carregar uma aventura de exemplo (`web/mesa/exemplo/`), que sai inteira por Ajustes.
- Jogador sem personagem cria o próprio em até sete passos (`js/criar.js`; quem não usa magia pula o das magias). As escolhas dentro da raça e da classe (cor do dragão, linhagem, patrono, deus, domínio, estilo) estão em `js/escolhas.js`; o que só chega num nível maior fica na ficha como “Nível 3 · …”, e o servidor entrega ao subir (`src/mesa/progresso.rs`). O equipamento inicial de cada classe está em `js/equipamento.js`. O mestre pode desligar isso em Ajustes.
- Gerador de mapas (`web/mapas/js/`): `gerar.js` decide salas, corredores e portas a partir do código, `natureza.js` faz as cavernas, florestas, estradas e acampamentos (com trilhas e rios), `construcoes.js` faz as tavernas, casas e cidades, `lugares.js` escolhe o que há em cada
  sala, `objetos.js` tem os objetos, `desenhar.js` pinta e `editor.js` é a tela, usada na página `/mapas/` e na janela da mesa.
  O mesmo código dá sempre o mesmo mapa: mudar o sorteio muda os mapas dos códigos antigos (os que já estão numa mesa são imagens e não mudam).
  `paraMesa` devolve o campo `desenho` com a grade e o contorno de cada sala para a névoa. Porta secreta aparece como parede na imagem.
- Inimigos pelas salas (`js/guardas.js`): ao gerar um mapa, o mestre pode espalhar inimigos na medida do grupo. Eles ficam escondidos até alguém
  do grupo ter vista para a sala; aí o servidor mostra a turma inteira (`src/mesa/luz.rs`, `despertar`) e o mestre ganha o botão de começar a luta só com ela.
- Peças (`js/pecas.js`): quem chega entra numa casa livre, e quem divide a casa aparece lado a lado, menor. O jogador não para em cima de quem está de pé (`casa_ocupada`, em `src/mesa/nucleo.rs`); o mestre põe onde quiser.
- Caderno de desenho (`caderno.js`): janela que flutua na tela do jogador. O rascunho fica no aparelho. Ao mandar, vira arquivo
  da mesa e uma mensagem `desenho`; só abre para quem recebeu a mensagem. Ficam guardados os 200 mais novos.
- Torre de dados (`dados.js`): passatempo do jogador, todo no aparelho. `fisica.js` cuida das quedas e `torre.js`, das regras; os dois rodam sem
  tela. `formas.js` monta os seis dados (o d4 ficou de fora, por ser pontudo demais) a partir dos sólidos de verdade: o contorno vai para a física, e as faces, para o desenho. A janela que flutua, comum ao caderno e à torre, é `janela.js`.
- Luz e vista: a névoa só sai onde alguém enxerga, e paredes e portas fechadas tapam. Num mapa marcado como escuro conta também a luz (tochas, lanternas,
  fogueiras, magia) e a visão no escuro da ficha. As contas ficam em `src/mesa/luz.rs` e `parede.rs`.
- Magias têm alvo, como os ataques: `js/mira.js` lê do livro em quem a magia cai, quantos pega, a salvaguarda e a marca que deixa; `src/mesa/encanto.rs`
  guarda o efeito em quem recebeu (CA, vida, condição), por quanto tempo, e o tira quando a concentração, a luta ou o tempo acaba.
- Na vez do jogador, `js/vez.js` mostra o que dá para fazer em Movimento, Ação e Ação bônus. `src/mesa/turno.rs` lembra o que já foi gasto.
- Subir de nível: `src/mesa/classe.rs` tem o que cada classe ganha, e `js/subida.js` mostra as novidades e pede as escolhas (atributos, talento, perícias, magias).
- "Próxima cena", no alto da tela do mestre, troca mapa, música e texto de uma vez e põe o grupo na entrada do mapa.
- "Começar a luta" põe as peças no mapa, rola pelos inimigos e pelos personagens sem jogador e troca a música.
  A luta fica ao lado do mapa. No fim, a música volta e os derrotados saem do mapa.
- O bestiário (`web/mesa/bestiario.json`) tem 329 criaturas com a ficha inteira, das regras de 2024. Ele é gerado por
  `node ferramentas/montar-bestiario.mjs`: mude o gerador, e não o arquivo. Os nomes já publicados não podem mudar, porque
  as campanhas reconhecem a criatura pelo nome (campo `pronta`).
- Encontro rápido (`js/encontro-rapido.js`): sorteia inimigos de um tema até perto do XP que o grupo aguenta
  (`js/encontros.js`). Os temas e os lugares ficam no gerador do bestiário.
- O catálogo de itens (`web/mesa/itens.json`) tem 523 itens e sai de `node ferramentas/montar-itens.mjs <pasta com os
  arquivos do 5e-bits>`. Montarias, veículos, venenos e miudezas que a base não traz estão em `ferramentas/mais-itens.mjs`. Os itens que o mestre cria são documentos `item` e entram na frente do catálogo.
- As magias (`web/mesa/magias.json`) são as 339 do SRD 5.2.1, com as classes de cada uma, e saem de
  `node ferramentas/montar-magias.mjs`. `js/magias.js` sabe em que nível cada classe chega em cada círculo e quantas prepara.
  Cada magia vira também um pergaminho no catálogo. Na ficha, a magia com `"extra"` no fim não conta no limite.
- A bolsa guarda nomes de itens em `ficha.equipamento` e o dinheiro em `dinheiro`, em peças de cobre (`src/mesa/bolsa.rs`).
- Lojas (`js/loja.js`, sorteio em `js/lojas.js`): o mestre mostra pelo palco, e `src/mesa/loja.rs` confere preço, estoque e
  moedas. Tesouros: `js/tesouro.js` e `js/tesouros.js`. As medidas e os preços dos sorteios são nossos.
- Baús, caixotes, barris, sarcófagos, estantes, suportes de armas e carroças são documentos `bau`, um por objeto do mapa
  (`js/baus.js` os cria, `js/achados.js` sorteia o que há dentro pelo nível do grupo). O jogador só recebe a posição; o que há
  dentro fica com o mestre até alguém abrir de perto (`src/mesa/achados.rs`), sem porta fechada nem parede no caminho. Atrás delas, o baú nem aparece. Mapas antigos do gerador ganham os seus pelo código.
- Portas e grades também são documentos `bau`. Fechada, a porta segura a peça do jogador. O que está trancado pede um teste (`src/mesa/fechadura.rs`, `js/fechadura.js`): ferramentas de
  ladrão contra a CD, ou força contra a CD + 5. O jogador só descobre que está trancado ao tentar, e nunca recebe a CD.
- Paredes ficam em `desenho.paredes`, nas linhas da grade. `src/mesa/parede.rs` acha o caminho a pé do jogador, dando a volta
  pelas passagens, e é essa volta que gasta deslocamento; `js/paredes.js` faz a mesma conta para a prévia do arrasto: mudou um,
  mude o outro. Mapas fechados do gerador já vêm com elas (`paredesDe`); em imagens próprias o mestre desenha, em Mais, Paredes.
  Ao ar livre não há paredes automáticas. O mestre move as peças por cima de tudo.
- Magias em uso: `js/conjurar.js` tem a aba Magias da ficha e pergunta com que espaço conjurar; `src/mesa/magia.rs` confere e gasta.
  Vale o SRD 5.2: um espaço por turno, ritual só fora da luta, uma concentração por vez, magias dadas por talento uma vez de graça.
  O espaço só é gasto se o golpe sair. O dano no círculo maior vem do campo `mais` de cada magia. `usosDoDom` (JS) e
  `usos_do_dom` (Rust) são a mesma regra.
- Escolher magias (`escolhaFacil`, em `js/magias.js`): as da ficha já vêm prontas, e Trocar mostra três ideias por finalidade
  (`serveParaQue`), as mais úteis primeiro (`BOAS`). A lista inteira fica em Procurar em todas.
- Descansos (`src/mesa/descanso.rs`, `js/mestre-descanso.js`): dois curtos por longo. No curto, quem está ferido
  rola os dados de vida sozinho, até encher a vida ou acabarem os dados. O longo gasta comida e bebida da bolsa
  (`js/comida.js`) ou o preço de uma estalagem; quem fica sem comer ou beber ganha exaustão.
- As criaturas, os itens e as classes, espécies e antecedentes (`js/classes.js`) vêm do System Reference Document 5.2.1, da
  Wizards of the Coast LLC, licença [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/legalcode). Só entra o que
  está nele: o resto dos livros oficiais não pode ser publicado. Licenças em `web/mesa/bestiario-licenca.txt`.
- Em combate, tocar num inimigo no mapa, ou em "Atacar" numa arma, escolhe o golpe e o alvo, e o servidor já tira a vida.
  Sem alvo, o jogador não rola nada; só o mestre pode rolar solto. No turno, cada um anda até
  o deslocamento da ficha (sem nada escrito, 9 m). O mestre pode soltar o limite no painel da luta.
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
