"use strict";

/* Comunidade · Masmorra do Mímico
   Fala com o servidor Rust por HTTP (entrar/criar conta) e WebSocket (todo o resto). */

const CORES = ["#c4b5fd", "#f0abfc", "#fcd34d", "#6ee7b7", "#93c5fd", "#fca5a5", "#fdba74", "#5eead4"];
const ERROS = {
  sessao_invalida: "Sua sessão expirou. Entre de novo.",
  devagar: "Calma! Você está mandando mensagens rápido demais.",
  mensagem_invalida: "A mensagem está vazia ou passou de 2000 caracteres.",
  sala_inexistente: "Essa sala não existe mais.",
  sala_de_voz: "Salas de voz ainda não aceitam mensagens.",
  sem_permissao: "Você não tem permissão para isso.",
  nome_sala_invalido: "Use de 2 a 24 letras, números ou hífens no nome da sala.",
  pedido_invalido: "Algo deu errado. Recarregue a página.",
  sala_de_texto: "Essa é uma sala de texto.",
  conta_removida: "Sua conta foi removida por um admin.",
  membro_inexistente: "Essa conta não existe mais.",
  nao_remove_admin: "Contas de admin não podem ser removidas. Tire o admin antes.",
  sala_cheia: "Essa sala de voz está cheia (máximo de 8 pessoas).",
};
const AGRUPAR_MS = 5 * 60 * 1000;

const $ = (seletor) => document.querySelector(seletor);

const estado = {
  token: localStorage.getItem("mdm-token"),
  usuario: null,
  salas: [],
  membros: new Map(), // nome -> { nome, admin, mestre }
  online: new Set(),
  salaAtual: null,
  mensagens: new Map(), // sala -> [mensagem]
  completas: new Set(), // salas cujo histórico já chegou ao começo
  carregando: new Set(), // salas pedindo histórico
  naoLidas: new Map(), // sala -> quantidade
  digitando: new Map(), // sala -> Map(nome -> timeout)
  ws: null,
  tentativas: 0,
  ultimoTexto: "",
  ultimoDigitando: 0,
};

/* ---------- Utilidades ---------- */

function corDe(nome) {
  let h = 0;
  for (const c of nome.toLowerCase()) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return CORES[h % CORES.length];
}

function criar(tag, classe, texto) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (texto != null) el.textContent = texto;
  return el;
}

function avatar(nome, pequeno = false, online = null) {
  const el = criar("div", pequeno ? "avatar pequeno" : "avatar", [...nome][0] || "?");
  el.style.setProperty("--cor", corDe(nome));
  el.setAttribute("aria-hidden", "true");
  if (online !== null) el.append(criar("span", online ? "bolinha on" : "bolinha"));
  return el;
}

const fmtHora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
const fmtData = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
const fmtDia = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric" });

function mesmoDia(a, b) {
  const x = new Date(a), y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}

function quando(ms) {
  const d = new Date(ms);
  const ontem = new Date();
  ontem.setDate(ontem.getDate() - 1);
  if (mesmoDia(d, Date.now())) return `hoje às ${fmtHora.format(d)}`;
  if (mesmoDia(d, ontem)) return `ontem às ${fmtHora.format(d)}`;
  return `${fmtData.format(d)} ${fmtHora.format(d)}`;
}

/** Coloca o texto no elemento transformando links em <a>, sem nunca interpretar HTML. */
function preencherTexto(el, texto) {
  const link = /https?:\/\/[^\s<]+[^\s<.,:;"')\]!?]/g;
  let i = 0;
  for (const m of texto.matchAll(link)) {
    el.append(texto.slice(i, m.index));
    const a = criar("a", null, m[0]);
    a.href = m[0];
    a.target = "_blank";
    a.rel = "noopener noreferrer nofollow";
    el.append(a);
    i = m.index + m[0].length;
  }
  el.append(texto.slice(i));
}

let temporizadorAviso;
function avisar(texto, duracao = 3200) {
  const el = $("#aviso");
  el.textContent = texto;
  el.classList.add("visivel");
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => el.classList.remove("visivel"), duracao);
}

function enviar(pedido) {
  if (estado.ws?.readyState !== WebSocket.OPEN) return false;
  estado.ws.send(JSON.stringify(pedido));
  return true;
}

const ehCelular = () => matchMedia("(max-width: 760px)").matches;
const membrosFlutuantes = () => matchMedia("(max-width: 1100px)").matches;

/* ---------- Entrar / criar conta ---------- */

let modo = "entrar";

function trocarModo(novo) {
  modo = novo;
  const criarConta = novo === "criar";
  $("#aba-entrar").setAttribute("aria-selected", String(!criarConta));
  $("#aba-criar").setAttribute("aria-selected", String(criarConta));
  $("#botao-entrada").textContent = criarConta ? "Criar conta" : "Entrar";
  $("#campo-senha").autocomplete = criarConta ? "new-password" : "current-password";
  $("#entrada-dica").hidden = $("#linha-email").hidden = !criarConta;
  $("#abrir-pedir").hidden = criarConta;
  $("#entrada-erro").textContent = "";
}

$("#aba-entrar").addEventListener("click", () => trocarModo("entrar"));
$("#aba-criar").addEventListener("click", () => trocarModo("criar"));

$("#form-entrada").addEventListener("submit", async (e) => {
  e.preventDefault();
  const nome = $("#campo-nome").value.trim();
  const senha = $("#campo-senha").value;
  const erro = $("#entrada-erro");
  const email = $("#campo-email").value.trim();
  if (!nome || !senha) {
    erro.textContent = "Preencha o nome e a senha.";
    return;
  }
  if (modo === "criar" && !email) {
    erro.textContent = "Preencha o e-mail. É por ele que você recupera a senha.";
    return;
  }
  const botao = $("#botao-entrada");
  botao.disabled = true;
  erro.textContent = "";
  try {
    const r = await fetch(modo === "criar" ? "/api/registrar" : "/api/entrar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(modo === "criar" ? { nome, senha, email } : { nome, senha }),
    });
    const dados = await r.json().catch(() => ({}));
    if (!r.ok) {
      erro.textContent = dados.erro || "Não foi possível entrar agora. Tente de novo.";
      return;
    }
    estado.token = dados.token;
    localStorage.setItem("mdm-token", dados.token);
    $("#campo-senha").value = "";
    mostrarApp();
    if (modo === "criar") avisar(`Conta criada. ${dados.aviso || `Falta confirmar o e-mail: abra o link que mandamos para ${email}.`}`, 9000);
  } catch {
    erro.textContent = "Não consegui falar com o servidor. Verifique sua internet.";
  } finally {
    botao.disabled = false;
  }
});

/* ---------- Esqueci minha senha ----------
   Os links trazem o código no endereço (/comunidade/#recuperar=CODIGO). Depois do #,
   ele não é enviado ao servidor nem aparece nos registros de acesso. */

let codigoDoLink = "";
const TELAS_ENTRADA = { entrada: "Entre para conversar com a comunidade.", pedir: "Esqueceu a senha?", recuperar: "Escolha uma senha nova." };

/** Troca o formulário do cartão de entrada: "entrada", "pedir" ou "recuperar". */
function telaDoCartao(qual) {
  for (const nome of Object.keys(TELAS_ENTRADA)) $(`#form-${nome}`).hidden = nome !== qual;
  $("#abas-entrada").hidden = qual !== "entrada";
  $(".entrada-sub").textContent = TELAS_ENTRADA[qual];
  $("#pedir-erro").textContent = $("#recuperar-erro").textContent = "";
  $("#form-recuperar").reset();
  $("#linha-codigo").hidden = !!codigoDoLink;
  $({ entrada: "#campo-nome", pedir: "#pedir-quem", recuperar: codigoDoLink ? "#recuperar-nova" : "#recuperar-codigo" }[qual]).focus();
}

