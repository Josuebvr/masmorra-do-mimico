/* A ligação com a mesa. Guarda o que o servidor manda e avisa as telas quando algo muda.
   O mestre tem todos os documentos em `docs`. O jogador tem só a `visao` dele. */

import { avisar } from "./base.js";

const ERROS = {
  sessao_invalida: "Sua sessão expirou. Entre de novo.",
  sem_acesso: "Você não faz parte desta mesa. Peça um convite ao mestre.",
  mesa_apagada: "Esta mesa foi apagada.",
  fora_da_mesa: "Você foi retirado desta mesa.",
  sem_permissao: "Isso não é com você.",
  devagar: "Calma! Você está indo rápido demais.",
  mensagem_invalida: "O texto está vazio ou é grande demais.",
  dados_invalidos: "Não entendi os dados. Escreva algo como 2d6+3.",
  na_nevoa: "Ainda não dá para ir até lá: a névoa cobre esse lugar e é o mestre quem abre.",
  fora_da_vez: "Em combate, espere a sua vez.",
  sem_alvo: "Escolha um alvo primeiro.",
  longe: "Longe demais. Chegue mais perto com a sua peça.",
  sem_peca: "A sua peça não está neste mapa.",
  caido: "Caído a 0 PV não dá para fazer isso.",
  ja_aberto: "Já está aberto, e não sobrou nada.",
  sem_ferramentas: "Faltam ferramentas de ladrão na bolsa.",
  nao_cede: "Isto não cede de jeito nenhum. Deve haver uma chave, ou outro caminho.",
  sem_uso: "Sem usos agora. Volta com descanso.",
  caido_nao_age: "Quem está caído não pode agir.",
  sem_reacao: "A reação desta rodada já foi usada.",
  sem_acao: "A ação deste turno já foi usada.",
  sem_bonus: "A ação bônus deste turno já foi usada.",
  bonus_depois: "O golpe da outra mão vem depois de atacar com a ação.",
  um_alvo: "Um golpe de arma acerta um alvo só.",
  longe_demais: "O alvo está longe demais para isso. Chegue mais perto.",
  parede_no_meio: "Há uma parede entre vocês.",
  fora_da_luta: "Essa pessoa não está na luta.",
  surto_sem_magia: "A ação do Surto não serve para conjurar magia.",
  furtivo_depois: "O Ataque Furtivo soma em quem você acabou de acertar, uma vez por turno.",
  nao_esta_na_ficha: "Isso não está na ficha.",
  cura_sem_fonte: "Para curar, use uma poção da bolsa, uma magia ou um poder.",
  so_o_mestre_muda: "Isso é o mestre quem muda.",
  so_o_mestre_da: "Itens e dinheiro novos vêm do mestre, da loja ou de um baú.",
  so_na_loja: "Para vender, é preciso uma loja aberta.",
  so_o_mestre_libera: "Só o mestre pode liberar.",
  teste_na_vez: "O teste contra a morte sai sozinho quando chega a sua vez.",
  espera_o_mestre: "O teste já foi feito. O próximo, só quando o mestre liberar.",
  ja_rolou: "A iniciativa já foi rolada.",
  esta_morto: "Quem morreu não volta com cura comum.",
  vida_cheia: "A vida já está cheia.",
  ja_andou: "Não dá para desfazer a corrida: você já usou esse deslocamento.",
  nada_para_desfazer: "Não há nada para desfazer.",
  ja_tentou: "Já tentou neste turno. Tente de novo no próximo.",
  arrombada: "A porta foi arrombada e não fecha mais.",
  sem_espaco: "Não sobrou espaço de magia para isso.",
  um_espaco_por_turno: "Só dá para gastar um espaço de magia por turno. Truques ainda valem.",
  ritual_na_luta: "Ritual leva 10 minutos: não dá no meio da luta.",
  ja_acabou: "Essa magia já acabou. Conjure de novo.",
  nao_conjura: "Assim não dá para conjurar.",
  sem_magia: "Essa magia não está mais na ficha.",
  parede: "Há uma parede no caminho.",
  porta_fechada: "Há uma porta fechada no caminho. Clique nela para abrir.",
  sem_descanso_curto: "Já foram dois descansos curtos. O próximo só depois de um descanso longo.",
  so_no_descanso: "Os dados de vida rolam sozinhos no descanso curto.",
  sem_deslocamento: "Não dá para ir tão longe neste turno. Correr aumenta o quanto dá para andar.",
  casa_ocupada: "Já tem alguém nessa casa. Pare numa ao lado.",
  movimento_travado: "O mestre está movendo as peças agora.",
  sem_combate: "Não há combate em andamento.",
  sem_recurso: "Não dá para fazer isso agora.",
  sem_dinheiro: "O dinheiro da bolsa não chega para isso.",
  loja_fechada: "A loja fechou.",
  sem_estoque: "Acabou. Alguém levou antes.",
  preco_mudou: "O preço mudou. Veja de novo na loja.",
  bolsa_cheia: "A bolsa já tem itens demais. Tire alguma coisa antes.",
  inexistente: "Isso não existe mais.",
  sala_cheia: "A voz está cheia (máximo de 8 pessoas).",
  so_olhando: "Você está só olhando a tela deste jogador.",
  grande_demais: "Isso é grande demais para enviar.",
  pedido_invalido: "Algo deu errado. Recarregue a página.",
};
/** O que o mestre pode deixar passar. */
const LIBERAVEIS = new Set(["caido_nao_age", "sem_reacao", "sem_acao", "sem_bonus", "bonus_depois", "um_alvo", "longe_demais", "parede_no_meio", "fora_da_vez", "surto_sem_magia", "furtivo_depois", "sem_uso"]);
const FINAIS = ["sessao_invalida", "sem_acesso", "mesa_apagada", "fora_da_mesa"];

