// Animação de compra e descarte: uma cópia da carta "voa" da origem até o destino.
// A tela é redesenhada a cada jogada, então o voo é um elemento solto no <body>.
import { carta } from './cartas-ui.js?v=29';

export const reduzido = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const VERSO = '<span class="carta verso"></span>';
const face = (c) => carta(c, {}, 'tabindex="-1"').replace('<button', '<span').replace('</button>', '</span>');
const ret = (x) => (x instanceof Element ? x.getBoundingClientRect() : x);

// Posições das cartas da mão antes de redesenhar (origem de quem descarta).
export function capturar(el) {
  const m = new Map();
  el.querySelectorAll('.minha .carta[data-id]').forEach((c) => m.set(c.dataset.id, c.getBoundingClientRect()));
  return m;
}

export function guardar(v) {
  return {
    n: v.n, qtd: [...v.qtd], monte: v.monte, descarteQtd: v.descarteQtd, topo: v.topo,
    ids: new Set(v.minha.map((c) => c.id)), rodada: v.rodada,
  };
}

export function voar(de, para, html, { atraso = 0, dur = 480, giro = 0, esconder = null, larg = 56, alt = larg * 1.45 } = {}) {
  if (!de || !para) return;
  const a = ret(de), b = ret(para);
  const voo = document.createElement('div');
  voo.className = 'voo';
  voo.innerHTML = html;
  document.body.append(voo);
  const w = larg, h = alt;
  const pos = (r, s) => `translate(${r.left + r.width / 2 - w / 2}px, ${r.top + r.height / 2 - h / 2}px) scale(${s})`;
  if (esconder) esconder.style.visibility = 'hidden';
  let acabou = false;
  const fim = () => {
    if (acabou) return;
    acabou = true;
    voo.remove();
    if (esconder) esconder.style.visibility = '';
  };
  // aba em segundo plano pausa as animações: este limite garante que nada fique preso na tela
  setTimeout(fim, atraso + dur + 700);
  voo.animate(
    [{ transform: `${pos(a, 0.9)} rotate(0deg)`, opacity: 0.2 }, { transform: `${pos(a, 1)} rotate(0deg)`, opacity: 1, offset: 0.12 },
      { transform: `${pos(b, 1)} rotate(${giro}deg)`, opacity: 1 }],
    { duration: dur, delay: atraso, easing: 'cubic-bezier(.22,.8,.25,1)', fill: 'both' },
  ).finished.then(fim, fim);
}

// Compara o estado anterior com o novo e anima as compras e descartes que aconteceram.
// `plano` (opcional) diz diretamente o que animar: { compras: [{seat, n}], descarte: {seat, carta} }.
export function animarPilhas(el, v, ant, seat, rects, plano) {
  if (!ant || ant.rodada !== v.rodada || reduzido()) return;
  const lugar = (i) => (i === seat ? el.querySelector('.minha') : el.querySelector(`.jogs > :nth-child(${i + 1})`));
  const monte = el.querySelector('.pilhas .pilha-cartas');
  const topoEl = el.querySelector('.pilha-cartas.topo');
  const novos = v.minha.filter((c) => !ant.ids.has(c.id));
  const doMeu = (k) => (novos[k] ? el.querySelector(`.minha .carta[data-id="${CSS.escape(novos[k].id)}"]`)?.closest('.cm') : null);

  let compras = plano?.compras;
  let descarte = plano?.descarte;
  let pegou = null;
  if (!plano) {
    compras = [];
    for (let i = 0; i < v.n; i++) {
      const d = v.qtd[i] - ant.qtd[i];
      if (d > 0 && ant.monte > v.monte) compras.push({ seat: i, n: d });
      else if (d > 0 && v.descarteQtd < ant.descarteQtd) pegou = { seat: i, n: d };
      else if (d < 0 && (v.descarteQtd > ant.descarteQtd || v.topo?.id !== ant.topo?.id)) descarte = { seat: i, carta: v.topo };
    }
  }

  let atraso = 0;
  if (descarte && topoEl) {
    const removido = [...ant.ids].find((id) => !v.minha.some((c) => c.id === id));
    const origem = descarte.seat === seat ? (rects.get(removido) ?? lugar(seat)) : lugar(descarte.seat);
    voar(origem, topoEl, face(descarte.carta), { giro: -4, dur: 420, esconder: topoEl.querySelector('.carta') });
    atraso = 320; // compras depois do descarte (ex.: penalidade do Mau) esperam um pouco
  }
  let usado = 0;
  for (const c of compras ?? []) {
    for (let k = 0; k < Math.min(c.n, 5); k++) {
      const alvo = c.seat === seat ? doMeu(usado) : null;
      voar(monte, alvo ?? lugar(c.seat), VERSO, { atraso: atraso + k * 90, esconder: alvo });
      if (c.seat === seat) usado++;
    }
  }
  if (pegou && topoEl) { // levou o descarte: a carta de cima voa para quem pegou, as outras acompanham de costas
    for (let k = 0; k < Math.min(pegou.n, 5); k++) {
      const alvo = pegou.seat === seat ? doMeu(k) : null;
      voar(topoEl, alvo ?? lugar(pegou.seat), k === 0 && ant.topo ? face(ant.topo) : VERSO, { atraso: k * 90, esconder: alvo });
    }
  }
}
