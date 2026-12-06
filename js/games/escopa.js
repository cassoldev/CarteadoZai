// Escopa 15 (Escoba de 15): lógica pura, sem DOM. Roda só no anfitrião.
// Regras assumidas (a pontuação varia entre as fontes): ver `ajuda` em escopa-ui.js.
import { NAIPES } from './truco.js?v=32';

export const id = 'escopa';
export const nome = 'Escopa 15';
export const vagas = [2, 3, 4];
export const vagasPadrao = 2;
export const duplas = true; // com 4 jogadores: assentos 1 e 3 contra 2 e 4
export const pausa = 9000;
// a meta de pontos varia entre as fontes (11, 15 ou 21): quem cria a sala escolhe
export const opcoes = [{ id: 'alvo', rotulo: 'Pontos para vencer', valores: [11, 15, 21], padrao: 15 }];

const RANKS = ['A', '2', '3', '4', '5', '6', '7', 'J', 'Q', 'K'];
// A vale 1; de 2 a 7 o próprio número; Dama vale 8, Valete 9 e Rei 10
export const valor = (c) => ({ A: 1, Q: 8, J: 9, K: 10 }[c.v] ?? Number(c.v));
export const equipeDe = (n, seat) => (n === 4 ? seat % 2 : seat);

function baralho() {
  const d = [];
  for (const v of RANKS) for (const n of NAIPES) d.push({ v, n, id: `${v}${n}` });
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

// Todos os grupos de cartas da mesa que somam `soma`.
export function combinacoes(mesa, soma) {
  const saida = [];
  for (let mask = 1; mask < 1 << mesa.length; mask++) {
    let t = 0;
    const sub = [];
    for (let i = 0; i < mesa.length; i++) if (mask & (1 << i)) { t += valor(mesa[i]); sub.push(mesa[i]); }
    if (t === soma) saida.push(sub);
  }
  return saida;
}

const nEquipes = (s) => (s.n === 4 ? 2 : s.n);
const equipe = (s, seat) => equipeDe(s.n, seat);

export function novo(n, opc = {}) {
  const alvo = [11, 15, 21].includes(Number(opc?.alvo)) ? Number(opc.alvo) : 15;
  const s = { n, alvo, pontos: Array(n === 4 ? 2 : n).fill(0), rodada: -1, dealer: n - 1, vencedor: null, historico: [] };
  dar(s);
  return s;
}

function dar(s) {
  s.rodada++;
  s.dealer = (s.dealer + 1) % s.n;
  s.monte = baralho();
  s.maos = Array.from({ length: s.n }, () => s.monte.splice(0, 3));
  s.mesa = s.monte.splice(0, 4);
  s.capturas = Array.from({ length: nEquipes(s) }, () => []);
  s.escopas = Array(nEquipes(s)).fill(0);
  s.ultimo = null; // última equipe que capturou (leva o que sobrar na mesa)
  s.vez = (s.dealer + 1) % s.n;
  s.fase = 'jogar';
  s.resultado = null;
  s.evento = null;
  // se as 4 cartas da mesa já somam 15 (ou 30), quem distribuiu captura e faz escopa
  const soma = s.mesa.reduce((a, c) => a + valor(c), 0);
  if (soma === 15 || soma === 30) {
    const t = equipe(s, s.dealer);
    s.capturas[t].push(...s.mesa);
    s.mesa = [];
    s.escopas[t] += soma === 15 ? 1 : 2;
    s.ultimo = t;
    s.evento = { tipo: 'abertura', seat: s.dealer, escopas: soma === 15 ? 1 : 2 };
  }
}

export function proxima(s) {
  if (s.fase === 'fimMao') dar(s);
}

const maiorUnico = (nums) => {
  const max = Math.max(...nums);
  return nums.filter((x) => x === max).length === 1 ? nums.indexOf(max) : -1;
};

function encerrar(s) {
  const linhas = s.capturas.map((cs, t) => ({
    cartas: cs.length, ouros: cs.filter((c) => c.n === '♦').length, setebello: cs.some((c) => c.v === '7' && c.n === '♦'),
    escopas: s.escopas[t], total: 0,
  }));
  const maisCartas = maiorUnico(linhas.map((l) => l.cartas));
  const maisOuros = maiorUnico(linhas.map((l) => l.ouros));
  linhas.forEach((l, t) => {
    l.total = l.escopas + (l.setebello ? 1 : 0) + (maisCartas === t ? 1 : 0) + (maisOuros === t ? 1 : 0);
    s.pontos[t] += l.total;
  });
  s.resultado = { linhas, maisCartas, maisOuros };
  s.historico.push({ rodada: s.rodada + 1, totais: linhas.map((l) => l.total) });
  const max = Math.max(...s.pontos);
  const lideres = s.pontos.filter((p) => p === max).length;
  if (max >= s.alvo && lideres === 1) { // empate na meta: joga mais uma rodada
    s.fase = 'fim';
    s.vencedor = s.pontos.indexOf(max);
  } else s.fase = 'fimMao';
}

// Retorna null se ok, ou a mensagem de erro.
export function agir(s, seat, a) {
  if (s.fase !== 'jogar' || s.vez !== seat) return 'Não é a sua vez.';
  if (a?.t !== 'jogar') return 'Ação desconhecida.';
  const mao = s.maos[seat];
  const c = mao.find((x) => x.id === a.id);
  if (!c) return 'Carta inválida.';
  const falta = 15 - valor(c);
  const ids = a.ids ?? [];
  const eq = equipe(s, seat);
  let capturadas = [];
  if (ids.length) {
    capturadas = ids.map((i) => s.mesa.find((m) => m.id === i));
    if (capturadas.some((m) => !m) || new Set(ids).size !== ids.length) return 'Carta da mesa inválida.';
    const soma = capturadas.reduce((x, m) => x + valor(m), 0);
    if (soma !== falta) return `As cartas da mesa precisam somar ${falta} (somam ${soma}).`;
  } else if (combinacoes(s.mesa, falta).length) {
    return 'Essa carta captura algo: escolha as cartas da mesa que fecham 15.';
  }
  mao.splice(mao.indexOf(c), 1);
  const acabou = s.monte.length === 0 && s.maos.every((m) => m.length === 0);
  if (capturadas.length) {
    s.mesa = s.mesa.filter((m) => !capturadas.includes(m));
    s.capturas[eq].push(c, ...capturadas);
    s.ultimo = eq;
    const escopa = s.mesa.length === 0 && !acabou; // escopa na última jogada da rodada não vale
    if (escopa) s.escopas[eq]++;
    s.evento = { tipo: 'capturou', seat, carta: c, capturadas, escopa };
  } else {
    s.mesa.push(c);
    s.evento = { tipo: 'deixou', seat, carta: c };
  }
  if (acabou) {
    s.capturas[s.ultimo ?? eq].push(...s.mesa); // o que sobrou vai para quem capturou por último
    s.mesa = [];
    encerrar(s);
    return null;
  }
  s.vez = (seat + 1) % s.n;
  if (s.maos.every((m) => m.length === 0)) for (let i = 0; i < s.n; i++) s.maos[i] = s.monte.splice(0, 3);
  return null;
}

export function quem(s) {
  return s.fase === 'jogar' ? s.vez : null;
}

export function vista(s, seat) {
  return {
    n: s.n, alvo: s.alvo, pontos: s.pontos, rodada: s.rodada + 1, fase: s.fase, vez: s.vez, dealer: s.dealer,
    mesa: s.mesa, minha: s.maos[seat], qtd: s.maos.map((m) => m.length), monte: s.monte.length,
    capturadas: s.capturas.map((x) => x.length), escopas: s.escopas, equipe: equipe(s, seat),
    evento: s.evento, resultado: s.resultado, historico: s.historico, vencedor: s.vencedor,
  };
}

// ---- bot: prefere escopa, sete de ouros, mais cartas e ouros; evita deixar a mesa fácil para o rival ----
const arriscada = (resto) => { // mesa com soma 5..14 deixa o rival fazer escopa com uma carta só
  const t = resto.reduce((a, c) => a + valor(c), 0);
  return resto.length > 0 && t >= 5 && t <= 14;
};

export function bot(s, seat) {
  const mao = s.maos[seat];
  let melhor = null;
  const acabaria = s.monte.length === 0 && s.maos.every((m, i) => m.length === (i === seat ? 1 : 0));
  for (const c of mao) {
    const comb = combinacoes(s.mesa, 15 - valor(c));
    const opcoes = comb.length ? comb.map((sub) => ({ sub })) : [{ sub: [] }];
    for (const { sub } of opcoes) {
      let nota;
      if (sub.length) {
        const todas = [c, ...sub];
        const resto = s.mesa.filter((m) => !sub.includes(m));
        nota = (resto.length === 0 && !acabaria ? 12 : 0) + (todas.some((x) => x.v === '7' && x.n === '♦') ? 8 : 0)
          + todas.length + todas.filter((x) => x.n === '♦').length * 1.5 + todas.filter((x) => x.v === '7').length * 0.8
          - (arriscada(resto) ? 2 : 0);
      } else {
        nota = -valor(c) * 0.3 - (c.n === '♦' ? 2 : 0) - (c.v === '7' ? 1 : 0) - (arriscada([...s.mesa, c]) ? 3 : 0);
      }
      nota += Math.random() * 0.3;
      if (!melhor || nota > melhor.nota) melhor = { nota, id: c.id, ids: sub.map((m) => m.id) };
    }
  }
  return { t: 'jogar', id: melhor.id, ids: melhor.ids };
}
