// Canastra (estilo Buraco): lógica pura, sem DOM. Roda só no anfitrião.
// Regras assumidas (as fontes variam bastante): ver `ajuda` em canastra-ui.js.
import { NAIPES } from './truco.js?v=30';

export const id = 'canastra';
export const nome = 'Canastra';
export const vagas = [2, 4];
export const vagasPadrao = 4;
export const duplas = true; // com 4, assentos 1 e 3 contra 2 e 4
export const pausa = 9000; // tempo mostrando o resultado da rodada

export const ALVO = 2000;
const TAM_MAO = 11;
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const pos = (v) => RANKS.indexOf(v) + 1; // A=1 ... K=13 (o ás também vale 14 no fim da sequência)
const time = (seat) => seat % 2;
export const valor = (c) => (c.v === '★' ? 50 : c.v === '2' ? 20 : c.v === 'A' ? 15 : ['8', '9', '10', 'J', 'Q', 'K'].includes(c.v) ? 10 : 5);

function baralho() {
  const d = [];
  for (let k = 0; k < 2; k++) for (const v of RANKS) for (const n of NAIPES) d.push({ v, n, id: `${v}${n}${k}` });
  for (let k = 0; k < 4; k++) d.push({ v: '★', n: '★', id: `★★${k}` });
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

// ---- jogos: só sequências do mesmo naipe, com no máximo 1 coringa (★ ou um 2 fora do lugar) ----
// Um 2 do mesmo naipe vale como 2 natural na sequência (A-2-3); qualquer outro 2 é coringa.
export function analisar(cards) {
  const L = cards.length;
  if (L < 3 || L > 14) return { ok: false };
  const coringas = cards.filter((c) => c.v === '★');
  const normais = cards.filter((c) => c.v !== '★' && c.v !== '2');
  const dois = cards.filter((c) => c.v === '2');
  if (!normais.length) return { ok: false };
  const naipe = normais[0].n;
  if (normais.some((c) => c.n !== naipe)) return { ok: false };
  const mesmos = dois.filter((c) => c.n === naipe);
  for (const nat2 of mesmos.length ? [mesmos[0], null] : [null]) {
    const nat = nat2 ? [...normais, nat2] : normais;
    const wild = [...coringas, ...dois.filter((c) => c !== nat2)];
    if (wild.length > 1) continue;
    for (const alto of nat.some((c) => c.v === 'A') ? [false, true] : [false]) {
      const val = (c) => (alto && c.v === 'A' ? 14 : pos(c.v));
      const rs = nat.map(val);
      if (new Set(rs).size !== rs.length) continue;
      const mn = Math.min(...rs), mx = Math.max(...rs);
      if (mx - mn + 1 > L) continue;
      const s = Math.max(1, mx - L + 1);
      if (s > Math.min(mn, 15 - L)) continue;
      const w = [...wild];
      const ordem = [];
      for (let r = s; r < s + L; r++) ordem.push(nat.find((c) => val(c) === r) ?? w.shift());
      return { ok: true, ordem, limpa: wild.length === 0, naipe, coringas: wild.map((c) => c.id) };
    }
  }
  return { ok: false };
}

const ehCoringa = (c) => c.v === '★' || c.v === '2';

// Todas as sequências válidas que dá para montar com `cards` (agrupadas por naipe + 1 coringa opcional).
function candidatos(cards) {
  const saida = [];
  const coringas = cards.filter(ehCoringa);
  for (const naipe of NAIPES) {
    const grupo = cards.filter((c) => c.n === naipe && c.v !== '★');
    const m = grupo.length;
    if (m < 2) continue;
    for (let mask = 1; mask < 1 << m; mask++) {
      const base = grupo.filter((_, i) => mask & (1 << i));
      if (base.length < 2) continue;
      for (const extra of [null, ...coringas.filter((c) => !base.includes(c))]) {
        const jogo = extra ? [...base, extra] : base;
        if (jogo.length >= 3 && analisar(jogo).ok) saida.push(jogo);
      }
    }
  }
  return saida;
}

// Dá para pegar o descarte? Só se a carta de cima entrar num jogo de verdade (respeitando as regras
// de esvaziar a mão), senão o jogador ficaria travado sem poder descartar. Testa em cópias do estado.
function usavel(s, seat, topo) {
  const sim = structuredClone(s);
  const m = sim.maos[seat];
  m.push(...sim.descarte.splice(0));
  sim.obrigada = topo.id;
  sim.fase = 'jogar';
  const o = m.find((x) => x.id === topo.id);
  const t = time(seat);
  for (let j = 0; j < sim.jogos[t].length; j++) {
    if (analisar([...sim.jogos[t][j].cartas, o]).ok && agir(structuredClone(sim), seat, { t: 'agregar', jogo: j, ids: [o.id] }) === null) return true;
  }
  return candidatos(m).filter((x) => x.includes(o)).some((jogo) => agir(structuredClone(sim), seat, { t: 'baixar', ids: jogo.map((x) => x.id) }) === null);
}

// ---- partida ----
export function novo(n) {
  const s = { n, pontos: [0, 0], rodada: -1, dealer: n - 1, alvo: ALVO, vencedor: null, historico: [] };
  dar(s);
  return s;
}

function dar(s) {
  s.rodada++;
  s.dealer = (s.dealer + 1) % s.n;
  const d = baralho();
  s.maos = Array.from({ length: s.n }, () => d.splice(0, TAM_MAO));
  s.mortos = [d.splice(0, TAM_MAO), d.splice(0, TAM_MAO)];
  s.mortoTomado = [false, false];
  s.descarte = [d.pop()];
  s.monte = d;
  s.jogos = [[], []];
  s.vez = (s.dealer + 1) % s.n;
  s.fase = 'comprar';
  s.obrigada = null; // carta pega do descarte que precisa entrar num jogo antes do descarte
  s.resultado = null;
}

export function proxima(s) {
  if (s.fase === 'fimMao') dar(s);
}

const temLimpa = (s, t) => s.jogos[t].some((j) => j.limpa && j.cartas.length >= 7);

function tomarMorto(s, seat) {
  const morto = s.mortos.find(Boolean);
  if (!morto) return;
  s.mortos[s.mortos.indexOf(morto)] = null;
  s.maos[seat] = morto;
  s.mortoTomado[time(seat)] = true;
}

function pontosDoTime(s, t, baterTime) {
  const jogos = s.jogos[t];
  const mesa = jogos.reduce((a, j) => a + j.cartas.reduce((b, c) => b + valor(c), 0), 0);
  const canastras = jogos.reduce((a, j) => a + (j.cartas.length >= 7 ? (j.limpa ? 200 : 100) : 0), 0);
  const bater = baterTime === t ? 100 : 0;
  const morto = s.mortoTomado[t] ? 0 : -100;
  const mao = s.maos.reduce((a, m, i) => a + (time(i) === t ? m.reduce((b, c) => b + valor(c), 0) : 0), 0);
  return { mesa, canastras, bater, morto, mao, total: mesa + canastras + bater + morto - mao };
}

function encerrar(s, motivo, baterTime = null) {
  const linhas = [0, 1].map((t) => pontosDoTime(s, t, baterTime));
  linhas.forEach((l, t) => (s.pontos[t] += l.total));
  s.resultado = { motivo, bateu: baterTime, linhas };
  s.historico.push({ rodada: s.rodada + 1, motivo, bateu: baterTime, totais: linhas.map((l) => l.total) });
  if (s.pontos.some((p) => p >= s.alvo)) {
    s.fase = 'fim';
    s.vencedor = s.pontos[0] === s.pontos[1] ? (baterTime ?? 0) : s.pontos[0] > s.pontos[1] ? 0 : 1;
  } else s.fase = 'fimMao';
}

function novoJogo(cards) {
  const a = analisar(cards);
  return { cartas: a.ordem, limpa: a.limpa, coringas: a.coringas };
}

// Depois de baixar cartas: esvaziar a mão pega o morto ou bate (só com canastra limpa).
// Devolve a mensagem de erro se a jogada não pode valer.
function aposBaixar(s, seat) {
  const t = time(seat);
  const tam = s.maos[seat].length;
  if (tam > 1) return null;
  if (tam === 0) {
    if (!s.mortoTomado[t]) { tomarMorto(s, seat); return null; }
    if (temLimpa(s, t)) { encerrar(s, 'bateu', t); return null; }
    return 'Para bater você precisa de uma canastra limpa. Guarde uma carta para descartar.';
  }
  // sobrou 1 carta: o descarte dela esvaziaria a mão
  if (s.mortoTomado[t] && !temLimpa(s, t)) return 'Guarde pelo menos 2 cartas até ter uma canastra limpa.';
  return null;
}

function tirar(mao, ids) {
  const cartas = [];
  for (const i of ids) {
    const c = mao.find((x) => x.id === i && !cartas.includes(x));
    if (!c) return null;
    cartas.push(c);
  }
  return cartas;
}

// Retorna null se ok, ou a mensagem de erro.
export function agir(s, seat, a) {
  if (s.vez !== seat || (s.fase !== 'comprar' && s.fase !== 'jogar')) return 'Não é a sua vez.';
  const t = time(seat);
  const mao = s.maos[seat];
  switch (a?.t) {
    case 'monte':
      if (s.fase !== 'comprar') return 'Você já comprou.';
      if (!s.monte.length) { encerrar(s, 'monte'); return null; }
      mao.push(s.monte.pop());
      s.fase = 'jogar';
      return null;
    case 'pegar': {
      if (s.fase !== 'comprar') return 'Você já comprou.';
      const topo = s.descarte[s.descarte.length - 1];
      if (!topo) return 'O descarte está vazio.';
      if (!usavel(s, seat, topo)) return 'Só dá para pegar o descarte se você usar a carta de cima em um jogo.';
      s.obrigada = topo.id;
      mao.push(...s.descarte.splice(0));
      s.fase = 'jogar';
      return null;
    }
    case 'baixar':
    case 'agregar': {
      if (s.fase !== 'jogar') return 'Compre uma carta primeiro.';
      const cartas = tirar(mao, a.ids ?? []);
      if (!cartas?.length) return 'Escolha cartas da sua mão.';
      const alvo = a.t === 'agregar' ? s.jogos[t][a.jogo] : null;
      if (a.t === 'agregar' && !alvo) return 'Jogo inválido.';
      const novo = analisar(alvo ? [...alvo.cartas, ...cartas] : cartas);
      if (!novo.ok) return 'Isso não forma uma sequência válida (mesmo naipe, em ordem, com no máximo 1 coringa).';
      const antes = { mao: [...mao], jogos: s.jogos[t].map((j) => ({ ...j })), obrigada: s.obrigada };
      s.maos[seat] = mao.filter((c) => !cartas.includes(c));
      const feito = { cartas: novo.ordem, limpa: novo.limpa, coringas: novo.coringas };
      if (alvo) s.jogos[t][a.jogo] = feito;
      else s.jogos[t].push(feito);
      if (cartas.some((c) => c.id === s.obrigada)) s.obrigada = null;
      const erro = aposBaixar(s, seat);
      if (erro) {
        s.maos[seat] = antes.mao;
        s.jogos[t] = antes.jogos;
        s.obrigada = antes.obrigada;
      }
      return erro;
    }
    case 'descartar': {
      if (s.fase !== 'jogar') return 'Compre uma carta primeiro.';
      const i = mao.findIndex((c) => c.id === a.id);
      if (i < 0) return 'Carta inválida.';
      if (s.obrigada && mao.some((c) => c.id === s.obrigada)) return 'Use a carta que veio do descarte em um jogo antes de descartar.';
      if (mao.length === 1 && s.mortoTomado[t] && !temLimpa(s, t)) return 'Para bater você precisa de uma canastra limpa.';
      s.descarte.push(mao.splice(i, 1)[0]);
      s.obrigada = null;
      if (!mao.length) {
        if (!s.mortoTomado[t]) tomarMorto(s, seat);
        else { encerrar(s, 'bateu', t); return null; }
      }
      s.vez = (seat + 1) % s.n;
      s.fase = 'comprar';
      return null;
    }
    default:
      return 'Ação desconhecida.';
  }
}

export function quem(s) {
  return s.fase === 'comprar' || s.fase === 'jogar' ? s.vez : null;
}

export function vista(s, seat) {
  return {
    n: s.n, pontos: s.pontos, alvo: s.alvo, rodada: s.rodada + 1, fase: s.fase, vez: s.vez, dealer: s.dealer,
    minha: s.maos[seat], qtd: s.maos.map((m) => m.length), monte: s.monte.length,
    topo: s.descarte[s.descarte.length - 1] ?? null, descarteQtd: s.descarte.length,
    jogos: s.jogos, mortoTomado: s.mortoTomado, mortosRestantes: s.mortos.filter(Boolean).length,
    obrigada: s.vez === seat ? s.obrigada : null, resultado: s.resultado, historico: s.historico, vencedor: s.vencedor,
  };
}

// ---- bots ----
// Testa uma jogada numa cópia do estado: o bot só devolve jogadas que o motor aceita.
function valida(s, seat, a) {
  return agir(structuredClone(s), seat, a) === null;
}

export function bot(s, seat) {
  const t = time(seat);
  const mao = s.maos[seat];
  if (s.fase === 'comprar') {
    const pegar = { t: 'pegar' };
    if (s.descarte.length && s.descarte.length <= 5 && valida(s, seat, pegar)) return pegar;
    return { t: 'monte' };
  }
  // 0) a carta pega do descarte precisa entrar num jogo antes de qualquer descarte
  if (s.obrigada) {
    const o = mao.find((c) => c.id === s.obrigada);
    if (o) {
      for (let j = 0; j < s.jogos[t].length; j++) {
        const ac = { t: 'agregar', jogo: j, ids: [o.id] };
        if (analisar([...s.jogos[t][j].cartas, o]).ok && valida(s, seat, ac)) return ac;
      }
      for (const jogo of candidatos(mao).filter((x) => x.includes(o)).sort((a, b) => b.length - a.length)) {
        const ac = { t: 'baixar', ids: jogo.map((c) => c.id) };
        if (valida(s, seat, ac)) return ac;
      }
    }
  }
  // 1) encaixar cartas em jogos da dupla (cartas comuns antes dos coringas)
  for (const c of [...mao].sort((a, b) => Number(ehCoringa(a)) - Number(ehCoringa(b)))) {
    for (let j = 0; j < s.jogos[t].length; j++) {
      if (!analisar([...s.jogos[t][j].cartas, c]).ok) continue;
      const ac = { t: 'agregar', jogo: j, ids: [c.id] };
      if (valida(s, seat, ac)) return ac;
    }
  }
  // 2) baixar o maior jogo novo (sem coringa de preferência)
  const novos = candidatos(mao).sort((a, b) => b.length - a.length || a.filter(ehCoringa).length - b.filter(ehCoringa).length);
  for (const jogo of novos) {
    const ac = { t: 'baixar', ids: jogo.map((c) => c.id) };
    if (valida(s, seat, ac)) return ac;
  }
  // 3) descartar a carta menos útil (sem vizinhas no naipe, de preferência alta; coringa por último)
  const nota = (c) => {
    if (ehCoringa(c)) return 1000;
    const viz = mao.filter((o) => o !== c && o.n === c.n && Math.abs(pos(o.v) - pos(c.v)) <= 2).length;
    return viz * 10 - valor(c);
  };
  for (const c of [...mao].sort((a, b) => nota(a) - nota(b))) {
    const ac = { t: 'descartar', id: c.id };
    if (valida(s, seat, ac)) return ac;
  }
  return { t: 'descartar', id: mao[0].id };
}
