/* O Mímico: o desenho e a vida própria dele. Usado na página inicial e nas mesas.
   A animação fica em mimico.css. */

const DESENHO = `<svg class="bau" viewBox="0 0 240 210" role="img" aria-label="O Mímico: um baú de tesouro com dentes e um olho">
  <defs>
    <linearGradient id="madeira" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3b2350" />
      <stop offset="1" stop-color="#1c0f2a" />
    </linearGradient>
    <linearGradient id="madeira-tampa" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#4a2c66" />
      <stop offset="1" stop-color="#2a1740" />
    </linearGradient>
    <linearGradient id="ouro" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f3d58a" />
      <stop offset=".5" stop-color="#c8963e" />
      <stop offset="1" stop-color="#7a5520" />
    </linearGradient>
    <linearGradient id="dente" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fbf6ea" />
      <stop offset="1" stop-color="#d9ccb0" />
    </linearGradient>
    <radialGradient id="goela" cx=".5" cy=".4" r=".7">
      <stop offset="0" stop-color="#9b2a5e" />
      <stop offset="1" stop-color="#1e0512" />
    </radialGradient>
    <radialGradient id="aura" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#8b5cf6" stop-opacity=".55" />
      <stop offset="1" stop-color="#8b5cf6" stop-opacity="0" />
    </radialGradient>
    <clipPath id="clip-tampa"><path d="M40,100 V64 C40,38 72,26 120,26 C168,26 200,38 200,64 V100 Z" /></clipPath>
    <clipPath id="clip-base"><path d="M40,108 H200 V180 Q200,188 192,188 H48 Q40,188 40,180 Z" /></clipPath>
    <clipPath id="clip-olho"><ellipse cx="120" cy="58" rx="18" ry="13" /></clipPath>
  </defs>

  <ellipse cx="120" cy="120" rx="120" ry="95" fill="url(#aura)" class="bau-aura" />
  <ellipse class="bau-sombra" cx="120" cy="196" rx="90" ry="8" fill="#000" opacity=".55" />

  <g class="bau-corpo">
    <!-- boca (fica atrás; aparece quando a tampa sobe) -->
    <rect x="44" y="58" width="152" height="62" rx="8" fill="url(#goela)" />
    <path class="lingua" d="M88,110 C96,84 144,84 152,110 C140,117 100,117 88,110 Z" fill="#d1457f" />

    <!-- base -->
    <g class="bau-base">
      <path class="dentes-baixo" d="M56,108 L64,94 L72,108 L80,94 L88,108 L96,96 L104,108 L112,94 L120,108 L128,94 L136,108 L144,96 L152,108 L160,94 L168,108 L176,94 L184,108 Z" fill="url(#dente)" stroke="#2a1530" stroke-width="1" stroke-linejoin="round" />
      <path d="M40,108 H200 V180 Q200,188 192,188 H48 Q40,188 40,180 Z" fill="url(#madeira)" />
      <g clip-path="url(#clip-base)">
        <rect x="40" y="108" width="160" height="7" fill="url(#ouro)" />
        <rect x="40" y="181" width="160" height="7" fill="url(#ouro)" />
        <rect x="58" y="108" width="10" height="80" fill="url(#ouro)" />
        <rect x="172" y="108" width="10" height="80" fill="url(#ouro)" />
      </g>
      <path d="M40,108 H200 V180 Q200,188 192,188 H48 Q40,188 40,180 Z" fill="none" stroke="#120818" stroke-width="3" />
      <!-- fechadura -->
      <path d="M106,126 H134 V146 Q134,157 120,164 Q106,157 106,146 Z" fill="url(#ouro)" stroke="#5a3c14" stroke-width="2" />
      <circle cx="120" cy="139" r="4.5" fill="#1a0b10" />
      <path d="M117.5,141 H122.5 L121.5,152 H118.5 Z" fill="#1a0b10" />
    </g>

    <!-- tampa -->
    <g class="bau-tampa">
      <path class="dentes-cima" d="M48,100 L56,114 L64,100 L72,120 L80,100 L88,114 L96,100 L104,114 L112,100 L120,114 L128,100 L136,114 L144,100 L152,114 L160,100 L168,120 L176,100 L184,114 L192,100 Z" fill="url(#dente)" stroke="#2a1530" stroke-width="1" stroke-linejoin="round" />
      <path d="M40,100 V64 C40,38 72,26 120,26 C168,26 200,38 200,64 V100 Z" fill="url(#madeira-tampa)" />
      <g clip-path="url(#clip-tampa)">
        <rect x="40" y="92" width="160" height="8" fill="url(#ouro)" />
        <rect x="58" y="20" width="10" height="80" fill="url(#ouro)" />
        <rect x="172" y="20" width="10" height="80" fill="url(#ouro)" />
      </g>
      <path d="M40,100 V64 C40,38 72,26 120,26 C168,26 200,38 200,64 V100 Z" fill="none" stroke="#120818" stroke-width="3" />

      <g class="olho">
        <g clip-path="url(#clip-olho)">
          <ellipse cx="120" cy="58" rx="18" ry="13" fill="#f6efe0" />
          <g class="mira"><ellipse class="pupila" cx="120" cy="58" rx="4.5" ry="10" fill="#7c3aed" /></g>
          <path class="palpebra" d="M100,44 H140 V66 Q120,74 100,66 Z" fill="#4a2c66" />
        </g>
        <ellipse cx="120" cy="58" rx="18" ry="13" fill="none" stroke="#120818" stroke-width="2.5" />
      </g>
    </g>
  </g>
</svg>`;
const DURACAO = { pulo: 750, mordida: 700, lamber: 1600, desconfiado: 1600 };
const ROTINA = [["pulo", 3], ["mordida", 2], ["lamber", 2], ["desconfiado", 1], ["olhar", 2]];

