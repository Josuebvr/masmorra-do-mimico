/* ==========================================================
   Masmorra do Mímico — magia da página
   ========================================================== */

/* ----------------------------------------------------------
   OS PORTAIS — edite aqui para abrir um portal no futuro.
   Basta trocar `link: null` pelo endereço (ex.: "https://discord.gg/...").
   Portais com link: null aparecem selados com correntes.
   ---------------------------------------------------------- */
const PORTAIS = [
  {
    nome: "Comunidade",
    custo: 2,
    tipo: "Conversa e grupos",
    icone: "taverna",
    texto: "Converse com outros membros, encontre gente para jogar e participe das discussões.",
    poder: "∞/∞",
    cores: ["#5b21b6", "#2e1065", "#a78bfa"],
    link: "https://masmorra-comunidade.josuebvrios.workers.dev/",
  },
  {
    nome: "Eventos",
    custo: 2,
    tipo: "Agenda",
    icone: "eventos",
    texto: "Lives, mesas de RPG abertas e encontros da comunidade.",
    poder: "3/4",
    cores: ["#7e22ce", "#3b0764", "#e879f9"],
    link: null,
  },
  {
    nome: "Vídeos",
    custo: 3,
    tipo: "Assista",
    icone: "videos",
    texto: "Gameplays, análises e outros vídeos sobre RPG, games e cultura pop.",
    poder: "5/3",
    cores: ["#4338ca", "#1e1b4b", "#818cf8"],
    link: null,
  },
  {
    nome: "Podcasts",
    custo: 1,
    tipo: "Ouça",
    icone: "podcasts",
    texto: "Episódios com conversas e debates sobre o mundo nerd.",
    poder: "2/5",
    cores: ["#6d28d9", "#2e1065", "#c4b5fd"],
    link: null,
  },
  {
    nome: "Blog",
    custo: 2,
    tipo: "Leia",
    icone: "grimorio",
    texto: "Textos, guias, resenhas e notícias.",
    poder: "1/6",
    cores: ["#86198f", "#3b0a3f", "#f0abfc"],
    link: null,
  },
  {
    nome: "Loja",
    custo: 2,
    ouro: true,
    mitica: true,
    tipo: "Produtos",
    icone: "tesouro",
    texto: "Produtos oficiais da Masmorra do Mímico.",
    poder: "7/7",
    cores: ["#92400e", "#2e1065", "#fcd34d"],
    link: null,
  },
];

/* Redes sociais do rodapé. Troque `link: null` pelo endereço real. */
const SINAIS = [
  { nome: "Discord", link: null },
  { nome: "YouTube", link: null },
  { nome: "Instagram", link: null },
  { nome: "TikTok", link: null },
  { nome: "Twitch", link: null },
];

/* Ícones das cartas (SVG em linha, traço em currentColor) */
const ICONES = {
  taverna: '<path d="M14 18h26v30a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6z"/><path d="M40 24h5a6 6 0 0 1 0 12h-5"/><path d="M14 18c0-5 4-8 8-7 2-4 9-4 11 0 4-1 8 2 7 7"/><path d="M21 28v18M27 28v18M33 28v18"/>',
  eventos: '<path d="M32 6v52"/><path d="M32 10c10-4 16 4 26 0v20c-10 4-16-4-26 0z"/><circle cx="16" cy="20" r="8"/><path d="M13 14a8 8 0 0 0 9 11"/><path d="M8 58h48"/>',
  videos: '<ellipse cx="32" cy="28" rx="20" ry="22"/><ellipse cx="32" cy="28" rx="14" ry="16"/><path d="M28 21l10 7-10 7z" fill="currentColor"/><path d="M22 50l-4 8h28l-4-8"/>',
  podcasts: '<rect x="24" y="6" width="16" height="30" rx="8"/><path d="M16 28a16 16 0 0 0 32 0"/><path d="M32 44v12M22 58h20"/><path d="M8 20c-2 4-2 12 0 16M56 20c2 4 2 12 0 16"/>',
  grimorio: '<path d="M32 14C24 8 14 8 6 10v40c8-2 18-2 26 4 8-6 18-6 26-4V10c-8-2-18-2-26 4z"/><path d="M32 14v40"/><path d="M14 22h10M14 30h10M40 22h10M40 30h10"/><path d="M45 40l2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1z" fill="currentColor"/>',
  tesouro: '<path d="M32 6l18 14-18 38L14 20z"/><path d="M14 20h36M24 20l8 38 8-38M24 20l8-14 8 14"/>',
  cadeado: '<rect x="14" y="28" width="36" height="28" rx="4"/><path d="M20 28v-8a12 12 0 0 1 24 0v8"/><circle cx="32" cy="40" r="3" fill="currentColor"/><path d="M32 43v6"/>',
};

const reduzirMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const ponteiroFino = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

/* ---------- Oráculo: mensagens flutuantes ---------- */
const oraculo = document.getElementById("oraculo");
let temporizadorOraculo;
function mostrarMensagem(texto, duracao = 3200) {
  oraculo.textContent = texto;
  oraculo.classList.add("visivel");
  clearTimeout(temporizadorOraculo);
  temporizadorOraculo = setTimeout(() => oraculo.classList.remove("visivel"), duracao);
}

/* ---------- Portal selado ----------
   Chamado quando alguém clica numa carta que ainda não tem link.
   Ferramentas disponíveis:
     - mostrarMensagem("texto")         → mostra uma mensagem na parte de baixo
     - carta.classList.add("tremer")    → faz a carta tremer (remova no fim: evento "animationend")
     - portal.nome / portal.tipo        → dados da carta clicada
*/
function aoTocarPortalSelado(portal, carta) {
  mostrarMensagem(`${portal.nome} ainda não está disponível. Acompanhe as redes para saber quando lançar.`);

  // Treme, mas só se não estiver tremendo (cliques seguidos não empilham).
  if (reduzirMovimento || carta.classList.contains("tremer")) return;
  carta.classList.add("tremer");
  carta.addEventListener("animationend", function fim(e) {
    if (e.target !== carta) return; // ignora animações dos filhos (selo, ícone)
    carta.classList.remove("tremer");
    carta.removeEventListener("animationend", fim);
  });
}

/* ---------- Montar as cartas ---------- */
function svgIcone(nome) {
  return `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[nome]}</svg>`;
}

function montarCarta(portal, i) {
  const aberta = Boolean(portal.link);
  const casca = document.createElement("div");
  casca.className = "carta-casca";
  casca.style.setProperty("--i", i);

  const carta = document.createElement(aberta ? "a" : "button");
  carta.className = "carta" + (aberta ? "" : " selada");
  carta.style.setProperty("--c1", portal.cores[0]);
  carta.style.setProperty("--c2", portal.cores[1]);
  carta.style.setProperty("--brilho-c", portal.cores[2]);
  carta.style.setProperty("--i", i);
  if (aberta) {
    carta.href = portal.link;
    if (/^https?:/.test(portal.link)) { carta.target = "_blank"; carta.rel = "noopener"; }
    carta.setAttribute("aria-label", portal.nome);
  } else {
    carta.type = "button";
    carta.setAttribute("aria-label", `${portal.nome}: disponível em breve.`);
  }

  const custo = `<i class="${portal.ouro ? "ouro" : ""}"></i>`.repeat(portal.custo);
  const numero = String(i + 1).padStart(3, "0");
  const total = String(PORTAIS.length).padStart(3, "0");

  carta.innerHTML = `
    <div class="carta-moldura">
      <div class="placa"><span class="carta-nome">${portal.nome}</span><span class="custo" aria-hidden="true">${custo}</span></div>
      <div class="carta-arte">${svgIcone(portal.icone)}${aberta ? "" : `<div class="correntes" aria-hidden="true"></div><div class="selo" aria-hidden="true">${svgIcone("cadeado")}<span>EM BREVE</span></div>`}</div>
      <div class="placa"><span class="carta-tipo">${portal.tipo}</span><span class="raridade ${portal.mitica ? "mitica" : ""}" aria-hidden="true"></span></div>
      <div class="carta-texto">
        <p>${portal.texto}</p>
        <p class="carta-sabor">${aberta ? "Acessar →" : "Disponível em breve"}</p>
      </div>
      <span class="carta-poder" aria-hidden="true">${portal.poder}</span>
      <span class="carta-rodape" aria-hidden="true">MdM · ${numero}/${total}</span>
    </div>
  `;

  if (!aberta) carta.addEventListener("click", () => aoTocarPortalSelado(portal, carta));
  if (ponteiroFino && !reduzirMovimento) inclinar(carta);

  casca.appendChild(carta);
  return casca;
}

