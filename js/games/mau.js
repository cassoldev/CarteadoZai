// Mau Mau: lógica pura, sem DOM. Roda só no anfitrião.
// Regras: as fontes divergem nas cartas especiais; aqui valem 7 (+2), Valete, Ás, Dama (inverte) e a
// "rodadinha de 2" da mesa do usuário. Ver `ajuda` em mau-ui.js.
import { NAIPES } from './truco.js?v=32';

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
  // a primeira carta da mesa não pode ser especial (7, Valete, Ás, Dama ou 2)
  let topo = s.monte.pop();
  while (['7', 'J', 'A', 'Q', '2'].includes(topo.v)) {
    s.monte.unshift(topo);
    topo = s.monte.pop();
  }
  s.descarte = [topo];
  s.naipe = topo.n; // naipe que vale agora (muda com o Valete)
  s.pena = 0; // cartas a comprar acumuladas pelos 7
  s.dir = 1; // sentido da mesa: 1 horário, -1 anti-horário (a Dama inverte)
  s.rodinha = null; // assento de quem iniciou a rodadinha de 2 em andamento
  s.bloqueios = 0; // vezes seguidas em que alguém precisou comprar e não havia carta
  s.vez = 0;
  s.fase = 'jogar'; // 'jogar' | 'comprada' (acabou de comprar e pode jogar essa carta) | 'fim'
  s.evento = null;
  return s;
}

const topo = (s) => s.descarte[s.descarte.length - 1];

