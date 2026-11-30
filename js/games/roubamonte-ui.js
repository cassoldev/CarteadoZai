import { sininho } from '../som.js?v=28';
import { esc, carta, ordenar, ligarCartas } from './cartas-ui.js?v=28';
import { jogadasDe } from './roubamonte.js?v=28';

let eraMinhaVez = false;
let armada = null; // id da carta da mão escolhida para jogar

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const nome = (c) => `${c.v}${c.n}`;
// carta dentro de um botão: mesma cara, sem ser outro botão
const face = (c) => carta(c, {}, 'tabindex="-1"').replace('<button', '<span').replace('</button>', '</span>');

function evento(v, nomes, seat) {
  const e = v.evento;
  if (!e) return '';
  const Q = e.seat === seat ? 'Você' : nomes[e.seat];
  const De = e.de === seat ? 'você' : nomes[e.de];
  if (e.tipo === 'deixou') return `${Q} deixou o ${nome(e.carta)} na mesa.`;
  if (e.tipo === 'pegou') return `${Q} pegou o ${nome(e.alvo)} da mesa com o ${nome(e.carta)}.`;
  if (e.tipo === 'somou') return `${Q} somou o ${nome(e.carta)} ao próprio monte.`;
  return `${Q} roubou o monte de ${De} (${plural(e.qtd, 'carta', 'cartas')}) com o ${nome(e.carta)}!`;
}

function status(v, ctx, ca, jogadas) {
  const { seat, nomes } = ctx;
  if (v.fase === 'fim') {
    const max = v.pilhas[v.vencedor].qtd;
    if (v.vencedores.length > 1) return `Empate com ${plural(max, 'carta', 'cartas')}: ${v.vencedores.map((s) => (s === seat ? 'você' : nomes[s])).join(' e ')}.`;
    return v.vencedor === seat ? `Você venceu com ${plural(max, 'carta', 'cartas')}!` : `${nomes[v.vencedor]} venceu com ${plural(max, 'carta', 'cartas')}.`;
  }
  if (v.vez !== seat) return `Vez de ${nomes[v.vez]}.`;
  if (!ca) return 'Sua vez: escolha uma carta da mão.';
  return jogadas.length
    ? `Com o ${nome(ca)}: toque num monte ou numa carta da mesa em verde para pegar, ou deixe na mesa.`
    : `O ${nome(ca)} não combina com nada: deixe na mesa.`;
}

export function desenhar(el, v, ctx) {
  const { seat, nomes } = ctx;
  const meuTurno = v.fase === 'jogar' && v.vez === seat;
  if (meuTurno && !eraMinhaVez) sininho();
  eraMinhaVez = meuTurno;
  if (!meuTurno || !v.minha.some((c) => c.id === armada)) armada = null;

  // jogadas de cada carta calculadas sobre o que a tela mostra (mesa e topos dos montes)
  const estado = { mesa: v.mesa, pilhas: v.pilhas.map((p) => (p.topo ? [p.topo] : [])) };
  const ca = v.minha.find((c) => c.id === armada) ?? null;
  const jogadas = ca ? jogadasDe(estado, seat, ca) : [];
  const alvoMesa = new Set(jogadas.filter((j) => j.tipo === 'mesa').map((j) => j.id));
  const alvoPilha = new Set(jogadas.filter((j) => j.tipo === 'pilha').map((j) => j.seat));
  const alvoPropria = jogadas.some((j) => j.tipo === 'propria');

  const jogs = nomes.map((n, s) => {
    const p = v.pilhas[s];
    const turno = v.fase === 'jogar' && v.vez === s;
    const alvo = s === seat ? alvoPropria : alvoPilha.has(s);
    const camadas = Array.from({ length: Math.min(6, Math.floor(p.qtd / 2)) }, (_, i) => `${(i + 1) * 2}px ${-(i + 1) * 2}px 0 #cfc8b4`).join(', ');
    const pilha = p.topo
      ? `<${alvo ? 'button' : 'div'} class="pilha-rm${alvo ? ' alvo' : ''}"${alvo ? ` data-pilha="${s}" title="${s === seat ? 'Somar ao seu monte' : 'Roubar este monte'}"` : ''} style="--camadas:${camadas || 'none'}">${face(p.topo)}<span class="qtd-rm">${p.qtd}</span></${alvo ? 'button' : 'div'}>`
      : '<div class="pilha-rm vazia"><span class="carta vazia"></span></div>';
    return `<div class="jog-rm jog${turno ? ' turno' : ''}${s === seat ? ' eu' : ''}"><b>${esc(s === seat ? 'Você' : n)}</b>
      ${pilha}<small>${plural(p.qtd, 'carta', 'cartas')} no monte · ${plural(v.qtd[s], 'carta', 'cartas')} na mão</small></div>`;
  }).join('');

  const mesa = v.mesa.length
    ? v.mesa.map((c) => `<div class="cmesa${alvoMesa.has(c.id) ? ' dica' : ''}">${carta(c, {}, `${alvoMesa.has(c.id) ? 'data-mesa="1"' : 'disabled'}`)}</div>`).join('')
    : '<p class="vazio">Mesa vazia</p>';

  el.innerHTML = `
    <div class="jogs jogs-rm">${jogs}</div>
    <div class="centro"><div class="mesa-escopa">${mesa}</div></div>
    <p class="pilhas-escopa"><span>Monte de compra: ${plural(v.monte, 'carta', 'cartas')}</span><span>${v.repete ? 'Quem captura joga de novo' : 'A vez passa após cada jogada'}</span></p>
    <p class="evento">${esc(evento(v, nomes, seat))}</p>
    <p class="status${meuTurno ? ' eu' : ''}" role="status">${esc(status(v, ctx, ca, jogadas))}</p>
    <div class="acoes">${ca ? `<button data-deixar>Deixar na mesa</button><button data-cancelar class="mini">Cancelar</button>` : ''}</div>
    <div class="minha escopa${meuTurno ? ' turno' : ''}">${ordenar(v.minha).map((c) => {
      const captura = meuTurno && jogadasDe(estado, seat, c).length > 0;
      return `<div class="cm${c.id === armada ? ' arm' : ''}${captura ? ' cap' : ''}">${carta(c, {}, `draggable="true"${meuTurno ? ' data-j="1"' : ''}`)}</div>`;
    }).join('')}</div>`;

  ligarCartas(el.querySelector('.minha'), {
    achar: (id) => v.minha.find((c) => c.id === id),
    jogar: (id) => {
      if (!meuTurno) return;
      armada = armada === id ? null : id;
      desenhar(el, v, ctx);
    },
    fantasma: () => {},
    apagar: () => {},
    redesenhar: () => desenhar(el, v, ctx),
  });
  const enviar = (alvo) => { const id = armada; armada = null; ctx.agir({ t: 'jogar', id, alvo }); };
  el.querySelectorAll('[data-mesa]').forEach((b) => b.addEventListener('click', () => enviar({ tipo: 'mesa', id: b.dataset.id })));
  el.querySelectorAll('[data-pilha]').forEach((b) => b.addEventListener('click', () => {
    const s = Number(b.dataset.pilha);
    enviar(s === seat ? { tipo: 'propria' } : { tipo: 'pilha', seat: s });
  }));
  el.querySelector('[data-deixar]')?.addEventListener('click', () => enviar(null));
  el.querySelector('[data-cancelar]')?.addEventListener('click', () => { armada = null; desenhar(el, v, ctx); });
}

