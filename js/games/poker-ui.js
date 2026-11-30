import { sininho } from '../som.js?v=28';
import { esc, carta } from './cartas-ui.js?v=28';
import { descrever, CATEGORIAS } from './poker.js?v=28';
import { voar, reduzido } from './anim.js?v=28';

let eraMinhaVez = false;
let chaveTurno = ''; // muda a cada nova decisão: o valor do aumento volta ao mínimo
let valorRaise = 0;

const ETAPAS = { pre: 'Pré-flop', flop: 'Flop', turn: 'Turn', river: 'River' };
const fmt = (n) => Number(n).toLocaleString('pt-BR');
// carta sem ser botão (para dentro de outros elementos)
const face = (c, extra = '') => carta(c, {}, `tabindex="-1" ${extra}`).replace('<button', '<span').replace('</button>', '</span>');

function evento(v, nomes, seat) {
  const e = v.evento;
  if (!e) return '';
  const Q = e.seat === seat ? 'Você' : nomes[e.seat];
  const all = e.allin ? ' (all-in)' : '';
  switch (e.tipo) {
    case 'desistiu': return `${Q} desistiu.`;
    case 'passou': return `${Q} passou.`;
    case 'pagou': return `${Q} pagou ${fmt(e.valor)}${all}.`;
    case 'apostou': return `${Q} apostou ${fmt(e.valor)}${all}.`;
    default: return `${Q} aumentou para ${fmt(e.valor)}${all}.`;
  }
}

function status(v, ctx) {
  const { seat, nomes } = ctx;
  if (v.fase === 'fim') return v.vencedor === seat ? 'Você ficou com todas as fichas!' : `${nomes[v.vencedor]} ficou com todas as fichas.`;
  if (v.fase === 'fimMao') return 'Mão encerrada.';
  if (v.fichas[seat] === 0 && !v.emJogo[seat]) return 'Você ficou sem fichas. Acompanhe a partida.';
  if (!v.emJogo[seat]) return 'Você desistiu desta mão.';
  if (v.allin[seat]) return 'Você está all-in. Aguarde as cartas.';
  if (v.vez !== seat) return `Vez de ${nomes[v.vez]}.`;
  return v.aCobrir > 0 ? `Sua vez: pagar ${fmt(v.aCobrir)}, aumentar ou desistir.` : 'Sua vez: passar ou apostar.';
}

function jogador(s, v, nomes, seat) {
  const sentado = v.fichas[s] > 0 || v.emJogo[s];
  const turno = v.fase === 'apostando' && v.vez === s;
  const rev = v.resultado?.reveladas?.find((r) => r.seat === s);
  const venceu = v.resultado?.pots?.some((p) => p.vencedores.includes(s));
  const estado = !sentado ? 'Fora' : !v.emJogo[s] ? 'Desistiu' : v.allin[s] ? 'All-in' : '';
  const aberta = rev ? `<div class="abertas">${rev.cartas.map((c) => face(c)).join('')}</div><small>${esc(rev.mao)}</small>` : '';
  return `<div class="jog${!sentado || !v.emJogo[s] ? ' fora' : ''}${turno ? ' turno' : ''}${s === seat ? ' eu' : ''}${venceu ? ' venceu' : ''}">
    <b>${esc(nomes[s])}${s === v.dealer && sentado ? ' <span class="dealer-btn" title="Dealer">D</span>' : ''}</b>
    <span class="fichas-jog">${fmt(v.fichas[s])}</span>
    ${v.aposta[s] > 0 ? `<span class="aposta-jog">${fmt(v.aposta[s])}</span>` : ''}
    ${estado ? `<small>${estado}</small>` : ''}${aberta}</div>`;
}