export const token = () => localStorage.getItem("mdm-token");
export const mesa = {
  id: null, eu: null, nome: "", mestre: false, ver: null, dono: "", conexao: null,
  jogadores: [], online: new Set(), espaco: null, acerto: 0,
  docs: new Map(), visao: {}, mensagens: [], fim: false, voz: [], ultima: null,
};

const ouvintes = new Map();
export function ouvir(evento, f) {
  if (!ouvintes.has(evento)) ouvintes.set(evento, new Set());
  ouvintes.get(evento).add(f);
  return () => ouvintes.get(evento).delete(f);
}
export const emitir = (evento, dado) => ouvintes.get(evento)?.forEach((f) => f(dado));

/** Relógio do servidor: é o que mantém a música no mesmo ponto para todos. */
export const agora = () => Date.now() + mesa.acerto;

/* ---------- Pedidos por HTTP ---------- */

export async function api(metodo, caminho, corpo, cru = false) {
  const r = await fetch(caminho, {
    method: metodo,
    headers: { ...(token() && { Authorization: `Bearer ${token()}` }), ...(corpo && !cru && { "Content-Type": "application/json" }) },
    body: cru ? corpo : corpo && JSON.stringify(corpo),
  }).catch(() => { throw new Error("Não consegui falar com o servidor. Verifique sua internet."); });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(dados.erro || "Algo deu errado. Tente de novo."), { status: r.status });
  return dados;
}

/* ---------- Conexão ---------- */

let ws = null, tentativas = 0, encerrada = false;