/** Um baú vivo: respira, pisca, segue o cursor com o olho e, de tempos em tempos, apronta alguma. */
export function criarMimico() {
  const molde = document.createElement("template");
  molde.innerHTML = DESENHO;
  const bau = molde.content.firstElementChild, mira = bau.querySelector(".mira"), olho = bau.querySelector(".olho ellipse");
  const parado = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let emAcao = false, ultimoMovimento = 0, visivel = false;
  bau.setAttribute("tabindex", "0");

  const agir = (acao) => {
    if (parado || emAcao) return;
    emAcao = true;
    bau.classList.add(acao);
    setTimeout(() => { bau.classList.remove(acao); emAcao = false; }, DURACAO[acao]);
  };
  // clique, toque ou Enter: ele morde
  bau.addEventListener("click", () => agir("mordida"));
  bau.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); agir("mordida"); } });
  if (parado) return bau;

  const mirar = (x, y) => { mira.style.transform = `translate(${x}px, ${y}px)`; };
  addEventListener("pointermove", (e) => {
    if (!visivel) return;
    const r = olho.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const dist = Math.hypot(dx, dy) || 1, forca = Math.min(1, dist / 250);
    mirar((dx / dist) * 9 * forca, (dy / dist) * 3 * forca);
    ultimoMovimento = Date.now();
  });
  const olharEmVolta = () => {
    if (Date.now() - ultimoMovimento < 2000) return; // quem manda é o cursor
    mirar(-9, 1);
    setTimeout(() => mirar(9, 1), 600);
    setTimeout(() => mirar(0, 0), 1200);
  };
  const sortear = () => {
    let n = Math.random() * ROTINA.reduce((s, [, peso]) => s + peso, 0);
    return ROTINA.find(([, peso]) => (n -= peso) < 0)[0];
  };
  new IntersectionObserver(([e]) => { visivel = e.isIntersecting; }).observe(bau);
  (function viver() {
    setTimeout(() => {
      if (visivel && !bau.matches(":hover") && !document.hidden) { const acao = sortear(); acao === "olhar" ? olharEmVolta() : agir(acao); }
      viver();
    }, 2200 + Math.random() * 2800);
  })();
  return bau;
}
