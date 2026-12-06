import { sininho } from '../som.js?v=30';
import { esc, carta } from './cartas-ui.js?v=30';
import { pontos } from './blackjack.js?v=30';
import { naturalDe } from './vinteum.js?v=30';

let eraMinhaVez = false;

const fmt = (n) => Number(n).toLocaleString('pt-BR');
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
// carta sem ser botão
const face = (c) => carta(c, {}, 'tabindex="-1"').replace('<button', '<span').replace('</button>', '</span>');
const verso = (n) => Array.from({ length: n }, () => '<span class="carta verso"></span>').join('');

function maoHtml(m, s, v, seat) {
  const mostra = m.cartas;
  const estado = m.estado === 'estourou' ? 'Estourou' : m.estado === 'parou' ? 'Parou' : m.estado === 'jogando' ? 'Jogando…' : '';
  const t = mostra ? pontos(mostra) : null;
  const linha = v.resultado?.linhas[s];
  const cls = m.estado === 'estourou' ? 'estourou' : linha && v.resultado.vencedores.includes(s) ? 'ganhou' : '';
  return `<div class="mao-bj ${cls}${v.fase === 'jogar' && v.vez === s ? ' atual' : ''}">
    <div class="cartas-bj">${mostra ? mostra.map(face).join('') : verso(m.qtd)}</div>
    ${t ? `<span class="total-bj">${t.total}${t.suave && t.total < 21 ? ` <small>/ ${t.total - 10}</small>` : ''}</span>` : `<span class="total-bj oculto">?</span>`}
    <small>${plural(m.qtd, 'carta', 'cartas')}${estado ? ` · ${estado}` : ''}${linha?.natural ? ' · 21 natural' : ''}</small></div>`;
}

function jogadorHtml(v, nomes, seat, s) {
  const m = v.maos[s];
  const joga = v.jogam[s];
  const turno = v.fase === 'jogar' && v.vez === s;
  const linha = v.resultado?.linhas[s];
  const venceu = v.resultado?.vencedores.includes(s);
  const liquido = linha ? `<span class="liquido ${linha.liquido > 0 ? 'mais' : linha.liquido < 0 ? 'menos' : ''}">${linha.liquido > 0 ? '+' : ''}${fmt(linha.liquido)}</span>` : '';
  return `<div class="jog-bj${turno ? ' turno' : ''}${s === seat ? ' eu' : ''}${joga ? '' : ' fora'}${venceu ? ' venceu' : ''}">
    <b>${esc(nomes[s])}${v.fase !== 'fim' && s === v.inicio && joga ? ' <small>começa</small>' : ''}</b><span class="fichas-jog">${fmt(v.fichas[s])}</span>${liquido}
    <div class="maos-bj">${joga && m.estado !== 'fora' ? maoHtml(m, s, v, seat) : '<small>Sem fichas para a aposta</small>'}</div></div>`;
}

function status(v, ctx) {
  const { seat, nomes } = ctx;
  const nome = (s) => (s === seat ? 'você' : nomes[s]);
  if (v.fase === 'fim') return v.vencedor === seat ? 'Você terminou com mais fichas!' : `${nomes[v.vencedor]} terminou com mais fichas.`;
  if (v.fase === 'fimMao') {
    const r = v.resultado;
    if (r.todosEstouraram) return 'Todos estouraram: as apostas foram devolvidas.';
    const quem = r.vencedores.map(nome).join(' e ');
    const tot = r.linhas[r.vencedores[0]].total;
    return `${quem} ${r.vencedores.length > 1 ? 'dividiram' : 'levou'} o pote de ${fmt(r.pote)} com ${tot}${r.natural ? ' (21 natural)' : ''}.`;
  }
  if (!v.jogam[seat]) return 'Você está sem fichas para a aposta. Acompanhe a partida.';
  if (v.vez !== seat) return `Vez de ${nomes[v.vez]}.`;
  return 'Sua vez: pedir mais uma carta ou parar.';
}

