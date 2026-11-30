import { idc, forca } from './truco.js?v=9';
import { VIDAS } from './fdp.js?v=9';
import { sininho } from '../som.js?v=9';
import { esc, cor, NOME_MANILHA, carta, giro, ordenar, ligarCartas } from './cartas-ui.js?v=9';

let eraMinhaVez = false;
const coracoes = (v) => Array.from({ length: VIDAS }, (_, i) => `<i class="${i < v ? 'cheio' : 'vazio'}">${i < v ? '♥' : '♡'}</i>`).join('');
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// Como a carta se sai contra a mais forte da mesa: cartas iguais se anulam, então empatar não ganha.
function veredito(c, v) {
  if (!v.mesa.length) return null;
  const max = Math.max(...v.mesa.map((m) => forca(m.c, v.manilha)));
  const f = forca(c, v.manilha);
  return f > max ? 'mata' : f === max ? 'empata' : 'perde';
}

function cartaMao(c, v, i, total, pode) {
  if (c.oculta) { // rodada de 1 carta: você joga sem ver a sua
    return `<div class="cm"><button class="carta verso" data-id="oculta" draggable="false"${pode ? ' data-j="1"' : ' disabled'} title="Sua carta: só os outros veem"></button><span class="chip">Só os outros veem</span></div>`;
  }
  const man = c.v === v.manilha;
  const r = pode ? veredito(c, v) : null;
  const fita = man ? `<span class="fita"><small>Manilha</small>${NOME_MANILHA[c.n]}</span>` : '';
  return `<div class="cm ${r ?? ''}${man ? ' man' : ''}" style="--g:${((i - (total - 1) / 2) * 3).toFixed(1)}deg">
    ${fita}${carta(c, v, `draggable="true"${pode ? ' data-j="1"' : ''}${r ? ` title="${{ mata: 'Mata', empata: 'Empata', perde: 'Perde' }[r]}"` : ''}`)}</div>`;
}

function jogador(s, v, nomes, seat) {
  const vivo = v.vidas[s] > 0;
  const turno = vivo && (v.fase === 'palpite' || v.fase === 'jogar') && v.vez === s;
  const p = v.palpites[s];
  const info = !vivo ? 'Fora' : p === null ? 'sem palpite' : `palpite ${p} · fez ${v.ganhas[s]}`;
  const outra = v.cega && s !== seat && v.maos[s]?.[0] ? `<div class="aberta">${carta(v.maos[s][0], v, 'disabled')}</div>` : '';
  return `<div class="jog${vivo ? '' : ' fora'}${turno ? ' turno' : ''}${s === seat ? ' eu' : ''}">
    <b>${esc(nomes[s])}${s === v.dealer && vivo ? ' <small>distribui</small>' : ''}</b>
    <span class="vidas" title="${plural(Math.max(0, v.vidas[s]), 'vida', 'vidas')}">${coracoes(Math.max(0, v.vidas[s]))}</span>
    <small>${info}</small>${outra}</div>`;
}

// Cartas da vaza em jogo; ao fechar, ficam na mesa até alguém jogar a próxima.
function tombo(v, nomes) {
  const ultima = v.vazas[v.vazas.length - 1];
  const antigo = !v.mesa.length && ultima;
  const cartas = v.mesa.length ? v.mesa : ultima ? ultima.cartas : [];
  const html = cartas.map((m) => `<div class="jogada fluxo${antigo && ultima.seat === m.seat ? ' vence' : ''}" style="--g:${giro(m.c)}deg">${carta(m.c, v, 'disabled')}<small>${esc(nomes[m.seat])}</small></div>`).join('');
  return `<div class="tombo fluxo${antigo ? ' antigo' : ''}">${html || '<p class="vazio">Mesa vazia</p>'}</div>`;
}