/* Inclinação 3D + brilho holográfico seguindo o mouse */
function inclinar(carta) {
  carta.addEventListener("pointermove", (e) => {
    const r = carta.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    carta.style.setProperty("--ry", `${(x - 0.5) * 18}deg`);
    carta.style.setProperty("--rx", `${(0.5 - y) * 18}deg`);
    carta.style.setProperty("--mx", `${x * 100}%`);
    carta.style.setProperty("--my", `${y * 100}%`);
  });
  carta.addEventListener("pointerleave", () => {
    carta.style.setProperty("--rx", "0deg");
    carta.style.setProperty("--ry", "0deg");
  });
}

const baralho = document.getElementById("baralho");
PORTAIS.forEach((p, i) => baralho.appendChild(montarCarta(p, i)));

/* ---------- Rodapé ---------- */
const listaSinais = document.getElementById("lista-sinais");
SINAIS.forEach(({ nome, link }) => {
  const li = document.createElement("li");
  li.innerHTML = link
    ? `<a href="${link}" target="_blank" rel="noopener">${nome}</a>`
    : `<span>${nome}<small>em breve</small></span>`;
  listaSinais.appendChild(li);
});
document.getElementById("ano").textContent = new Date().getFullYear();

/* ---------- Título letra por letra ---------- */
document.querySelectorAll("[data-letras]").forEach((linha, n) => {
  const texto = linha.textContent;
  linha.textContent = "";
  linha.setAttribute("aria-hidden", "true");
  [...texto].forEach((ch, i) => {
    const s = document.createElement("span");
    s.className = "letra";
    s.textContent = ch;
    s.style.setProperty("--i", i + n * 9);
    linha.appendChild(s);
  });
});

/* ---------- Ritual de abertura ---------- */
const ritual = document.getElementById("ritual");
function despertar() {
  if (document.body.classList.contains("desperto")) return;
  ritual.classList.add("desfeito");
  document.body.classList.remove("em-ritual");
  document.body.classList.add("desperto");
}
const jaVisitou = (() => { try { return sessionStorage.getItem("mdm-ritual") === "1"; } catch { return false; } })();
if (reduzirMovimento || jaVisitou) {
  ritual.style.display = "none";
  despertar();
} else {
  document.body.classList.add("em-ritual");
  try { sessionStorage.setItem("mdm-ritual", "1"); } catch {}
  const fim = setTimeout(despertar, 3000);
  const pular = () => { clearTimeout(fim); despertar(); };
  ritual.addEventListener("click", pular);
  window.addEventListener("keydown", pular, { once: true });
}

/* ---------- Revelar ao rolar ---------- */
const observador = new IntersectionObserver((entradas) => {
  entradas.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("visivel"); observador.unobserve(e.target); }
  });
}, { threshold: 0.15 });
document.querySelectorAll(".revelar, .carta-casca").forEach((el) => observador.observe(el));

/* ---------- O Mímico: vida própria ---------- */
const bau = document.querySelector(".bau");
const mira = bau.querySelector(".mira");
const olho = bau.querySelector(".olho ellipse");
bau.setAttribute("tabindex", "0");

const DURACAO = { pulo: 750, mordida: 700, lamber: 1600, desconfiado: 1600 };
let emAcao = false;

