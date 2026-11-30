// Truco Paulista: lógica pura, sem DOM. Roda só no anfitrião; convidados recebem `vista`.
export const NAIPES = ['♦', '♠', '♥', '♣']; // do mais fraco ao mais forte (manilhas)
export const VALORES = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3']; // do mais fraco ao mais forte
const PROX = { 1: 3, 3: 6, 6: 9, 9: 12 };
const time = (seat) => seat % 2; // assentos alternam: 0,2 = dupla A; 1,3 = dupla B
export const idc = (c) => c.v + c.n;
export const forca = (c, manilha) =>
  c.v === manilha ? 10 + NAIPES.indexOf(c.n) : VALORES.indexOf(c.v);
// Carta entornada (jogada virada) perde de qualquer outra.
const fmesa = (m, manilha) => (m.coberta ? -1 : forca(m.c, manilha));

export const id = 'truco';
export const nome = 'Truco Paulista';
export const vagas = [2, 4];
export const duplas = true;

function embaralhar() {
  const d = [];
  for (const v of VALORES) for (const n of NAIPES) d.push({ v, n });
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

export function novo(n) {
  const s = { n, pts: [0, 0], dealer: n - 1, vencedor: null, historico: [] };
  dar(s);
  return s;
}

function dar(s) {
  s.dealer = (s.dealer + 1) % s.n;
  const d = embaralhar();
  s.maos = Array.from({ length: s.n }, () => d.splice(0, 3));
  s.vira = d.pop();
  s.manilha = VALORES[(VALORES.indexOf(s.vira.v) + 1) % VALORES.length];
  s.lider = (s.dealer + 1) % s.n;
  s.vez = s.lider;
  s.maoTime = time(s.lider);
  s.aposta = 1;
  s.ultimoAumento = null;
  s.vazas = [];
  s.mesa = [];
  s.pend = null;
  s.resultado = null;
  s.fase = 'jogar';
  const onze = s.pts.map((p) => p === 11);
  s.semAumento = onze[0] || onze[1]; // mão de onze e de ferro não aceitam truco
  s.onzeTime = onze[0] !== onze[1] ? (onze[0] ? 0 : 1) : null; // dupla do 11 (na mão de ferro ninguém vê nada)
  s.onzeAceita = false; // quando a dupla do 11 decide jogar, a outra dupla também passa a ver as cartas do parceiro
  if (onze[0] !== onze[1]) {
    s.fase = 'onze';
    s.pend = { time: onze[0] ? 0 : 1 };
  }
}

export function proxima(s) {
  if (s.fase === 'fimMao') dar(s);
}

function pontuar(s, t, valor, motivo) {
  s.pts[t] = Math.min(12, s.pts[t] + valor);
  s.resultado = { time: t, valor, motivo };
  s.historico.push(s.resultado);
  s.pend = null;
  s.fase = s.pts[t] >= 12 ? 'fim' : 'fimMao';
  if (s.fase === 'fim') s.vencedor = t;
}

// r: resultado de cada vaza (0, 1 ou 'E' de empate). Retorna o time vencedor ou null se falta jogar.
export function ganhadorMao(r, mao) {
  const [a, b, c] = r;
  if (b === undefined) return null;
  if (a === 'E') {
    if (b !== 'E') return b;
    if (c === undefined) return null;
    return c === 'E' ? mao : c;
  }
  if (b === 'E' || b === a) return a;
  if (c === undefined) return null;
  return c === 'E' ? a : c;
}

function fecharVaza(s) {
  const fs = s.mesa.map((m) => ({ ...m, f: fmesa(m, s.manilha) }));
  const max = Math.max(...fs.map((x) => x.f));
  const top = fs.filter((x) => x.f === max);
  const empate = new Set(top.map((x) => time(x.seat))).size > 1;
  const primeiro = s.mesa[0].seat;
  s.vazas.push({ cartas: s.mesa, venc: empate ? 'E' : time(top[0].seat), seat: empate ? null : top[0].seat });
  s.mesa = [];
  const w = ganhadorMao(s.vazas.map((v) => v.venc), s.maoTime);
  if (w !== null) return pontuar(s, w, s.aposta, 'vazas');
  s.vez = empate ? primeiro : top[0].seat;
}

export function podeAumentar(s, seat) {
  return s.fase === 'jogar' && s.vez === seat && !s.semAumento && s.aposta < 12 &&
    s.ultimoAumento !== time(seat);
}

// Grito de truco: `forca` (0 a 1) vem de quanto tempo o jogador segurou o botão.
const gritar = (seat, valor, f) => ({ seat, valor, forca: Math.min(1, Math.max(0, Number(f) || 0)), id: Date.now() });

// Retorna null se ok, ou a mensagem de erro.
export function agir(s, seat, a) {
  switch (a?.t) {
    case 'carta': {
      if (s.fase !== 'jogar' || s.vez !== seat) return 'Não é a sua vez.';
      const i = s.maos[seat].findIndex((c) => idc(c) === a.id);
      if (i < 0) return 'Carta inválida.';
      if (a.coberta && s.vazas.length < 1) return 'Só dá para entornar a partir da 2ª rodada.';
      s.mesa.push({ seat, c: s.maos[seat].splice(i, 1)[0], coberta: !!a.coberta });
      if (s.mesa.length < s.n) s.vez = (seat + 1) % s.n;
      else fecharVaza(s);
      return null;
    }
    case 'truco':
      if (!podeAumentar(s, seat)) return 'Não dá para pedir agora.';
      s.fase = 'truco';
      s.pend = { de: seat, resp: (seat + 1) % s.n, valor: PROX[s.aposta] };
      s.grito = gritar(seat, s.pend.valor, a.forca);
      return null;
    case 'aceitar':
      if (s.fase !== 'truco' || s.pend.resp !== seat) return 'Nada para aceitar.';
      s.aposta = s.pend.valor;
      s.ultimoAumento = time(s.pend.de);
      s.fase = 'jogar';
      s.pend = null;
      return null;
    case 'aumentar': {
      if (s.fase !== 'truco' || s.pend.resp !== seat || !PROX[s.pend.valor]) return 'Não dá para aumentar.';
      const { de, valor } = s.pend;
      s.aposta = valor;
      s.ultimoAumento = time(seat);
      s.pend = { de: seat, resp: de, valor: PROX[valor] };
      s.grito = gritar(seat, s.pend.valor, a.forca);
      return null;
    }
    case 'correr':
      if (s.fase === 'truco' && s.pend.resp === seat) pontuar(s, time(s.pend.de), s.aposta, 'correu');
      else if (s.fase === 'onze' && s.pend.time === seat) pontuar(s, 1 - s.pend.time, 1, 'correu');
      else return 'Não dá para correr agora.';
      return null;
    case 'jogar': // aceitar a mão de onze
      if (s.fase !== 'onze' || s.pend.time !== seat) return 'Nada para decidir.';
      s.aposta = 3;
      s.onzeAceita = true;
      s.fase = 'jogar';
      s.pend = null;
      return null;
    default:
      return 'Ação desconhecida.';
  }
}

// Quem precisa agir agora (para os bots), ou null.
export function quem(s) {
  if (s.fase === 'jogar') return s.vez;
  if (s.fase === 'truco') return s.pend.resp;
  if (s.fase === 'onze') return s.pend.time;
  return null;
}

// O que o assento `seat` pode ver: só a própria mão.
const oculta = (m, seat) => (m.coberta && m.seat !== seat ? { seat: m.seat, coberta: true, c: null } : m);

export function vista(s, seat) {
  return {
    n: s.n, pts: s.pts, vira: s.vira, manilha: s.manilha, aposta: s.aposta, fase: s.fase,
    vez: s.vez, dealer: s.dealer, mesa: s.mesa.map((m) => oculta(m, seat)),
    vazas: s.vazas.map((z) => ({ ...z, cartas: z.cartas.map((m) => oculta(m, seat)) })), minha: s.maos[seat],
    qtd: s.maos.map((m) => m.length), pend: s.pend, resultado: s.resultado, historico: s.historico, grito: s.grito ?? null, vencedor: s.vencedor,
    // mão de onze com 4 jogadores: a dupla do 11 vê as cartas um do outro; se ela decide jogar, a outra dupla também vê
    parceiro: s.n === 4 && s.onzeTime !== null && (s.onzeTime === time(seat) || s.onzeAceita) ? { seat: (seat + 2) % 4, cartas: s.maos[(seat + 2) % 4] } : null,
    semAumento: s.semAumento, podeAumentar: podeAumentar(s, seat), proximo: PROX[s.aposta] ?? null,
    proximoResp: s.pend ? PROX[s.pend.valor] ?? null : null,
  };
}

export function bot(s, seat) {
  const m = s.manilha;
  const mao = s.maos[seat];
  const fs = mao.map((c) => forca(c, m));
  const media = fs.reduce((a, b) => a + b, 0) / Math.max(1, fs.length);
  if (s.fase === 'onze') return { t: media >= 5 ? 'jogar' : 'correr' };
  if (s.fase === 'truco') {
    if (PROX[s.pend.valor] && fs.some((f) => f >= 11) && Math.random() < 0.25) return { t: 'aumentar', forca: Math.random() * 0.7 };
    const forte = fs.some((f) => f >= 10) || media >= 6 || (media >= 4.5 && Math.random() < 0.5);
    return { t: forte ? 'aceitar' : 'correr' };
  }
  if (podeAumentar(s, seat) && (fs.some((f) => f >= 10) || media >= 7) && Math.random() < 0.35) {
    return { t: 'truco', forca: Math.random() * 0.7 };
  }
  const ord = [...mao].sort((a, b) => forca(a, m) - forca(b, m));
  let c;
  if (s.mesa.length) {
    const melhor = s.mesa.reduce((a, b) => (fmesa(b, m) > fmesa(a, m) ? b : a));
    if (time(melhor.seat) === time(seat)) c = ord[0];
    else {
      c = ord.find((x) => forca(x, m) > fmesa(melhor, m));
      if (!c) { // não mata: às vezes entorna a mais fraca para esconder a mão
        c = ord[0];
        if (s.vazas.length >= 1 && Math.random() < 0.5) return { t: 'carta', id: idc(c), coberta: true };
      }
    }
  } else {
    c = s.vazas.length ? ord[ord.length - 1] : ord[Math.floor(ord.length / 2)];
  }
  return { t: 'carta', id: idc(c) };
}
