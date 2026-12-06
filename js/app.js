import * as truco from './games/truco.js?v=31';
import * as trucoUi from './games/truco-ui.js?v=31';
import * as fdp from './games/fdp.js?v=31';
import * as fdpUi from './games/fdp-ui.js?v=31';
import * as cacheta from './games/cacheta.js?v=31';
import * as cachetaUi from './games/cacheta-ui.js?v=31';
import * as canastra from './games/canastra.js?v=31';
import * as canastraUi from './games/canastra-ui.js?v=31';
import * as mau from './games/mau.js?v=31';
import * as mauUi from './games/mau-ui.js?v=31';
import * as poker from './games/poker.js?v=31';
import * as pokerUi from './games/poker-ui.js?v=31';
import * as escopa from './games/escopa.js?v=31';
import * as escopaUi from './games/escopa-ui.js?v=31';
import * as blackjack from './games/blackjack.js?v=31';
import * as blackjackUi from './games/blackjack-ui.js?v=31';
import * as roubamonte from './games/roubamonte.js?v=31';
import * as roubamonteUi from './games/roubamonte-ui.js?v=31';
import * as vinteum from './games/vinteum.js?v=31';
import * as vinteumUi from './games/vinteum-ui.js?v=31';
import { mudo, alternarMudo } from './som.js?v=31';

// Para adicionar um jogo: criar o motor (novo, agir, quem, bot, vista, proxima) e a UI (desenhar) e registrar aqui.
const JOGOS = { truco: { ...truco, ui: trucoUi }, fdp: { ...fdp, ui: fdpUi }, cacheta: { ...cacheta, ui: cachetaUi }, canastra: { ...canastra, ui: canastraUi }, mau: { ...mau, ui: mauUi },
  // Hold'em e Omaha compartilham o motor; só muda o formato escolhido ao criar o estado
  holdem: { ...poker, id: 'holdem', nome: "Poker Texas Hold'em", novo: (n, o) => poker.novo(n, o, 'holdem'), ui: pokerUi },
  omaha: { ...poker, id: 'omaha', nome: 'Poker Omaha', novo: (n, o) => poker.novo(n, o, 'omaha'), ui: pokerUi },
  escopa: { ...escopa, ui: escopaUi },
  blackjack: { ...blackjack, ui: blackjackUi },
  roubamonte: { ...roubamonte, ui: roubamonteUi },
  vinteum: { ...vinteum, ui: vinteumUi },
};

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const idPeer = (codigo) => 'carteado-' + codigo;
const NOMES_BOT = ['Beto', 'Cida', 'Zé', 'Nina', 'Tião'];
const OFFLINE_MS = 3 * 60 * 1000; // igual ao ForestMon: 3 min fora e o assento vira bot
const rand = (n) => Math.floor(Math.random() * n);

let peer = null;
let sala = null; // só no anfitrião
let guest = null; // só no convidado: { codigo, nome, senha, key, conn, entrou, falhas, saindo }
let ultimo = null; // último estado exibido

// ---------- utilidades ----------
function aviso(msg) {
  const el = $('#aviso');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(aviso.t);
  aviso.t = setTimeout(() => (el.hidden = true), 4000);
}
function mostrar(tela) {
  for (const t of ['home', 'lobby', 'jogo']) $('#' + t).hidden = t !== tela;
}
const chave = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
const limpar = (n) => (String(n || '').trim().slice(0, 16) || 'Jogador');
function nomeSalvo() {
  try { return localStorage.getItem('nome') || ''; } catch { return ''; }
}

