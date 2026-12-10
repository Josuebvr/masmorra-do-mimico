# Masmorra do Mímico

Página inicial da comunidade nerd **Masmorra do Mímico** — RPG, games e cultura pop.

🔮 **No ar:** https://josuebvr.github.io/masmorra-do-mimico/

## Como abrir um portal (carta)

Em `script.js`, procure a lista `PORTAIS` e troque `link: null` pelo endereço:

```js
link: "https://discord.gg/seu-convite",
```

A carta perde as correntes e vira um link automaticamente. O mesmo vale para as redes sociais na lista `SINAIS`.

## Arquivos

- `index.html` — estrutura da página
- `style.css` — visual (paleta roxo/preto/ouro, cartas estilo TCG, animações)
- `script.js` — cartas, abertura cinematográfica, brasas mágicas, baú do Mímico
- `assets/favicon.svg` — ícone do baú

Feito em HTML, CSS e JS puros — sem build. Respeita "reduzir movimento" do sistema.