function vazas(v, nomes, seat) {
  const acabou = v.fase === 'fimMao' || v.fase === 'fim';
  return Array.from({ length: v.cartasPorMao }, (_, i) => {
    const z = v.vazas[i];
    const atual = !z && !acabou && i === v.vazas.length;
    const res = z ? (z.seat === null ? 'empate' : z.seat === seat ? 'nos' : 'eles') : '';
    const rotulo = z ? (z.seat === null ? 'Anulou' : z.seat === seat ? 'Você' : nomes[z.seat]) : atual ? 'em jogo' : '—';
    const minis = z ? z.cartas.map((m) => `<span class="${cor(m.c.n)}${z.seat === m.seat ? ' v' : ''}">${m.c.v}${m.c.n}</span>`).join('') : '';
    return `<li class="rod ${res}${atual ? ' atual' : ''}"><b>${i + 1}ª vaza</b><span class="res">${esc(rotulo)}</span><span class="minis">${minis}</span></li>`;
  }).join('');
}

function status(v, ctx) {
  const { seat, nomes } = ctx;
  if (v.fase === 'fim') return v.vencedor === seat ? 'Você venceu!' : `${nomes[v.vencedor]} venceu.`;
  if (v.fase === 'fimMao') {
    const meu = v.resultado.find((l) => l.seat === seat);
    if (!meu) return 'Você está fora. Acompanhe o resto da partida.';
    return meu.perdeu === 0 ? 'Você acertou o palpite.' : `Você errou por ${meu.perdeu} e perdeu ${plural(meu.perdeu, 'vida', 'vidas')}.`;
  }
  if (v.vidas[seat] <= 0) return 'Você está fora. Acompanhe a partida.';
  if (v.fase === 'palpite') {
    return v.vez === seat
      ? `Quantas vazas você faz? ${v.proibido !== null ? `Não pode ser ${v.proibido}.` : ''}`
      : `${nomes[v.vez]} está palpitando…`;
  }
  if (v.vez === seat) {
    const falta = v.palpites[seat] - v.ganhas[seat];
    return `Sua vez. ${falta > 0 ? `Faltam ${plural(falta, 'vaza', 'vazas')} para o seu palpite.` : falta === 0 ? 'Seu palpite já fechou: fuja das vazas.' : 'Você passou do palpite.'}`;
  }
  return `Vez de ${nomes[v.vez]}.`;
}

export function desenhar(el, v, ctx) {
  const { seat, nomes } = ctx;
  const vivo = v.vidas[seat] > 0;
  const emJogo = v.fase === 'palpite' || v.fase === 'jogar';
  const minhaVez = vivo && emJogo && v.vez === seat;
  const podeJogar = minhaVez && v.fase === 'jogar';
  if (minhaVez && !eraMinhaVez) sininho();
  eraMinhaVez = minhaVez;

  const palpites = minhaVez && v.fase === 'palpite'
    ? Array.from({ length: v.cartasPorMao + 1 }, (_, n) => `<button data-p="${n}" class="${n === v.proibido ? '' : 'alto'}"${n === v.proibido ? ' disabled title="Fecharia a conta"' : ''}>${n}</button>`).join('')
    : '';
  el.innerHTML = `
    <div class="jogs">${nomes.map((_, s) => jogador(s, v, nomes, seat)).join('')}</div>
    <div class="centro">
      <div class="vira"><small>Vira</small>${carta(v.vira, v, 'disabled')}<small>Manilha: ${v.manilha}</small></div>
      ${tombo(v, nomes)}
      <div class="aposta"><small>Rodada ${v.rodada}</small><b>${v.cartasPorMao}</b><small>${v.cartasPorMao === 1 ? 'carta' : 'cartas'}</small></div>
      <ol class="rodadas" style="grid-template-columns:repeat(${v.cartasPorMao},1fr)">${vazas(v, nomes, seat)}</ol>
    </div>
    <p class="status${minhaVez ? ' eu' : ''}" role="status">${esc(status(v, ctx))}</p>
    <div class="acoes">${palpites}</div>
    <div class="minha${minhaVez ? ' turno' : ''}">${ordenar(v.minha.filter((c) => !c.oculta)).concat(v.minha.filter((c) => c.oculta)).map((c, i, a) => cartaMao(c, v, i, a.length, podeJogar)).join('')}</div>`;

  const fantasma = (c) => {
    const t = el.querySelector('.tombo');
    if (!t || !podeJogar || c.oculta) return;
    t.querySelector('.vazio')?.remove();
    t.insertAdjacentHTML('beforeend', `<div class="jogada fluxo fantasma" style="--g:${giro(c)}deg">${carta(c, v, 'disabled')}</div>`);
  };
  ligarCartas(el.querySelector('.minha'), {
    achar: (id) => v.minha.find((x) => !x.oculta && idc(x) === id) ?? { oculta: true },
    jogar: (id) => podeJogar && ctx.agir({ t: 'carta', id }),
    fantasma,
    apagar: () => el.querySelectorAll('.jogada.fantasma').forEach((f) => f.remove()),
    redesenhar: () => desenhar(el, v, ctx),
  });
  el.querySelectorAll('.acoes [data-p]').forEach((b) =>
    b.addEventListener('click', () => ctx.agir({ t: 'palpite', n: Number(b.dataset.p) })));
}