// Pode jogar a carta agora? Com pena acumulada só vale outro 7; na rodadinha de 2 só vale outro 2.
// Fora disso, o Valete vale sempre.
function legal(s, c) {
  if (s.pena > 0) return c.v === '7';
  if (s.rodinha !== null) return c.v === '2';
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

const proximo = (s, de, passos = 1) => (((de + s.dir * passos) % s.n) + s.n) % s.n;

// Todos tentaram comprar e as cartas acabaram: a partida termina e vence quem tem menos cartas.
function semCartas(s, n) {
  s.bloqueios = n ? 0 : s.bloqueios + 1;
  if (s.bloqueios < s.n) return false;
  const min = Math.min(...s.maos.map((m) => m.length));
  s.vencedor = s.maos.findIndex((m) => m.length === min);
  s.fase = 'fim';
  s.evento = { tipo: 'sem-monte', seat: s.vencedor };
  return true;
}

// Passa a vez. A rodadinha de 2 acaba quando a vez volta para quem a iniciou.
function passarVez(s, seat, passos = 1) {
  s.vez = proximo(s, seat, passos);
  if (s.rodinha !== null && s.vez === s.rodinha) {
    s.rodinha = null;
    return true;
  }
  return false;
}

// Retorna null se ok, ou a mensagem de erro.
export function agir(s, seat, a) {
  if (s.fase === 'fim' || s.vez !== seat) return 'Não é a sua vez.';
  const mao = s.maos[seat];
  switch (a?.t) {
    case 'jogar': {
      const c = mao.find((x) => x.id === a.id);
      if (!c) return 'Carta inválida.';
      if (s.fase === 'comprada' && c !== mao[mao.length - 1]) return 'Depois de comprar, só dá para jogar a carta comprada.';
      if (!legal(s, c)) {
        if (s.pena > 0) return 'Só um 7 vale agora; senão compre as cartas.';
        if (s.rodinha !== null) return 'Rodadinha de 2: jogue um 2 ou compre 1 carta.';
        return 'Essa carta não combina com a da mesa.';
      }
      if (c.v === 'J' && !NAIPES.includes(a.naipe)) return 'Escolha o naipe do Valete.';
      mao.splice(mao.indexOf(c), 1);
      s.descarte.push(c);
      s.bloqueios = 0;
      s.naipe = c.v === 'J' ? a.naipe : c.n;
      if (c.v === '7') s.pena += 2;
      if (c.v === '2') s.rodinha = seat; // quem joga um 2 inicia (ou reinicia) a rodadinha
      const inverte = c.v === 'Q' && s.n > 2; // com 2 jogadores a Dama funciona como o Ás
      if (inverte) s.dir = -s.dir;
      s.evento = { tipo: 'jogou', seat, carta: c, naipe: s.naipe, pena: s.pena, rodinha: c.v === '2', inverteu: inverte };
      if (!mao.length) {
        s.fase = 'fim';
        s.vencedor = seat;
        return null;
      }
      if (mao.length === 1 && !a.mau) { // esqueceu de gritar Mau
        const n = comprar(s, seat, 2);
        s.evento = { ...s.evento, esqueceu: n };
      }
      const pula = c.v === 'A' || (c.v === 'Q' && s.n === 2);
      if (pula) s.evento = { ...s.evento, pulou: proximo(s, seat) };
      passarVez(s, seat, pula ? 2 : 1);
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
        semCartas(s, n);
        return null;
      }
      if (s.rodinha !== null) { // rodadinha de 2: quem não joga um 2 compra 1 carta e passa a vez
        const n = comprar(s, seat, 1);
        const terminou = passarVez(s, seat);
        s.evento = { tipo: 'rodinha-comprou', seat, n, terminou };
        semCartas(s, n);
        return null;
      }
      if (mao.some((c) => legal(s, c))) return 'Você tem carta para jogar.';
      const n = comprar(s, seat, 1);
      s.evento = { tipo: 'comprou', seat, n };
      if (n && legal(s, mao[mao.length - 1])) s.fase = 'comprada'; // pode jogar a carta comprada
      else { s.vez = proximo(s, seat); semCartas(s, n); }
      return null;
    }
    case 'passar':
      if (s.fase !== 'comprada') return 'Não dá para passar agora.';
      passarVez(s, seat);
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
    n: s.n, minha: s.maos[seat], qtd: s.maos.map((m) => m.length), topo: topo(s), naipe: s.naipe, pena: s.pena, dir: s.dir, rodinha: s.rodinha,
    vez: s.vez, fase: s.fase, monte: s.monte.length, descarteQtd: s.descarte.length, vencedor: s.vencedor,
    evento: s.evento, legais: minhaVez ? s.maos[seat].filter((c) => legal(s, c) && (s.fase !== 'comprada' || c === s.maos[seat][s.maos[seat].length - 1])).map((c) => c.id) : [],
    podeComprar: minhaVez && s.fase === 'jogar' && (s.pena > 0 || s.rodinha !== null || !s.maos[seat].some((c) => legal(s, c))),
  };
}

export function bot(s, seat) {
  const mao = s.maos[seat];
  const v = vista(s, seat);
  if (!v.legais.length) return s.fase === 'comprada' ? { t: 'passar' } : { t: 'comprar' };
  const opcoes = mao.filter((c) => v.legais.includes(c.id));
  // guarda o Valete para quando não houver outra jogada; gosta de 7, Ás e Dama (atrapalham o próximo);
  // só inicia uma rodadinha de 2 quando sobra poucas cartas ou não há outra jogada (senão ela gira sem fim)
  const nota = (c) => (c.v === 'J' ? 100 : c.v === '7' || c.v === 'A' ? -5 : c.v === 'Q' ? -2 : c.v === '2' && s.rodinha === null && mao.length > 3 ? 8 : 0) + Math.random();
  const c = [...opcoes].sort((a, b) => nota(a) - nota(b))[0];
  // com o Valete, escolhe o naipe que mais sobra na mão
  const contagem = (n) => mao.filter((x) => x !== c && x.n === n).length;
  const naipe = [...NAIPES].sort((a, b) => contagem(b) - contagem(a))[0];
  return { t: 'jogar', id: c.id, naipe, mau: Math.random() > 0.08 }; // às vezes esquece o Mau
}