function resultadoHtml(v, nomes, seat) {
  const r = v.resultado;
  const linhas = r.pots.map((p, i) => {
    const q = p.vencedores.map((s) => (s === seat ? 'você' : esc(nomes[s]))).join(' e ');
    return `<li>${r.pots.length > 1 ? (i === 0 ? 'Pote principal' : `Pote ${i}`) : 'Pote'} de ${fmt(p.valor)}: ${q} ${p.mao ? `ganhou com ${esc(p.mao)}` : 'ganhou (todos desistiram)'}</li>`;
  }).join('');
  return `<ul class="resultado-mao">${linhas}</ul>`;
}

function desenharBase(el, v, ctx) {
  const { seat, nomes } = ctx;
  const minhaVez = v.minhaVez && v.emJogo[seat];
  if (minhaVez && !eraMinhaVez) sininho();
  eraMinhaVez = minhaVez;
  const chave = `${v.mao}-${v.etapa}-${v.apostaAtual}-${v.aposta[seat]}`;
  if (minhaVez && chave !== chaveTurno) { chaveTurno = chave; valorRaise = v.minimo; }
  valorRaise = Math.min(Math.max(valorRaise, v.minimo), v.maximo);

  const usadas = new Set(v.resultado?.showdown ? v.resultado.reveladas.find((r) => r.seat === v.resultado.pots[0].vencedores[0])?.usadas : []);
  const mesa = Array.from({ length: 5 }, (_, i) => (v.board[i] ? face(v.board[i], usadas.has(v.board[i].id) ? 'data-usada="1"' : '') : '<span class="carta vazia"></span>')).join('');
  const descr = v.minha.length && v.emJogo[seat] ? descrever(v.minha, v.board, v.modo) : '';

  const podeAumentar = minhaVez && v.maximo > v.apostaAtual;
  const todoPago = v.aCobrir >= v.fichas[seat];
  const acoes = minhaVez ? `
    <button data-a="desistir" class="perigo">Desistir</button>
    ${v.aCobrir > 0 ? `<button data-a="pagar" class="ok">${todoPago ? `Pagar tudo (${fmt(v.fichas[seat])})` : `Pagar ${fmt(v.aCobrir)}`}</button>` : '<button data-a="passar" class="ok">Passar</button>'}
    ${podeAumentar ? `<div class="raise">
      <div class="presets">
        <button data-preset="min" class="mini">Mín</button><button data-preset="meio" class="mini">½ pote</button>
        <button data-preset="pote" class="mini">Pote</button><button data-preset="tudo" class="mini">All-in</button>
      </div>
      <input type="range" data-raise-range min="${v.minimo}" max="${v.maximo}" step="1" value="${valorRaise}" aria-label="Valor do aumento">
      <input type="number" data-raise-num min="${v.minimo}" max="${v.maximo}" value="${valorRaise}" aria-label="Valor do aumento">
      <button data-a="aumentar" class="alto">${v.aCobrir === 0 ? 'Apostar' : 'Aumentar para'} <span data-raise-label>${fmt(valorRaise)}</span></button>
    </div>` : ''}` : '';

  el.innerHTML = `
    <div class="jogs">${nomes.map((_, s) => jogador(s, v, nomes, seat)).join('')}</div>
    <div class="centro">
      <div class="mesa-poker">
        <div class="board">${mesa}</div>
        <div class="pote${v.resultado ? ' pago' : ''}"><span class="pilha-fichas"><i class="ficha"></i><i class="ficha"></i><i class="ficha"></i></span>
          <b>${fmt(v.pote)}</b><small>${ETAPAS[v.etapa]} · mão ${v.mao} · blinds ${fmt(v.sb)}/${fmt(v.bb)}</small></div>
      </div>
    </div>
    <p class="evento">${esc(evento(v, nomes, seat))}</p>
    ${v.resultado ? resultadoHtml(v, nomes, seat) : ''}
    <p class="status${minhaVez ? ' eu' : ''}" role="status">${esc(status(v, ctx))}</p>
    <div class="acoes poker-acoes">${acoes}</div>
    <div class="minha poker${minhaVez ? ' turno' : ''}">
      ${v.minha.map((c) => `<div class="cm">${face(c)}</div>`).join('')}
      ${descr ? `<span class="descr-mao">${esc(descr)}</span>` : ''}
    </div>`;

  const num = el.querySelector('[data-raise-num]');
  const rng = el.querySelector('[data-raise-range]');
  const rot = el.querySelector('[data-raise-label]');
  const ajustar = (x) => {
    valorRaise = Math.min(Math.max(Math.round(Number(x) || v.minimo), v.minimo), v.maximo);
    if (num) num.value = valorRaise;
    if (rng) rng.value = valorRaise;
    if (rot) rot.textContent = fmt(valorRaise);
  };
  num?.addEventListener('input', (e) => ajustar(e.target.value));
  rng?.addEventListener('input', (e) => ajustar(e.target.value));
  el.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
    const p = b.dataset.preset;
    ajustar(p === 'min' ? v.minimo : p === 'tudo' ? v.maximo : v.apostaAtual + (p === 'pote' ? v.pote : Math.round(v.pote / 2)));
  }));
  el.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => {
    const t = b.dataset.a;
    ctx.agir(t === 'aumentar' ? { t, para: valorRaise } : { t });
  }));
}

