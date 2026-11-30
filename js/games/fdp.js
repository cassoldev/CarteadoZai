// Filha da Puta (também chamado Fodinha): lógica pura, sem DOM. Roda só no anfitrião.
// Regras assumidas (as buscas não acharam uma fonte): ver `ajuda` em fdp-ui.js.
import { NAIPES, VALORES, forca, idc } from './truco.js?v=9';

export const id = 'fdp';
export const nome = 'Filha da Puta';
export const vagas = [2, 3, 4, 5, 6, 7, 8, 9, 10];
export const vagasPadrao = 4;
export const duplas = false;
export const pausa = 5000; // tempo mostrando o resultado da rodada

export const VIDAS = 5;
const MAX_CARTAS = 5;

// Cartas por rodada: sobe até o máximo, desce até 2 e recomeça em 1.
function sequencia(n) {
  const max = Math.max(1, Math.min(MAX_CARTAS, Math.floor(39 / n))); // baralho de 40: n*cartas + vira
  const s = [];
  for (let c = 1; c <= max; c++) s.push(c);
  for (let c = max - 1; c >= 2; c--) s.push(c);
  return s;
}

function baralho() {
  const d = [];
  for (const v of VALORES) for (const n of NAIPES) d.push({ v, n });
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

const vivos = (s) => s.vidas.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0);
function proximoVivo(s, de) {
  for (let k = 1; k <= s.n; k++) {
    const i = (de + k) % s.n;
    if (s.vidas[i] > 0) return i;
  }
  return de;
}

export function novo(n) {
  const s = { n, vidas: Array(n).fill(VIDAS), seq: sequencia(n), rodada: -1, dealer: n - 1, vencedor: null, historico: [] };
  dar(s);
  return s;
}

function dar(s) {
  s.rodada++;
  s.dealer = proximoVivo(s, s.dealer);
  s.cartasPorMao = s.seq[s.rodada % s.seq.length];
  const d = baralho();
  s.maos = Array.from({ length: s.n }, () => []);
  for (const i of vivos(s)) s.maos[i] = d.splice(0, s.cartasPorMao);
  s.vira = d.pop();
  s.manilha = VALORES[(VALORES.indexOf(s.vira.v) + 1) % VALORES.length];
  s.lider = proximoVivo(s, s.dealer);
  s.vez = s.lider;
  s.palpites = Array(s.n).fill(null);
  s.ganhas = Array(s.n).fill(0);
  s.mesa = [];
  s.vazas = [];
  s.resultado = null;
  s.fase = 'palpite';
}

export function proxima(s) {
  if (s.fase === 'fimMao') dar(s);
}

// Quanto o palpite do último a falar não pode valer (para a conta não fechar), ou null.
function proibido(s, seat) {
  if (s.fase !== 'palpite' || s.vez !== seat) return null;
  const faltam = vivos(s).filter((i) => s.palpites[i] === null);
  if (faltam.length !== 1) return null;
  const soma = s.palpites.reduce((a, p) => a + (p ?? 0), 0);
  const x = s.cartasPorMao - soma;
  return x >= 0 && x <= s.cartasPorMao ? x : null;
}

// Cartas de mesma força se anulam; ganha a mais forte que ficou sozinha (ou ninguém).
function vencedorDaVaza(mesa, manilha) {
  const por = new Map();
  for (const m of mesa) {
    const f = forca(m.c, manilha);
    por.set(f, [...(por.get(f) ?? []), m.seat]);
  }
  for (const f of [...por.keys()].sort((a, b) => b - a)) if (por.get(f).length === 1) return por.get(f)[0];
  return null;
}

function fecharVaza(s) {
  const primeiro = s.mesa[0].seat;
  const venc = vencedorDaVaza(s.mesa, s.manilha);
  s.vazas.push({ cartas: s.mesa, seat: venc });
  s.mesa = [];
  if (venc !== null) s.ganhas[venc]++;
  if (s.vazas.length < s.cartasPorMao) {
    s.vez = venc ?? primeiro;
    return;
  }
  // fim da rodada: perde tantas vidas quanto errou o palpite
  const linhas = vivos(s).map((i) => ({ seat: i, palpite: s.palpites[i], ganhas: s.ganhas[i], perdeu: Math.abs(s.palpites[i] - s.ganhas[i]) }));
  for (const l of linhas) s.vidas[l.seat] -= l.perdeu;
  s.resultado = linhas;
  s.historico.push({ rodada: s.rodada + 1, cartas: s.cartasPorMao, linhas });
  const vivem = vivos(s);
  if (vivem.length <= 1) {
    s.fase = 'fim';
    s.vencedor = vivem[0] ?? s.vidas.indexOf(Math.max(...s.vidas)); // todos zeraram juntos: vence quem ficou menos negativo
  } else s.fase = 'fimMao';
}

