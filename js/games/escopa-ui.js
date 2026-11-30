import { sininho } from '../som.js?v=28';
import { esc, carta, ordenar, ligarCartas } from './cartas-ui.js?v=28';
import { valor, combinacoes } from './escopa.js?v=28';

let eraMinhaVez = false;
let armada = null; // id da carta da mão escolhida para jogar
const marc = new Set(); // ids das cartas da mesa escolhidas para capturar

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const nome = (c) => `${c.v}${c.n}`;
// o valor só aparece nas cartas em que ele difere do número (A=1, Dama=8, Valete=9, Rei=10)
const attrValor = (c) => (['A', 'J', 'Q', 'K'].includes(c.v) ? `data-valor="${valor(c)}"` : '');

function evento(v, nomes, seat) {
  const e = v.evento;
  if (!e) return '';
  const Q = e.seat === seat ? 'Você' : nomes[e.seat];
  if (e.tipo === 'abertura') return `${Q} abriu a mesa somando 15 e levou as cartas (${plural(e.escopas, 'escopa', 'escopas')}).`;
  if (e.tipo === 'deixou') return `${Q} deixou o ${nome(e.carta)} na mesa.`;
  return `${Q} capturou ${e.capturadas.map(nome).join(' + ')} com o ${nome(e.carta)}${e.escopa ? ' e fez escopa!' : '.'}`;
}

function rotuloEquipe(v, nomes, t) {
  if (v.n === 4) return t === v.equipe ? 'Nós' : 'Eles';
  return t === v.equipe ? 'Você' : nomes[t];
}

function status(v, ctx, ca, falta, soma) {
  const { seat, nomes } = ctx;
  if (v.fase === 'fim') return v.vencedor === v.equipe ? (v.n === 4 ? 'Sua dupla venceu!' : 'Você venceu!') : `${rotuloEquipe(v, nomes, v.vencedor)} venceu.`;
  if (v.fase === 'fimMao') return 'Rodada encerrada. O que sobrou na mesa foi para quem capturou por último.';
  if (v.vez !== seat) return `Vez de ${nomes[v.vez]}.`;
  if (!ca) return 'Sua vez: escolha uma carta da mão.';
  return `Com o ${valor(ca)} você precisa de ${falta} da mesa. Escolhidas: ${soma}${soma === falta ? ' ✓' : ''}.`;
}

function resultadoHtml(v, nomes) {
  const r = v.resultado;
  const lin = (l, t) => `<tr><td>${esc(rotuloEquipe(v, nomes, t))}</td><td>${l.cartas}${r.maisCartas === t ? ' ✓' : ''}</td><td>${l.ouros}${r.maisOuros === t ? ' ✓' : ''}</td><td>${l.setebello ? '✓' : '–'}</td><td>${l.escopas}</td><td><b>${l.total}</b></td></tr>`;
  const ordem = v.n === 4 ? [v.equipe, 1 - v.equipe] : r.linhas.map((_, t) => t);
  return `<div class="reveladas"><table class="res-rodada"><tr><th></th><th>Cartas</th><th>Ouros</th><th>7 de ouros</th><th>Escopas</th><th>Total</th></tr>${ordem.map((t) => lin(r.linhas[t], t)).join('')}</table></div>`;
}