$("#abrir-pedir").addEventListener("click", () => {
  $("#pedir-quem").value = $("#campo-nome").value;
  telaDoCartao("pedir");
});
$("#abrir-codigo").addEventListener("click", () => telaDoCartao("recuperar"));
document.querySelectorAll("[data-voltar]").forEach((b) => b.addEventListener("click", () => {
  codigoDoLink = "";
  telaDoCartao("entrada");
  if (estado.token) mostrarApp(); // abriu o link já estando na conta
}));

$("#form-pedir").addEventListener("submit", async (e) => {
  e.preventDefault();
  const quem = $("#pedir-quem").value.trim();
  const erro = $("#pedir-erro");
  erro.textContent = "";
  if (!quem) return void (erro.textContent = "Digite seu e-mail ou nome.");
  const botao = $("#pedir-enviar");
  botao.disabled = true;
  try {
    await pedir("/api/recuperar/pedir", { quem });
    $("#pedir-recado").textContent = "Se essa conta tiver um e-mail confirmado, o link chega em instantes. Olhe também o spam. Para pedir outro, espere um minuto. Se não chegar, use seu código de recuperação ou peça um link ao admin.";
  } catch (x) {
    erro.textContent = x.message;
  } finally {
    botao.disabled = false;
  }
});

$("#form-recuperar").addEventListener("submit", async (e) => {
  e.preventDefault();
  const codigo = codigoDoLink || $("#recuperar-codigo").value.trim();
  const nova = $("#recuperar-nova").value;
  const erro = $("#recuperar-erro");
  erro.textContent = "";
  if (!codigo) return void (erro.textContent = "Digite o código de recuperação.");
  if ([...nova].length < 8) return void (erro.textContent = "A senha nova precisa ter pelo menos 8 caracteres.");
  if (nova !== $("#recuperar-repetida").value) return void (erro.textContent = "As senhas não são iguais.");
  const botao = $("#recuperar-salvar");
  botao.disabled = true;
  try {
    const dados = await pedir("/api/recuperar", { codigo, nova });
    codigoDoLink = "";
    estado.token = dados.token;
    localStorage.setItem("mdm-token", dados.token);
    telaDoCartao("entrada");
    mostrarApp();
    avisar(`Senha trocada. Seu nome de entrada é ${dados.usuario.nome}.`, 8000);
  } catch (x) {
    erro.textContent = x.message;
  } finally {
    botao.disabled = false;
  }
});

/** Pedido à parte da conexão em tempo real. A mensagem do erro já vem pronta para mostrar. */
async function pedir(caminho, corpo) {
  let r;
  try {
    r = await fetch(caminho, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(estado.token && { Authorization: `Bearer ${estado.token}` }) },
      body: JSON.stringify(corpo),
    });
  } catch {
    throw new Error("Não consegui falar com o servidor. Verifique sua internet.");
  }
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(dados.erro || "Algo deu errado. Tente de novo.");
  return dados;
}

function mostrarEntrada() {
  $("#app").hidden = true;
  $("#tela-entrada").hidden = false;
  $("#campo-nome").focus();
}

function mostrarApp() {
  $("#tela-entrada").hidden = true;
  $("#app").hidden = false;
  conectar();
}