export function conectar(id, ver) {
  [mesa.id, mesa.ver, encerrada] = [id, ver || null, false];
  const s = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws/mesa/${id}`);
  ws = s;
  s.onopen = () => s.send(JSON.stringify({ tipo: "autenticar", token: token() || "", ver: mesa.ver }));
  s.onmessage = (e) => {
    if (ws !== s || e.data === "pong") return;
    tratar(JSON.parse(e.data));
  };
  s.onclose = () => {
    if (ws !== s) return;
    ws = null;
    if (encerrada) return;
    emitir("conexao", false);
    setTimeout(() => !encerrada && !ws && conectar(mesa.id, mesa.ver), Math.min(20000, 800 * 2 ** tentativas++));
  };
}
export function desconectar() {
  encerrada = true;
  ws?.close();
  ws = null;
}
let barrado = null; // o último golpe ou magia do mestre, para o “Permitir mesmo assim”
export function enviar(pedido) {
  if (ws?.readyState !== WebSocket.OPEN) {
    avisar("Sem conexão no momento. Tente de novo em alguns segundos.");
    return false;
  }
  ws.send(JSON.stringify(pedido));
  if (!["digitando", "apontar", "mover"].includes(pedido.tipo)) barrado = mesa.mestre && (pedido.tipo === "atacar" || pedido.acao === "conjurar") ? pedido : null;
  return true;
}
// Respondido pela Cloudflare sem acordar o servidor.
setInterval(() => ws?.readyState === WebSocket.OPEN && ws.send("ping"), 25000);

function tratar(ev) {
  switch (ev.tipo) {
    case "pronto":
      tentativas = 0;
      Object.assign(mesa, {
        eu: ev.nome, nome: ev.mesa.nome, dono: ev.mesa.mestre, mestre: ev.mestre && !ev.ver, ver: ev.ver, conexao: ev.conexao,
        jogadores: ev.jogadores, online: new Set(ev.online), espaco: ev.espaco, acerto: ev.agora - Date.now(),
        mensagens: ev.mensagens.lista, fim: ev.mensagens.fim, voz: ev.voz, visao: ev.visao || {}, ultima: ev.ultima ?? null,
      });
      mesa.docs = new Map();
      for (const d of ev.docs || []) guardar(d.tipo, d.id, d.corpo);
      emitir("conexao", true);
      emitir("pronto");
      break;
    case "docs": {
      const tipos = new Set();
      for (const d of ev.docs) { guardar(d.tipo, d.id, d.corpo); tipos.add(d.tipo); confirmar(d.tipo, d.id); }
      emitir("docs", tipos);
      break;
    }
    case "visao":
      Object.assign(mesa.visao, ev.visao);
      emitir("visao", new Set(Object.keys(ev.visao)));
      break;
    case "mensagem":
      mesa.mensagens.push(ev.mensagem);
      emitir("mensagem", ev.mensagem);
      break;
    case "historico": {
      const ja = new Set(mesa.mensagens.map((m) => m.id));
      mesa.mensagens.unshift(...ev.lista.filter((m) => !ja.has(m.id)));
      mesa.fim = ev.fim;
      emitir("historico");
      break;
    }
    case "mensagem_apagada":
      mesa.mensagens = mesa.mensagens.filter((m) => m.id !== ev.id);
      emitir("historico");
      break;
    case "presenca":
      mesa.online = new Set(ev.online);
      mesa.jogadores = ev.jogadores;
      emitir("presenca");
      break;
    case "voz_estado":
      mesa.voz = ev.participantes;
      emitir("voz_estado");
      break;
    case "ultima":
      mesa.ultima = ev.nome ?? null;
      emitir("ultima");
      break;
    case "aviso":
      avisar(ev.texto, 7000);
      break;
    case "erro":
      if (FINAIS.includes(ev.codigo)) {
        desconectar();
        if (ev.codigo === "sessao_invalida") localStorage.removeItem("mdm-token");
        emitir("fora", ERROS[ev.codigo]);
      } else {
        const pedido = barrado && !barrado.mesmo_assim && LIBERAVEIS.has(ev.codigo) ? barrado : null;
        voltarAtras();
        if (pedido) avisar(ERROS[ev.codigo], 10000, ["Permitir mesmo assim", () => enviar({ ...pedido, mesmo_assim: true })]);
        else avisar(ERROS[ev.codigo] || "Algo deu errado.", 4500);
        emitir("erro", ev.codigo);
      }
      break;
    default:
      emitir(ev.tipo, ev);
  }
}

/* ---------- Documentos (só o mestre) ---------- */

function guardar(tipo, id, corpo) {
  if (!mesa.docs.has(tipo)) mesa.docs.set(tipo, new Map());
  if (corpo == null) mesa.docs.get(tipo).delete(id);
  else mesa.docs.get(tipo).set(id, corpo);
}
export const doc = (tipo, id) => mesa.docs.get(tipo)?.get(id);
/** Todos de um tipo, já com o número em `id`, em ordem alfabética ou pela função dada. */
export function todos(tipo, ordem = (a, b) => (a.ordem ?? 0) - (b.ordem ?? 0) || (a.nome || a.titulo || "").localeCompare(b.nome || b.titulo || "", "pt-BR", { numeric: true })) {
  return [...(mesa.docs.get(tipo) || [])].map(([id, c]) => ({ ...c, id })).sort(ordem);
}
/** Muda só os campos dados. A tela responde na hora; o servidor confirma depois. */
export function gravar(tipo, id, campos) {
  return gravarVarios([{ doc: tipo, id, campos }]);
}
/* A tela muda antes da resposta. Se o servidor recusa, volta ao que era. */
let porConfirmar = [];
const guardarAntes = (alvos) => porConfirmar.push({ quando: Date.now(), antes: alvos.map(([t, id]) => [t, id, doc(t, id)]) });
const confirmar = (t, id) => { const i = porConfirmar.findIndex((x) => x.antes.some((a) => a[0] === t && a[1] === id)); if (i >= 0) porConfirmar.splice(i, 1); };
function voltarAtras() {
  const x = porConfirmar.filter((p) => Date.now() - p.quando < 5000)[0];
  porConfirmar = [];
  if (!x) return;
  for (const [t, id, antes] of x.antes) guardar(t, id, antes);
  emitir("docs", new Set(x.antes.map((a) => a[0])));
}
export function gravarVarios(docs) {
  if (!enviar({ tipo: "gravar", docs })) return false;
  guardarAntes(docs.map((d) => [d.doc, d.id]));
  for (const d of docs) guardar(d.doc, d.id, { ...doc(d.doc, d.id), ...d.campos });
  emitir("docs", new Set(docs.map((d) => d.doc)));
  return true;
}
export function remover(...alvos) {
  if (!enviar({ tipo: "remover", docs: alvos.map(([doc, id]) => ({ doc, id })) })) return;
  guardarAntes(alvos);
  alvos.forEach(([t, id]) => guardar(t, id, null));
  emitir("docs", new Set(alvos.map((a) => a[0])));
}
