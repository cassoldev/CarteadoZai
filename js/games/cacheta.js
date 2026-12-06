// Cacheta: lógica pura, sem DOM. Roda só no anfitrião.
// Regras assumidas (as buscas não acharam uma fonte única): ver `ajuda` em cacheta-ui.js.
import { NAIPES } from './truco.js?v=32';

export const id = 'cacheta';
export const nome = 'Cacheta';
export const vagas = [2, 3, 4, 5, 6, 7, 8];
export const vagasPadrao = 4;
export const duplas = false;
export const pausa = 7000; // tempo mostrando quem bateu

export const TENTOS = 10;
const CARTAS = 9;
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const pos = (v) => RANKS.indexOf(v) + 1; // A=1 ... K=13 (o ás também vale 14 no fim da sequência)
export const cid = (c) => c.id;

function baralho() {
  const d = [];
  for (let k = 0; k < 2; k++) for (const v of RANKS) for (const n of NAIPES) d.push({ v, n, id: `${v}${n}${k}` });
  return embaralhar(d);
}
function embaralhar(d) {
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

// ---- jogos: trinca (mesmo valor, naipes diferentes) e sequência (mesmo naipe, valores seguidos) ----
// `coringa` diz quais cartas valem qualquer carta: valor e naipe (ex.: '7♥', só o 7 de copas)
// ou só o valor (ex.: '7', os 7 de todos os naipes; usado nos testes e por compatibilidade).
export const ehCoringa = (c, coringa) => coringa === c.v || coringa === c.v + c.n;

export function tipoJogo(cards, coringa) {
  if (cards.length < 3) return null;
  const nat = cards.filter((c) => !ehCoringa(c, coringa));
  // só coringas: valem pelo próprio valor e formam trinca normal (ex.: 7♠ 7♥ 7♦ com coringa 7)
  if (nat.length === 0) return cards.length <= 4 && new Set(cards.map((c) => c.n)).size === cards.length ? 'trinca' : null;
  if (cards.length <= 4 && nat.every((c) => c.v === nat[0].v) && new Set(nat.map((c) => c.n)).size === nat.length) return 'trinca';
  if (cards.length <= 13 && nat.every((c) => c.n === nat[0].n)) {
    const rs = nat.map((c) => pos(c.v));
    if (new Set(rs).size !== rs.length) return null;
    const L = cards.length;
    for (const o of rs.includes(1) ? [rs, rs.map((r) => (r === 1 ? 14 : r))] : [rs]) {
      const mn = Math.min(...o), mx = Math.max(...o);
      if (mx - mn + 1 > L) continue;
      if (Math.max(1, mx - L + 1) <= Math.min(mn, 15 - L)) return 'seq';
    }
  }
  return null;
}

// Coloca as cartas do jogo na ordem de leitura (coringas nos buracos da sequência).
export function ordenarJogo(cards, coringa) {
  const nat = cards.filter((c) => !ehCoringa(c, coringa));
  const wild = cards.filter((c) => ehCoringa(c, coringa));
  if (tipoJogo(cards, coringa) === 'trinca') return [...nat.sort((a, b) => NAIPES.indexOf(a.n) - NAIPES.indexOf(b.n)), ...wild];
  const rs = nat.map((c) => pos(c.v));
  const L = cards.length;
  for (const alto of rs.includes(1) ? [false, true] : [false]) {
    const val = (c) => (alto && c.v === 'A' ? 14 : pos(c.v));
    const mn = Math.min(...nat.map(val)), mx = Math.max(...nat.map(val));
    if (mx - mn + 1 > L) continue;
    const s = Math.max(1, mx - L + 1);
    if (s > Math.min(mn, 15 - L)) continue;
    const w = [...wild];
    const out = [];
    for (let r = s; r < s + L; r++) out.push(nat.find((c) => val(c) === r) ?? w.shift());
    return out;
  }
  return cards;
}

const subconjuntos = (arr, minimo) => {
  const m = arr.length, saida = [];
  for (let mask = 1; mask < 1 << m; mask++) {
    const pega = [], resto = [];
    for (let i = 0; i < m; i++) (mask & (1 << i) ? pega : resto).push(arr[i]);
    if (pega.length >= minimo) saida.push([pega, resto]);
  }
  return saida;
};

// Divide todas as cartas em jogos, ou null se não der.
export function particionar(cards, coringa) {
  if (!cards.length) return [];
  const [x, ...resto] = cards;
  for (const [pega, sobra] of subconjuntos(resto, 2)) {
    const jogo = [x, ...pega];
    if (!tipoJogo(jogo, coringa)) continue;
    const r = particionar(sobra, coringa);
    if (r) return [jogo, ...r];
  }
  return null;
}

// Arranjo que cobre o máximo de cartas com jogos; as demais ficam soltas.
export function melhorCobertura(cards, coringa) {
  if (cards.length < 3) return { jogos: [], soltas: [...cards] };
  const [x, ...resto] = cards;
  const sem = melhorCobertura(resto, coringa);
  let melhor = { jogos: sem.jogos, soltas: [x, ...sem.soltas] };
  for (const [pega, sobra] of subconjuntos(resto, 2)) {
    const jogo = [x, ...pega];
    if (!tipoJogo(jogo, coringa)) continue;
    const r = melhorCobertura(sobra, coringa);
    if (r.soltas.length < melhor.soltas.length) melhor = { jogos: [jogo, ...r.jogos], soltas: r.soltas };
  }
  return melhor;
}

// ---- partida ----
const vivos = (s) => s.tentos.map((t, i) => (t > 0 ? i : -1)).filter((i) => i >= 0);
function proximoVivo(s, de) {
  for (let k = 1; k <= s.n; k++) {
    const i = (de + k) % s.n;
    if (s.tentos[i] > 0) return i;
  }
  return de;
}

export function novo(n) {
  const s = { n, tentos: Array(n).fill(TENTOS), rodada: -1, dealer: n - 1, vencedor: null, historico: [] };
  dar(s);
  return s;
}

function dar(s) {
  s.rodada++;
  s.dealer = proximoVivo(s, s.dealer);
  s.monte = baralho();
  s.maos = Array.from({ length: s.n }, () => []);
  for (const i of vivos(s)) s.maos[i] = s.monte.splice(0, CARTAS);
  s.vira = s.monte.pop();
  s.manilha = RANKS[(pos(s.vira.v)) % RANKS.length] + s.vira.n; // coringa: a carta seguinte à vira, do mesmo naipe (ex.: vira 6♥ → 7♥)
  s.descarte = []; // a rodada começa com o descarte vazio (a vira fica à parte, só define o coringa)
  s.vez = proximoVivo(s, s.dealer);
  s.fase = 'comprar';
  s.pegou = null; // carta que veio do descarte nesta jogada (não pode voltar)
  s.bateu = null;
  s.resultado = null;
}

export function proxima(s) {
  if (s.fase === 'fimMao') dar(s);
}

// Cartas que, descartadas agora, deixam a mão inteira em jogos (ou seja, dá para bater).
function podeBater(s, seat) {
  if (s.fase !== 'descartar' || s.vez !== seat) return [];
  const mao = s.maos[seat];
  return mao.filter((d) => d.id !== s.pegou && particionar(mao.filter((c) => c !== d), s.manilha)).map((c) => c.id);
}

// com10: bateu com as 10 cartas (sem descartar), e os outros perdem 2 tentos em vez de 1.
function encerrar(s, seat, jogos, com10) {
  const perdeu = com10 ? 2 : 1;
  const linhas = vivos(s).filter((i) => i !== seat).map((i) => ({ seat: i, perdeu, soltas: melhorCobertura(s.maos[i], s.manilha).soltas.length }));
  for (const l of linhas) s.tentos[l.seat] = Math.max(0, s.tentos[l.seat] - l.perdeu);
  s.bateu = { seat, jogos: jogos.map((j) => ordenarJogo(j, s.manilha)), com10 };
  s.resultado = { seat, com10, linhas };
  s.historico.push({ rodada: s.rodada + 1, vencedor: seat, com10, linhas });
  if (vivos(s).length <= 1) {
    s.fase = 'fim';
    s.vencedor = seat;
  } else s.fase = 'fimMao';
}

function reporMonte(s) {
  if (s.monte.length || s.descarte.length < 2) return;
  const topo = s.descarte.pop();
  s.monte = embaralhar(s.descarte);
  s.descarte = [topo];
}

// Retorna null se ok, ou a mensagem de erro.
export function agir(s, seat, a) {
  if (s.vez !== seat) return 'Não é a sua vez.';
  switch (a?.t) {
    case 'monte':
      if (s.fase !== 'comprar') return 'Você já comprou. Descarte uma carta.';
      reporMonte(s);
      if (!s.monte.length) return 'Não há cartas para comprar.';
      s.maos[seat].push(s.monte.pop());
      s.pegou = null;
      s.fase = 'descartar';
      return null;
    case 'pegar':
      if (s.fase !== 'comprar') return 'Você já comprou. Descarte uma carta.';
      if (!s.descarte.length) return 'O descarte está vazio: compre do monte.';
      s.pegou = s.descarte[s.descarte.length - 1].id;
      s.maos[seat].push(s.descarte.pop());
      s.fase = 'descartar';
      return null;
    case 'descartar': {
      if (s.fase !== 'descartar') return 'Compre uma carta primeiro.';
      const i = s.maos[seat].findIndex((c) => c.id === a.id);
      if (i < 0) return 'Carta inválida.';
      if (a.id === s.pegou) return 'Não dá para devolver a carta que você acabou de pegar.';
      s.descarte.push(s.maos[seat].splice(i, 1)[0]);
      s.vez = proximoVivo(s, seat);
      s.fase = 'comprar';
      s.pegou = null;
      return null;
    }
    case 'bater': {
      if (s.fase !== 'descartar') return 'Compre uma carta primeiro.';
      if (a.dez) { // bater com as 10: a carta comprada entra num jogo e não sobra nada para descartar
        const todos = particionar(s.maos[seat], s.manilha);
        if (!todos) return 'As 10 cartas ainda não formam jogos.';
        encerrar(s, seat, todos, true);
        return null;
      }
      const i = s.maos[seat].findIndex((c) => c.id === a.id);
      if (i < 0) return 'Carta inválida.';
      if (a.id === s.pegou) return 'Não dá para devolver a carta que você acabou de pegar.';
      const resto = s.maos[seat].filter((_, k) => k !== i);
      const jogos = particionar(resto, s.manilha);
      if (!jogos) return 'Essas cartas ainda não formam jogos.';
      s.descarte.push(s.maos[seat][i]);
      s.maos[seat] = resto;
      encerrar(s, seat, jogos, false);
      return null;
    }
    default:
      return 'Ação desconhecida.';
  }
}

// Quem precisa agir agora (para os bots), ou null.
export function quem(s) {
  return s.fase === 'comprar' || s.fase === 'descartar' ? s.vez : null;
}

export function vista(s, seat) {
  return {
    n: s.n, tentos: s.tentos, rodada: s.rodada + 1, vira: s.vira, manilha: s.manilha, fase: s.fase, vez: s.vez,
    dealer: s.dealer, minha: s.maos[seat], qtd: s.maos.map((m) => m.length), monte: s.monte.length,
    topo: s.descarte[s.descarte.length - 1] ?? null, descarteQtd: s.descarte.length,
    pegou: s.vez === seat ? s.pegou : null, podeBater: podeBater(s, seat),
    bater10: s.fase === 'descartar' && s.vez === seat && !!particionar(s.maos[seat], s.manilha), bateu: s.bateu, resultado: s.resultado,
    historico: s.historico, vencedor: s.vencedor,
  };
}

const peso = (c) => Math.min(10, pos(c.v)); // carta alta solta pesa mais: descarta-se primeiro

export function bot(s, seat) {
  const m = s.manilha;
  const mao = s.maos[seat];
  if (s.fase === 'comprar') {
    const topo = s.descarte[s.descarte.length - 1];
    const antes = melhorCobertura(mao, m).soltas.length;
    const depois = topo ? melhorCobertura([...mao, topo], m).soltas.length : antes + 1;
    // pega o descarte se ele entra num jogo (a mão com 10 cartas cobre mais que a de 9)
    return { t: depois < antes + 1 ? 'pegar' : 'monte' };
  }
  if (s.fase === 'descartar' && particionar(mao, m)) return { t: 'bater', dez: true }; // com 10 os outros perdem 2
  const bater = podeBater(s, seat);
  if (bater.length) return { t: 'bater', id: bater[0] };
  let melhor = null;
  for (const d of mao) {
    if (d.id === s.pegou) continue;
    const soltas = melhorCobertura(mao.filter((c) => c !== d), m).soltas.length;
    const nota = soltas * 100 + (ehCoringa(d, m) ? 50 : 0) - peso(d); // menos soltas; guarda o coringa; joga as cartas altas
    if (!melhor || nota < melhor.nota) melhor = { nota, id: d.id };
  }
  return { t: 'descartar', id: melhor.id };
}