export function placar(v, nomes) {
  const linhas = nomes.map((n, s) => `<tr class="${v.fichas[s] > 0 || v.emJogo[s] ? '' : 'fora'}"><td>${esc(n)}</td><td>${fmt(v.fichas[s])}</td><td>${!v.emJogo[s] ? (v.fichas[s] > 0 ? 'desistiu' : 'fora') : v.allin[s] ? 'all-in' : 'na mão'}</td></tr>`).join('');
  const hist = v.historico.map((h) => `<tr><td>${h.mao}</td><td>${h.pots.map((p) => `${fmt(p.valor)} → ${p.vencedores.map((s) => esc(nomes[s])).join(' e ')}`).join('; ')}</td></tr>`).join('');
  return `<h3>Placar</h3>
    <table><tr><th>Jogador</th><th>Fichas</th><th>Agora</th></tr>${linhas}</table>
    <p>Saldo inicial: <b>${fmt(v.saldo)}</b>. Blinds: <b>${fmt(v.sb)}/${fmt(v.bb)}</b> (dobram a cada 6 mãos, até 32 vezes o valor inicial).</p>
    ${hist ? `<h4>Mãos jogadas</h4><table><tr><th>#</th><th>Potes</th></tr>${hist}</table>` : ''}`;
}

export const ajuda = `<h3>Como jogar Poker</h3>
  <ul>
    <li>Duas versões, sem limite de aposta: <b>Texas Hold'em</b> (2 cartas na mão) e <b>Omaha</b> (4 cartas na mão).</li>
    <li>Todos começam com o <b>saldo inicial</b> escolhido na sala. Antes das cartas, o jogador depois do <b>dealer (D)</b> paga o <b>small blind</b> e o seguinte paga o <b>big blind</b>. Os blinds dobram a cada 6 mãos.</li>
    <li>Quatro rodadas de apostas: <b>pré-flop</b>, <b>flop</b> (3 cartas na mesa), <b>turn</b> (a 4ª) e <b>river</b> (a 5ª). Em cada uma você pode <b>passar</b> (se ninguém apostou), <b>pagar</b>, <b>aumentar</b> ou <b>desistir</b>. O aumento mínimo é o tamanho da última aposta ou aumento.</li>
    <li>No <b>showdown</b>, ganha a melhor mão de 5 cartas. No Hold'em você usa quaisquer 5 das 7 (suas 2 mais as 5 da mesa). No <b>Omaha</b> você usa <b>exatamente 2 da sua mão e 3 da mesa</b>.</li>
    <li>Quem vai <b>all-in</b> só disputa o que conseguiu cobrir: o resto vira um pote lateral para os outros. Empates dividem o pote.</li>
    <li>Quem fica sem fichas sai. Vence quem ficar com todas as fichas.</li>
  </ul>
  <h4>Ordem das mãos, da mais forte para a mais fraca</h4>
  <ol>${[...CATEGORIAS].reverse().map((c) => `<li>${c}</li>`).join('')}</ol>
  <h4>Dicas da mesa</h4>
  <ul>
    <li>Embaixo das suas cartas aparece o que você tem agora com a mesa. Mostra "Par", "Trinca" etc. na hora.</li>
    <li>Use os botões Mín, ½ pote, Pote e All-in ou o controle deslizante para escolher o valor.</li>
    <li>No showdown, as cartas que formam a mão vencedora ganham um contorno amarelo na mesa.</li>
    <li>Saiu da partida? Volte pelo mesmo link em até 3 minutos para manter o lugar. Depois disso um bot assume.</li>
  </ul>`;