export function desenhar(el, v, ctx) {
  const { seat, nomes } = ctx;
  const minhaVez = v.fase === 'jogar' && v.vez === seat && v.jogam[seat];
  if (minhaVez && !eraMinhaVez) sininho();
  eraMinhaVez = minhaVez;
  const ordem = v.ordem.map((s) => (s === seat ? 'você' : nomes[s])).join(' › ');

  el.innerHTML = `
    <div class="pontos"><small>Rodada ${v.rodada} de ${v.rodadasTotal} · aposta de ${fmt(v.ante)} por rodada · saldo inicial ${fmt(v.saldo)}</small></div>
    <div class="mesa-bj"><div class="pote"><span class="pilha-fichas"><i class="ficha"></i><i class="ficha"></i><i class="ficha"></i></span><b>${fmt(v.pote)}</b>
      <small>${v.fase === 'fim' ? 'Fim da partida' : `Ordem: ${esc(ordem)}`}</small></div></div>
    <div class="jogs-bj">${nomes.map((_, s) => jogadorHtml(v, nomes, seat, s)).join('')}</div>
    <p class="status${minhaVez ? ' eu' : ''}" role="status">${esc(status(v, ctx))}</p>
    <div class="acoes poker-acoes">${minhaVez ? '<button data-a="pedir" class="alto">Pedir</button><button data-a="parar" class="ok">Parar</button>' : ''}</div>`;
  el.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => ctx.agir({ t: b.dataset.a })));
}

export function placar(v, nomes) {
  const linhas = nomes.map((n, s) => `<tr class="${v.fichas[s] >= v.ante ? '' : 'fora'}"><td>${esc(n)}</td><td>${fmt(v.fichas[s])}</td><td>${v.fichas[s] - v.saldo >= 0 ? '+' : ''}${fmt(v.fichas[s] - v.saldo)}</td></tr>`).join('');
  const hist = v.historico.map((h) => `<tr><td>${h.rodada}</td><td>${h.todosEstouraram ? 'todos estouraram' : h.vencedores.map((s) => esc(nomes[s])).join(' e ')}</td><td>${fmt(h.pote)}</td></tr>`).join('');
  return `<h3>Placar</h3>
    <table><tr><th>Jogador</th><th>Fichas</th><th>Resultado</th></tr>${linhas}</table>
    <p>Rodada <b>${v.rodada}</b> de <b>${v.rodadasTotal}</b>. Vence quem terminar com mais fichas.</p>
    ${hist ? `<h4>Rodadas jogadas</h4><table><tr><th>#</th><th>Levou o pote</th><th>Pote</th></tr>${hist}</table>` : ''}`;
}

export const ajuda = `<h3>Como jogar 21 entre amigos</h3>
  <ul>
    <li>Todos contra todos, <b>sem banca</b>. Ganha o pote quem chegar <b>mais perto de 21 sem passar</b>.</li>
    <li>Cada um começa com o <b>saldo inicial</b> da sala. A cada rodada todos pagam a <b>aposta</b> escolhida, e o total vira o pote.</li>
    <li>Cada jogador recebe 2 cartas que <b>só ele vê</b>. De 2 a 10 vale o número, J, Q e K valem 10, e o ás vale 11 ou 1, o que for melhor.</li>
    <li>Cada um joga uma vez, em ordem: <b>pede</b> quantas cartas quiser e <b>para</b> quando decidir. Passou de 21, <b>estourou</b>, mostra as cartas e fica fora da disputa.</li>
    <li>Quando todos terminam, as mãos são viradas: leva o pote quem tem o <b>maior total</b>. O <b>21 natural</b> (ás com carta de 10, nas 2 primeiras cartas) vence qualquer outro 21.</li>
    <li><b>Empate</b>: o pote é dividido entre os empatados (a sobra, se houver, fica com quem jogou primeiro). <b>Todos estouraram</b>: cada um recebe a aposta de volta.</li>
    <li><b>Ordem</b>: quem começa muda a cada rodada, porque quem joga por último decide sabendo se os outros estouraram.</li>
    <li>Quem não tiver fichas para a aposta fica de fora da rodada. A partida acaba nas rodadas escolhidas, ou quando sobra menos de dois jogadores com fichas. Vence quem terminar com mais fichas.</li>
  </ul>
  <h4>Dicas da mesa</h4>
  <ul>
    <li>Você só vê quantas cartas os outros têm e se eles ainda jogam, pararam ou estouraram.</li>
    <li>Se todos os outros estouraram antes de você, parar já garante o pote.</li>
    <li>Saiu da partida? Volte pelo mesmo link em até 3 minutos para manter o lugar. Depois disso um bot assume.</li>
  </ul>`;
