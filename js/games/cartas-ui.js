// Peças de interface compartilhadas pelos jogos de baralho (carta, mão arrastável, preview).
import { idc } from './truco.js?v=20';

export const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const cor = (n) => (n === '♦' || n === '♥' ? 'verm' : 'preto');
// Cartas repetidas (2 baralhos) trazem `id` próprio; no truco o valor+naipe basta.
export const cid = (c) => c.id ?? idc(c);
export const NOME_MANILHA = { '♣': 'Zap', '♥': 'Copeta', '♠': 'Espadilha', '♦': 'Pica-fumo' };

export function carta(c, v, atributos = '') {
  const man = c.v === v.manilha ? ' manilha' : '';
  return `<button class="carta ${cor(c.n)}${man}" data-id="${cid(c)}" ${atributos}>
    <span class="r">${c.v}</span><span class="n">${c.n}</span><span class="g">${c.n}</span></button>`;
}

// Inclinação fixa por carta (não muda a cada redesenho).
export const giro = (c) => [...cid(c)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 97, 0) % 9 * 1.6 - 6.4;

// Ordem da mão escolhida pelo jogador (só local, não vai para o servidor).
let ordem = [];
export function ordenar(mao) {
  const ids = mao.map(cid);
  ordem = ordem.filter((i) => ids.includes(i));
  ids.forEach((i) => ordem.includes(i) || ordem.push(i));
  return [...mao].sort((a, b) => ordem.indexOf(cid(a)) - ordem.indexOf(cid(b)));
}

// Liga clique, preview ao passar o mouse e arrastar para reorganizar nas cartas de `mao`.
// Ao soltar, o lado do alvo decide: metade esquerda coloca antes, metade direita coloca depois.
export function ligarCartas(mao, { achar, jogar, fantasma, apagar, redesenhar }) {
  const cartas = [...mao.querySelectorAll('.carta')];
  const limpar = () => cartas.forEach((x) => x.classList.remove('alvo-esq', 'alvo-dir'));
  const lado = (b, x) => { const r = b.getBoundingClientRect(); return x < r.left + r.width / 2 ? 'esq' : 'dir'; };
  // carta mais perto do ponteiro (para soltar no espaço entre ou depois das cartas)
  const maisPerto = (x) => cartas.reduce((m, b) => {
    const r = b.getBoundingClientRect();
    const d = Math.abs(x - (r.left + r.width / 2));
    return !m || d < m.d ? { b, d } : m;
  }, null)?.b;
  const soltar = (de, alvo, ondeFica) => {
    if (!de || !alvo || de === alvo.dataset.id) return;
    ordem = ordem.filter((i) => i !== de);
    const idx = ordem.indexOf(alvo.dataset.id);
    if (idx < 0) return;
    ordem.splice(ondeFica === 'dir' ? idx + 1 : idx, 0, de);
    redesenhar();
  };
  cartas.forEach((b) => {
    b.addEventListener('click', () => jogar(b.dataset.id));
    b.addEventListener('mouseenter', () => fantasma(achar(b.dataset.id)));
    b.addEventListener('focus', () => fantasma(achar(b.dataset.id)));
    b.addEventListener('mouseleave', apagar);
    b.addEventListener('blur', apagar);
    b.addEventListener('dragstart', (e) => { apagar(); e.dataTransfer.setData('text/plain', b.dataset.id); b.classList.add('arrastando'); });
    b.addEventListener('dragend', () => { b.classList.remove('arrastando'); limpar(); });
    b.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.stopPropagation();
      limpar();
      b.classList.add(lado(b, e.clientX) === 'esq' ? 'alvo-esq' : 'alvo-dir');
    });
    b.addEventListener('dragleave', () => b.classList.remove('alvo-esq', 'alvo-dir'));
    b.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const onde = lado(b, e.clientX);
      limpar();
      soltar(e.dataTransfer.getData('text/plain'), b, onde);
    });
  });
  // soltar no espaço vazio da mão (antes da primeira ou depois da última carta)
  mao.addEventListener('dragover', (e) => {
    e.preventDefault();
    limpar();
    const b = maisPerto(e.clientX);
    if (b) b.classList.add(lado(b, e.clientX) === 'esq' ? 'alvo-esq' : 'alvo-dir');
  });
  mao.addEventListener('dragleave', (e) => { if (!mao.contains(e.relatedTarget)) limpar(); });
  mao.addEventListener('drop', (e) => {
    e.preventDefault();
    const b = maisPerto(e.clientX);
    const onde = b ? lado(b, e.clientX) : 'dir';
    limpar();
    soltar(e.dataTransfer.getData('text/plain'), b, onde);
  });
}

// Define a ordem da mão (usado pelo botão Organizar).
export function definirOrdem(ids) {
  ordem = ids;
}
