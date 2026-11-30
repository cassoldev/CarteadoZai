import { sininho } from '../som.js?v=29';
import { esc, carta } from './cartas-ui.js?v=29';
import { pontos, MIN_APOSTA } from './blackjack.js?v=29';

let eraMinhaVez = false;
let valorAposta = 0;
let chaveAposta = '';

const fmt = (n) => Number(n).toLocaleString('pt-BR');
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
// carta sem ser botão
const face = (c) => (c ? carta(c, {}, 'tabindex="-1"').replace('<button', '<span').replace('</button>', '</span>') : '<span class="carta verso"></span>');
const ROTULO = { blackjack: 'Blackjack!', ganhou: 'Ganhou', empate: 'Empate', perdeu: 'Perdeu', estourou: 'Estourou' };

function total(cartas) {
  const { total: t, suave } = pontos(cartas);
  return { t, suave };
}

function maoHtml(h, atual, resultadoMao) {
  const { t, suave } = total(h.cartas);
  const estado = resultadoMao ? ROTULO[resultadoMao.res] : h.estado === 'bj' ? 'Blackjack!' : h.estado === 'estourou' ? 'Estourou' : h.estado === 'parou' ? 'Parou' : '';
  const cls = resultadoMao?.res ?? (h.estado === 'bj' ? 'blackjack' : h.estado === 'estourou' ? 'estourou' : '');
  return `<div class="mao-bj${atual ? ' atual' : ''} ${cls}">
    <div class="cartas-bj">${h.cartas.map(face).join('')}</div>
    <span class="total-bj">${t}${suave && t < 21 ? ` <small>/ ${t - 10}</small>` : ''}</span>
    <small>${h.dobrou ? 'Dobrou · ' : ''}aposta ${fmt(h.aposta)}${estado ? ` · ${estado}` : ''}</small></div>`;
}

function jogadorHtml(v, nomes, seat, s) {
  const joga = v.jogam[s];
  const turno = (v.fase === 'apostar' || v.fase === 'jogar') && v.vez === s;
  const linha = v.resultado?.linhas[s];
  const maos = v.maos[s].length
    ? v.maos[s].map((h, k) => maoHtml(h, v.fase === 'jogar' && v.vez === s && v.mao === k, linha?.maos[k])).join('')
    : v.fase === 'apostar' && joga ? (v.apostas[s] ? `<small>Aposta ${fmt(v.apostas[s])}</small>` : '<small>Vai apostar…</small>') : `<small>${joga ? '' : 'Sem fichas'}</small>`;
  const liquido = linha ? `<span class="liquido ${linha.liquido > 0 ? 'mais' : linha.liquido < 0 ? 'menos' : ''}">${linha.liquido > 0 ? '+' : ''}${fmt(linha.liquido)}</span>` : '';
  return `<div class="jog-bj${turno ? ' turno' : ''}${s === seat ? ' eu' : ''}${joga ? '' : ' fora'}">
    <b>${esc(nomes[s])}</b><span class="fichas-jog">${fmt(v.fichas[s])}</span>${liquido}<div class="maos-bj">${maos}</div></div>`;
}

function status(v, ctx) {
  const { seat, nomes } = ctx;
  if (v.fase === 'fim') return v.vencedor === seat ? 'Você terminou com mais fichas!' : `${nomes[v.vencedor]} terminou com mais fichas.`;
  if (v.fase === 'fimMao') return v.resultado.dealerBJ ? 'A banca tinha blackjack.' : `A banca fechou com ${v.resultado.dealer}${v.resultado.dealer > 21 ? ' (estourou)' : ''}.`;
  if (v.fase === 'dealer') return 'A banca joga…';
  if (v.fase === 'apostar') return v.vez === seat ? 'Faça a sua aposta.' : `${nomes[v.vez]} está apostando…`;
  if (v.vez !== seat) return `Vez de ${nomes[v.vez]}.`;
  return v.maos[seat].length > 1 ? `Sua vez: mão ${v.mao + 1} de ${v.maos[seat].length}.` : 'Sua vez: pedir, parar, dobrar ou dividir.';
}

