/* Voz da mesa. O áudio vai direto de navegador para navegador (WebRTC); o servidor só
   ajuda cada par a se encontrar. Dá para falar com todos ou com uma pessoa só. */

import { emitir, enviar, mesa, ouvir } from "./conexao.js";
import { avisar, botaoIcone, campo, corDe, dialogo, h, opcoes } from "./base.js";

const ICE = [{ urls: "stun:stun.cloudflare.com:3478" }, { urls: "stun:stun.l.google.com:19302" }];
const LIMIAR_FALA = 0.02, SEGURAR_MS = 350, SILENCIO_TOTAL = 0.00001, AVISAR_SILENCIO_MS = 8000;

export const voz = {
  dentro: false, querer: false, microfone: null, mudo: false, surdo: false, semSom: false,
  so: null, // falando só com esta pessoa
  pares: new Map(), volumes: JSON.parse(localStorage.getItem("mdm-volumes") || "{}"),
};
const medidores = new Map(), falando = new Set();
let contexto = null, laco = null, painelNivel = null, abrindo = false;

const abrirMicrofone = (id) =>
  navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(id && { deviceId: { ideal: id } }) } });
const mudou = () => emitir("voz_estado");
const trilha = () => voz.microfone?.getAudioTracks()[0] || null;

export async function entrar() {
  if (voz.dentro || abrindo) return;
  if (!navigator.mediaDevices?.getUserMedia) return avisar("Seu navegador não permite chamadas de voz.");
  abrindo = true;
  try {
    voz.microfone ??= await abrirMicrofone(localStorage.getItem("mdm-microfone"));
  } catch {
    return avisar("Não consegui acessar seu microfone. Libere a permissão no navegador e tente de novo.", 6000);
  } finally {
    abrindo = false;
  }
  voz.querer = true;
  aplicar();
  enviar({ tipo: "entrar_voz" });
}
export function sair() {
  if (voz.dentro) enviar({ tipo: "sair_voz" });
  encerrar();
}
function encerrar() {
  [...voz.pares.keys()].forEach(fecharPar);
  voz.microfone?.getTracks().forEach((t) => t.stop());
  [...medidores.keys()].forEach(pararMedidor);
  Object.assign(voz, { dentro: false, querer: false, microfone: null, semSom: false, so: null });
  mudou();
}

function aplicar() {
  const mudo = voz.mudo || voz.surdo;
  if (trilha()) trilha().enabled = !mudo;
  for (const par of voz.pares.values()) {
    par.audio.muted = voz.surdo;
    par.audio.volume = voz.volumes[par.nome] ?? 1;
    // Quem não é o escolhido deixa de receber o som, em vez de receber silêncio.
    const manda = !voz.so || voz.so === par.nome ? trilha() : null;
    if (par.envio && par.envio.track !== manda) par.envio.replaceTrack(manda).catch(() => {});
  }
  mudou();
}

ouvir("pronto", () => {
  // Depois de uma queda, a conexão nova ainda não está na voz: entra de novo.
  [...voz.pares.keys()].forEach(fecharPar);
  [...medidores.keys()].forEach(pararMedidor);
  voz.dentro = false;
  if (voz.querer && voz.microfone) enviar({ tipo: "entrar_voz" });
});
// Sem lugar, o microfone não fica aberto à toa.
ouvir("erro", (codigo) => codigo === "sala_cheia" && encerrar());
ouvir("voz_entrou", (ev) => {
  voz.dentro = true;
  medir(mesa.conexao, voz.microfone);
  ev.participantes.forEach((p) => criarPar(p, true));
  mudou();
});
ouvir("voz_estado", () => {
  if (!voz.dentro) return;
  const presentes = new Set(mesa.voz.map((p) => p.conexao));
  for (const c of [...voz.pares.keys()]) if (!presentes.has(c)) fecharPar(c);
  if (voz.so && !mesa.voz.some((p) => p.nome === voz.so)) { voz.so = null; aplicar(); }
});
ouvir("sinal", async (ev) => {
  if (!voz.dentro || !voz.microfone) return;
  const { descricao, candidato } = ev.dados || {};
  let par = voz.pares.get(ev.de);
  if (!par) {
    if (descricao?.type !== "offer") return;
    par = criarPar({ conexao: ev.de, nome: ev.nome }, false);
  }
  const { pc } = par;
  try {
    if (descricao) {
      await pc.setRemoteDescription(descricao);
      for (const c of par.pendentes.splice(0)) await pc.addIceCandidate(c);
      if (descricao.type === "offer") {
        await pc.setLocalDescription(await pc.createAnswer());
        enviar({ tipo: "sinal", para: ev.de, dados: { descricao: pc.localDescription } });
      }
    } else if (candidato) {
      if (pc.remoteDescription) await pc.addIceCandidate(candidato);
      else par.pendentes.push(candidato);
    }
  } catch (e) { console.warn("Erro na negociação de voz", e); }
});

