// 21 entre amigos: todos contra todos, sem banca. Lógica pura, sem DOM. Roda só no anfitrião.
// Ganha o pote quem chegar mais perto de 21 sem estourar. As fontes não definem pote, empate nem
// ordem (cada mesa combina), então as escolhas estão em `ajuda` (vinteum-ui.js).
import { NAIPES } from './truco.js?v=29';
import { pontos } from './blackjack.js?v=29';

export const id = 'vinteum';
export const nome = '21 entre amigos';
export const vagas = [2, 3, 4, 5, 6, 7, 8];
export const vagasPadrao = 4;
export const duplas = false;
export const pausa = 7000;
export const opcoes = [
  { id: 'saldo', rotulo: 'Saldo inicial', valores: [500, 1000, 2000, 5000], padrao: 1000 },
  { id: 'ante', rotulo: 'Aposta de cada rodada', valores: [10, 20, 50, 100], padrao: 20 },
  { id: 'rodadas', rotulo: 'Rodadas', valores: [10, 20, 30], padrao: 20 },
];

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function baralho(fora = []) {
  const usadas = new Set(fora.map((c) => c.id));
  const d = [];
  for (const v of RANKS) for (const n of NAIPES) if (!usadas.has(`${v}${n}`)) d.push({ v, n, id: `${v}${n}` });
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

export function novo(n, opc = {}) {
  const saldo = Number(opc?.saldo) || 1000;
  const ante = Number(opc?.ante) || 20;
  const rodadasTotal = Number(opc?.rodadas) || 20;
  const s = { n, saldo, ante, rodadasTotal, fichas: Array(n).fill(saldo), rodada: -1, vencedor: null, historico: [] };
  dar(s);
  return s;
}

function fim(s) {
  s.fase = 'fim';
  s.vencedor = s.fichas.indexOf(Math.max(...s.fichas));
}

function dar(s) {
  s.rodada++;
  s.jogam = s.fichas.map((f) => f >= s.ante);
  const seats = s.jogam.map((j, i) => (j ? i : -1)).filter((i) => i >= 0);
  if (s.rodada >= s.rodadasTotal || seats.length < 2) return fim(s);
  s.resultado = null;
  s.evento = null;
  s.sapato = baralho();
  s.maos = Array.from({ length: s.n }, () => ({ cartas: [], estado: 'fora' }));
  // quem começa muda a cada rodada: a vantagem de jogar por último passa por todos
  s.inicio = seats[s.rodada % seats.length];
  s.ordem = [...seats.filter((i) => i >= s.inicio), ...seats.filter((i) => i < s.inicio)];
  for (const i of seats) { s.fichas[i] -= s.ante; s.maos[i] = { cartas: [], estado: 'jogando' }; }
  s.pote = s.ante * seats.length;
  for (let k = 0; k < 2; k++) for (const i of seats) s.maos[i].cartas.push(compra(s));
  for (const i of seats) if (naturalDe(s.maos[i])) s.maos[i].estado = 'parou'; // 21 natural não precisa de mais carta
  s.fase = 'jogar';
  avancar(s, -1);
}

// Se o baralho acabar (muita gente pedindo carta), baralha as que não estão em jogo.
function compra(s) {
  if (!s.sapato.length) s.sapato = baralho(s.maos.flatMap((m) => m.cartas));
  return s.sapato.pop();
}

export const naturalDe = (m) => m.cartas.length === 2 && pontos(m.cartas).total === 21;

// Passa a vez ao próximo da ordem que ainda joga; sem ninguém, vai para a apuração.
function avancar(s, posAtual) {
  for (let k = posAtual + 1; k < s.ordem.length; k++) {
    if (s.maos[s.ordem[k]].estado === 'jogando') { s.vez = s.ordem[k]; s.pos = k; return; }
  }
  apurar(s);
}

function apurar(s) {
  const seats = s.ordem;
  const nota = (i) => {
    const m = s.maos[i];
    const t = pontos(m.cartas).total;
    return m.estado === 'estourou' ? -1 : t * 10 + (naturalDe(m) ? 1 : 0); // 21 natural vence os outros 21
  };
  const melhor = Math.max(...seats.map(nota));
  const ganhos = Object.fromEntries(seats.map((i) => [i, 0]));
  let vencedores = [];
  if (melhor < 0) { // todos estouraram: cada um recebe a sua aposta de volta
    for (const i of seats) { s.fichas[i] += s.ante; ganhos[i] = s.ante; }
  } else {
    vencedores = seats.filter((i) => nota(i) === melhor);
    const parte = Math.floor(s.pote / vencedores.length);
    let resto = s.pote - parte * vencedores.length;
    for (const i of vencedores) { // a sobra vai para quem jogou primeiro
      const x = parte + (resto > 0 ? 1 : 0);
      if (resto > 0) resto--;
      s.fichas[i] += x;
      ganhos[i] = x;
    }
  }
  s.resultado = {
    todosEstouraram: melhor < 0, vencedores, pote: s.pote, natural: melhor >= 0 && melhor % 10 === 1,
    linhas: Object.fromEntries(seats.map((i) => [i, { total: pontos(s.maos[i].cartas).total, estado: s.maos[i].estado, natural: naturalDe(s.maos[i]), ganho: ganhos[i], liquido: ganhos[i] - s.ante }])),
  };
  s.historico.push({ rodada: s.rodada + 1, vencedores, pote: s.pote, todosEstouraram: melhor < 0 });
  s.fase = s.rodada + 1 >= s.rodadasTotal || s.fichas.filter((f) => f >= s.ante).length < 2 ? 'fim' : 'fimMao';
  if (s.fase === 'fim') s.vencedor = s.fichas.indexOf(Math.max(...s.fichas));
}

export function proxima(s) {
  if (s.fase === 'fimMao') dar(s);
}

// Retorna null se ok, ou a mensagem de erro.
export function agir(s, seat, a) {
  if (s.fase !== 'jogar' || s.vez !== seat) return 'Não é a sua vez.';
  const m = s.maos[seat];
  if (a?.t === 'pedir') {
    m.cartas.push(compra(s));
    const t = pontos(m.cartas).total;
    if (t > 21) m.estado = 'estourou';
    else if (t === 21) m.estado = 'parou';
    s.evento = { tipo: 'pediu', seat, estourou: t > 21 };
  } else if (a?.t === 'parar') {
    m.estado = 'parou';
    s.evento = { tipo: 'parou', seat };
  } else return 'Ação desconhecida.';
  if (m.estado === 'jogando') return null; // pode pedir de novo
  avancar(s, s.pos);
  return null;
}

export function quem(s) {
  return s.fase === 'jogar' ? s.vez : null;
}

// Cada um vê só as próprias cartas. As dos outros só aparecem se estourarem ou na apuração.
export function vista(s, seat) {
  const revela = s.fase === 'fimMao' || s.fase === 'fim';
  return {
    n: s.n, saldo: s.saldo, ante: s.ante, rodada: s.rodada + 1, rodadasTotal: s.rodadasTotal, fase: s.fase, vez: s.vez,
    fichas: s.fichas, pote: s.pote ?? 0, jogam: s.jogam, inicio: s.inicio, ordem: s.ordem ?? [],
    maos: (s.maos ?? []).map((m, i) => ({
      qtd: m.cartas.length, estado: m.estado,
      cartas: i === seat || revela || m.estado === 'estourou' ? m.cartas : null,
    })),
    resultado: s.resultado ?? null, evento: s.evento ?? null, historico: s.historico, vencedor: s.vencedor,
    minha: [], qtd: (s.maos ?? []).map((m) => m.cartas.length),
  };
}

// ---- bot: usa só o que a mesa vê (quem já estourou e quem já parou) ----
export function bot(s, seat) {
  const m = s.maos[seat];
  const { total, suave } = pontos(m.cartas);
  const outros = s.ordem.filter((i) => i !== seat);
  const jaJogaram = outros.filter((i) => s.maos[i].estado !== 'jogando' && s.ordem.indexOf(i) < s.ordem.indexOf(seat));
  const faltam = outros.filter((i) => s.ordem.indexOf(i) > s.ordem.indexOf(seat));
  // todos os outros já estouraram: parar já garante o pote
  if (!faltam.length && jaJogaram.length && jaJogaram.every((i) => s.maos[i].estado === 'estourou')) return { t: 'parar' };
  const limite = 16 + (Math.random() < 0.3 ? 1 : 0) - (suave ? 0 : 0);
  if (total <= 11) return { t: 'pedir' };
  if (suave && total <= 17) return { t: 'pedir' }; // com ás valendo 11 não estoura na próxima
  return total <= limite ? { t: 'pedir' } : { t: 'parar' };
}