// ---- fichas vão do pote para quem ganhou ----
let fichasAnt = null; // fichas de cada um antes de a mão acabar
let maoPremiada = null;

function premiar(el, v, antes) {
  const pote = el.querySelector('.pote .pilha-fichas');
  const ganhos = new Map(); // seat -> total recebido
  for (const p of v.resultado.pots) {
    const parte = Math.floor(p.valor / p.vencedores.length);
    for (const s of p.vencedores) ganhos.set(s, (ganhos.get(s) ?? 0) + parte);
  }
  for (const [s, total] of ganhos) {
    const jog = el.querySelector(`.jogs > :nth-child(${s + 1})`);
    if (!jog || !pote) continue;
    const n = Math.min(9, 3 + Math.floor(Math.log10(total / v.bb + 1) * 4)); // mais fichas para potes maiores
    for (let k = 0; k < n; k++) {
      voar(pote, jog, '<i class="ficha"></i>', { larg: 24, alt: 24, atraso: k * 70 + Math.random() * 40, dur: 650, giro: Math.round(Math.random() * 120 - 60) });
    }
    const chegada = 650 + n * 70;
    // "+valor" sobe da faixa do vencedor
    const r = jog.getBoundingClientRect();
    const flutua = document.createElement('div');
    flutua.className = 'ganho-flutua';
    flutua.textContent = `+${fmt(total)}`;
    flutua.style.left = `${r.left + r.width / 2}px`;
    flutua.style.top = `${r.top}px`;
    document.body.append(flutua);
    flutua.animate([{ transform: 'translate(-50%, 0)', opacity: 0 }, { transform: 'translate(-50%, -16px)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%, -46px)', opacity: 0 }],
      { duration: 1400, delay: chegada - 300, easing: 'ease-out', fill: 'both' });
    setTimeout(() => flutua.remove(), chegada + 1400);
    // as fichas do vencedor contam até o novo total
    const alvo = jog.querySelector('.fichas-jog');
    if (alvo) {
      const de = antes[s], ate = v.fichas[s];
      alvo.textContent = fmt(de);
      const passos = 14;
      for (let i = 1; i <= passos; i++) {
        setTimeout(() => { if (alvo.isConnected) alvo.textContent = fmt(Math.round(de + ((ate - de) * i) / passos)); }, chegada - 400 + i * 45);
      }
      setTimeout(() => { if (alvo.isConnected) alvo.textContent = fmt(ate); }, chegada + passos * 45 + 60);
    }
    jog.animate([{ boxShadow: '0 0 0 #f5c51800' }, { boxShadow: '0 0 22px #f5c518aa', offset: 0.5 }, { boxShadow: '0 0 0 #f5c51800' }], { duration: 900, delay: chegada - 300 });
  }
}

export function desenhar(el, v, ctx) {
  desenharBase(el, v, ctx);
  if (v.resultado && maoPremiada !== v.mao) {
    maoPremiada = v.mao;
    if (fichasAnt && !reduzido()) premiar(el, v, fichasAnt);
  }
  // guarda as fichas da mão em andamento (antes do pote ser pago)
  if (!v.resultado) fichasAnt = [...v.fichas];
}