export function desenhar(el, v, ctx) {
  const { seat, nomes } = ctx;
  const minhaVez = (v.fase === 'apostar' || v.fase === 'jogar') && v.vez === seat && v.jogam[seat];
  if (minhaVez && !eraMinhaVez) sininho();
  eraMinhaVez = minhaVez;

  const apostando = minhaVez && v.fase === 'apostar';
  const maximo = Math.floor(v.fichas[seat] / MIN_APOSTA) * MIN_APOSTA;
  const chave = `${v.rodada}-${apostando}`;
  if (apostando && chave !== chaveAposta) { chaveAposta = chave; valorAposta = Math.min(maximo, Math.max(MIN_APOSTA, Math.round((v.saldo * 0.05) / MIN_APOSTA) * MIN_APOSTA)); }
  valorAposta = Math.min(Math.max(valorAposta, MIN_APOSTA), Math.max(maximo, MIN_APOSTA));

  const dTotal = v.dealer.length && !v.oculta ? total(v.dealer) : v.dealer[0] ? total([v.dealer[0]]) : null;
  const banca = `<div class="banca">
    <b>Banca</b><div class="cartas-bj">${v.dealer.length ? v.dealer.map(face).join('') : '<span class="carta vazia"></span><span class="carta vazia"></span>'}</div>
    ${dTotal ? `<span class="total-bj">${dTotal.t}${v.oculta ? ' <small>+ ?</small>' : ''}</span>` : ''}</div>`;

  const op = v.op;
  const botoes = minhaVez && v.fase === 'jogar' ? `
    <button data-a="pedir" class="alto">Pedir</button>
    <button data-a="parar" class="ok">Parar</button>
    <button data-a="dobrar"${op?.dobrar ? '' : ' disabled'} title="Dobra a aposta e recebe só mais uma carta">Dobrar</button>
    <button data-a="dividir"${op?.dividir ? '' : ' disabled'} title="Separa duas cartas de mesmo valor em duas mãos">Dividir</button>` : '';
  const aposta = apostando ? `<div class="raise">
      <div class="presets">${[10, 50, 100, 250].filter((x) => x <= maximo).map((x) => `<button data-preset="${x}" class="mini">${fmt(x)}</button>`).join('')}<button data-preset="${maximo}" class="mini">Tudo</button></div>
      <input type="range" data-bet-range min="${MIN_APOSTA}" max="${Math.max(maximo, MIN_APOSTA)}" step="${MIN_APOSTA}" value="${valorAposta}" aria-label="Valor da aposta">
      <input type="number" data-bet-num min="${MIN_APOSTA}" max="${maximo}" step="${MIN_APOSTA}" value="${valorAposta}" aria-label="Valor da aposta">
      <button data-a="apostar" class="alto">Apostar <span data-bet-label>${fmt(valorAposta)}</span></button></div>` : '';

  el.innerHTML = `
    <div class="pontos"><small>Rodada ${v.rodada} de ${v.rodadasTotal} · saldo inicial ${fmt(v.saldo)}</small></div>
    <div class="mesa-bj">${banca}</div>
    <div class="jogs-bj">${nomes.map((_, s) => jogadorHtml(v, nomes, seat, s)).join('')}</div>
    <p class="status${minhaVez ? ' eu' : ''}" role="status">${esc(status(v, ctx))}</p>
    <div class="acoes poker-acoes">${botoes}${aposta}</div>`;

  const num = el.querySelector('[data-bet-num]');
  const rng = el.querySelector('[data-bet-range]');
  const rot = el.querySelector('[data-bet-label]');
  const ajustar = (x) => {
    valorAposta = Math.min(Math.max(Math.round((Number(x) || MIN_APOSTA) / MIN_APOSTA) * MIN_APOSTA, MIN_APOSTA), maximo);
    if (num) num.value = valorAposta;
    if (rng) rng.value = valorAposta;
    if (rot) rot.textContent = fmt(valorAposta);
  };
  num?.addEventListener('input', (e) => ajustar(e.target.value));
  rng?.addEventListener('input', (e) => ajustar(e.target.value));
  el.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => ajustar(b.dataset.preset)));
  el.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => {
    const t = b.dataset.a;
    ctx.agir(t === 'apostar' ? { t, valor: valorAposta } : { t });
  }));
}