function agir(acao) {
  if (reduzirMovimento || emAcao) return;
  emAcao = true;
  bau.classList.add(acao);
  setTimeout(() => { bau.classList.remove(acao); emAcao = false; }, DURACAO[acao]);
}

// clique, toque ou Enter: ele morde
const morder = () => agir("mordida");
bau.addEventListener("click", morder);
bau.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); morder(); } });

// olho segue o cursor
let ultimoMovimento = 0;
function mirar(x, y) { mira.style.transform = `translate(${x}px, ${y}px)`; }
if (!reduzirMovimento) {
  window.addEventListener("pointermove", (e) => {
    const r = olho.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    const dist = Math.hypot(dx, dy) || 1;
    const forca = Math.min(1, dist / 250);
    mirar((dx / dist) * 9 * forca, (dy / dist) * 3 * forca);
    ultimoMovimento = Date.now();
  });
}

// rotina: de tempos em tempos ele faz alguma coisa sozinho
const rotina = [
  ["pulo", 3], ["mordida", 2], ["lamber", 2], ["desconfiado", 1], ["olhar", 2],
];
function sortear() {
  const total = rotina.reduce((s, [, peso]) => s + peso, 0);
  let n = Math.random() * total;
  return rotina.find(([, peso]) => (n -= peso) < 0)[0];
}
function olharEmVolta() {
  if (Date.now() - ultimoMovimento < 2000) return; // quem manda é o cursor
  mirar(-9, 1);
  setTimeout(() => mirar(9, 1), 600);
  setTimeout(() => mirar(0, 0), 1200);
}

let bauVisivel = false;
new IntersectionObserver(([e]) => { bauVisivel = e.isIntersecting; }).observe(bau);

(function viver() {
  setTimeout(() => {
    if (bauVisivel && !bau.matches(":hover") && !document.hidden) {
      const acao = sortear();
      acao === "olhar" ? olharEmVolta() : agir(acao);
    }
    viver();
  }, 2200 + Math.random() * 2800);
})();

/* ---------- Luz do cursor ---------- */
if (ponteiroFino && !reduzirMovimento) {
  const luz = document.querySelector(".cursor-luz");
  window.addEventListener("pointermove", (e) => {
    luz.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
  });
}

/* ---------- Brasas mágicas (canvas) ---------- */
(function brasas() {
  if (reduzirMovimento) return;
  const canvas = document.getElementById("brasas");
  const ctx = canvas.getContext("2d");
  const cores = ["167,139,250", "196,181,253", "232,121,249", "212,168,87"];
  let w, h, dpr, particulas = [];

  function redimensionar() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.width = innerWidth * dpr;
    h = canvas.height = innerHeight * dpr;
    const qtd = Math.round(Math.min(90, (innerWidth * innerHeight) / 16000));
    particulas = Array.from({ length: qtd }, () => nova(true));
  }
  function nova(espalhar) {
    return {
      x: Math.random() * w,
      y: espalhar ? Math.random() * h : h + 10 * dpr,
      r: (Math.random() * 1.8 + 0.4) * dpr,
      vy: (Math.random() * 0.5 + 0.15) * dpr,
      osc: Math.random() * Math.PI * 2,
      cor: cores[Math.floor(Math.random() * cores.length)],
      vida: Math.random() * 0.6 + 0.4,
    };
  }
  function quadro() {
    ctx.clearRect(0, 0, w, h);
    for (const p of particulas) {
      p.y -= p.vy;
      p.osc += 0.02;
      p.x += Math.sin(p.osc) * 0.3 * dpr;
      const alfa = Math.max(0, Math.min(1, p.y / h)) * p.vida;
      ctx.beginPath();
      ctx.fillStyle = `rgba(${p.cor},${alfa})`;
      ctx.shadowColor = `rgba(${p.cor},1)`;
      ctx.shadowBlur = 8 * dpr;
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      if (p.y < -10) Object.assign(p, nova(false));
    }
    requestAnimationFrame(quadro);
  }
  redimensionar();
  addEventListener("resize", redimensionar);
  requestAnimationFrame(quadro);
})();