export function desenhar(el, v, ctx) {
  const { seat, nomes } = ctx;
  const meuTurno = v.fase === 'jogar' && v.vez === seat;
  if (meuTurno && !eraMinhaVez) sininho();
  eraMinhaVez = meuTurno;
  if (!meuTurno || !v.minha.some((c) => c.id === armada)) armada = null;
  for (const id of [...marc]) if (!v.mesa.some((m) => m.id === id)) marc.delete(id);
  if (!armada) marc.clear();

  const ca = v.minha.find((c) => c.id === armada) ?? null;
  const falta = ca ? 15 - valor(ca) : 0;
  const soma = v.mesa.filter((m) => marc.has(m.id)).reduce((a, m) => a + valor(m), 0);
  const combos = ca ? combinacoes(v.mesa, falta) : [];
  const dica = new Set(combos.flat().map((m) => m.id));
  const podeCapturar = ca && marc.size > 0 && soma === falta;
  const podeSoltar = ca && marc.size === 0 && combos.length === 0;

  const placar = v.n === 4
    ? `<div><b>Nós</b> <span class="n">${v.pontos[v.equipe]}</span></div><small>Rodada ${v.rodada} · até ${v.alvo} pontos</small><div><b>Eles</b> <span class="n">${v.pontos[1 - v.equipe]}</span></div>`
    : `${nomes.map((n, t) => `<div><b>${esc(t === seat ? 'Você' : n)}</b> <span class="n">${v.pontos[t]}</span></div>`).join('')}<small>Rodada ${v.rodada} · até ${v.alvo} pontos</small>`;

  const jogs = nomes.map((n, s) => {
    const t = v.n === 4 ? s % 2 : s;
    const turno = v.fase === 'jogar' && v.vez === s;
    return `<div class="jog${turno ? ' turno' : ''}${s === seat ? ' eu' : ''}"><b>${esc(n)}${s === v.dealer ? ' <small>distribui</small>' : ''}</b>
      <small>${plural(v.qtd[s], 'carta', 'cartas')} na mão</small></div>`;
  }).join('');
  const pilhas = v.capturadas.map((q, t) => `<span>${esc(rotuloEquipe(v, nomes, t))}: ${plural(q, 'carta', 'cartas')}${v.escopas[t] ? `, ${plural(v.escopas[t], 'escopa', 'escopas')}` : ''}</span>`).join('');

  const mesa = v.mesa.length
    ? v.mesa.map((c) => `<div class="cmesa${marc.has(c.id) ? ' sel' : ''}${armada && dica.has(c.id) ? ' dica' : ''}">${carta(c, {}, `${attrValor(c)}${armada ? '' : ' disabled'}`)}</div>`).join('')
    : '<p class="vazio">Mesa limpa</p>';

  el.innerHTML = `
    <div class="pontos">${placar}</div>
    <div class="jogs">${jogs}</div>
    <div class="centro"><div class="mesa-escopa">${mesa}</div></div>
    <p class="pilhas-escopa">${pilhas}<span>Monte: ${plural(v.monte, 'carta', 'cartas')}</span></p>
    <p class="evento">${esc(evento(v, nomes, seat))}</p>
    ${v.resultado ? resultadoHtml(v, nomes) : ''}
    <p class="status${meuTurno ? ' eu' : ''}" role="status">${esc(status(v, ctx, ca, falta, soma))}</p>
    <div class="acoes">${ca ? `<button data-cap class="alto"${podeCapturar ? '' : ' disabled'}>Capturar${marc.size ? ` (${marc.size})` : ''}</button>
      <button data-soltar${podeSoltar ? '' : ' disabled'} title="${combos.length ? 'Essa carta captura algo: você precisa capturar' : ''}">Deixar na mesa</button>
      <button data-cancelar class="mini">Cancelar</button>` : ''}</div>
    <div class="minha escopa${meuTurno ? ' turno' : ''}">${ordenar(v.minha).map((c) => {
      const captura = meuTurno && combinacoes(v.mesa, 15 - valor(c)).length > 0;
      return `<div class="cm${c.id === armada ? ' arm' : ''}${captura ? ' cap' : ''}">${carta(c, {}, `${attrValor(c)} draggable="true"${meuTurno ? ' data-j="1"' : ''}`)}</div>`;
    }).join('')}</div>`;

  ligarCartas(el.querySelector('.minha'), {
    achar: (id) => v.minha.find((c) => c.id === id),
    jogar: (id) => {
      if (!meuTurno) return;
      armada = armada === id ? null : id;
      marc.clear();
      desenhar(el, v, ctx);
    },
    fantasma: () => {},
    apagar: () => {},
    redesenhar: () => desenhar(el, v, ctx),
  });
  el.querySelectorAll('.mesa-escopa .carta').forEach((b) => b.addEventListener('click', () => {
    if (!armada) return;
    if (marc.has(b.dataset.id)) marc.delete(b.dataset.id); else marc.add(b.dataset.id);
    desenhar(el, v, ctx);
  }));
  const enviar = (ids) => { const id = armada; armada = null; marc.clear(); ctx.agir({ t: 'jogar', id, ids }); };
  el.querySelector('[data-cap]')?.addEventListener('click', () => enviar([...marc]));
  el.querySelector('[data-soltar]')?.addEventListener('click', () => enviar([]));
  el.querySelector('[data-cancelar]')?.addEventListener('click', () => { armada = null; marc.clear(); desenhar(el, v, ctx); });
}