// Retorna null se ok, ou a mensagem de erro.
export function agir(s, seat, a) {
  switch (a?.t) {
    case 'palpite': {
      if (s.fase !== 'palpite' || s.vez !== seat) return 'Não é a sua vez de palpitar.';
      const n = Number(a.n);
      if (!Number.isInteger(n) || n < 0 || n > s.cartasPorMao) return 'Palpite inválido.';
      if (n === proibido(s, seat)) return 'Esse palpite fecha a conta. Escolha outro.';
      s.palpites[seat] = n;
      if (vivos(s).every((i) => s.palpites[i] !== null)) {
        s.fase = 'jogar';
        s.vez = s.lider;
      } else s.vez = proximoVivo(s, seat);
      return null;
    }
    case 'carta': {
      if (s.fase !== 'jogar' || s.vez !== seat) return 'Não é a sua vez.';
      const mao = s.maos[seat];
      // na rodada de 1 carta o jogador não vê a própria carta: qualquer clique joga a única
      const i = mao.length === 1 ? 0 : mao.findIndex((c) => idc(c) === a.id);
      if (i < 0) return 'Carta inválida.';
      s.mesa.push({ seat, c: mao.splice(i, 1)[0] });
      if (s.mesa.length < vivos(s).length) s.vez = proximoVivo(s, seat);
      else fecharVaza(s);
      return null;
    }
    default:
      return 'Ação desconhecida.';
  }
}

// Quem precisa agir agora (para os bots), ou null.
export function quem(s) {
  return s.fase === 'palpite' || s.fase === 'jogar' ? s.vez : null;
}

// Na rodada de 1 carta cada um vê as cartas dos outros, mas não a própria.
export function vista(s, seat) {
  const cega = s.cartasPorMao === 1;
  return {
    n: s.n, vidas: s.vidas, rodada: s.rodada + 1, cartasPorMao: s.cartasPorMao, vira: s.vira, manilha: s.manilha,
    fase: s.fase, vez: s.vez, dealer: s.dealer, palpites: s.palpites, ganhas: s.ganhas, mesa: s.mesa, vazas: s.vazas,
    minha: cega ? s.maos[seat].map(() => ({ oculta: true, v: '?', n: '?' })) : s.maos[seat],
    maos: cega ? s.maos.map((m, i) => (i === seat ? [] : m)) : null,
    qtd: s.maos.map((m) => m.length), cega, proibido: proibido(s, seat), resultado: s.resultado,
    historico: s.historico, vencedor: s.vencedor,
  };
}

export function bot(s, seat) {
  const m = s.manilha;
  const mao = s.maos[seat];
  if (s.fase === 'palpite') {
    const c = s.cartasPorMao;
    let p;
    if (c === 1) {
      // vê as cartas dos outros: com carta forte na mesa, aposta que perde
      const maxOutros = Math.max(-1, ...s.maos.flatMap((x, i) => (i === seat ? [] : x.map((k) => forca(k, m)))));
      p = Math.random() < (maxOutros >= 9 ? 0.2 : 0.55) ? 1 : 0;
    } else {
      const est = mao.reduce((a, k) => { const f = forca(k, m); return a + (f >= 9 ? 1 : f >= 7 ? 0.5 : 0.15); }, 0);
      p = Math.max(0, Math.min(c, Math.round(est + (Math.random() - 0.5) * 0.8)));
    }
    const x = proibido(s, seat);
    if (p === x) p = p > 0 && (p === c || Math.random() < 0.5) ? p - 1 : p + 1;
    return { t: 'palpite', n: p };
  }
  const ord = [...mao].sort((a, b) => forca(a, m) - forca(b, m));
  const precisa = s.palpites[seat] - s.ganhas[seat] > 0;
  const topo = s.mesa.length ? Math.max(...s.mesa.map((x) => forca(x.c, m))) : null;
  let c;
  if (precisa) {
    c = topo === null ? ord[ord.length - 1] : ord.find((k) => forca(k, m) > topo) ?? ord[0];
  } else if (topo === null) c = ord[0];
  else c = [...ord].reverse().find((k) => forca(k, m) < topo) ?? ord[0]; // maior carta que ainda perde
  return { t: 'carta', id: idc(c) };
}