function criarPar(p, iniciar) {
  if (voz.pares.has(p.conexao)) return voz.pares.get(p.conexao);
  const pc = new RTCPeerConnection({ iceServers: ICE });
  const audio = new Audio();
  audio.autoplay = true;
  const par = { pc, nome: p.nome, audio, pendentes: [], envio: pc.addTrack(trilha(), voz.microfone) };
  voz.pares.set(p.conexao, par);
  const oferecer = async () => {
    await pc.setLocalDescription(await pc.createOffer({ iceRestart: pc.connectionState === "failed" }));
    enviar({ tipo: "sinal", para: p.conexao, dados: { descricao: pc.localDescription } });
  };
  pc.onicecandidate = (e) => e.candidate && enviar({ tipo: "sinal", para: p.conexao, dados: { candidato: e.candidate } });
  pc.ontrack = (e) => {
    audio.srcObject = e.streams[0];
    audio.play().catch(() => {});
    medir(p.conexao, e.streams[0]);
    aplicar();
  };
  pc.onconnectionstatechange = () => {
    // Quem ligou é quem tenta de novo: os dois ao mesmo tempo se atrapalhariam.
    if (pc.connectionState === "failed" && iniciar) oferecer().catch(() => {});
    mudou();
  };
  if (iniciar) oferecer().catch((e) => console.warn("Não consegui iniciar a chamada", e));
  aplicar();
  return par;
}
function fecharPar(conexao) {
  const par = voz.pares.get(conexao);
  if (!par) return;
  par.pc.close();
  par.audio.srcObject = null;
  voz.pares.delete(conexao);
  pararMedidor(conexao);
}

/* ---------- Quem está falando ---------- */

function medir(chave, stream) {
  if (!chave || !stream || medidores.has(chave)) return;
  contexto ??= new AudioContext();
  contexto.resume();
  const fonte = contexto.createMediaStreamSource(stream), analisador = contexto.createAnalyser();
  analisador.fftSize = 512;
  fonte.connect(analisador);
  medidores.set(chave, { fonte, analisador, dados: new Float32Array(512), fala: 0, som: Date.now() });
  laco ??= setInterval(niveis, 100);
}
function pararMedidor(chave) {
  medidores.get(chave)?.fonte.disconnect();
  medidores.delete(chave);
  falando.delete(chave);
  if (!medidores.size) { clearInterval(laco); laco = null; }
}
function niveis() {
  const t = Date.now();
  for (const [chave, m] of medidores) {
    m.analisador.getFloatTimeDomainData(m.dados);
    const nivel = Math.sqrt(m.dados.reduce((s, x) => s + x * x, 0) / m.dados.length);
    const meu = chave === mesa.conexao, calado = meu && (voz.mudo || voz.surdo);
    if (nivel > LIMIAR_FALA && !calado) m.fala = t;
    if (meu) {
      // Microfone de verdade sempre capta algum ruído: silêncio total é aparelho errado ou desligado.
      if (calado || nivel > SILENCIO_TOTAL) m.som = t;
      const semSom = t - m.som > AVISAR_SILENCIO_MS;
      if (semSom && !voz.semSom) avisar("Não chega nenhum som do seu microfone. Escolha outro na engrenagem da voz.", 6000);
      if (semSom !== voz.semSom) { voz.semSom = semSom; mudou(); }
      if (painelNivel) painelNivel.value = Math.min(1, nivel * 6);
    }
    const fala = t - m.fala < SEGURAR_MS;
    if (fala !== falando.has(chave)) {
      falando[fala ? "add" : "delete"](chave);
      document.querySelectorAll(`[data-voz="${chave}"]`).forEach((el) => el.classList.toggle("falando", fala));
    }
  }
}