export function placar(v, nomes) {
  const ordem = v.pilhas.map((p, s) => ({ s, qtd: p.qtd })).sort((a, b) => b.qtd - a.qtd);
  const linhas = ordem.map(({ s, qtd }) => `<tr><td>${esc(nomes[s])}</td><td><b>${qtd}</b></td><td>${v.qtd[s]}</td></tr>`).join('');
  return `<h3>Placar</h3>
    <table><tr><th>Jogador</th><th>Cartas no monte</th><th>Na mão</th></tr>${linhas}</table>
    <p>Monte de compra: <b>${v.monte}</b> cartas · cartas na mesa: <b>${v.mesa.length}</b>. Vence quem terminar com o maior monte.</p>`;
}

export const ajuda = `<h3>Como jogar Rouba Monte</h3>
  <ul>
    <li>De 2 a 6 jogadores, com um baralho de 52 cartas. Quatro cartas ficam viradas na mesa e cada um recebe 4 na mão. Quando as mãos acabam, são distribuídas mais 4 para cada um, até o fim do baralho.</li>
    <li>Cada jogador tem um <b>monte</b> à sua frente, e só a carta de cima aparece.</li>
    <li>Na sua vez, jogue uma carta da mão. Se ela for do <b>mesmo valor</b> de:
      <ul>
        <li>uma carta da <b>mesa</b>: você pega as duas e as coloca no seu monte;</li>
        <li>a carta de cima do <b>monte de um adversário</b>: você <b>rouba o monte inteiro</b> e o coloca no seu, com a sua carta por cima;</li>
        <li>a carta de cima do <b>seu monte</b>: você a soma ao seu monte.</li>
      </ul>
      Se não combinar com nada (ou você preferir), a carta fica na mesa.</li>
    <li>Só conta a carta de <b>cima</b> do monte. Igual a uma carta que está por baixo não rouba.</li>
    <li>Na sala dá para escolher se quem captura <b>joga de novo</b> (as fontes que consultei não dizem).</li>
    <li>Vence quem terminar com o maior monte. Se empatar no tamanho, empatam.</li>
  </ul>
  <h4>Dicas da mesa</h4>
  <ul>
    <li>Na sua vez, as cartas da mão que combinam com algo têm contorno verde.</li>
    <li>Com uma carta escolhida, os montes que você pode roubar e as cartas da mesa que combinam ficam em verde: é só tocar neles.</li>
    <li>O número no canto do monte é a quantidade de cartas dele. Montes grandes são os alvos mais valiosos.</li>
    <li>Arraste as cartas da mão para reorganizar.</li>
    <li>Saiu da partida? Volte pelo mesmo link em até 3 minutos para manter o lugar. Depois disso um bot assume.</li>
  </ul>`;