// ---------- home ----------
function preencherVagas() {
  const j = JOGOS[$('#jogo-sel').value];
  $('#vagas-sel').innerHTML = j.vagas.map((n) => `<option value="${n}">${n} jogadores</option>`).join('');
  $('#vagas-sel').value = j.vagasPadrao ?? j.vagas[0];
  // opções próprias do jogo (ex.: saldo inicial do poker)
  $('#opcoes-jogo').innerHTML = (j.opcoes ?? []).map((o) => `<label class="campo">${esc(o.rotulo)} <select data-opcao="${o.id}">${o.valores.map((v) => { const val = v?.v ?? v; return `<option value="${val}"${val === o.padrao ? ' selected' : ''}>${esc(v?.t ?? v)}</option>`; }).join('')}</select></label>`).join('');
}
function iniciarHome() {
  $('#jogo-sel').innerHTML = Object.values(JOGOS).map((j) => `<option value="${j.id}">${esc(j.nome)}</option>`).join('');
  preencherVagas();
  $('#jogo-sel').addEventListener('change', preencherVagas);
  $('#nome').value = nomeSalvo();
  const codigo = new URLSearchParams(location.search).get('sala');
  if (codigo) $('#codigo').value = codigo.toUpperCase().slice(0, 8);
  $('#nome').addEventListener('keydown', (e) => e.key === 'Enter' && codigo && entrarSala());
  $('#form-criar').addEventListener('submit', (e) => { e.preventDefault(); criarSala(); });
  $('#form-entrar').addEventListener('submit', (e) => { e.preventDefault(); entrarSala(); });
  mostrar('home');
  if (!codigo) return;
  // Link de convite: entra direto. Sem nome salvo, pede só o nome.
  $('#home').classList.add('convite');
  $('#convite').textContent = 'Você foi convidado para a sala ' + $('#codigo').value;
  if (nomeSalvo()) entrarSala();
  else $('#nome').focus();
}
function lerNome() {
  const nome = limpar($('#nome').value);
  try { localStorage.setItem('nome', nome); } catch { /* sem armazenamento: segue sem lembrar */ }
  return nome;
}

// ---------- anfitrião ----------
function criarSala(tentativa = 0) {
  const btn = $('#form-criar button');
  if (tentativa === 0) {
    if (btn.disabled) return; // clique duplo criava duas salas no ForestMon
    btn.disabled = true;
  }
  const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const codigo = Array.from({ length: 5 }, () => alfabeto[rand(alfabeto.length)]).join('');
  const nome = lerNome();
  const p = new Peer(idPeer(codigo));
  p.on('open', () => {
    peer = p;
    sala = {
      codigo, jogoId: $('#jogo-sel').value, vagas: Number($('#vagas-sel').value),
      opcoes: Object.fromEntries([...document.querySelectorAll('[data-opcao]')].map((x) => [x.dataset.opcao, Number(x.value)])),
      senha: $('#senha').value, estado: null, timer: null,
      jogadores: [{ nome, key: 'host', conn: null, bot: false }],
    };
    p.on('connection', (conn) => conn.on('data', (m) => aoReceber(conn, m)).on('close', () => aoFechar(conn)));
    sala.vigia = setInterval(vigiarOffline, 15000);
    history.replaceState(null, '', location.pathname);
    btn.disabled = false;
    sync();
  });
  p.on('error', (e) => {
    p.destroy();
    if (e.type === 'unavailable-id' && tentativa < 5) return criarSala(tentativa + 1);
    btn.disabled = false;
    aviso('Não deu para criar a sala. Verifique a conexão e tente de novo.');
  });
}

function seatDe(p) { return sala.jogadores.indexOf(p); }

function montar(seat) {
  const J = JOGOS[sala.jogoId];
  return {
    codigo: sala.codigo, jogoId: sala.jogoId, vagas: sala.vagas, opcoes: sala.opcoes, seat, comSenha: !!sala.senha,
    jogadores: sala.jogadores.map((p) => ({ nome: p.nome, bot: p.bot, offline: !!p.offline })),
    vista: sala.estado ? J.vista(sala.estado, seat) : null,
  };
}

function sync() {
  render(montar(0));
  sala.jogadores.forEach((p, i) => p.conn?.open && p.conn.send({ t: 'estado', e: montar(i) }));
}

function recusar(conn, msg, pedirSenha = false) {
  conn.send({ t: 'erro', msg, fatal: !pedirSenha, senha: pedirSenha });
  if (!pedirSenha) setTimeout(() => conn.close(), 300); // com senha, o convidado tenta de novo na mesma conexão
}

