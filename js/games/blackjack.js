// Blackjack (21) contra a banca: lógica pura, sem DOM. Roda só no anfitrião.
// Regras: ver `ajuda` em blackjack-ui.js. Sem seguro e sem desistência (surrender).
import { NAIPES } from './truco.js?v=27';

export const id = 'blackjack';
export const nome = 'Blackjack 21';
export const vagas = [1, 2, 3, 4, 5, 6];
export const vagasPadrao = 4;
export const duplas = false;
export const pausa = 6000; // tempo mostrando o resultado da rodada
export const atrasoAuto = 900; // tempo entre as cartas que a banca compra
export const opcoes = [
  { id: 'saldo', rotulo: 'Saldo inicial', valores: [500, 1000, 2000, 5000], padrao: 1000 },
  { id: 'rodadas', rotulo: 'Rodadas', valores: [10, 20, 30, 50], padrao: 20 },
];

export const MIN_APOSTA = 10;
const BARALHOS = 6;
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export const valorCarta = (c) => (c.v === 'A' ? 11 : ['10', 'J', 'Q', 'K'].includes(c.v) ? 10 : Number(c.v));

// Total da mão: o ás vale 11 enquanto não estourar; `suave` = ainda tem um ás valendo 11.
export function pontos(cartas) {
  let total = 0, ases = 0;
  for (const c of cartas) { total += valorCarta(c); if (c.v === 'A') ases++; }
  while (total > 21 && ases) { total -= 10; ases--; }
  return { total, suave: ases > 0 };
}

