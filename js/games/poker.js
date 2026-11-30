// Poker (Texas Hold'em e Omaha, no-limit): lógica pura, sem DOM. Roda só no anfitrião.
// Os dois formatos compartilham este motor; só mudam as cartas da mão e como se monta a melhor mão.
import { NAIPES } from './truco.js?v=18';

export const nome = 'Poker';
export const vagas = [2, 3, 4, 5, 6, 7, 8, 9];
export const vagasPadrao = 4;
export const duplas = false;
export const pausa = 8000; // tempo mostrando o resultado da mão
// Opções que a sala mostra ao ser criada.
export const opcoes = [{ id: 'saldo', rotulo: 'Saldo inicial', valores: [500, 1000, 2000, 5000, 10000], padrao: 1000 }];

const VALS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const rk = (v) => VALS.indexOf(v) + 2; // 2..14
export const CATEGORIAS = ['Carta alta', 'Par', 'Dois pares', 'Trinca', 'Sequência', 'Flush', 'Full house', 'Quadra', 'Straight flush'];

function baralho() {
  const d = [];
  for (const v of VALS) for (const n of NAIPES) d.push({ v, n, id: `${v}${n}` });
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

// ---- avaliação de mãos ----
function avaliar5(cs) {
  const r = cs.map((c) => rk(c.v)).sort((a, b) => b - a);
  const flush = cs.every((c) => c.n === cs[0].n);
  let alto = 0;
  if (new Set(r).size === 5) {
    if (r[0] - r[4] === 4) alto = r[0];
    else if (r[0] === 14 && r[1] === 5) alto = 5; // a roda: A-2-3-4-5
  }
  const cont = {};
  r.forEach((x) => { cont[x] = (cont[x] || 0) + 1; });
  const g = Object.entries(cont).map(([x, q]) => [q, +x]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  if (alto && flush) return [8, alto];
  if (g[0][0] === 4) return [7, g[0][1], g[1][1]];
  if (g[0][0] === 3 && g[1][0] === 2) return [6, g[0][1], g[1][1]];
  if (flush) return [5, ...r];
  if (alto) return [4, alto];
  if (g[0][0] === 3) return [3, g[0][1], ...g.slice(1).map((x) => x[1])];
  if (g[0][0] === 2 && g[1][0] === 2) return [2, g[0][1], g[1][1], g[2][1]];
  if (g[0][0] === 2) return [1, g[0][1], ...g.slice(1).map((x) => x[1])];
  return [0, ...r];
}

export function comparar(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

function* combos(arr, k, ini = 0, atual = []) {
  if (atual.length === k) { yield [...atual]; return; }
  for (let i = ini; i <= arr.length - (k - atual.length); i++) {
    atual.push(arr[i]);
    yield* combos(arr, k, i + 1, atual);
    atual.pop();
  }
}

// Melhor mão de 5 cartas. Hold'em: quaisquer 5 das 7. Omaha: exatamente 2 da mão e 3 da mesa.
export function melhorMao(hole, board, modo) {
  let melhor = null;
  const candidatos = modo === 'omaha'
    ? [...combos(hole, 2)].flatMap((h) => [...combos(board, 3)].map((b) => [...h, ...b]))
    : combos([...hole, ...board], 5);
  for (const c of candidatos) {
    const sc = avaliar5(c);
    if (!melhor || comparar(sc, melhor.sc) > 0) melhor = { sc, cartas: c };
  }
  return melhor;
}

const nomeRank = (r) => ({ 14: 'Ás', 13: 'Rei', 12: 'Dama', 11: 'Valete' }[r] ?? String(r));
const plural = (r) => ({ 14: 'Ases', 13: 'Reis', 12: 'Damas', 11: 'Valetes' }[r] ?? String(r));

export function nomeMao(sc) {
  switch (sc[0]) {
    case 8: return sc[1] === 14 ? 'Royal flush' : `Straight flush até ${nomeRank(sc[1])}`;
    case 7: return `Quadra de ${plural(sc[1])}`;
    case 6: return `Full house (${plural(sc[1])} e ${plural(sc[2])})`;
    case 5: return `Flush (${nomeRank(sc[1])} alto)`;
    case 4: return `Sequência até ${nomeRank(sc[1])}`;
    case 3: return `Trinca de ${plural(sc[1])}`;
    case 2: return `Dois pares (${plural(sc[1])} e ${plural(sc[2])})`;
    case 1: return `Par de ${plural(sc[1])}`;
    default: return `${nomeRank(sc[1])} alto`;
  }
}

// Descrição da mão do jogador com o que já está na mesa (serve para mostrar "Você tem...").
export function descrever(hole, board, modo) {
  if (!hole.length) return '';
  const pronto = modo === 'omaha' ? board.length >= 3 : hole.length + board.length >= 5;
  if (pronto) return nomeMao(melhorMao(hole, board, modo).sc);
  const cont = {};
  [...hole, ...board].forEach((c) => { cont[rk(c.v)] = (cont[rk(c.v)] || 0) + 1; });
  const g = Object.entries(cont).map(([x, q]) => [q, +x]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  if (g[0][0] >= 4) return `Quadra de ${plural(g[0][1])}`;
  if (g[0][0] === 3) return `Trinca de ${plural(g[0][1])}`;
  if (g[0][0] === 2 && g[1]?.[0] === 2) return `Dois pares (${plural(g[0][1])} e ${plural(g[1][1])})`;
  if (g[0][0] === 2) return `Par de ${plural(g[0][1])}`;
  return `${nomeRank(g[0][1])} alto`;
}

// ---- partida ----
const vivos = (s) => s.fichas.map((f, i) => (f > 0 ? i : -1)).filter((i) => i >= 0);
function proximoVivo(s, de) {
  for (let k = 1; k <= s.n; k++) {
    const i = (de + k) % s.n;
    if (s.fichas[i] > 0) return i;
  }
  return de;
}
// Blinds dobram a cada 6 mãos (até 32x) para a partida terminar.
const blindGrande = (s) => Math.max(2, 2 * Math.round(s.saldo / 100)) * 2 ** Math.min(5, Math.floor(s.mao / 6));
const pote = (s) => s.total.reduce((a, b) => a + b, 0);

export function novo(n, opc = {}, modo = 'holdem') {
  const saldo = Number(opc.saldo) || 1000;
  const s = { n, modo, saldo, fichas: Array(n).fill(saldo), mao: -1, dealer: n - 1, vencedor: null, historico: [] };
  dar(s);
  return s;
}

function postar(s, seat, valor) {
  const v = Math.min(valor, s.fichas[seat]);
  s.fichas[seat] -= v;
  s.aposta[seat] += v;
  s.total[seat] += v;
}

// Quem ainda pode apostar, a partir do assento depois de `de`.
function ordemApos(s, de, incluir) {
  const lista = [];
  for (let k = 1; k <= (incluir ? s.n : s.n - 1); k++) {
    const i = (de + k) % s.n;
    if (s.emJogo[i] && s.fichas[i] > 0) lista.push(i);
  }
  return lista;
}

function dar(s) {
  s.mao++;
  s.dealer = proximoVivo(s, s.dealer);
  const d = baralho();
  const nMao = s.modo === 'omaha' ? 4 : 2;
  const vs = vivos(s);
  s.maos = Array.from({ length: s.n }, () => []);
  for (const i of vs) s.maos[i] = d.splice(0, nMao);
  s.baralho = d;
  s.board = [];
  s.etapa = 'pre';
  s.emJogo = Array.from({ length: s.n }, (_, i) => s.fichas[i] > 0);
  s.aposta = Array(s.n).fill(0);
  s.total = Array(s.n).fill(0);
  s.bb = blindGrande(s);
  s.sb = s.bb / 2;
  const sbSeat = vs.length === 2 ? s.dealer : proximoVivo(s, s.dealer);
  const bbSeat = proximoVivo(s, sbSeat);
  postar(s, sbSeat, s.sb);
  postar(s, bbSeat, s.bb);
  s.apostaAtual = Math.max(s.aposta[sbSeat], s.aposta[bbSeat]);
  s.raiseMin = s.bb;
  s.pend = ordemApos(s, bbSeat, true);
  s.fase = 'apostando';
  s.resultado = null;
  s.evento = null;
  s.vez = s.pend[0] ?? s.dealer;
  avancar(s);
}

export function proxima(s) {
  if (s.fase === 'fimMao') dar(s);
}

function distribuirCartas(s) {
  if (s.etapa === 'flop') s.board.push(...s.baralho.splice(0, 3));
  else s.board.push(s.baralho.pop());
}

// Depois de cada ação: passa a vez, fecha a rodada de apostas ou encerra a mão.
function avancar(s) {
  for (;;) {
    const noJogo = s.emJogo.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
    if (noJogo.length === 1) return premiar(s, noJogo[0]);
    s.pend = s.pend.filter((i) => s.emJogo[i] && s.fichas[i] > 0);
    if (s.pend.length) { s.vez = s.pend[0]; return; }
    s.aposta.fill(0);
    s.apostaAtual = 0;
    s.raiseMin = s.bb;
    if (s.etapa === 'river') return showdown(s);
    s.etapa = { pre: 'flop', flop: 'turn', turn: 'river' }[s.etapa];
    distribuirCartas(s);
    // se no máximo um jogador ainda tem fichas, não há com quem apostar: segue para as próximas cartas
    s.pend = noJogo.filter((i) => s.fichas[i] > 0).length > 1 ? ordemApos(s, s.dealer, true) : [];
  }
}

function terminar(s, pots) {
  s.resultado = { ...s.resultado, pots };
  s.historico.push({ mao: s.mao + 1, pots: pots.map((p) => ({ valor: p.valor, vencedores: p.vencedores })) });
  const comFichas = vivos(s);
  if (comFichas.length <= 1) {
    s.fase = 'fim';
    s.vencedor = comFichas[0] ?? 0;
  } else s.fase = 'fimMao';
}

function premiar(s, seat) {
  const valor = pote(s);
  s.fichas[seat] += valor;
  s.resultado = { showdown: false, reveladas: [] };
  terminar(s, [{ valor, vencedores: [seat], mao: null }]);
}

function showdown(s) {
  const noJogo = s.emJogo.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
  const melhores = Object.fromEntries(noJogo.map((i) => [i, melhorMao(s.maos[i], s.board, s.modo)]));
  // camadas de pote: uma por valor de all-in (jogadores que desistiram só contribuem)
  const niveis = [...new Set(noJogo.map((i) => s.total[i]))].sort((a, b) => a - b);
  const pots = [];
  let anterior = 0;
  for (const nivel of niveis) {
    const valor = s.total.reduce((a, t) => a + Math.min(t, nivel) - Math.min(t, anterior), 0);
    const elegiveis = noJogo.filter((i) => s.total[i] >= nivel);
    const melhor = elegiveis.reduce((m, i) => (comparar(melhores[i].sc, m) > 0 ? melhores[i].sc : m), [-1]);
    const vencedores = elegiveis.filter((i) => comparar(melhores[i].sc, melhor) === 0);
    // sobra da divisão vai para o primeiro vencedor depois do dealer
    const ordem = [...vencedores].sort((a, b) => ((a - s.dealer - 1 + s.n) % s.n) - ((b - s.dealer - 1 + s.n) % s.n));
    const parte = Math.floor(valor / vencedores.length);
    ordem.forEach((i, k) => { s.fichas[i] += parte + (k < valor - parte * vencedores.length ? 1 : 0); });
    pots.push({ valor, vencedores: ordem, mao: nomeMao(melhor) });
    anterior = nivel;
  }
  s.resultado = {
    showdown: true,
    reveladas: noJogo.map((i) => ({ seat: i, cartas: s.maos[i], mao: nomeMao(melhores[i].sc), usadas: melhores[i].cartas.map((c) => c.id) })),
  };
  terminar(s, pots);
}

// Retorna null se ok, ou a mensagem de erro.
export function agir(s, seat, a) {
  if (s.fase !== 'apostando' || s.vez !== seat) return 'Não é a sua vez.';
  const aCobrir = s.apostaAtual - s.aposta[seat];
  const max = s.aposta[seat] + s.fichas[seat];
  const sai = () => { s.pend = s.pend.filter((i) => i !== seat); };
  switch (a?.t) {
    case 'desistir':
      s.emJogo[seat] = false;
      sai();
      s.evento = { tipo: 'desistiu', seat };
      avancar(s);
      return null;
    case 'passar':
      if (aCobrir > 0) return 'Há aposta para pagar.';
      sai();
      s.evento = { tipo: 'passou', seat };
      avancar(s);
      return null;
    case 'pagar': {
      if (aCobrir <= 0) return 'Não há o que pagar: passe.';
      const v = Math.min(aCobrir, s.fichas[seat]);
      postar(s, seat, v);
      sai();
      s.evento = { tipo: 'pagou', seat, valor: v, allin: s.fichas[seat] === 0 };
      avancar(s);
      return null;
    }
    case 'aumentar': {
      let para = Math.round(Number(a.para));
      if (!Number.isFinite(para)) return 'Valor inválido.';
      if (para >= max) para = max; // aumentar tudo é all-in
      if (para <= s.apostaAtual) return 'Aumente acima da aposta atual (ou pague).';
      const min = s.apostaAtual + s.raiseMin;
      if (para < min && para < max) return `O aumento mínimo é para ${min}.`;
      postar(s, seat, para - s.aposta[seat]);
      if (para - s.apostaAtual >= s.raiseMin) s.raiseMin = para - s.apostaAtual;
      s.apostaAtual = para;
      s.pend = ordemApos(s, seat, false); // todos os outros precisam responder
      s.evento = { tipo: aCobrir === 0 ? 'apostou' : 'aumentou', seat, valor: para, allin: s.fichas[seat] === 0 };
      avancar(s);
      return null;
    }
    default:
      return 'Ação desconhecida.';
  }
}

export function quem(s) {
  return s.fase === 'apostando' ? s.vez : null;
}

export function vista(s, seat) {
  const minhaVez = s.fase === 'apostando' && s.vez === seat;
  const max = s.aposta[seat] + s.fichas[seat];
  return {
    n: s.n, modo: s.modo, saldo: s.saldo, mao: s.mao + 1, etapa: s.etapa, fase: s.fase, vez: s.vez, dealer: s.dealer,
    fichas: s.fichas, aposta: s.aposta, total: s.total, pote: pote(s), board: s.board, emJogo: s.emJogo,
    allin: s.emJogo.map((x, i) => x && s.fichas[i] === 0 && s.maos[i].length > 0), bb: s.bb, sb: s.sb,
    apostaAtual: s.apostaAtual, aCobrir: Math.min(s.apostaAtual - s.aposta[seat], s.fichas[seat]),
    minimo: Math.min(s.apostaAtual + s.raiseMin, max), maximo: max, minhaVez,
    minha: s.maos[seat], qtd: s.maos.map((m) => m.length), resultado: s.resultado, evento: s.evento,
    historico: s.historico, vencedor: s.vencedor,
  };
}

// ---- bots ----
function forcaPre(hole, modo) {
  const r = hole.map((c) => rk(c.v)).sort((a, b) => b - a);
  if (modo === 'holdem') {
    let f = ((r[0] + r[1]) - 4) / 24 * 0.5;
    if (r[0] === r[1]) f = 0.55 + ((r[0] - 2) / 12) * 0.45;
    if (hole[0].n === hole[1].n) f += 0.06;
    if (r[0] - r[1] <= 1) f += 0.04;
    return Math.min(1, f);
  }
  let f = 0.2;
  const cont = {};
  r.forEach((x) => { cont[x] = (cont[x] || 0) + 1; });
  for (const [x, q] of Object.entries(cont)) if (q >= 2) f += 0.08 + (x / 14) * 0.12;
  f += r.filter((x) => x >= 10).length * 0.05;
  for (const n of NAIPES) if (hole.filter((c) => c.n === n).length >= 2) f += 0.04;
  return Math.min(1, f);
}

function forcaMao(s, seat) {
  const hole = s.maos[seat];
  if (s.board.length < 3) return forcaPre(hole, s.modo);
  const cat = melhorMao(hole, s.board, s.modo).sc[0];
  return [0.08, 0.42, 0.68, 0.8, 0.86, 0.9, 0.95, 0.99, 1][cat];
}

const valida = (s, seat, a) => agir(structuredClone(s), seat, a) === null;

export function bot(s, seat) {
  const f = forcaMao(s, seat);
  const aCobrir = s.apostaAtual - s.aposta[seat];
  const max = s.aposta[seat] + s.fichas[seat];
  const p = pote(s);
  const aumento = (frac) => ({ t: 'aumentar', para: Math.min(max, s.apostaAtual + Math.max(s.raiseMin, Math.round(p * frac))) });
  const ops = [];
  if (aCobrir <= 0) {
    if (f > 0.6 && Math.random() < 0.7) ops.push(aumento(0.5 * f + 0.2));
    ops.push({ t: 'passar' });
  } else {
    if (f > 0.8 && Math.random() < 0.4) ops.push(aumento(0.6));
    const odds = aCobrir / (p + aCobrir);
    if (f > 0.3 + odds || (aCobrir <= s.bb && f > 0.2) || Math.random() < 0.05) ops.push({ t: 'pagar' });
    ops.push({ t: 'desistir' });
  }
  ops.push({ t: 'pagar' }, { t: 'passar' }, { t: 'desistir' });
  return ops.find((a) => valida(s, seat, a)) ?? { t: 'desistir' };
}