async function sair() {
  const token = estado.token;
  estado.token = null;
  localStorage.removeItem("mdm-token");
  encerrarVoz();
  document.querySelectorAll("dialog[open]").forEach((d) => d.close("cancelar"));
  estado.ws?.close();
  estado.ws = null;
  // Nada desta conta sobra para quem entrar depois nesta aba.
  estado.naoLidas.clear();
  estado.mensagens.clear();
  estado.salaAtual = null;
  estado.ultimoTexto = "";
  $("#mensagens").replaceChildren();
  $("#campo-mensagem").value = "";
  ajustarAltura();
  if (location.hash) history.replaceState(null, "", location.pathname);
  aplicarPagina();
  if (token) {
    fetch("/api/sair", { method: "POST", headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
  }
  mostrarEntrada();
}

/* ---------- Conexão em tempo real ---------- */

function conectar() {
  const protocolo = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(`${protocolo}://${location.host}/ws`);
  estado.ws = ws;

  ws.addEventListener("open", () => ws.send(JSON.stringify({ tipo: "autenticar", token: estado.token })));
  ws.addEventListener("message", (e) => {
    if (estado.ws !== ws) return; // já saiu desta conexão
    let evento;
    try { evento = JSON.parse(e.data); } catch { return; }
    tratarEvento(evento);
  });
  ws.addEventListener("close", () => {
    if (estado.ws !== ws) return; // conexão antiga, já substituída
    estado.ws = null;
    if (!estado.token) return; // saiu de propósito
    $("#aviso-conexao").hidden = false;
    const espera = Math.min(30000, 1000 * 2 ** estado.tentativas++);
    setTimeout(() => estado.token && !estado.ws && conectar(), espera);
  });
}

// Mantém a conexão viva. "ping" é respondido com "pong" pela própria Cloudflare,
// sem acordar o servidor (e sem gastar a cota grátis).
setInterval(() => {
  if (estado.ws?.readyState === WebSocket.OPEN) estado.ws.send("ping");
}, 25000);

function tratarEvento(ev) {
  switch (ev.tipo) {
    case "pronto": {
      estado.tentativas = 0;
      $("#aviso-conexao").hidden = true;
      estado.usuario = ev.usuario;
      estado.salas = ev.salas;
      estado.membros = new Map(ev.membros.map((m) => [m.nome, m]));
      estado.online = new Set(ev.online);
      // Depois de uma queda podemos ter perdido mensagens: recomeça o histórico.
      estado.mensagens.clear();
      estado.completas.clear();
      estado.carregando.clear();
      voz.conexao = ev.conexao;
      voz.participantes = new Map(Object.entries(ev.voz || {}).map(([sala, lista]) => [Number(sala), lista]));
      reconectarVoz();
      renderEu();
      renderMembros();
      const existe = estado.salas.some((s) => s.id === estado.salaAtual);
      const primeira = estado.salas.find((s) => s.tipo === "texto");
      selecionarSala(existe ? estado.salaAtual : primeira?.id, { focar: false });
      aplicarPagina();
      break;
    }

    case "mensagem": {
      const m = ev.mensagem;
      pararDigitando(m.sala, m.autor);
      const lista = estado.mensagens.get(m.sala);
      if (lista) lista.push(m);
      if (m.sala === estado.salaAtual) {
        renderMensagens(m.autor === estado.usuario?.nome ? "fim" : "auto", m.id);
      } else {
        estado.naoLidas.set(m.sala, (estado.naoLidas.get(m.sala) || 0) + 1);
        renderSalas();
      }
      break;
    }

    case "historico": {
      estado.carregando.delete(ev.sala);
      const lista = estado.mensagens.get(ev.sala) || [];
      const ids = new Set(lista.map((m) => m.id));
      estado.mensagens.set(ev.sala, [...ev.mensagens.filter((m) => !ids.has(m.id)), ...lista]);
      if (ev.fim) estado.completas.add(ev.sala);
      if (ev.sala === estado.salaAtual) {
        renderMensagens(ev.antes == null ? "fim" : "manter");
        pedirAntigas(); // numa tela alta a primeira página pode não encher a lista
      }
      break;
    }

    case "apagada": {
      const lista = estado.mensagens.get(ev.sala);
      if (lista) estado.mensagens.set(ev.sala, lista.filter((m) => m.id !== ev.id));
      if (ev.sala === estado.salaAtual) renderMensagens("manter");
      break;
    }

    case "presenca":
      if (ev.online) estado.online.add(ev.nome);
      else estado.online.delete(ev.nome);
      renderMembros();
      break;

    case "membro":
      membroMudou(ev.membro);
      break;

    case "membro_removido":
      membroRemovido(ev);
      break;

    case "sala":
      estado.salas.push(ev.sala);
      renderSalas();
      break;

    case "digitando":
      if (ev.nome !== estado.usuario?.nome) marcarDigitando(ev.sala, ev.nome);
      break;

    case "voz_entrou":
      vozEntrou(ev);
      break;

    case "voz_estado":
      vozEstado(ev);
      break;

    case "sinal":
      tratarSinal(ev);
      break;

    case "erro":
      if (ev.codigo === "sessao_invalida" || ev.codigo === "conta_removida") {
        avisar(ERROS[ev.codigo], 6000);
        sair();
        return;
      }
      if (ev.codigo === "devagar" && !$("#campo-mensagem").value) {
        $("#campo-mensagem").value = estado.ultimoTexto;
        ajustarAltura();
      }
      if (ev.codigo === "sala_cheia") sairVoz(); // sem lugar, o microfone não fica aberto à toa
      avisar(ERROS[ev.codigo] || "Algo deu errado.");
      break;
  }
}

/* ---------- Salas ---------- */

function selecionarSala(id, { focar = true } = {}) {
  const sala = estado.salas.find((s) => s.id === id);
  if (!sala) return;
  if (sala.tipo === "voz") {
    entrarVoz(sala.id);
    return;
  }
  estado.salaAtual = id;
  estado.naoLidas.delete(id);
  $("#titulo-sala").textContent = sala.nome;
  $("#topico-sala").textContent = sala.topico || "";
  $("#campo-mensagem").placeholder = `Conversar em #${sala.nome}`;
  if (!paginaAberta) document.title = `#${sala.nome} · Masmorra do Mímico`;
  renderSalas();
  renderDigitando();

  if (!estado.mensagens.has(id)) {
    estado.mensagens.set(id, []);
    estado.carregando.add(id);
    enviar({ tipo: "historico", sala: id, antes: null });
  }
  renderMensagens("fim");
  fecharPaineis();
  if (focar && !ehCelular()) $("#campo-mensagem").focus();
}

const ICONE_VOZ = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M3 9v6h4l5 5V4L7 9zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4"/></svg>';

function renderSalas() {
  const caixa = $("#lista-salas");
  const categorias = new Map();
  for (const s of estado.salas) {
    if (!categorias.has(s.categoria)) categorias.set(s.categoria, []);
    categorias.get(s.categoria).push(s);
  }

  const frag = document.createDocumentFragment();
  for (const [categoria, salas] of categorias) {
    const titulo = criar("div", "categoria");
    titulo.append(criar("span", null, categoria));
    if (estado.usuario?.admin && salas[0].tipo === "texto") {
      const mais = criar("button", "botao-icone", "+");
      mais.type = "button";
      mais.title = "Criar sala de texto";
      mais.setAttribute("aria-label", "Criar sala de texto");
      mais.addEventListener("click", abrirDialogoSala);
      titulo.append(mais);
    }
    frag.append(titulo);

    for (const s of salas) {
      const botao = criar("button", "sala");
      botao.type = "button";
      const naoLidas = estado.naoLidas.get(s.id) || 0;
      const ehVoz = s.tipo === "voz";
      if (!ehVoz && s.id === estado.salaAtual) {
        botao.classList.add("atual");
        botao.setAttribute("aria-current", "page");
      }
      if (ehVoz && s.id === voz.sala) botao.classList.add("atual");
      if (naoLidas) botao.classList.add("nao-lida");

      const icone = criar("span", "sala-icone");
      if (ehVoz) icone.innerHTML = ICONE_VOZ;
      else icone.textContent = "#";
      botao.append(icone, criar("span", "sala-nome", s.nome));
      if (naoLidas) botao.append(criar("span", "sala-contador", naoLidas > 99 ? "99+" : String(naoLidas)));
      if (ehVoz) botao.title = s.id === voz.sala ? "Você está nesta sala" : "Entrar na sala de voz";

      botao.addEventListener("click", () => {
        if (!ehVoz) fecharPagina(); // entrar na voz não tira a pessoa do perfil
        selecionarSala(s.id);
      });
      frag.append(botao);

      // Quem está na sala de voz aparece logo abaixo dela, como no Discord.
      if (ehVoz) {
        for (const p of voz.participantes.get(s.id) || []) {
          const linha = criar("div", "voz-participante");
          linha.dataset.voz = p.conexao;
          if (voz.falando.has(p.conexao)) linha.classList.add("falando");
          linha.append(avatar(p.nome, true), criar("span", "voz-nome", p.nome));
          frag.append(linha);
        }
      }
    }
  }
  caixa.replaceChildren(frag);
}

function abrirDialogoSala() {
  const dialogo = $("#dialogo-sala");
  $("#campo-sala").value = "";
  dialogo.showModal();
  $("#campo-sala").focus();
}

$("#dialogo-sala").addEventListener("close", () => {
  const dialogo = $("#dialogo-sala");
  const nome = $("#campo-sala").value.trim();
  if (dialogo.returnValue === "criar" && nome) enviar({ tipo: "criar_sala", nome });
});

/* ---------- Mensagens ---------- */

function elementoMensagem(m, agrupada, nova) {
  const minha = m.autor === estado.usuario?.nome;
  const el = criar("article", "msg");
  el.dataset.id = m.id;
  if (agrupada) el.classList.add("agrupada");
  if (nova) el.classList.add("nova");
  const eu = estado.usuario?.nome;
  if (!minha && eu && m.texto.toLowerCase().includes(`@${eu.toLowerCase()}`)) el.classList.add("mencao");

  const lado = criar("div", "msg-lado");
  const corpo = criar("div", "msg-corpo");
  if (agrupada) {
    const hora = criar("time", null, fmtHora.format(new Date(m.criada)));
    hora.dateTime = new Date(m.criada).toISOString();
    lado.append(hora);
  } else {
    lado.append(avatar(m.autor));
    const topo = criar("header", "msg-topo");
    const autor = criar("span", "msg-autor", m.autor);
    autor.style.color = corDe(m.autor);
    topo.append(autor);
    topo.append(...etiquetas(estado.membros.get(m.autor)));
    const hora = criar("time", null, quando(m.criada));
    hora.dateTime = new Date(m.criada).toISOString();
    topo.append(hora);
    corpo.append(topo);
  }

  const texto = criar("p", "msg-texto");
  preencherTexto(texto, m.texto);
  corpo.append(texto);
  el.append(lado, corpo);

  if (minha || estado.usuario?.admin) {
    const apagar = criar("button", "msg-apagar");
    apagar.type = "button";
    apagar.title = "Apagar mensagem";
    apagar.setAttribute("aria-label", "Apagar mensagem");
    apagar.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M9 3h6l1 2h4v2H4V5h4zm-3 6h12l-1 12H7z"/></svg>';
    apagar.addEventListener("click", () => {
      if (confirm("Apagar esta mensagem? Não dá para desfazer.")) {
        enviar({ tipo: "apagar", sala: m.sala, id: m.id });
      }
    });
    el.append(apagar);
  }
  return el;
}

function inicioDaSala(sala) {
  const el = criar("div", "inicio-sala");
  el.append(criar("div", "inicio-icone", "#"), criar("h2", null, `Bem-vindo a #${sala.nome}`));
  el.append(criar("p", null, `Este é o começo da sala #${sala.nome}. ${sala.topico || ""}`.trim()));
  return el;
}

/**
 * Desenha as mensagens da sala atual.
 * rolagem: "fim" (vai para a última), "auto" (só desce se já estava perto do fim)
 * ou "manter" (mantém o que está na tela, usado ao carregar mensagens antigas).
 */
function renderMensagens(rolagem = "auto", idNova = null) {
  const caixa = $("#mensagens");
  const id = estado.salaAtual;
  const sala = estado.salas.find((s) => s.id === id);
  if (!sala) return;
  const lista = estado.mensagens.get(id) || [];
  const distanciaDoFim = caixa.scrollHeight - caixa.scrollTop - caixa.clientHeight;

  const frag = document.createDocumentFragment();
  if (estado.completas.has(id)) frag.append(inicioDaSala(sala));
  else frag.append(criar("div", "carregando", "Carregando mensagens…"));

  let anterior = null;
  for (const m of lista) {
    if (!anterior || !mesmoDia(anterior.criada, m.criada)) {
      frag.append(criar("div", "separador-dia", fmtDia.format(new Date(m.criada))));
      anterior = null;
    }
    const agrupada = anterior && anterior.autor === m.autor && m.criada - anterior.criada < AGRUPAR_MS;
    frag.append(elementoMensagem(m, agrupada, m.id === idNova));
    anterior = m;
  }
  caixa.replaceChildren(frag);

  if (rolagem === "fim" || (rolagem === "auto" && distanciaDoFim < 150)) {
    caixa.scrollTop = caixa.scrollHeight;
  } else if (rolagem === "manter") {
    caixa.scrollTop = caixa.scrollHeight - caixa.clientHeight - distanciaDoFim;
  }
}

// Ao chegar perto do topo, pede as mensagens mais antigas.
function pedirAntigas() {
  const id = estado.salaAtual;
  if ($("#mensagens").scrollTop > 120 || estado.completas.has(id) || estado.carregando.has(id)) return;
  const lista = estado.mensagens.get(id);
  if (!lista?.length) return;
  if (enviar({ tipo: "historico", sala: id, antes: lista[0].id })) estado.carregando.add(id);
}
$("#mensagens").addEventListener("scroll", pedirAntigas);

/* ---------- "Fulano está digitando…" ---------- */

function marcarDigitando(sala, nome) {
  if (!estado.digitando.has(sala)) estado.digitando.set(sala, new Map());
  const mapa = estado.digitando.get(sala);
  clearTimeout(mapa.get(nome));
  mapa.set(nome, setTimeout(() => pararDigitando(sala, nome), 4500));
  if (sala === estado.salaAtual) renderDigitando();
}

function pararDigitando(sala, nome) {
  const mapa = estado.digitando.get(sala);
  if (!mapa?.has(nome)) return;
  clearTimeout(mapa.get(nome));
  mapa.delete(nome);
  if (sala === estado.salaAtual) renderDigitando();
}

function renderDigitando() {
  const el = $("#digitando");
  const nomes = [...(estado.digitando.get(estado.salaAtual)?.keys() || [])];
  el.replaceChildren();
  if (!nomes.length) return;
  const pontos = criar("span", "pontinhos");
  pontos.append(criar("span"), criar("span"), criar("span"));
  el.append(pontos);
  if (nomes.length > 3) {
    el.append("Várias pessoas estão digitando…");
    return;
  }
  nomes.forEach((n, i) => {
    if (i > 0) el.append(i === nomes.length - 1 ? " e " : ", ");
    el.append(criar("b", null, n));
  });
  el.append(nomes.length === 1 ? " está digitando…" : " estão digitando…");
}

/* ---------- Escrever ---------- */

const campo = $("#campo-mensagem");

function ajustarAltura() {
  campo.style.height = "auto";
  campo.style.height = `${campo.scrollHeight}px`;
}

campo.addEventListener("input", () => {
  ajustarAltura();
  const agora = Date.now();
  if (campo.value.trim() && agora - estado.ultimoDigitando > 3000) {
    estado.ultimoDigitando = agora;
    enviar({ tipo: "digitando", sala: estado.salaAtual });
  }
});

campo.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $("#compositor").requestSubmit();
  }
});