function sapato() {
  const d = [];
  for (let k = 0; k < BARALHOS; k++) for (const v of RANKS) for (const n of NAIPES) d.push({ v, n, id: `${v}${n}${k}` });
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

export function novo(n, opc = {}) {
  const saldo = Number(opc?.saldo) || 1000;
  const rodadasTotal = Number(opc?.rodadas) || 20;
  const s = { n, saldo, rodadasTotal, fichas: Array(n).fill(saldo), sapato: sapato(), rodada: -1, vencedor: null, historico: [] };
  dar(s);
  return s;
}

const ativos = (s) => s.fichas.map((f, i) => (f >= MIN_APOSTA || s.apostas?.[i] > 0 ? i : -1)).filter((i) => i >= 0);

function dar(s) {
  s.rodada++;
  if (s.sapato.length < 78) s.sapato = sapato(); // baralha de novo quando restam menos de 25%
  s.apostas = Array(s.n).fill(0);
  s.maos = Array.from({ length: s.n }, () => []);
  s.dealer = [];
  s.oculta = true;
  s.resultado = null;
  s.evento = null;
  s.jogam = s.fichas.map((f) => f >= MIN_APOSTA); // quem tem fichas para apostar nesta rodada
  const primeiro = s.jogam.indexOf(true);
  if (primeiro < 0) return fim(s);
  s.vez = primeiro;
  s.mao = 0;
  s.fase = 'apostar';
}

function fim(s) {
  s.fase = 'fim';
  s.vencedor = s.fichas.indexOf(Math.max(...s.fichas));
}

export function proxima(s) {
  if (s.fase === 'fimMao') dar(s);
}

const compra = (s) => s.sapato.pop();

function distribuir(s) {
  const seats = s.jogam.map((j, i) => (j ? i : -1)).filter((i) => i >= 0);
  for (const i of seats) s.maos[i] = [{ cartas: [], aposta: s.apostas[i], estado: 'jogando', dividida: false, dobrou: false }];
  for (let volta = 0; volta < 2; volta++) {
    for (const i of seats) s.maos[i][0].cartas.push(compra(s));
    s.dealer.push(compra(s));
  }
  for (const i of seats) {
    const h = s.maos[i][0];
    if (pontos(h.cartas).total === 21) h.estado = 'bj';
  }
  // a banca espia a carta virada: com ás ou 10 na mesa, vê se tem blackjack
  const up = valorCarta(s.dealer[0]);
  if ((up === 10 || up === 11) && pontos(s.dealer).total === 21) {
    s.oculta = false;
    return liquidar(s);
  }
  s.vez = seats[0];
  s.mao = 0;
  s.fase = 'jogar';
  avancar(s);
}

// Procura a próxima mão que ainda joga, a partir da atual (inclusive). Sem nenhuma: vez da banca.
function avancar(s) {
  for (let i = s.vez; i < s.n; i++) {
    const hs = s.maos[i];
    for (let k = i === s.vez ? s.mao : 0; k < hs.length; k++) {
      if (hs[k].estado === 'jogando') { s.vez = i; s.mao = k; return; }
    }
  }
  s.fase = 'dealer';
}

// Opções da mão atual (para a tela e os bots).
export function opcoesDaMao(s, seat) {
  if (s.fase !== 'jogar' || s.vez !== seat) return { pedir: false, dobrar: false, dividir: false };
  const h = s.maos[seat][s.mao];
  const dois = h.cartas.length === 2;
  const tem = s.fichas[seat] >= h.aposta;
  return {
    pedir: true,
    dobrar: dois && tem,
    dividir: dois && tem && s.maos[seat].length < 4 && valorCarta(h.cartas[0]) === valorCarta(h.cartas[1]) && !(h.dividida && h.cartas[0].v === 'A'),
  };
}

function liquidar(s) {
  const d = pontos(s.dealer).total;
  const dBJ = s.dealer.length === 2 && d === 21;
  s.resultado = { dealer: d, dealerBJ: dBJ, linhas: {} };
  s.jogam.forEach((j, i) => {
    if (!j) return;
    const maos = s.maos[i].map((h) => {
      const t = pontos(h.cartas).total;
      let res, pagar = 0;
      if (h.estado === 'estourou') res = 'estourou';
      else if (h.estado === 'bj') { res = dBJ ? 'empate' : 'blackjack'; pagar = dBJ ? h.aposta : h.aposta * 2.5; }
      else if (dBJ) res = 'perdeu';
      else if (d > 21 || t > d) { res = 'ganhou'; pagar = h.aposta * 2; }
      else if (t === d) { res = 'empate'; pagar = h.aposta; }
      else res = 'perdeu';
      s.fichas[i] += pagar;
      return { res, aposta: h.aposta, pagar, liquido: pagar - h.aposta };
    });
    s.resultado.linhas[i] = { maos, liquido: maos.reduce((a, m) => a + m.liquido, 0) };
  });
  s.historico.push({ rodada: s.rodada + 1, dealer: d, liquidos: Object.fromEntries(Object.entries(s.resultado.linhas).map(([i, l]) => [i, l.liquido])) });
  if (s.rodada + 1 >= s.rodadasTotal || s.fichas.every((f) => f < MIN_APOSTA)) fim(s);
  else s.fase = 'fimMao';
}

// Retorna null se ok, ou a mensagem de erro.
export function agir(s, seat, a) {
  if (s.vez !== seat || (s.fase !== 'apostar' && s.fase !== 'jogar')) return 'Não é a sua vez.';
  if (s.fase === 'apostar') {
    if (a?.t !== 'apostar') return 'Faça a sua aposta.';
    const v = Math.round(Number(a.valor));
    if (!Number.isFinite(v) || v < MIN_APOSTA || v % MIN_APOSTA !== 0) return `A aposta é de ${MIN_APOSTA} em ${MIN_APOSTA}, no mínimo ${MIN_APOSTA}.`;
    if (v > s.fichas[seat]) return 'Você não tem tantas fichas.';
    s.fichas[seat] -= v;
    s.apostas[seat] = v;
    s.evento = { tipo: 'apostou', seat, valor: v };
    const prox = s.jogam.findIndex((j, i) => j && i > seat);
    if (prox >= 0) s.vez = prox;
    else distribuir(s);
    return null;
  }
  const h = s.maos[seat][s.mao];
  const op = opcoesDaMao(s, seat);
  switch (a?.t) {
    case 'pedir': {
      h.cartas.push(compra(s));
      const t = pontos(h.cartas).total;
      if (t > 21) h.estado = 'estourou';
      else if (t === 21) h.estado = 'parou';
      s.evento = { tipo: 'pediu', seat, estourou: t > 21 };
      break;
    }
    case 'parar':
      h.estado = 'parou';
      s.evento = { tipo: 'parou', seat };
      break;
    case 'dobrar':
      if (!op.dobrar) return 'Só dá para dobrar com 2 cartas e fichas para cobrir a aposta.';
      s.fichas[seat] -= h.aposta;
      h.aposta *= 2;
      h.dobrou = true;
      h.cartas.push(compra(s));
      h.estado = pontos(h.cartas).total > 21 ? 'estourou' : 'parou';
      s.evento = { tipo: 'dobrou', seat };
      break;
    case 'dividir': {
      if (!op.dividir) return 'Só dá para dividir duas cartas de mesmo valor, com fichas para a segunda aposta (até 4 mãos).';
      const [c1, c2] = h.cartas;
      const ases = c1.v === 'A';
      s.fichas[seat] -= h.aposta;
      const nova = (c) => ({ cartas: [c, compra(s)], aposta: h.aposta, estado: 'jogando', dividida: true, dobrou: false });
      const a1 = nova(c1), a2 = nova(c2);
      for (const m of [a1, a2]) if (ases || pontos(m.cartas).total === 21) m.estado = 'parou'; // dividir ases dá uma carta só
      s.maos[seat].splice(s.mao, 1, a1, a2);
      s.evento = { tipo: 'dividiu', seat };
      break;
    }
    default:
      return 'Ação desconhecida.';
  }
  avancar(s);
  return null;
}

export function quem(s) {
  return s.fase === 'apostar' || s.fase === 'jogar' ? s.vez : null;
}

// Etapas automáticas da banca: mostrar a carta virada, comprar até 17 e pagar as mãos.
export const auto = (s) => s.fase === 'dealer';
export function passoAuto(s) {
  if (s.oculta) { s.oculta = false; s.evento = { tipo: 'banca-mostrou' }; return; }
  const viva = s.maos.some((hs) => hs.some((h) => h.estado === 'parou'));
  if (viva && pontos(s.dealer).total < 17) { s.dealer.push(compra(s)); s.evento = { tipo: 'banca-comprou' }; return; }
  liquidar(s);
}

export function vista(s, seat) {
  return {
    n: s.n, saldo: s.saldo, rodada: s.rodada + 1, rodadasTotal: s.rodadasTotal, fase: s.fase, vez: s.vez, mao: s.mao,
    fichas: s.fichas, apostas: s.apostas, jogam: s.jogam, maos: s.maos,
    dealer: s.oculta ? [s.dealer[0] ?? null, ...(s.dealer.length > 1 ? [null] : [])] : s.dealer, oculta: s.oculta,
    ...(s.fase === 'jogar' && s.vez === seat ? { op: opcoesDaMao(s, seat) } : { op: null }),
    sapato: s.sapato.length, resultado: s.resultado, evento: s.evento, historico: s.historico, vencedor: s.vencedor,
    minha: [], qtd: s.maos.map((hs) => hs.reduce((a, h) => a + h.cartas.length, 0)),
  };
}

// ---- bots: estratégia básica simplificada ----
export function bot(s, seat) {
  if (s.fase === 'apostar') {
    const pct = 0.02 + Math.random() * 0.06;
    const v = Math.min(s.fichas[seat], Math.max(MIN_APOSTA, Math.round((s.saldo * pct) / MIN_APOSTA) * MIN_APOSTA));
    return { t: 'apostar', valor: Math.floor(v / MIN_APOSTA) * MIN_APOSTA };
  }
  const h = s.maos[seat][s.mao];
  const op = opcoesDaMao(s, seat);
  const up = Math.min(10, valorCarta(s.dealer[0])); // ás da banca conta como 11 mais abaixo
  const upA = s.dealer[0].v === 'A';
  const upv = upA ? 11 : up;
  const { total, suave } = pontos(h.cartas);
  const par = h.cartas.length === 2 && valorCarta(h.cartas[0]) === valorCarta(h.cartas[1]);
  if (op.dividir && par) {
    const v = h.cartas[0].v === 'A' ? 11 : Math.min(10, valorCarta(h.cartas[0]));
    const divide = v === 11 || v === 8 || (v === 9 && ![7, 10, 11].includes(upv)) || (v === 7 && upv <= 7)
      || (v === 6 && upv <= 6) || ((v === 3 || v === 2) && upv <= 7) || (v === 4 && (upv === 5 || upv === 6));
    if (divide) return { t: 'dividir' };
  }
  const dobra = (cond) => (cond && op.dobrar ? { t: 'dobrar' } : null);
  if (suave) {
    if (total >= 19) return { t: 'parar' };
    if (total === 18) return dobra(upv >= 3 && upv <= 6) ?? (upv <= 8 ? { t: 'parar' } : { t: 'pedir' });
    if (total === 17) return dobra(upv >= 3 && upv <= 6) ?? { t: 'pedir' };
    if (total >= 15) return dobra(upv >= 4 && upv <= 6) ?? { t: 'pedir' };
    return dobra(upv >= 5 && upv <= 6) ?? { t: 'pedir' };
  }
  if (total >= 17) return { t: 'parar' };
  if (total >= 13) return upv <= 6 ? { t: 'parar' } : { t: 'pedir' };
  if (total === 12) return upv >= 4 && upv <= 6 ? { t: 'parar' } : { t: 'pedir' };
  if (total === 11) return dobra(true) ?? { t: 'pedir' };
  if (total === 10) return dobra(upv <= 9) ?? { t: 'pedir' };
  if (total === 9) return dobra(upv >= 3 && upv <= 6) ?? { t: 'pedir' };
  return { t: 'pedir' };
}