async function ajustes() {
  const lista = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput");
  await dialogo("Microfone", (fechar) => {
    painelNivel = h("meter", { min: 0, max: 1, value: 0 });
    return [
      campo("Qual usar", h("select", {
        valor: trilha()?.getSettings().deviceId || "",
        onchange: async (e) => {
          try {
            const novo = await abrirMicrofone(e.target.value);
            localStorage.setItem("mdm-microfone", e.target.value);
            voz.microfone?.getTracks().forEach((t) => t.stop());
            voz.microfone = novo;
            pararMedidor(mesa.conexao);
            medir(mesa.conexao, novo);
            aplicar();
          } catch { avisar("Não consegui abrir esse microfone."); }
        },
      }, opcoes(lista.map((d, i) => [d.deviceId, d.label || `Microfone ${i + 1}`])))),
      campo("Volume captado", painelNivel),
      h("p", { classe: "dica" }, "Fale alguma coisa: a barra precisa se mexer."),
      h("div", { classe: "dialogo-botoes" }, h("button", { type: "button", classe: "botao principal", onclick: () => fechar() }, "Pronto")),
    ];
  });
  painelNivel = null;
}

/* ---------- Painel ---------- */

export function painelVoz() {
  if (mesa.ver) return null;
  const estados = [...voz.pares.values()].map((p) => p.pc.connectionState);
  const [estado, texto] = !voz.dentro ? ["fora", mesa.voz.length ? `${mesa.voz.length} na voz` : "Voz"]
    : estados.includes("failed") ? ["ruim", "Problema na conexão"]
    : estados.some((e) => e === "new" || e === "connecting") ? ["meio", "Conectando…"]
    : voz.semSom ? ["meio", "Microfone sem som"]
    : voz.so ? ["so", `Só ${voz.so} ouve você`] : ["ok", "Voz conectada"];
  const mudo = voz.mudo || voz.surdo;
  return h("section", { classe: "voz", "aria-label": "Voz" },
    h("div", { classe: "voz-topo" },
      h("span", { classe: "voz-estado", "data-estado": estado }, texto),
      voz.dentro ? [
        botaoIcone(mudo ? "semMic" : "mic", mudo ? "Ligar microfone" : "Desligar microfone", () => { voz.mudo = !mudo; voz.surdo = false; aplicar(); }, { classe: mudo ? "alerta" : "" }),
        botaoIcone(voz.surdo ? "semFone" : "fone", voz.surdo ? "Ligar o som" : "Desligar o som", () => { voz.surdo = !voz.surdo; aplicar(); }, { classe: voz.surdo ? "alerta" : "" }),
        botaoIcone("engrenagem", "Escolher microfone", ajustes),
        botaoIcone("desligar", "Sair da voz", sair, { classe: "alerta" }),
      ] : h("button", { type: "button", classe: "botao principal pequeno", onclick: entrar }, "Entrar na voz")),
    mesa.voz.length > 0 && h("ul", { classe: "voz-lista" }, mesa.voz.map((p) => {
      const eu = p.conexao === mesa.conexao;
      return h("li", { chave: p.conexao, "data-voz": p.conexao, classe: "voz-pessoa" + (falando.has(p.conexao) ? " falando" : "") },
        h("span", { classe: "rosto mini", estilo: { "--cor": corDe(p.nome) } }, [...p.nome][0]),
        h("span", { classe: "voz-nome" }, p.nome, p.mestre && h("small", null, " mestre")),
        voz.dentro && !eu && [
          h("input", {
            type: "range", min: 0, max: 1, step: 0.05, valor: voz.volumes[p.nome] ?? 1, title: `Volume de ${p.nome}`, "aria-label": `Volume de ${p.nome}`,
            oninput: (e) => { voz.volumes[p.nome] = +e.target.value; localStorage.setItem("mdm-volumes", JSON.stringify(voz.volumes)); for (const x of voz.pares.values()) if (x.nome === p.nome) x.audio.volume = +e.target.value; },
          }),
          h("button", {
            type: "button", classe: "botao pequeno", "aria-pressed": String(voz.so === p.nome), title: "Só esta pessoa ouve você",
            onclick: () => { voz.so = voz.so === p.nome ? null : p.nome; aplicar(); },
          }, voz.so === p.nome ? "Voltar a todos" : "Falar só com"),
        ]);
    })));
}