$("#compositor").addEventListener("submit", (e) => {
  e.preventDefault();
  const texto = campo.value.trim();
  if (!texto) return;
  if (!enviar({ tipo: "enviar", sala: estado.salaAtual, texto })) {
    avisar("Sem conexão no momento. Sua mensagem não foi enviada.");
    return;
  }
  estado.ultimoTexto = texto;
  estado.ultimoDigitando = 0;
  campo.value = "";
  ajustarAltura();
});

/* ---------- Salas de voz (WebRTC) ----------
   O áudio vai direto de navegador para navegador. O servidor só repassa os
   "sinais" (oferta, resposta e endereços) para cada par se encontrar.
   Quem entra na sala liga para quem já está lá. */

// Servidores STUN: ajudam cada navegador a descobrir o próprio endereço na internet.
const SERVIDORES_ICE = [
  { urls: "stun:stun.cloudflare.com:3478" },
  { urls: "stun:stun.l.google.com:19302" },
];
const LIMIAR_FALA = 0.02; // volume a partir do qual consideramos que a pessoa está falando
const SILENCIO_TOTAL = 0.00001;
const AVISAR_SILENCIO_MS = 8000;
const SEGURAR_FALA_MS = 350; // evita o indicador piscar entre uma palavra e outra

const voz = {
  conexao: null, // id desta aba no servidor
  sala: null, // sala de voz em que estou
  quererSala: null, // sala para voltar se a conexão cair
  microfone: null, // MediaStream do microfone
  abrindo: false, // esperando a permissão do microfone
  mudo: false,
  surdo: false,
  semSom: false, // o microfone só entrega silêncio total
  pares: new Map(), // conexao -> { pc, nome, audio, pendentes }
  participantes: new Map(), // sala -> [{ conexao, nome }]
  medidores: new Map(), // conexao -> { analisador, dados, ultimaFala }
  falando: new Set(),
  contexto: null,
  laco: null,
};

/** Abre o microfone escolhido. "ideal": se ele não estiver mais ligado, usa o padrão. */
function abrirMicrofone(id) {
  const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  if (id) audio.deviceId = { ideal: id };
  return navigator.mediaDevices.getUserMedia({ audio });
}

/** Troca de microfone sem sair da chamada. */
async function trocarMicrofone(id) {
  let novo;
  try {
    novo = await abrirMicrofone(id);
  } catch {
    avisar("Não consegui abrir esse microfone.");
    return;
  }
  if (voz.sala == null) {
    novo.getTracks().forEach((t) => t.stop()); // saiu da sala enquanto abria
    return;
  }
  localStorage.setItem("mdm-microfone", id);
  const antigo = voz.microfone;
  voz.microfone = novo;
  aplicarMudo();
  const trilha = novo.getAudioTracks()[0];
  for (const par of voz.pares.values()) {
    const envio = par.pc.getSenders().find((s) => s.track?.kind === "audio");
    envio?.replaceTrack(trilha).catch((erro) => console.warn("Não consegui trocar o microfone", erro));
  }
  antigo?.getTracks().forEach((t) => t.stop());
  pararMedidor(voz.conexao);
  medir(voz.conexao, novo);
  renderPainelVoz();
}

async function abrirDialogoMicrofone() {
  const lista = $("#lista-microfones");
  const emUso = voz.microfone?.getAudioTracks()[0]?.getSettings().deviceId;
  const aparelhos = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput");
  lista.replaceChildren(
    ...aparelhos.map((d, i) => {
      const opcao = criar("option", null, d.label || `Microfone ${i + 1}`);
      opcao.value = d.deviceId;
      opcao.selected = d.deviceId === emUso;
      return opcao;
    }),
  );
  if (!$("#dialogo-microfone").open) $("#dialogo-microfone").showModal();
}

$("#pv-microfone").addEventListener("click", abrirDialogoMicrofone);
$("#lista-microfones").addEventListener("change", (e) => trocarMicrofone(e.target.value));

async function entrarVoz(id) {
  if (voz.sala === id) return;
  if (!navigator.mediaDevices?.getUserMedia) {
    avisar("Seu navegador não permite chamadas de voz.");
    return;
  }
  if (voz.abrindo) return;
  if (!voz.microfone) {
    voz.abrindo = true;
    try {
      voz.microfone = await abrirMicrofone(localStorage.getItem("mdm-microfone"));
    } catch {
      avisar("Não consegui acessar seu microfone. Libere a permissão no navegador e tente de novo.");
      return;
    } finally {
      voz.abrindo = false;
    }
    if (!estado.token) return encerrarVoz(); // saiu da conta enquanto o navegador pedia a permissão
  }
  fecharPares();
  aplicarMudo();
  voz.quererSala = id;
  enviar({ tipo: "entrar_voz", sala: id });
}