export function placar(v, nomes) {
  const linhas = nomes.map((n, s) => `<tr class="${v.vidas[s] > 0 ? '' : 'fora'}"><td>${esc(n)}</td><td>${coracoes(Math.max(0, v.vidas[s]))}</td><td>${v.palpites[s] ?? '–'}</td><td>${v.ganhas[s]}</td></tr>`).join('');
  const hist = v.historico.map((h) => `<tr><td>${h.rodada}</td><td>${h.cartas}</td><td>${h.linhas.filter((l) => l.perdeu).map((l) => `${esc(nomes[l.seat])} −${l.perdeu}`).join(', ') || 'ninguém perdeu'}</td></tr>`).join('');
  return `<h3>Placar</h3>
    <table><tr><th>Jogador</th><th>Vidas</th><th>Palpite</th><th>Fez</th></tr>${linhas}</table>
    <p>Rodada <b>${v.rodada}</b> com <b>${v.cartasPorMao}</b> ${v.cartasPorMao === 1 ? 'carta' : 'cartas'}. Manilha: <b>${v.manilha}</b>.</p>
    ${hist ? `<h4>Rodadas jogadas</h4><table><tr><th>#</th><th>Cartas</th><th>Perderam vidas</th></tr>${hist}</table>` : ''}`;
}

export const ajuda = `<h3>Como jogar Filha da Puta</h3>
  <ul>
    <li>De 2 a 10 jogadores, baralho de 40 cartas (sem 8, 9 e 10). Todo mundo começa com ${VIDAS} vidas.</li>
    <li>Cada rodada tem um número de cartas na mão: 1, 2, 3, 4, 5, depois 4, 3, 2, e recomeça em 1.</li>
    <li>Uma carta é virada (o <b>vira</b>) e a seguinte é a <b>manilha</b>, como no Truco Paulista: ♦ ♠ ♥ ♣, com o ♣ (Zap) mais forte.</li>
    <li>Antes de jogar, cada um diz <b>quantas vazas vai fazer</b> (o palpite). Quem fala por último não pode fechar a conta: a soma dos palpites nunca é igual ao número de cartas.</li>
    <li>Joga-se como no truco: a carta mais forte leva a vaza, e quem ganha abre a próxima. <b>Cartas iguais se anulam</b>; vence a mais forte que ficou sozinha. Se todas se anularem, ninguém leva.</li>
    <li>No fim da rodada, cada um perde tantas vidas quanto errou o palpite, para mais ou para menos.</li>
    <li>Rodada de 1 carta: você <b>vê a carta dos outros, mas não a sua</b>. Clique na carta virada para jogar.</li>
    <li>Zerou as vidas, saiu. Vence o último que sobrar.</li>
  </ul>
  <h4>Dicas da mesa</h4>
  <ul>
    <li>Na sua vez, o contorno da carta mostra o que ela faz contra a mais forte da mesa: <b>verde</b> mata, <b>tracejado</b> empata (e anula) e <b>vermelho</b> perde. Manilhas ganham a fita amarela com o nome.</li>
    <li>O texto de status diz quantas vazas faltam para o seu palpite.</li>
    <li>Arraste as cartas da sua mão para reorganizar. Passe o mouse sobre uma carta para ver onde ela vai cair.</li>
    <li>Saiu da partida? Volte pelo mesmo link em até 3 minutos para manter o lugar. Depois disso um bot assume.</li>
  </ul>`;
