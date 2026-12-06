import { sininho } from '../som.js?v=32';
import { capturar, guardar, animarPilhas } from './anim.js?v=32';
import { esc, carta, giro, ordenar, ligarCartas } from './cartas-ui.js?v=32';
import { melhorCobertura, particionar, ordenarJogo, tipoJogo, ehCoringa, TENTOS, RANKS } from './cacheta.js?v=32';

let eraMinhaVez = false;
let batendo = false; // próxima carta clicada é a que sobra ao bater

const palitos = (t) => Array.from({ length: TENTOS }, (_, i) => `<i class="palito mini${i < t ? ' on' : ''}"></i>`).join('');
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const pos = (c) => RANKS.indexOf(c.v);
// carta dentro de um botão: mesma cara, sem ser outro botão
const face = (c, v) => carta(c, v, 'tabindex="-1"').replace('<button', '<span').replace('</button>', '</span>');

function rotuloJogo(j, coringa) {
  const base = j.find((c) => !ehCoringa(c, coringa)) ?? j[0];
  return tipoJogo(j, coringa) === 'trinca' ? `Trinca de ${base.v}` : `Sequência ${base.n}`;
}

function cartaMao(c, v, atributos, classe = '') {
  const fita = ehCoringa(c, v.manilha) ? '<span class="fita">Coringa</span>' : '';
  return `<div class="cm ${classe}">${fita}${carta(c, v, atributos)}</div>`;
}

// A mão se organiza sozinha: jogos formados ficam agrupados sob um colchete amarelo; o resto fica solto.
// Modo manual: a mão fica numa fileira só e você arruma as cartas como quiser (fica salvo no navegador).
let manual = (() => { try { return localStorage.getItem('cacheta-manual') === '1'; } catch { return false; } })();

// Como agrupar a mão: se dá para bater, mostra exatamente os jogos da batida; senão, o arranjo que cobre mais cartas.
function arranjo(v) {
  if (v.bater10) return { jogos: particionar(v.minha, v.manilha), soltas: [], rotuloSoltas: '' };
  const sobra = v.minha.find((c) => v.podeBater.includes(c.id));
  if (sobra) {
    const jogos = particionar(v.minha.filter((c) => c !== sobra), v.manilha);
    if (jogos) return { jogos, soltas: [sobra], rotuloSoltas: 'Descarte para bater' };
  }
  const r = melhorCobertura(v.minha, v.manilha);
  return { ...r, rotuloSoltas: r.soltas.length === 1 ? 'Solta' : 'Soltas' };
}

function maoHtml(v, acao) {
  if (manual) {
    const atrM = (c) => (batendo ? (v.podeBater.includes(c.id) ? 'data-j="1" draggable="true" title="Sobra esta carta e bate"' : 'draggable="true" disabled')
      : acao === 'descartar' && c.id !== v.pegou ? 'data-j="1" draggable="true" title="Descartar"' : 'draggable="true"');
    return `<div class="grupo soltas manual"><div class="cartas-grupo">${ordenar(v.minha).map((c) => cartaMao(c, v, atrM(c), batendo && v.podeBater.includes(c.id) ? 'bate' : '')).join('')}</div><span class="rotulo-jogo">Arrume como quiser</span></div>`;
  }
  const { jogos, soltas, rotuloSoltas } = arranjo(v);
  const grupos = jogos.map((j) => ordenarJogo(j, v.manilha)).sort((a, b) => pos(a[0]) - pos(b[0]));
  const atr = (c) => {
    if (batendo) return v.podeBater.includes(c.id) ? 'data-j="1" draggable="true" title="Sobra esta carta e bate"' : 'disabled';
    return acao === 'descartar' && c.id !== v.pegou ? 'data-j="1" draggable="true" title="Descartar"' : 'draggable="true"';
  };
  const cls = (c) => (batendo && v.podeBater.includes(c.id) ? 'bate' : '');
  const g = grupos.map((j) => `<div class="grupo"><div class="cartas-grupo">${j.map((c) => cartaMao(c, v, atr(c), cls(c))).join('')}</div><span class="rotulo-jogo">${esc(rotuloJogo(j, v.manilha))}</span></div>`).join('');
  const s = soltas.length
    ? `<div class="grupo soltas"><div class="cartas-grupo">${ordenar(soltas).map((c) => cartaMao(c, v, atr(c), cls(c))).join('')}</div><span class="rotulo-jogo">${rotuloSoltas}</span></div>`
    : '';
  return g + s;
}

function jogador(s, v, nomes, seat) {
  const vivo = v.tentos[s] > 0;
  const turno = vivo && (v.fase === 'comprar' || v.fase === 'descartar') && v.vez === s;
  const linha = v.resultado?.linhas.find((l) => l.seat === s);
  const info = !vivo ? 'Fora' : linha ? `perdeu ${plural(linha.perdeu, 'tento', 'tentos')} · ${plural(linha.soltas, 'solta', 'soltas')}` : plural(v.qtd[s], 'carta', 'cartas');
  return `<div class="jog${vivo ? '' : ' fora'}${turno ? ' turno' : ''}${s === seat ? ' eu' : ''}">
    <b>${esc(nomes[s])}${s === v.dealer && vivo ? ' <small>distribui</small>' : ''}</b>
    <span class="tentos" title="${plural(v.tentos[s], 'tento', 'tentos')}">${palitos(v.tentos[s])}</span><small>${info}</small></div>`;
}