function sairVoz() {
  enviar({ tipo: "sair_voz" });
  encerrarVoz();
}

/** Desliga tudo do lado de cá: conexões, microfone e medidores. */
function encerrarVoz() {
  fecharPares();
  voz.microfone?.getTracks().forEach((t) => t.stop());
  voz.microfone = null;
  for (const chave of [...voz.medidores.keys()]) pararMedidor(chave);
  voz.sala = null;
  voz.quererSala = null;
  voz.semSom = false;
  if ($("#dialogo-microfone").open) $("#dialogo-microfone").close();
  renderPainelVoz();
  renderSalas();
}

/** Depois de uma queda, a conexão nova ainda não está na sala: entra de novo. */
function reconectarVoz() {
  const sala = voz.quererSala;
  fecharPares();
  for (const chave of [...voz.medidores.keys()]) pararMedidor(chave);
  voz.sala = null;
  if (sala != null && voz.microfone) {
    medir(voz.conexao, voz.microfone);
    enviar({ tipo: "entrar_voz", sala });
  }
}

function vozEntrou(ev) {
  voz.sala = ev.sala;
  voz.quererSala = ev.sala;
  medir(voz.conexao, voz.microfone);
  for (const p of ev.participantes) criarPar(p, true);
  renderPainelVoz();
  renderSalas();
}

function vozEstado(ev) {
  voz.participantes.set(ev.sala, ev.participantes);
  if (ev.sala === voz.sala) {
    const presentes = new Set(ev.participantes.map((p) => p.conexao));
    for (const conexao of [...voz.pares.keys()]) if (!presentes.has(conexao)) fecharPar(conexao);
  }
  renderSalas();
  renderPainelVoz();
}

function criarPar(p, iniciar) {
  const existente = voz.pares.get(p.conexao);
  if (existente) return existente;

  const pc = new RTCPeerConnection({ iceServers: SERVIDORES_ICE });
  const audio = new Audio();
  audio.autoplay = true;
  const par = { pc, nome: p.nome, audio, pendentes: [] };
  voz.pares.set(p.conexao, par);

  voz.microfone.getTracks().forEach((t) => pc.addTrack(t, voz.microfone));
  pc.addEventListener("icecandidate", (e) => {
    if (e.candidate) enviar({ tipo: "sinal", para: p.conexao, dados: { candidato: e.candidate } });
  });
  pc.addEventListener("track", (e) => {
    audio.srcObject = e.streams[0];
    audio.muted = voz.surdo;
    audio.play().catch(() => {});
    medir(p.conexao, e.streams[0]);
  });
  const oferecer = async () => {
    try {
      await pc.setLocalDescription(await pc.createOffer({ iceRestart: pc.connectionState === "failed" }));
      enviar({ tipo: "sinal", para: p.conexao, dados: { descricao: pc.localDescription } });
    } catch (erro) {
      console.warn("Não consegui iniciar a chamada", erro);
    }
  };
  pc.addEventListener("connectionstatechange", () => {
    // Quem ligou é quem tenta de novo: os dois ao mesmo tempo se atrapalhariam.
    if (pc.connectionState === "failed" && iniciar) oferecer();
    renderPainelVoz();
  });
  if (iniciar) oferecer();
  return par;
}

async function tratarSinal(ev) {
  if (voz.sala == null || !voz.microfone) return;
  const { descricao, candidato } = ev.dados || {};
  let par = voz.pares.get(ev.de);
  if (!par) {
    if (descricao?.type !== "offer") return;
    par = criarPar({ conexao: ev.de, nome: ev.nome }, false);
  }
  const pc = par.pc;
  try {
    if (descricao) {
      await pc.setRemoteDescription(descricao);
      // Endereços que chegaram antes da oferta ficam guardados até aqui.
      for (const c of par.pendentes.splice(0)) await pc.addIceCandidate(c);
      if (descricao.type === "offer") {
        await pc.setLocalDescription(await pc.createAnswer());
        enviar({ tipo: "sinal", para: ev.de, dados: { descricao: pc.localDescription } });
      }
    } else if (candidato) {
      if (pc.remoteDescription) await pc.addIceCandidate(candidato);
      else par.pendentes.push(candidato);
    }
  } catch (erro) {
    console.warn("Erro na negociação de voz", erro);
  }
}

function fecharPar(conexao) {
  const par = voz.pares.get(conexao);
  if (!par) return;
  par.pc.close();
  par.audio.srcObject = null;
  voz.pares.delete(conexao);
  pararMedidor(conexao);
}

function fecharPares() {
  for (const conexao of [...voz.pares.keys()]) fecharPar(conexao);
}

function aplicarMudo() {
  const mudo = voz.mudo || voz.surdo;
  voz.microfone?.getAudioTracks().forEach((t) => (t.enabled = !mudo));
  for (const par of voz.pares.values()) par.audio.muted = voz.surdo;
  const botaoMudo = $("#pv-mudo");
  botaoMudo.setAttribute("aria-pressed", String(mudo));
  botaoMudo.setAttribute("aria-label", mudo ? "Ligar microfone" : "Desligar microfone");
  botaoMudo.title = botaoMudo.getAttribute("aria-label");
  const botaoSurdo = $("#pv-surdo");
  botaoSurdo.setAttribute("aria-pressed", String(voz.surdo));
  botaoSurdo.setAttribute("aria-label", voz.surdo ? "Ligar o som da sala" : "Desligar o som da sala");
  botaoSurdo.title = botaoSurdo.getAttribute("aria-label");
}

$("#pv-mudo").addEventListener("click", () => {
  // O botão inverte o que a pessoa vê. Com o som desligado o microfone também está,
  // então o clique religa os dois (como no Discord).
  const estavaMudo = voz.mudo || voz.surdo;
  voz.surdo = false;
  voz.mudo = !estavaMudo;
  aplicarMudo();
});
$("#pv-surdo").addEventListener("click", () => {
  voz.surdo = !voz.surdo;
  aplicarMudo();
});
$("#pv-sair").addEventListener("click", sairVoz);

function renderPainelVoz() {
  const painel = $("#painel-voz");
  painel.hidden = voz.sala == null;
  if (voz.sala == null) return;
  const sala = estado.salas.find((s) => s.id === voz.sala);
  $("#pv-sala").textContent = sala ? sala.nome : "";
  const estados = [...voz.pares.values()].map((p) => p.pc.connectionState);
  const status = $("#pv-status");
  if (estados.some((e) => e === "failed")) {
    status.textContent = "Problema na conexão";
    status.dataset.estado = "ruim";
  } else if (estados.some((e) => e === "new" || e === "connecting")) {
    status.textContent = "Conectando…";
    status.dataset.estado = "conectando";
  } else if (voz.semSom) {
    status.textContent = "Microfone sem som";
    status.dataset.estado = "conectando";
  } else {
    status.textContent = "Voz conectada";
    status.dataset.estado = "ok";
  }
}

/* Medidor de volume: acende o contorno verde de quem está falando. */

function medir(chave, stream) {
  if (!chave || !stream || voz.medidores.has(chave)) return;
  voz.contexto ??= new AudioContext();
  if (voz.contexto.state === "suspended") voz.contexto.resume();
  const fonte = voz.contexto.createMediaStreamSource(stream);
  const analisador = voz.contexto.createAnalyser();
  analisador.fftSize = 512;
  fonte.connect(analisador);
  voz.medidores.set(chave, { fonte, analisador, dados: new Float32Array(analisador.fftSize), nivel: 0, ultimaFala: 0, ultimoSom: Date.now() });
  // setInterval (e não requestAnimationFrame) para continuar medindo com a aba em segundo plano.
  voz.laco ??= setInterval(atualizarNiveis, 100);
}