export function placar(v, nomes) {
  const linhas = v.pontos.map((p, t) => `<tr><td>${esc(rotuloEquipe(v, nomes, t))}</td><td><b>${p}</b></td><td>${plural(v.capturadas[t], 'carta', 'cartas')}</td><td>${v.escopas[t]}</td></tr>`).join('');
  const hist = v.historico.map((h) => `<tr><td>${h.rodada}</td><td>${h.totais.map((x, t) => `${esc(rotuloEquipe(v, nomes, t))} +${x}`).join(' · ')}</td></tr>`).join('');
  return `<h3>Placar</h3>
    <table><tr><th></th><th>Pontos</th><th>Capturadas</th><th>Escopas</th></tr>${linhas}</table>
    <p>Rodada <b>${v.rodada}</b>. A partida vai até <b>${v.alvo}</b> pontos.</p>
    ${hist ? `<h4>Rodadas jogadas</h4><table><tr><th>#</th><th>Pontos</th></tr>${hist}</table>` : ''}`;
}

export const ajuda = `<h3>Como jogar Escopa 15</h3>
  <ul>
    <li>De 2 a 4 jogadores (com 4, duas duplas: assentos 1 e 3 contra 2 e 4). Baralho de 40 cartas, sem 8, 9 e 10. Cada um recebe 3 cartas e 4 ficam na mesa.</li>
    <li>Valores: <b>A = 1</b>, de 2 a 7 o próprio número, <b>Dama = 8</b>, <b>Valete = 9</b> e <b>Rei = 10</b>. O valor aparece num selo nas cartas A, J, Q e K.</li>
    <li>Na sua vez, jogue uma carta da mão. Se ela <b>somada a cartas da mesa dá 15</b>, você <b>captura</b> todas elas. Se a carta puder capturar, você é obrigado a capturar; se não puder, ela fica na mesa.</li>
    <li><b>Escopa</b>: se você captura todas as cartas da mesa, ganha um ponto. A escopa na última jogada da rodada não vale. Se as 4 cartas iniciais somarem 15, quem distribuiu faz escopa.</li>
    <li>Quando as mãos acabam, são distribuídas mais 3 cartas para cada um, até o fim do baralho. O que sobrar na mesa vai para quem capturou por último.</li>
    <li>No fim de cada rodada, ganha <b>1 ponto</b> quem tiver: <b>mais cartas</b>, <b>mais ouros</b> (♦) e o <b>7 de ouros</b>. Mais 1 ponto por escopa. Empate numa disputa não dá ponto a ninguém.</li>
    <li>Vence quem chegar primeiro à meta de pontos escolhida na sala. Se mais de um chegar juntos e empatarem, joga-se outra rodada.</li>
  </ul>
  <h4>Dicas da mesa</h4>
  <ul>
    <li>Toque numa carta da mão para escolher. As que podem capturar já têm contorno verde.</li>
    <li>Com a carta escolhida, as cartas da mesa que formam uma captura ficam com contorno verde. Toque nelas para marcar e use <b>Capturar</b>. A mensagem mostra quanto falta para 15.</li>
    <li>Cuidado: deixar a mesa com soma entre 5 e 14 permite que o próximo faça escopa com uma carta só.</li>
    <li>Arraste as cartas para reorganizar a mão.</li>
    <li>Saiu da partida? Volte pelo mesmo link em até 3 minutos para manter o lugar. Depois disso um bot assume.</li>
  </ul>`;