function status(v, ctx) {
  const { seat, nomes } = ctx;
  if (v.fase === 'fim') return v.vencedor === seat ? 'Você venceu a partida!' : `${nomes[v.vencedor]} venceu a partida.`;
  if (v.fase === 'fimMao') {
    const b = v.bateu;
    const meu = v.resultado.linhas.find((l) => l.seat === seat);
    const quem = b.seat === seat ? 'Você bateu' : `${nomes[b.seat]} bateu`;
    return `${quem}${b.com10 ? ' com as 10 cartas' : ''}. ${meu ? `Você perdeu ${plural(meu.perdeu, 'tento', 'tentos')}.` : ''}`;
  }
  if (v.tentos[seat] <= 0) return 'Você está fora. Acompanhe a partida.';
  if (v.vez !== seat) return v.fase === 'descartar' ? `${nomes[v.vez]} está decidindo o descarte…` : `Vez de ${nomes[v.vez]}.`;
  if (v.fase === 'comprar') return 'Sua vez: compre do monte ou pegue o descarte.';
  if (batendo) return 'Escolha a carta que sobra para bater.';
  if (v.bater10) return 'Dá para bater com as 10 cartas! Os outros perdem 2 tentos.';
  return v.podeBater.length ? 'Dá para bater! Ou descarte uma carta.' : 'Descarte uma carta, de preferência uma solta.';
}

function desenharBase(el, v, ctx) {
  const { seat, nomes } = ctx;
  const vivo = v.tentos[seat] > 0;
  const emJogo = v.fase === 'comprar' || v.fase === 'descartar';
  const minhaVez = vivo && emJogo && v.vez === seat;
  const comprando = minhaVez && v.fase === 'comprar';
  const descartando = minhaVez && v.fase === 'descartar';
  if (!descartando || !v.podeBater.length) batendo = false;
  if (minhaVez && !eraMinhaVez) sininho();
  eraMinhaVez = minhaVez;

  const reveladas = v.bateu
    ? `<div class="reveladas"><p>Mão de ${esc(v.bateu.seat === seat ? 'você' : nomes[v.bateu.seat])}</p><div class="linha-jogos">${v.bateu.jogos.map((j) => `<div class="grupo"><div class="cartas-grupo">${j.map((c) => cartaMao(c, v, 'disabled')).join('')}</div><span class="rotulo-jogo">${esc(rotuloJogo(j, v.manilha))}</span></div>`).join('')}</div></div>`
    : '';
  const botaoBater10 = descartando && v.bater10 ? '<button data-bater10 class="alto">Bater com 10! <small>os outros perdem 2</small></button>' : '';
  const botaoBater = descartando && v.podeBater.length
    ? `<button data-bater class="${v.bater10 ? '' : 'alto'}${batendo ? ' ligado' : ''}" aria-pressed="${batendo}">${batendo ? 'Bater: escolha a carta' : v.bater10 ? 'Bater com 9' : 'Bater!'}</button>` : '';

  el.innerHTML = `
    <div class="jogs">${nomes.map((_, s) => jogador(s, v, nomes, seat)).join('')}</div>
    <div class="centro">
      <div class="vira"><small>Vira</small>${face(v.vira, v)}<small>Coringa: ${esc(v.manilha)}</small></div>
      <div class="tombo pilhas">
        <button class="pilha${comprando ? ' pode' : ''}" data-compra="monte"${comprando ? '' : ' disabled'} title="Comprar do monte">
          <span class="pilha-cartas"><span class="carta verso"></span><span class="carta verso"></span><span class="carta verso"></span></span><b>Monte</b><small>${plural(v.monte, 'carta', 'cartas')}</small></button>
        <button class="pilha${comprando && v.topo ? ' pode' : ''}" data-compra="pegar"${comprando && v.topo ? '' : ' disabled'} title="Pegar o descarte">
          <span class="pilha-cartas topo">${v.topo ? face(v.topo, v) : '<span class="carta vazia"></span>'}</span><b>Descarte</b><small>${plural(v.descarteQtd, 'carta', 'cartas')}</small></button>
      </div>
      <div class="aposta"><small>Rodada</small><b>${v.rodada}</b></div>
    </div>
    ${reveladas}
    <p class="status${minhaVez ? ' eu' : ''}" role="status">${esc(status(v, ctx))}</p>
    <div class="acoes">${botaoBater10}${botaoBater}<button data-manual class="mini" title="No modo manual você arruma as cartas arrastando, sem os jogos automáticos">${manual ? 'Arrumar: manual' : 'Arrumar: automático'}</button></div>
    <div class="minha cacheta${minhaVez ? ' turno' : ''}${batendo ? ' batendo' : ''}">${maoHtml(v, descartando ? 'descartar' : '')}</div>`;

  ligarCartas(el.querySelector('.minha'), {
    achar: (id) => v.minha.find((c) => c.id === id),
    jogar: (id) => {
      if (!descartando) return;
      if (batendo) { if (v.podeBater.includes(id)) { batendo = false; ctx.agir({ t: 'bater', id }); } return; }
      if (id !== v.pegou) ctx.agir({ t: 'descartar', id });
    },
    fantasma: () => {},
    apagar: () => {},
    redesenhar: () => desenhar(el, v, ctx),
  });
  el.querySelectorAll('[data-compra]').forEach((b) =>
    b.addEventListener('click', () => ctx.agir({ t: b.dataset.compra })));
  el.querySelector('[data-bater10]')?.addEventListener('click', () => ctx.agir({ t: 'bater', dez: true }));
  el.querySelector('[data-manual]')?.addEventListener('click', () => {
    manual = !manual;
    try { localStorage.setItem('cacheta-manual', manual ? '1' : '0'); } catch { /* sem armazenamento: vale só nesta aba */ }
    desenharBase(el, v, ctx);
  });
  el.querySelector('[data-bater]')?.addEventListener('click', () => {
    if (v.podeBater.length === 1) return ctx.agir({ t: 'bater', id: v.podeBater[0] });
    batendo = !batendo;
    desenhar(el, v, ctx);
  });
}