function aoReceber(conn, m) {
  if (!sala) return;
  if (m.t === 'entrar') {
    let p = sala.jogadores.find((x) => !x.bot && x.key === m.key);
    if (p) { p.conn = conn; p.offline = null; } // voltou antes dos 3 min
    else {
      if (sala.senha && m.senha !== sala.senha) {
        return recusar(conn, m.senha ? 'Senha incorreta.' : 'Esta sala tem senha.', true);
      }
      if (sala.estado) return recusar(conn, 'A partida já começou.');
      if (sala.jogadores.length >= sala.vagas) return recusar(conn, 'Sala cheia.');
      p = { nome: limpar(m.nome), key: m.key, conn, bot: false };
      sala.jogadores.push(p);
    }
    return sync();
  }
  const p = sala.jogadores.find((x) => x.conn === conn);
  if (!p) return;
  if (m.t === 'agir') aplicar(seatDe(p), m.a);
  if (m.t === 'sair') { sala.jogadores.splice(seatDe(p), 1); sync(); }
}

function aoFechar(conn) {
  const p = sala?.jogadores.find((x) => x.conn === conn);
  if (!p) return;
  p.conn = null;
  if (sala.estado) p.offline = Date.now();
  else sala.jogadores.splice(seatDe(p), 1);
  sync();
}

function vigiarOffline() {
  if (!sala?.estado) return;
  let mudou = false;
  for (const p of sala.jogadores) {
    if (p.offline && Date.now() - p.offline >= OFFLINE_MS) {
      Object.assign(p, { bot: true, offline: null, nome: '🤖 ' + p.nome });
      mudou = true;
    }
  }
  if (mudou) { sync(); andar(); }
}

function aplicar(seat, a) {
  const erro = JOGOS[sala.jogoId].agir(sala.estado, seat, a);
  if (erro) {
    if (seat === 0) aviso(erro);
    else sala.jogadores[seat].conn?.send({ t: 'erro', msg: erro });
    return;
  }
  sync();
  andar();
}

// Faz os bots jogarem e passa de mão sozinho.
function andar() {
  clearTimeout(sala.timer);
  const J = JOGOS[sala.jogoId];
  const s = sala.estado;
  if (!s || s.fase === 'fim') return;
  if (s.fase === 'fimMao') {
    sala.timer = setTimeout(() => { J.proxima(s); sync(); andar(); }, J.pausa ?? 3000);
    return;
  }
  if (J.auto?.(s)) {
    sala.timer = setTimeout(() => { J.passoAuto(s); sync(); andar(); }, J.atrasoAuto ?? 900);
    return;
  }
  const seat = J.quem(s);
  if (seat != null && sala.jogadores[seat].bot) {
    sala.timer = setTimeout(() => {
      const erro = J.agir(s, seat, J.bot(s, seat));
      if (erro) console.error('bot:', erro);
      sync();
      andar();
    }, 900 + rand(700));
  }
}

function acaoHost(a) {
  if (a === 'bot') {
    if (sala.jogadores.length >= sala.vagas) return;
    const usados = sala.jogadores.map((p) => p.nome);
    const nome = '🤖 ' + (NOMES_BOT.find((n) => !usados.includes('🤖 ' + n)) ?? 'Bot' + rand(99));
    sala.jogadores.push({ nome, key: chave(), conn: null, bot: true });
  } else if (a.startsWith('tirar:')) {
    const i = Number(a.slice(6));
    if (sala.jogadores[i]?.bot && !sala.estado) sala.jogadores.splice(i, 1);
  } else if (a === 'iniciar' || a === 'de-novo') {
    if (sala.jogadores.length !== sala.vagas) return aviso('Complete as vagas com jogadores ou bots.');
    sala.estado = JOGOS[sala.jogoId].novo(sala.vagas, sala.opcoes);
    sync();
    return andar();
  }
  sync();
}

// ---------- convidado ----------
function entrarSala() {
  if (guest) return;
  const codigo = $('#codigo').value.trim().toUpperCase();
  if (!codigo) return aviso('Digite o código da sala.');
  guest = { codigo, nome: lerNome(), senha: $('#senha-entrar').value, key: chave(), entrou: false, falhas: 0 };
  $('#form-entrar button').disabled = true;
  peer = new Peer();
  peer.on('open', conectar);
  peer.on('error', (e) => {
    if (e.type === 'peer-unavailable') return falhou();
    aviso('Erro de conexão: ' + e.type);
    sairDaSala();
  });
}

