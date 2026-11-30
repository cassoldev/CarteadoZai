// Mau Mau: lógica pura, sem DOM. Roda só no anfitrião.
// Regras assumidas (as fontes divergem nas cartas especiais): ver `ajuda` em mau-ui.js.
import { NAIPES } from './truco.js?v=19';

export const id = 'mau';
export const nome = 'Mau Mau';
export const vagas = [2, 3, 4, 5, 6, 7, 8];
export const vagasPadrao = 4;
export const duplas = false;

const CARTAS = 7;
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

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

export function novo(n) {
  const s = { n, vencedor: null };
  s.monte = baralho();
  s.maos = Array.from({ length: n }, () => s.monte.splice(0, CARTAS));
  // a primeira carta da mesa não pode ser especial (7, Valete ou Ás)
  let topo = s.monte.pop();
  while (['7', 'J', 'A'].includes(topo.v)) {
    s.monte.unshift(topo);
    topo = s.monte.pop();
  }
  s.descarte = [topo];
  s.naipe = topo.n; // naipe que vale agora (muda com o Valete)
  s.pena = 0; // cartas a comprar acumuladas pelos 7
  s.vez = 0;
  s.fase = 'jogar'; // 'jogar' | 'comprada' (acabou de comprar e pode jogar essa carta) | 'fim'
  s.evento = null;
  return s;
}

const topo = (s) => s.descarte[s.descarte.length - 1];

// Pode jogar a carta agora? Com pena acumulada só vale outro 7. Valete vale sempre.
function legal(s, c) {
  if (s.pena > 0) return c.v === '7';
  return c.v === 'J' || c.n === s.naipe || c.v === topo(s).v;
}

function comprar(s, seat, qtd) {
  let pegou = 0;
  for (let i = 0; i < qtd; i++) {
    if (!s.monte.length) {
      const t = s.descarte.pop();
      s.monte = embaralhar(s.descarte);
      s.descarte = [t];
    }
    if (!s.monte.length) break; // sem cartas para comprar
    s.maos[seat].push(s.monte.pop());
    pegou++;
  }
  return pegou;
}

const proximo = (s, de, passos = 1) => (de + passos) % s.n;

// Retorna null se ok, ou a mensagem de erro.
export function agir(s, seat, a) {
  if (s.fase === 'fim' || s.vez !== seat) return 'Não é a sua vez.';
  const mao = s.maos[seat];
  switch (a?.t) {
    case 'jogar': {
      const c = mao.find((x) => x.id === a.id);
      if (!c) return 'Carta inválida.';
      if (s.fase === 'comprada' && c !== mao[mao.length - 1]) return 'Depois de comprar, só dá para jogar a carta comprada.';
      if (!legal(s, c)) return s.pena > 0 ? 'Só um 7 vale agora; senão compre as cartas.' : 'Essa carta não combina com a da mesa.';
      if (c.v === 'J' && !NAIPES.includes(a.naipe)) return 'Escolha o naipe do Valete.';
      mao.splice(mao.indexOf(c), 1);
      s.descarte.push(c);
      s.naipe = c.v === 'J' ? a.naipe : c.n;
      if (c.v === '7') s.pena += 2;
      s.evento = { tipo: 'jogou', seat, carta: c, naipe: s.naipe, pena: s.pena };
      if (!mao.length) {
        s.fase = 'fim';
        s.vencedor = seat;
        return null;
      }
      if (mao.length === 1 && !a.mau) { // esqueceu de gritar Mau
        const n = comprar(s, seat, 2);
        s.evento = { ...s.evento, esqueceu: n };
      }
      s.vez = proximo(s, seat, c.v === 'A' ? 2 : 1);
      if (c.v === 'A') s.evento = { ...s.evento, pulou: proximo(s, seat) };
      s.fase = 'jogar';
      return null;
    }
    case 'comprar': {
      if (s.fase !== 'jogar') return 'Você já comprou.';
      if (s.pena > 0) {
        const n = comprar(s, seat, s.pena);
        s.evento = { tipo: 'pena', seat, n };
        s.pena = 0;
        s.vez = proximo(s, seat);
        return null;
      }
      if (mao.some((c) => legal(s, c))) return 'Você tem carta para jogar.';
      const n = comprar(s, seat, 1);
      s.evento = { tipo: 'comprou', seat, n };
      if (n && legal(s, mao[mao.length - 1])) s.fase = 'comprada'; // pode jogar a carta comprada
      else s.vez = proximo(s, seat);
      return null;
    }
    case 'passar':
      if (s.fase !== 'comprada') return 'Não dá para passar agora.';
      s.vez = proximo(s, seat);
      s.fase = 'jogar';
      return null;
    default:
      return 'Ação desconhecida.';
  }
}

export function quem(s) {
  return s.fase === 'fim' ? null : s.vez;
}

export function vista(s, seat) {
  const minhaVez = s.fase !== 'fim' && s.vez === seat;
  return {
    n: s.n, minha: s.maos[seat], qtd: s.maos.map((m) => m.length), topo: topo(s), naipe: s.naipe, pena: s.pena,
    vez: s.vez, fase: s.fase, monte: s.monte.length, descarteQtd: s.descarte.length, vencedor: s.vencedor,
    evento: s.evento, legais: minhaVez ? s.maos[seat].filter((c) => legal(s, c) && (s.fase !== 'comprada' || c === s.maos[seat][s.maos[seat].length - 1])).map((c) => c.id) : [],
    podeComprar: minhaVez && s.fase === 'jogar' && (s.pena > 0 || !s.maos[seat].some((c) => legal(s, c))),
  };
}

export function bot(s, seat) {
  const mao = s.maos[seat];
  const v = vista(s, seat);
  if (!v.legais.length) return s.fase === 'comprada' ? { t: 'passar' } : { t: 'comprar' };
  const opcoes = mao.filter((c) => v.legais.includes(c.id));
  // guarda o Valete para quando não houver outra jogada; gosta de 7 e Ás (atrapalham o próximo)
  const nota = (c) => (c.v === 'J' ? 100 : c.v === '7' || c.v === 'A' ? -5 : 0) + Math.random();
  const c = [...opcoes].sort((a, b) => nota(a) - nota(b))[0];
  // com o Valete, escolhe o naipe que mais sobra na mão
  const contagem = (n) => mao.filter((x) => x !== c && x.n === n).length;
  const naipe = [...NAIPES].sort((a, b) => contagem(b) - contagem(a))[0];
  return { t: 'jogar', id: c.id, naipe, mau: Math.random() > 0.08 }; // às vezes esquece o Mau
}