function pararMedidor(chave) {
  const m = voz.medidores.get(chave);
  if (!m) return;
  m.fonte.disconnect();
  voz.medidores.delete(chave);
  voz.falando.delete(chave);
  if (!voz.medidores.size) {
    clearInterval(voz.laco);
    voz.laco = null;
  }
}

/** Microfone de verdade sempre capta algum ruído. Silêncio total por vários
    segundos indica microfone errado ou desligado no próprio aparelho. */
function conferirMicrofone(m, silenciado, agora) {
  if (silenciado || m.nivel > SILENCIO_TOTAL) m.ultimoSom = agora;
  const semSom = agora - m.ultimoSom > AVISAR_SILENCIO_MS;
  if (semSom !== voz.semSom) {
    voz.semSom = semSom;
    renderPainelVoz();
    if (semSom) avisar("Não chega nenhum som do seu microfone. Clique na engrenagem para escolher outro.", 6000);
  }
  if (!$("#dialogo-microfone").open) return;
  $("#nivel-microfone").value = Math.min(1, m.nivel * 6);
  $("#dica-microfone").textContent = silenciado
    ? "Seu microfone está desligado no painel da chamada."
    : semSom
      ? "Nenhum som chegando. Escolha outro microfone ou veja se o seu tem um botão ou haste que desliga o som."
      : "Fale alguma coisa: a barra precisa se mexer.";
}

function atualizarNiveis() {
  const agora = Date.now();
  for (const [chave, m] of voz.medidores) {
    m.analisador.getFloatTimeDomainData(m.dados);
    let soma = 0;
    for (const x of m.dados) soma += x * x;
    m.nivel = Math.sqrt(soma / m.dados.length);
    const silenciado = chave === voz.conexao && (voz.mudo || voz.surdo);
    if (chave === voz.conexao) conferirMicrofone(m, silenciado, agora);
    if (m.nivel > LIMIAR_FALA && !silenciado) m.ultimaFala = agora;
    const falando = agora - m.ultimaFala < SEGURAR_FALA_MS;
    if (falando !== voz.falando.has(chave)) {
      if (falando) voz.falando.add(chave);
      else voz.falando.delete(chave);
      document.querySelectorAll(`[data-voz="${chave}"]`).forEach((el) => el.classList.toggle("falando", falando));
    }
  }
}

/* ---------- Membros e painel do usuário ---------- */

const etiquetas = (m) => [m?.admin && criar("span", "etiqueta", "Admin"), m?.mestre && criar("span", "etiqueta etiqueta-mestre", "Mestre")].filter(Boolean);

/** Conta nova, ou alguém ganhou ou perdeu uma tag. */
function membroMudou(membro) {
  const conhecido = estado.membros.has(membro.nome);
  estado.membros.set(membro.nome, membro);
  renderMembros();
  if (membro.nome === estado.usuario?.nome) {
    estado.usuario = membro;
    renderEu();
    aplicarPagina();
  } else if (paginaAberta === "admin") carregarContas();
  if (conhecido) renderMensagens("manter");
}

function renderMembros() {
  const online = [];
  const offline = [];
  for (const m of estado.membros.values()) (estado.online.has(m.nome) ? online : offline).push(m);
  const ordenar = (a, b) => (b.admin - a.admin) || a.nome.localeCompare(b.nome, "pt-BR");
  online.sort(ordenar);
  offline.sort(ordenar);

  const frag = document.createDocumentFragment();
  for (const [titulo, lista, ligado] of [["Online", online, true], ["Offline", offline, false]]) {
    if (!lista.length) continue;
    frag.append(criar("h3", null, `${titulo} — ${lista.length}`));
    for (const m of lista) {
      const linha = criar("div", ligado ? "membro" : "membro off");
      const nome = criar("span", "membro-nome", m.nome);
      nome.style.color = ligado ? corDe(m.nome) : "";
      linha.append(avatar(m.nome, true, ligado), nome);
      linha.append(...etiquetas(m));
      if (!m.admin && estado.usuario?.admin) linha.append(botaoRemover(m.nome));
      frag.append(linha);
    }
  }
  $("#lista-membros").replaceChildren(frag);
}

/* ---------- Códigos e links de senha nova ---------- */

function mostrarCodigo(titulo, texto, rotulo, valor) {
  $("#codigo-titulo").textContent = titulo;
  $("#codigo-texto").textContent = texto;
  $("#codigo-rotulo").textContent = rotulo;
  $("#codigo-valor").value = valor;
  $("#dialogo-codigo").showModal();
  $("#codigo-valor").select();
}

$("#codigo-copiar").addEventListener("click", async () => {
  const campo = $("#codigo-valor");
  campo.select();
  try {
    await navigator.clipboard.writeText(campo.value);
    $("#codigo-copiar").textContent = "Copiado";
  } catch {
    $("#codigo-copiar").textContent = "Use Ctrl+C";
  }
});
$("#dialogo-codigo").addEventListener("close", () => {
  $("#codigo-valor").value = "";
  $("#codigo-copiar").textContent = "Copiar";
});

$("#form-codigo").addEventListener("submit", async (e) => {
  e.preventDefault();
  const senha = $("#codigo-senha").value;
  const erro = $("#codigo-erro");
  erro.textContent = "";
  if (!senha) return void (erro.textContent = "Digite sua senha atual.");
  const botao = $("#codigo-gerar");
  botao.disabled = true;
  try {
    const { codigo } = await pedir("/api/recuperacao/codigo", { senha });
    $("#codigo-senha").value = "";
    mostrarCodigo("Guarde este código", "Ele aparece só agora. Para usar, clique em “Esqueci minha senha” na tela de entrada.", "Código de recuperação", codigo);
  } catch (x) {
    erro.textContent = x.message;
  } finally {
    botao.disabled = false;
  }
});

/** Só admin: link para outra pessoa escolher outra senha. */
function abrirDialogoLink(nome) {
  $("#dialogo-link").dataset.nome = nome;
  $("#link-nome").textContent = nome;
  $("#dialogo-link").showModal();
}

$("#dialogo-link form").addEventListener("submit", async (e) => {
  if (e.submitter?.value !== "gerar") return;
  const nome = $("#dialogo-link").dataset.nome;
  try {
    const { codigo } = await pedir("/api/recuperacao/link", { nome });
    mostrarCodigo(`Link para ${nome}`, "Vale 24 horas e só uma vez. Gerar outro cancela este.", "Link de senha nova", `${location.origin}/comunidade/#recuperar=${codigo}`);
  } catch (x) {
    avisar(x.message, 6000);
  }
});

/* ---------- Remover conta (só admin) ---------- */

function botaoRemover(nome) {
  const botao = criar("button", "botao-icone membro-remover");
  botao.type = "button";
  botao.title = `Remover ${nome}`;
  botao.setAttribute("aria-label", botao.title);
  botao.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M9 3h6l1 2h4v2H4V5h4zm-3 6h12l-1 12H7z"/></svg>';
  botao.addEventListener("click", () => {
    const dialogo = $("#dialogo-remover");
    dialogo.dataset.nome = nome;
    $("#remover-nome").textContent = nome;
    $("#remover-mensagens").checked = false;
    dialogo.showModal();
  });
  return botao;
}

$("#dialogo-remover form").addEventListener("submit", (e) => {
  if (e.submitter?.value !== "remover") return;
  const dialogo = $("#dialogo-remover");
  const pedido = { tipo: "remover_membro", nome: dialogo.dataset.nome, apagar_mensagens: $("#remover-mensagens").checked };
  if (!enviar(pedido)) avisar("Sem conexão no momento. A conta não foi removida.");
});