function conectar() {
  if (!guest || guest.saindo) return;
  const conn = peer.connect(idPeer(guest.codigo), { reliable: true });
  guest.conn = conn;
  conn.on('open', () => {
    guest.falhas = 0;
    conn.send({ t: 'entrar', nome: guest.nome, senha: guest.senha, key: guest.key });
  });
  conn.on('data', (m) => {
    if (m.t === 'estado') { guest.entrou = true; render(m.e); }
    if (m.t === 'erro' && m.senha) {
      pedirSenha(m.msg).then((s) => {
        if (!guest) return;
        if (s === null) return sairDaSala();
        guest.senha = s;
        conn.send({ t: 'entrar', nome: guest.nome, senha: s, key: guest.key });
      });
      return;
    }
    if (m.t === 'erro') {
      aviso(m.msg);
      if (m.fatal) sairDaSala();
    }
  });
  conn.on('close', () => guest && !guest.saindo && falhou());
}

// Telinha de senha: o link do convite nunca leva a senha.
function pedirSenha(msg) {
  const d = $('#senha-dlg');
  $('#senha-msg').textContent = msg + ' Digite a senha para entrar.';
  $('#senha-dig').value = '';
  d.returnValue = '';
  return new Promise((resolve) => {
    d.addEventListener('close', () => resolve(d.returnValue === 'ok' ? $('#senha-dig').value : null), { once: true });
    d.showModal();
    $('#senha-dig').focus();
  });
}
$('#senha-cancelar').addEventListener('click', () => $('#senha-dlg').close('cancel'));

function falhou() {
  if (!guest || guest.saindo) return;
  if (!guest.entrou) { aviso('Sala não encontrada. Confira o código.'); return sairDaSala(); }
  if (++guest.falhas > 20) { aviso('O anfitrião saiu: a partida terminou.'); return sairDaSala(); }
  $('#offline').hidden = false;
  setTimeout(conectar, 3000);
}

function enviar(m) { guest?.conn?.open && guest.conn.send(m); }

// ---------- sair ----------
function sairDaSala() {
  if (sala) { clearTimeout(sala.timer); clearInterval(sala.vigia); }
  if (guest) { guest.saindo = true; enviar({ t: 'sair' }); }
  peer?.destroy();
  peer = sala = guest = ultimo = null;
  $('#offline').hidden = true;
  $('#form-entrar button').disabled = false;
  $('#form-criar button').disabled = false;
  $('#home').classList.remove('convite');
  $('#convite').textContent = '';
  history.replaceState(null, '', location.pathname);
  mostrar('home');
}

// ---------- telas ----------
function render(e) {
  ultimo = e;
  atualizarPainel();
  $('#offline').hidden = true;
  if (e.vista) return renderJogo(e);
  renderLobby(e);
}

function linkConvite(e) { return `${location.origin}${location.pathname}?sala=${e.codigo}`; }

