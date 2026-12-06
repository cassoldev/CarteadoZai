// Rouba Monte: lógica pura, sem DOM. Roda só no anfitrião.
// As fontes concordam no essencial e divergem em detalhes: ver `ajuda` em roubamonte-ui.js.
import { NAIPES } from './truco.js?v=31';

export const id = 'roubamonte';
export const nome = 'Rouba Monte';
export const vagas = [2, 3, 4, 5, 6];
export const vagasPadrao = 3;
export const duplas = false;
// as fontes não dizem se quem captura joga de novo: quem cria a sala escolhe
export const opcoes = [{ id: 'repete', rotulo: 'Joga de novo ao capturar', valores: [{ v: 1, t: 'Sim' }, { v: 0, t: 'Não' }], padrao: 1 }];

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const MAO = 4;

function baralho() {
  const d = [];
  for (const v of RANKS) for (const n of NAIPES) d.push({ v, n, id: `${v}${n}` });
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

export function novo(n, opc = {}) {
  const s = { n, repete: Number(opc?.repete) === 0 ? 0 : 1, vencedor: null, vencedores: [] };
  s.monte = baralho();
  s.mesa = s.monte.splice(0, 4);
  s.maos = Array.from({ length: n }, () => []);
  s.pilhas = Array.from({ length: n }, () => []); // da base para o topo: o topo é o último
  s.vez = 0;
  s.fase = 'jogar';
  s.evento = null;
  distribuir(s);
  return s;
}

// Reparte 4 cartas para cada um; no fim do baralho reparte o que sobrar, uma por vez.
function distribuir(s) {
  for (let k = 0; k < MAO && s.monte.length; k++) {
    for (let i = 0; i < s.n && s.monte.length; i++) s.maos[(s.vez + i) % s.n].push(s.monte.pop());
  }
}

export const topo = (pilha) => pilha[pilha.length - 1] ?? null;

function proximoComCartas(s, de) {
  for (let k = 1; k <= s.n; k++) {
    const i = (de + k) % s.n;
    if (s.maos[i].length) return i;
  }
  return de;
}

function encerrar(s) {
  const tam = s.pilhas.map((p) => p.length);
  const max = Math.max(...tam);
  s.vencedores = tam.map((t, i) => (t === max ? i : -1)).filter((i) => i >= 0);
  s.vencedor = s.vencedores[0];
  s.fase = 'fim';
}

// Retorna null se ok, ou a mensagem de erro.
// a.alvo: null (deixar na mesa) | { tipo: 'mesa', id } | { tipo: 'pilha', seat } | { tipo: 'propria' }
export function agir(s, seat, a) {
  if (s.fase !== 'jogar' || s.vez !== seat) return 'Não é a sua vez.';
  if (a?.t !== 'jogar') return 'Ação desconhecida.';
  const mao = s.maos[seat];
  const c = mao.find((x) => x.id === a.id);
  if (!c) return 'Carta inválida.';
  const alvo = a.alvo ?? null;
  let capturou = false;
  if (!alvo) {
    s.mesa.push(c);
    s.evento = { tipo: 'deixou', seat, carta: c };
  } else if (alvo.tipo === 'mesa') {
    const m = s.mesa.find((x) => x.id === alvo.id);
    if (!m || m.v !== c.v) return 'Essa carta da mesa não é igual à sua.';
    s.mesa.splice(s.mesa.indexOf(m), 1);
    s.pilhas[seat].push(m, c);
    capturou = true;
    s.evento = { tipo: 'pegou', seat, carta: c, alvo: m };
  } else if (alvo.tipo === 'pilha') {
    const de = alvo.seat;
    const p = s.pilhas[de];
    if (!Number.isInteger(de) || de === seat || !p?.length || topo(p).v !== c.v) return 'A carta de cima desse monte não é igual à sua.';
    s.evento = { tipo: 'roubou', seat, carta: c, de, qtd: p.length };
    s.pilhas[seat].push(...p, c);
    s.pilhas[de] = [];
    capturou = true;
  } else if (alvo.tipo === 'propria') {
    const p = s.pilhas[seat];
    if (!p.length || topo(p).v !== c.v) return 'A carta de cima do seu monte não é igual à sua.';
    p.push(c);
    capturou = true;
    s.evento = { tipo: 'somou', seat, carta: c };
  } else return 'Alvo inválido.';
  mao.splice(mao.indexOf(c), 1);
  const repete = capturou && s.repete && mao.length > 0;
  if (s.maos.every((m) => m.length === 0)) {
    if (s.monte.length) { s.vez = (seat + 1) % s.n; distribuir(s); if (s.maos[s.vez].length === 0) s.vez = proximoComCartas(s, s.vez); } // o próximo começa a nova distribuição
    else { encerrar(s); return null; }
  } else s.vez = repete ? seat : proximoComCartas(s, seat);
  return null;
}

export function quem(s) {
  return s.fase === 'jogar' ? s.vez : null;
}

export function vista(s, seat) {
  return {
    n: s.n, repete: s.repete, fase: s.fase, vez: s.vez, mesa: s.mesa, minha: s.maos[seat], qtd: s.maos.map((m) => m.length),
    monte: s.monte.length, pilhas: s.pilhas.map((p) => ({ qtd: p.length, topo: topo(p) })), evento: s.evento,
    vencedor: s.vencedor, vencedores: s.vencedores,
  };
}

// Jogadas possíveis de uma carta (para a tela e para o bot).
export function jogadasDe(s, seat, c) {
  const js = [];
  for (const m of s.mesa) if (m.v === c.v) js.push({ tipo: 'mesa', id: m.id, ganho: 2 });
  s.pilhas.forEach((p, i) => { if (i !== seat && p.length && topo(p).v === c.v) js.push({ tipo: 'pilha', seat: i, ganho: p.length + 1 }); });
  if (topo(s.pilhas[seat])?.v === c.v) js.push({ tipo: 'propria', ganho: 1 });
  return js;
}

// ---- bot: rouba o maior monte, senão pega da mesa, senão soma ao seu; descarta o que dá menos chance ao rival ----
export function bot(s, seat) {
  const mao = s.maos[seat];
  let melhor = null;
  for (const c of mao) {
    for (const j of jogadasDe(s, seat, c)) {
      const nota = j.ganho + Math.random() * 0.1;
      if (!melhor || nota > melhor.nota) melhor = { nota, id: c.id, alvo: j.tipo === 'mesa' ? { tipo: 'mesa', id: j.id } : j.tipo === 'pilha' ? { tipo: 'pilha', seat: j.seat } : { tipo: 'propria' } };
    }
  }
  if (melhor) return { t: 'jogar', id: melhor.id, alvo: melhor.alvo };
  // sem captura: deixa na mesa a carta de valor que menos aparece em jogo (menos risco de virar presa)
  const visivel = (v) => s.mesa.filter((m) => m.v === v).length + s.pilhas.filter((p) => p.length && topo(p).v === v).length;
  const c = [...mao].sort((a, b) => visivel(a.v) - visivel(b.v) || Math.random() - 0.5)[0];
  return { t: 'jogar', id: c.id, alvo: null };
}