function membroRemovido(ev) {
  estado.membros.delete(ev.nome);
  estado.online.delete(ev.nome);
  for (const sala of [...estado.digitando.keys()]) pararDigitando(sala, ev.nome);
  renderMembros();
  if (paginaAberta === "admin") carregarContas();
  if (ev.apagar_mensagens) {
    // Mensagens sumiram de várias salas: pede o histórico de novo em vez de remendar.
    estado.mensagens.clear();
    estado.completas.clear();
    estado.carregando.clear();
    selecionarSala(estado.salaAtual, { focar: false });
  }
  if (estado.usuario?.admin) avisar(`A conta ${ev.nome} foi removida.`);
}

/* ---------- Páginas de perfil e de administração ----------
   Abrem dentro da comunidade (/comunidade/#perfil e #admin) para não derrubar a conexão
   nem a chamada de voz. O # no endereço faz o botão Voltar do navegador funcionar. */

let paginaAberta = null; // "perfil", "admin" ou null (a conversa)

/** Mostra a conversa, o perfil ou a administração, conforme o endereço. */
function aplicarPagina() {
  const u = estado.token ? estado.usuario : null;
  // Quem não é admin, ou acabou de deixar de ser, volta para a conversa.
  if (u && !u.admin && location.hash === "#admin") history.replaceState(null, "", location.pathname);
  const pagina = u && location.hash === "#perfil" ? "perfil" : u?.admin && location.hash === "#admin" ? "admin" : null;
  if (pagina === "perfil") renderPerfil();
  if (pagina === "admin") carregarContas();
  if (pagina === paginaAberta) return;
  paginaAberta = pagina;
  $("#app").classList.toggle("em-pagina", !!pagina);
  $("#pagina-perfil").hidden = pagina !== "perfil";
  $("#pagina-admin").hidden = pagina !== "admin";
  // Entrando ou saindo, não ficam senhas digitadas na página.
  $("#form-senha").reset();
  $("#senha-erro").textContent = "";
  $("#form-email").reset();
  $("#email-erro").textContent = "";
  $("#form-codigo").reset();
  $("#codigo-erro").textContent = "";
  if (pagina !== "admin") limparContas();
  marcarPaginaAtual();
  fecharPaineis();
  if (pagina) {
    document.title = `${pagina === "admin" ? "Administração" : "Meu perfil"} · Masmorra do Mímico`;
    $(`#${pagina}-voltar`).focus();
  } else {
    const sala = estado.salas.find((s) => s.id === estado.salaAtual);
    if (sala) document.title = `#${sala.nome} · Masmorra do Mímico`;
    renderMensagens("fim");
  }
}

function fecharPagina() {
  if (!paginaAberta) return;
  history.pushState(null, "", location.pathname);
  aplicarPagina();
}

function marcarPaginaAtual() {
  for (const [botao, pagina] of [[$(".eu-perfil"), "perfil"], [$("#abrir-admin"), "admin"]]) {
    if (paginaAberta === pagina) botao?.setAttribute("aria-current", "page");
    else botao?.removeAttribute("aria-current");
  }
}

function renderPerfil() {
  const u = estado.usuario;
  $("#perfil-avatar").replaceChildren(avatar(u.nome));
  $("#perfil-nome").textContent = u.nome;
  $("#perfil-papel").textContent = u.admin && u.mestre ? "Admin e mestre" : u.admin ? "Admin da comunidade" : u.mestre ? "Mestre" : "Membro da comunidade";
  $("#senha-usuario").value = $("#email-usuario").value = $("#codigo-usuario").value = u.nome;
  renderEmail();
}

