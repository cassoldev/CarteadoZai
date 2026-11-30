import { sininho } from '../som.js?v=18';
import { capturar, guardar, animarPilhas } from './anim.js?v=18';
import { NAIPES } from './truco.js?v=18';
import { esc, cor, carta, ordenar, ligarCartas } from './cartas-ui.js?v=18';

let eraMinhaVez = false;
let escolhendo = null; // id do Valete esperando o naipe
let mau = false; // vai gritar Mau junto com a próxima jogada

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
// carta dentro de um botão: mesma cara, sem ser outro botão
const face = (c) => carta(c, {}, 'tabindex="-1"').replace('<button', '<span').replace('</button>', '</span>');

function evento(v, nomes, seat) {
  const e = v.evento;
  if (!e) return '';
  const nome = (s) => (s === seat ? 'você' : nomes[s]);
  const Nome = (s) => (s === seat ? 'Você' : nomes[s]);
  if (e.tipo === 'comprou') return `${Nome(e.seat)} comprou uma carta.`;
  if (e.tipo === 'pena') return `${Nome(e.seat)} comprou ${plural(e.n, 'carta', 'cartas')}.`;
  let t = `${Nome(e.seat)} jogou ${e.carta.v}${e.carta.n}`;
  if (e.carta.v === 'J') t += ` e escolheu ${e.naipe}`;
  if (e.carta.v === '7') t += `: já são ${e.pena} para comprar`;
  if (e.pulou !== undefined) t += `. ${Nome(e.pulou)} perde a vez`;
  if (e.esqueceu !== undefined) t += `. ${Nome(e.seat)} esqueceu o Mau e comprou ${e.esqueceu}`;
  return `${t}.`;
}

function status(v, ctx) {
  const { seat, nomes } = ctx;
  if (v.fase === 'fim') return v.vencedor === seat ? 'Mau Mau! Você venceu!' : `${nomes[v.vencedor]} bateu a última carta e venceu.`;
  if (v.vez !== seat) return `Vez de ${nomes[v.vez]}.`;
  if (v.fase === 'comprada') return 'Você comprou: jogue essa carta ou passe a vez.';
  if (v.pena > 0) return `Responda com outro 7 ou compre ${v.pena} cartas.`;
  if (!v.legais.length) return 'Nenhuma carta serve: compre do monte.';
  return v.minha.length === 2 ? 'Sua vez. Vai ficar com 1 carta: grite Mau!' : 'Sua vez: jogue uma carta que combine com a mesa.';
}

function desenharBase(el, v, ctx) {
  const { seat, nomes } = ctx;
  const minhaVez = v.fase !== 'fim' && v.vez === seat;
  if (minhaVez && !eraMinhaVez) sininho();
  eraMinhaVez = minhaVez;
  if (!minhaVez || !v.minha.some((c) => c.id === escolhendo)) escolhendo = null;
  if (!minhaVez || v.minha.length !== 2) mau = false;

  const jogs = nomes.map((n, s) => {
    const turno = v.fase !== 'fim' && v.vez === s;
    return `<div class="jog${turno ? ' turno' : ''}${s === seat ? ' eu' : ''}"><b>${esc(n)}</b>
      <small>${plural(v.qtd[s], 'carta', 'cartas')}</small>${v.qtd[s] === 1 ? '<span class="mau-chip">Mau!</span>' : ''}</div>`;
  }).join('');

  const acoes = escolhendo
    ? `${NAIPES.map((n) => `<button data-naipe="${n}" class="alto naipe-btn ${cor(n)}">${n}</button>`).join('')}<button data-cancela class="mini">Cancelar</button>`
    : `${minhaVez && v.minha.length === 2 ? `<button data-mau class="${mau ? 'alto ligado' : ''}" aria-pressed="${mau}">Mau!</button>` : ''}
       ${v.fase === 'comprada' && minhaVez ? '<button data-passar>Passar a vez</button>' : ''}`;

  el.innerHTML = `
    <div class="jogs">${jogs}</div>
    <div class="centro">
      <div class="tombo pilhas">
        <button class="pilha${v.podeComprar ? ' pode' : ''}" data-compra${v.podeComprar ? '' : ' disabled'} title="${v.pena > 0 ? `Comprar ${v.pena} cartas` : 'Comprar uma carta'}">
          <span class="pilha-cartas"><span class="carta verso"></span><span class="carta verso"></span><span class="carta verso"></span></span><b>${v.pena > 0 ? `Comprar ${v.pena}` : 'Monte'}</b><small>${plural(v.monte, 'carta', 'cartas')}</small></button>
        <div class="pilha mesa-topo">
          <span class="pilha-cartas topo">${face(v.topo)}${v.pena > 0 ? `<span class="pena">+${v.pena}</span>` : ''}</span><b>Mesa</b><small>${plural(v.descarteQtd, 'carta', 'cartas')}</small></div>
        <div class="pilha naipe-vez" title="Naipe da vez"><span class="emblema ${cor(v.naipe)}">${v.naipe}</span><b>Naipe da vez</b></div>
      </div>
    </div>
    <p class="evento">${esc(evento(v, nomes, seat))}</p>
    <p class="status${minhaVez ? ' eu' : ''}" role="status">${esc(status(v, ctx))}</p>
    <div class="acoes">${acoes}</div>
    <div class="minha mau${minhaVez ? ' turno' : ''}">${ordenar(v.minha).map((c) => {
      const joga = minhaVez && v.legais.includes(c.id);
      return `<div class="cm${minhaVez ? (joga ? ' joga' : ' nao') : ''}">${carta(c, {}, `draggable="true"${joga ? ' data-j="1"' : ''}`)}</div>`;
    }).join('')}</div>`;

  ligarCartas(el.querySelector('.minha'), {
    achar: (id) => v.minha.find((c) => c.id === id),
    jogar: (id) => {
      if (!minhaVez || !v.legais.includes(id)) return;
      const c = v.minha.find((x) => x.id === id);
      if (c.v === 'J') { escolhendo = id; desenhar(el, v, ctx); return; }
      const m = mau;
      mau = false;
      ctx.agir({ t: 'jogar', id, mau: m });
    },
    fantasma: () => {},
    apagar: () => {},
    redesenhar: () => desenhar(el, v, ctx),
  });
  el.querySelector('[data-compra]')?.addEventListener('click', () => ctx.agir({ t: 'comprar' }));
  el.querySelector('[data-passar]')?.addEventListener('click', () => ctx.agir({ t: 'passar' }));
  el.querySelector('[data-mau]')?.addEventListener('click', () => { mau = !mau; desenhar(el, v, ctx); });
  el.querySelector('[data-cancela]')?.addEventListener('click', () => { escolhendo = null; desenhar(el, v, ctx); });
  el.querySelectorAll('[data-naipe]').forEach((b) => b.addEventListener('click', () => {
    const id = escolhendo;
    const m = mau;
    escolhendo = null;
    mau = false;
    ctx.agir({ t: 'jogar', id, naipe: b.dataset.naipe, mau: m });
  }));
}