function renderLobby(e) {
  mostrar('lobby');
  const J = JOGOS[e.jogoId];
  const souHost = !guest;
  const lugares = Array.from({ length: e.vagas }, (_, i) => {
    const p = e.jogadores[i];
    const dupla = J.duplas && e.vagas === 4 ? `<small>Dupla ${i % 2 ? 'B' : 'A'}</small>` : '';
    if (!p) return `<li class="vago">${dupla}<span>Vaga livre</span></li>`;
    const tirar = souHost && p.bot ? `<button class="mini" data-host="tirar:${i}">Tirar</button>` : '';
    return `<li class="${i === e.seat ? 'eu' : ''}">${dupla}<span>${esc(p.nome)}${i === 0 ? ' (anfitrião)' : ''}</span>${tirar}</li>`;
  }).join('');
  const cheio = e.jogadores.length === e.vagas;
  $('#lobby').innerHTML = `
    <header><h2>${esc(J.nome)}</h2><div class="barra"><button class="mini" data-painel="ajuda">Ajuda</button><button class="mini" data-sair>Sair</button></div></header>
    <div class="codigo"><small>Código da sala${e.comSenha ? ' (com senha)' : ''}</small><b>${esc(e.codigo)}</b>
      <button data-copiar>Copiar link de convite</button></div>
    ${(J.opcoes ?? []).length ? `<p class="dica">${J.opcoes.map((o) => { const val = e.opcoes?.[o.id] ?? o.padrao; const it = o.valores.find((v) => (v?.v ?? v) === val); return `${esc(o.rotulo)}: <b>${esc(it?.t ?? val)}</b>`; }).join(' · ')}</p>` : ''}
    <ul class="lugares">${lugares}</ul>
    ${souHost
      ? `<div class="linha">${cheio ? '' : '<button data-host="bot">+ Adicionar bot</button>'}
         <button class="alto" data-host="iniciar" ${cheio ? '' : 'disabled'}>Iniciar partida</button></div>`
      : '<p class="status">Aguardando o anfitrião iniciar…</p>'}
    ${J.duplas && e.vagas === 4 ? '<p class="dica">Parceiros se sentam frente a frente: assentos 1 e 3, 2 e 4.</p>' : ''}`;
}

function renderJogo(e) {
  mostrar('jogo');
  const J = JOGOS[e.jogoId];
  const nomes = e.jogadores.map((p) => p.nome + (p.offline ? ' (offline)' : ''));
  const fim = e.vista.fase === 'fim';
  $('#jogo').innerHTML = `
    <header><h2>${esc(J.nome)} <small>${esc(e.codigo)}</small></h2>
      <div class="barra"><button class="mini" data-som>${mudo() ? 'Som: off' : 'Som: on'}</button><button class="mini" data-painel="placar">Placar</button><button class="mini" data-painel="ajuda">Ajuda</button><button class="mini" data-sair>Sair</button></div></header>
    <div id="mesa"></div>
    ${fim ? (!guest ? '<div class="linha"><button class="alto" data-host="de-novo">Jogar de novo</button></div>'
      : '<p class="status">Aguardando o anfitrião para jogar de novo.</p>') : ''}`;
  J.ui.desenhar($('#mesa'), e.vista, {
    seat: e.seat, nomes,
    agir: (a) => (guest ? enviar({ t: 'agir', a }) : aplicar(0, a)),
  });
}

// Placar e ajuda ficam abertos e se atualizam a cada jogada (placar ao vivo).
let painelAberto = null;
function abrirPainel(qual) {
  painelAberto = qual;
  atualizarPainel();
  const d = $('#painel');
  if (!d.open) d.showModal();
}
function atualizarPainel() {
  if (!painelAberto || !ultimo) return;
  const J = JOGOS[ultimo.jogoId];
  const nomes = ultimo.jogadores.map((p) => p.nome);
  const corpo = painelAberto === 'ajuda' || !ultimo.vista ? J.ui.ajuda : J.ui.placar(ultimo.vista, nomes, ultimo.seat);
  $('#painel').innerHTML = corpo + '<form method="dialog"><button class="alto">Fechar</button></form>';
}
$('#painel').addEventListener('close', () => (painelAberto = null));

document.addEventListener('click', async (ev) => {
  const alvo = ev.target.closest('button');
  if (!alvo) return;
  if ('som' in alvo.dataset) { alternarMudo(); alvo.textContent = mudo() ? 'Som: off' : 'Som: on'; }
  else if (alvo.dataset.painel) abrirPainel(alvo.dataset.painel);
  else if ('sair' in alvo.dataset) {
    if (!guest && sala && !confirm('Sair encerra a partida para todos. Sair mesmo?')) return;
    sairDaSala();
  } else if ('copiar' in alvo.dataset) {
    try { await navigator.clipboard.writeText(linkConvite(ultimo)); aviso('Link copiado.'); }
    catch { prompt('Copie o link:', linkConvite(ultimo)); }
  } else if (alvo.dataset.host && sala) acaoHost(alvo.dataset.host);
});

iniciarHome();