window.addEventListener("hashchange", () => {
  // Link de e-mail aberto numa aba que já estava na comunidade: começa do zero.
  if (/^#(recuperar|confirmar)/.test(location.hash)) location.reload();
  else aplicarPagina();
});
window.addEventListener("popstate", aplicarPagina);
$("#perfil-voltar").addEventListener("click", fecharPagina);
$("#admin-voltar").addEventListener("click", fecharPagina);

/* ---------- Administração: tags de mestre e admin, e senha nova ---------- */

const linhasDeConta = new Map(); // nome -> { el, atualizar }
let pedidoDeContas = 0;

function limparContas() {
  pedidoDeContas++;
  linhasDeConta.clear();
  $("#admin-contas").replaceChildren();
  $("#admin-busca").value = $("#admin-estado").textContent = "";
}

async function carregarContas() {
  const pedido = ++pedidoDeContas;
  const recado = $("#admin-estado");
  if (!linhasDeConta.size) recado.textContent = "Carregando…";
  try {
    const r = await fetch("/api/admin/contas", { headers: { Authorization: `Bearer ${estado.token}` } });
    const dados = await r.json().catch(() => ({}));
    if (pedido !== pedidoDeContas) return; // já saiu da página, ou veio um pedido mais novo
    if (!r.ok) throw new Error(dados.erro);
    renderContas(dados.contas);
  } catch (x) {
    if (pedido === pedidoDeContas) recado.textContent = x.message || "Não consegui ver as contas agora.";
  }
}

/** As linhas são reaproveitadas e ficam onde estão: mudar uma tag não faz a linha pular debaixo do dedo. */
function renderContas(contas) {
  const peso = (c) => (c.admin ? 2 : 0) + (c.mestre ? 1 : 0);
  contas.sort((a, b) => peso(b) - peso(a) || a.nome.localeCompare(b.nome, "pt-BR"));
  const nomes = new Set(contas.map((c) => c.nome));
  for (const [nome, linha] of linhasDeConta) {
    if (nomes.has(nome)) continue;
    linha.el.remove();
    linhasDeConta.delete(nome);
  }
  for (const c of contas) {
    if (!linhasDeConta.has(c.nome)) {
      const linha = linhaDeConta(c.nome);
      linhasDeConta.set(c.nome, linha);
      $("#admin-contas").append(linha.el);
    }
    linhasDeConta.get(c.nome).atualizar(c);
  }
  filtrarContas();
}

function linhaDeConta(nome) {
  const el = criar("li", "admin-conta");
  const quem = criar("div", "admin-quem");
  const info = criar("div");
  const detalhe = criar("small");
  info.append(criar("b", null, nome), detalhe);
  quem.append(avatar(nome, true), info);

  const marca = (cargo, rotulo) => {
    const caixa = criar("label", "opcao");
    const campo = criar("input");
    campo.type = "checkbox";
    campo.setAttribute("aria-label", `${rotulo}: ${nome}`);
    caixa.append(campo, criar("span", null, rotulo));
    campo.addEventListener("change", async () => {
      const ligado = campo.checked;
      if (cargo === "admin") {
        campo.checked = !ligado; // só muda depois de confirmar
        if (!(await confirmarAdmin(nome, ligado))) return;
      }
      campo.disabled = true;
      try {
        await pedir("/api/admin/cargo", { nome, cargo, ligado });
        campo.checked = ligado;
        avisar(recadoDeCargo(nome, cargo, ligado, atual.mesas), 5000);
      } catch (x) {
        campo.checked = !ligado;
        avisar(x.message, 6000);
      } finally {
        campo.disabled = false;
        if (paginaAberta === "admin") carregarContas();
      }
    });
    return { caixa, campo };
  };
  const mestre = marca("mestre", "Mestre");
  const admin = marca("admin", "Admin");
  const senha = criar("button", "botao-secundario", "Senha nova");
  senha.type = "button";
  senha.setAttribute("aria-label", `Senha nova para ${nome}`);
  senha.addEventListener("click", () => abrirDialogoLink(nome));

  const acoes = criar("div", "admin-acoes");
  acoes.append(mestre.caixa, admin.caixa, senha);
  el.append(quem, acoes);

  let atual = { mesas: 0 };
  return {
    el,
    atualizar(c) {
      atual = c;
      const eu = c.nome === estado.usuario?.nome;
      detalhe.textContent = [c.principal ? "conta principal" : null, eu ? "você" : null, `desde ${fmtData.format(new Date(c.criado))}`, c.mesas ? `${c.mesas} ${c.mesas > 1 ? "campanhas" : "campanha"}` : null].filter(Boolean).join(" · ");
      mestre.campo.checked = c.mestre;
      admin.campo.checked = c.admin;
      admin.campo.disabled = c.principal;
      admin.caixa.title = c.principal ? "A conta principal do site sempre é admin" : "";
      // A própria senha se troca no perfil. A da conta principal, só o dono do site recupera.
      senha.disabled = eu || c.principal;
      senha.title = eu ? "Troque a sua no perfil" : c.principal ? "Só o dono do site recupera essa senha" : "";
    },
  };
}

function recadoDeCargo(nome, cargo, ligado, mesas) {
  if (cargo === "admin") return ligado ? `${nome} agora é admin.` : `${nome} não é mais admin.`;
  if (ligado) return `${nome} agora pode criar campanhas.`;
  return `${nome} não cria mais campanhas.${mesas ? " As que já tem continuam funcionando." : ""}`;
}

function confirmarAdmin(nome, ligado) {
  const dialogo = $("#dialogo-cargo");
  $("#cargo-titulo").textContent = ligado ? "Tornar admin" : "Tirar admin";
  $("#cargo-texto").textContent = ligado
    ? `${nome} vai poder remover contas, apagar mensagens, dar e tirar tags e gerar senha nova para outras pessoas. Faça isso só com quem você confia.`
    : nome === estado.usuario?.nome
      ? "Você perde o acesso a esta página na hora. Para voltar, outro admin precisa devolver a tag."
      : `${nome} perde o acesso à administração na hora. A conta continua normal.`;
  $("#cargo-trocar").textContent = ligado ? "Tornar admin" : "Tirar admin";
  $("#cargo-trocar").classList.toggle("botao-perigo", !ligado);
  dialogo.returnValue = "";
  dialogo.showModal();
  return new Promise((r) => dialogo.addEventListener("close", () => r(dialogo.returnValue === "trocar"), { once: true }));
}

function filtrarContas() {
  const simples = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const busca = simples($("#admin-busca").value.trim());
  let n = 0;
  for (const [nome, linha] of linhasDeConta) {
    linha.el.hidden = !simples(nome).includes(busca);
    if (!linha.el.hidden) n++;
  }
  $("#admin-estado").textContent = !n ? "Ninguém com esse nome." : `${n} ${n > 1 ? "contas" : "conta"}`;
}
$("#admin-busca").addEventListener("input", filtrarContas);

/* ---------- Trocar senha ---------- */

$("#form-senha").addEventListener("submit", async (e) => {
  e.preventDefault();
  const atual = $("#senha-atual").value;
  const nova = $("#senha-nova").value;
  const erro = $("#senha-erro");
  erro.textContent = "";
  if (!atual) return void (erro.textContent = "Digite sua senha atual.");
  if ([...nova].length < 8) return void (erro.textContent = "A senha nova precisa ter pelo menos 8 caracteres.");
  if (nova !== $("#senha-repetida").value) return void (erro.textContent = "As senhas novas não são iguais.");

  const botao = $("#senha-salvar");
  botao.disabled = true;
  try {
    const r = await fetch("/api/senha", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${estado.token}` },
      body: JSON.stringify({ atual, nova }),
    });
    const dados = await r.json().catch(() => ({}));
    if (!r.ok) {
      erro.textContent = dados.erro || "Não foi possível trocar a senha agora. Tente de novo.";
      return;
    }
    $("#form-senha").reset();
    $("#senha-usuario").value = estado.usuario.nome;
    avisar("Senha trocada. Os outros aparelhos foram desconectados.");
  } catch {
    erro.textContent = "Não consegui falar com o servidor. Verifique sua internet.";
  } finally {
    botao.disabled = false;
  }
});

/* ---------- E-mail de recuperação ---------- */

async function renderEmail() {
  const recado = $("#email-estado");
  try {
    const r = await fetch("/api/email", { headers: { Authorization: `Bearer ${estado.token}` } });
    if (!r.ok) throw new Error();
    const { email, pendente } = await r.json();
    recado.textContent = pendente
      ? `Falta confirmar ${pendente} pelo link do e-mail. Se não chegou, salve de novo.${email ? ` Até lá vale ${email}.` : ""}`
      : email ? `Confirmado: ${email}` : "Sua conta ainda não tem e-mail. Coloque um, ou guarde um código de recuperação.";
    if (!$("#email-novo").value) $("#email-novo").value = pendente || email || "";
  } catch {
    recado.textContent = "Não consegui ver seu e-mail agora.";
  }
}

$("#form-email").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("#email-novo").value.trim();
  const senha = $("#email-senha").value;
  const erro = $("#email-erro");
  erro.textContent = "";
  if (!email) return void (erro.textContent = "Digite o e-mail.");
  if (!senha) return void (erro.textContent = "Digite sua senha atual.");
  const botao = $("#email-salvar");
  botao.disabled = true;
  try {
    await pedir("/api/email", { email, senha });
    $("#email-senha").value = "";
    avisar(`Mandamos um link de confirmação para ${email}.`, 7000);
  } catch (x) {
    erro.textContent = x.message;
  } finally {
    botao.disabled = false;
    renderEmail();
  }
});

/** Link de confirmação aberto. Pode ser em outro aparelho, sem ninguém na conta. */
async function confirmarEmail(codigo) {
  try {
    await pedir("/api/email/confirmar", { codigo });
    avisar("E-mail confirmado. Se esquecer a senha, o link vai para ele.", 8000);
    if (paginaAberta === "perfil") renderEmail();
  } catch (x) {
    avisar(x.message, 8000);
  }
}

function renderEu() {
  const u = estado.usuario;
  const caixa = $("#eu");
  const info = criar("div", "eu-info");
  info.append(criar("div", "eu-nome", u.nome), criar("div", "eu-status", u.admin ? "Admin · online" : "Online"));
  const perfil = criar("button", "eu-perfil");
  perfil.type = "button";
  perfil.title = "Abrir meu perfil";
  perfil.append(avatar(u.nome, true, true), info);
  perfil.addEventListener("click", () => {
    location.hash = "perfil";
    fecharPaineis();
  });
  const botao = criar("button", "botao-icone");
  botao.type = "button";
  botao.title = "Sair";
  botao.setAttribute("aria-label", "Sair da conta");
  botao.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M10 17v-3H3v-4h7V7l5 5zm2-14h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7v-2h7V5h-7z"/></svg>';
  botao.addEventListener("click", sair);
  caixa.replaceChildren(perfil, botao);
  $("#abrir-admin").hidden = !u.admin;
  marcarPaginaAtual();
  renderSalas();
}

/* ---------- Painéis no celular e tablet ---------- */

function fecharPaineis() {
  $("#app").classList.remove("lateral-aberta", "membros-aberto");
  $("#veu").hidden = true;
}

$("#abrir-lateral").addEventListener("click", () => {
  $("#app").classList.add("lateral-aberta");
  $("#veu").hidden = false;
});

$("#abrir-membros").addEventListener("click", () => {
  const app = $("#app");
  if (membrosFlutuantes()) {
    app.classList.add("membros-aberto");
    $("#veu").hidden = false;
  } else {
    const oculto = app.classList.toggle("membros-oculto");
    $("#abrir-membros").setAttribute("aria-pressed", String(!oculto));
  }
});

$("#veu").addEventListener("click", fecharPaineis);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") fecharPaineis();
});

/* ---------- Início ---------- */

const [, acaoDoLink, codigoNoEndereco = ""] = location.hash.match(/^#(recuperar|confirmar)(?:=([\w-]+))?/) || [];
if (acaoDoLink) history.replaceState(null, "", location.pathname); // o código não fica no histórico
if (acaoDoLink === "recuperar") {
  codigoDoLink = codigoNoEndereco;
  mostrarEntrada();
  telaDoCartao(codigoDoLink ? "recuperar" : "pedir");
} else if (estado.token) mostrarApp();
else mostrarEntrada();

if (acaoDoLink === "confirmar") confirmarEmail(codigoNoEndereco);