export function placar(v, nomes) {
  const linhas = nomes.map((n, s) => `<tr class="${v.tentos[s] > 0 ? '' : 'fora'}"><td>${esc(n)}</td><td><span class="tentos">${palitos(v.tentos[s])}</span></td><td>${v.tentos[s]}</td></tr>`).join('');
  const hist = v.historico.map((h) => `<tr><td>${h.rodada}</td><td>${esc(nomes[h.vencedor])}${h.com10 ? ' (com 10)' : ''}</td><td>−${h.linhas[0]?.perdeu ?? 0} para cada um</td></tr>`).join('');
  return `<h3>Placar</h3>
    <table><tr><th>Jogador</th><th>Tentos</th><th></th></tr>${linhas}</table>
    <p>Rodada <b>${v.rodada}</b>. Coringa: <b>${esc(v.manilha)}</b>.</p>
    ${hist ? `<h4>Rodadas jogadas</h4><table><tr><th>#</th><th>Bateu</th><th>Perdas</th></tr>${hist}</table>` : ''}`;
}

export const ajuda = `<h3>Como jogar Cacheta</h3>
  <ul>
    <li>De 2 a 8 jogadores, com dois baralhos de 52 cartas. Cada um recebe 9 cartas e começa com ${TENTOS} tentos.</li>
    <li>Uma carta é virada (a <b>vira</b>). O <b>coringa</b> é a carta seguinte a ela, <b>do mesmo naipe</b> (vira 6♥ → coringa 7♥). Como são dois baralhos, há dois coringas. Ele vale qualquer carta.</li>
    <li>O descarte começa vazio, então quem joga primeiro compra do monte. Na sua vez, <b>compre</b> uma carta do monte ou <b>pegue o descarte</b>. Depois <b>descarte</b> uma carta. Não dá para devolver a carta que você acabou de pegar do descarte.</li>
    <li>O objetivo é ter as 9 cartas em jogos e <b>bater</b>. Há dois jogos: <b>trinca</b> (3 ou 4 cartas do mesmo valor, de naipes diferentes) e <b>sequência</b> (3 ou mais cartas seguidas do mesmo naipe; o ás vale 1 ou 14, mas não dá a volta de K para 2).</li>
    <li>Para bater, depois de comprar, as 9 cartas que sobrarem precisam formar jogos, e você descarta a décima.</li>
    <li>Quem bate faz todos os outros perderem <b>1 tento</b>. Se bater <b>com as 10 cartas</b> (a carta comprada entra num jogo e nada sobra para descartar), cada um perde <b>2</b>.</li>
    <li>Zerou os tentos, saiu. Vence o último que sobrar.</li>
  </ul>
  <h4>Dicas da mesa</h4>
  <ul>
    <li>Sua mão se organiza sozinha: os jogos formados ficam agrupados sob um colchete amarelo com o nome, e as cartas soltas ficam à parte.</li>
    <li>Quando for possível bater, aparece o botão <b>Bater!</b>. Se houver mais de uma carta que sobra, você escolhe qual.</li>
    <li>Arraste as cartas soltas para reorganizar.</li>
    <li>Saiu da partida? Volte pelo mesmo link em até 3 minutos para manter o lugar. Depois disso um bot assume.</li>
  </ul>`;

// Estado da tela anterior, para detectar compras e descartes e animar as cartas.
let ant = null;
export function desenhar(el, v, ctx) {
  const rects = capturar(el);
  desenharBase(el, v, ctx);
  animarPilhas(el, v, ant, ctx.seat, rects);
  ant = guardar(v);
}