export function placar(v, nomes) {
  const linhas = nomes.map((n, s) => `<tr><td>${esc(n)}</td><td>${v.qtd[s]}</td></tr>`).join('');
  return `<h3>Placar</h3>
    <table><tr><th>Jogador</th><th>Cartas na mão</th></tr>${linhas}</table>
    <p>Naipe da vez: <b>${v.naipe}</b>. Monte: <b>${v.monte}</b> cartas.</p>`;
}

export const ajuda = `<h3>Como jogar Mau Mau</h3>
  <ul>
    <li>De 2 a 8 jogadores, com dois baralhos de 52 cartas. Cada um recebe 7 cartas e vence quem ficar sem cartas primeiro.</li>
    <li>Na sua vez, jogue uma carta do <b>mesmo naipe</b> ou do <b>mesmo valor</b> da carta da mesa. Sem carta que sirva, compre uma: se ela servir, você pode jogá-la; senão, passa a vez.</li>
    <li><b>7</b>: o próximo compra 2 cartas, a não ser que jogue outro 7. Aí são 4 para quem vier depois, e assim por diante. Com o 7 na mesa, só outro 7 responde; senão é comprar tudo.</li>
    <li><b>Valete (J)</b>: vale em qualquer momento e você escolhe o naipe seguinte (menos para responder a um 7).</li>
    <li><b>Ás</b>: o próximo jogador perde a vez. Com 2 jogadores, você joga de novo.</li>
    <li><b>Mau!</b>: ao ficar com <b>1 carta</b>, você precisa gritar Mau. Com 2 cartas na mão, ligue o botão <b>Mau!</b> antes de jogar. Se esquecer, compra 2 cartas. Bater a última carta é o Mau Mau, e vence.</li>
  </ul>
  <h4>Dicas da mesa</h4>
  <ul>
    <li>Na sua vez, as cartas que você pode jogar ganham contorno verde e as outras escurecem.</li>
    <li>O emblema ao lado da mesa mostra o naipe da vez, útil depois de um Valete.</li>
    <li>Arraste as cartas para reorganizar a mão.</li>
    <li>Saiu da partida? Volte pelo mesmo link em até 3 minutos para manter o lugar. Depois disso um bot assume.</li>
  </ul>`;

let ant = null;
let assinatura = '';
export function desenhar(el, v, ctx) {
  const rects = capturar(el);
  desenharBase(el, v, ctx);
  const e = v.evento;
  const sig = JSON.stringify([e, v.monte, v.descarteQtd, v.qtd]);
  let plano = { compras: [], descarte: null };
  if (e && sig !== assinatura) {
    if (e.tipo === 'jogou') plano = { descarte: { seat: e.seat, carta: e.carta }, compras: e.esqueceu ? [{ seat: e.seat, n: e.esqueceu }] : [] };
    else plano = { descarte: null, compras: [{ seat: e.seat, n: e.n }] };
  }
  assinatura = sig;
  animarPilhas(el, v, ant, ctx.seat, rects, plano);
  ant = guardar(v);
}