export function placar(v, nomes) {
  const linhas = nomes.map((n, s) => `<tr class="${v.jogam[s] || v.fichas[s] >= MIN_APOSTA ? '' : 'fora'}"><td>${esc(n)}</td><td>${fmt(v.fichas[s])}</td><td>${v.fichas[s] - v.saldo >= 0 ? '+' : ''}${fmt(v.fichas[s] - v.saldo)}</td></tr>`).join('');
  const hist = v.historico.map((h) => `<tr><td>${h.rodada}</td><td>${h.dealer > 21 ? 'estourou' : h.dealer}</td><td>${Object.entries(h.liquidos).map(([i, x]) => `${esc(nomes[i])} ${x > 0 ? '+' : ''}${fmt(x)}`).join(' · ')}</td></tr>`).join('');
  return `<h3>Placar</h3>
    <table><tr><th>Jogador</th><th>Fichas</th><th>Resultado</th></tr>${linhas}</table>
    <p>Rodada <b>${v.rodada}</b> de <b>${v.rodadasTotal}</b>. Vence quem terminar com mais fichas.</p>
    ${hist ? `<h4>Rodadas jogadas</h4><table><tr><th>#</th><th>Banca</th><th>Saldo da rodada</th></tr>${hist}</table>` : ''}`;
}

export const ajuda = `<h3>Como jogar Blackjack</h3>
  <ul>
    <li>Você joga contra a <b>banca</b>, não contra os outros (para disputar entre amigos, sem banca, use o jogo <b>21 entre amigos</b>). Vence a rodada quem chegar mais perto de <b>21</b> sem passar.</li>
    <li>Valores: de 2 a 10 o próprio número, <b>J, Q e K valem 10</b>, e o <b>ás vale 11 ou 1</b>, o que for melhor para a mão. Joga-se com 6 baralhos.</li>
    <li>Cada um começa com o <b>saldo inicial</b> escolhido na sala. Antes das cartas, aposte de ${MIN_APOSTA} em ${MIN_APOSTA}. A partida tem o número de <b>rodadas</b> escolhido na sala, e vence quem terminar com mais fichas.</li>
    <li>Todos recebem 2 cartas abertas. A banca fica com uma aberta e uma virada. Se a banca tiver ás ou 10 aberto, ela espia: com blackjack, a rodada acaba na hora.</li>
    <li><b>Pedir</b> mais uma carta, <b>Parar</b>, <b>Dobrar</b> (dobra a aposta e recebe só mais uma carta, com as 2 primeiras cartas) ou <b>Dividir</b> (duas cartas de mesmo valor viram duas mãos, cada uma com a aposta original; até 4 mãos; ases recebem uma carta só).</li>
    <li>Passou de 21, <b>estourou</b> e perdeu a aposta.</li>
    <li><b>Blackjack</b> (ás com carta de 10, nas 2 primeiras cartas) paga <b>3 para 2</b>. Ganhar paga 1 para 1. Empate devolve a aposta. Mãos de uma divisão que somam 21 não são blackjack.</li>
    <li>A banca compra até chegar a <b>17</b> e para em qualquer 17 (inclusive com ás valendo 11).</li>
  </ul>
  <h4>Dicas da mesa</h4>
  <ul>
    <li>O total da mão aparece embaixo das cartas. Com ás valendo 11 mostra os dois valores (ex.: 17 / 7).</li>
    <li>Use os botões de valor ou o controle deslizante para apostar.</li>
    <li>Não há seguro nem desistência (surrender) nesta versão.</li>
    <li>Saiu da partida? Volte pelo mesmo link em até 3 minutos para manter o lugar. Depois disso um bot assume.</li>
  </ul>`;
