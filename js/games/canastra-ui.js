import { sininho } from '../som.js?v=32';
import { capturar, guardar, animarPilhas } from './anim.js?v=32';
import { NAIPES } from './truco.js?v=32';
import { esc, carta, ordenar, ligarCartas, definirOrdem } from './cartas-ui.js?v=32';
import { analisar, RANKS, ALVO } from './canastra.js?v=32';

let eraMinhaVez = false;
const sel = new Set(); // cartas escolhidas na mão (ids)

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
// carta dentro de um botão: mesma cara, sem ser outro botão
const face = (c) => carta(c, {}, 'tabindex="-1"').replace('<button', '<span').replace('</button>', '</span>');
const naipeDe = (j) => j.cartas.find((c) => c.v !== '★' && c.v !== '2')?.n ?? '';

function jogoHtml(j, i, agrega) {
  const can = j.cartas.length >= 7;
  const rotulo = can ? (j.limpa ? 'Canastra limpa · 200' : 'Canastra suja · 100') : `Sequência ${naipeDe(j)}`;
  const cartas = j.cartas.map((c) => `<span class="mc${j.coringas.includes(c.id) ? ' coringa' : ''}">${face(c)}</span>`).join('');
  const tag = agrega ? 'button' : 'div';
  return `<${tag} class="jogo-mesa${can ? ' canastra' : ''}${can && j.limpa ? ' limpa' : ''}${agrega ? ' agrega' : ''}"${agrega ? ` data-agregar="${i}" title="Agregar as cartas escolhidas"` : ''}>
    <div class="cartas-jogo">${cartas}</div><span class="rotulo-jogo">${esc(rotulo)}</span></${tag}>`;
}

function jogador(s, v, nomes, seat) {
  const turno = (v.fase === 'comprar' || v.fase === 'jogar') && v.vez === s;
  return `<div class="jog${turno ? ' turno' : ''}${s === seat ? ' eu' : ''}${s % 2 === seat % 2 ? ' parceiro' : ''}">
    <b>${esc(nomes[s])}${s === v.dealer ? ' <small>distribui</small>' : ''}</b><small>${plural(v.qtd[s], 'carta', 'cartas')}</small></div>`;
}

function status(v, ctx) {
  const { seat, nomes } = ctx;
  const eu = seat % 2;
  if (v.fase === 'fim') return v.vencedor === eu ? 'Sua dupla venceu a partida!' : 'A outra dupla venceu a partida.';
  if (v.fase === 'fimMao') {
    const r = v.resultado;
    const quem = r.motivo === 'monte' ? 'Acabou o monte.' : r.bateu === eu ? 'Sua dupla bateu.' : 'A outra dupla bateu.';
    return `${quem} Vocês fizeram ${r.linhas[eu].total}, eles ${r.linhas[1 - eu].total}.`;
  }
  if (v.vez !== seat) return `Vez de ${nomes[v.vez]}.`;
  if (v.fase === 'comprar') return 'Sua vez: compre do monte ou pegue o descarte.';
  if (v.obrigada) return 'Use a carta que veio do descarte em um jogo antes de descartar.';
  return sel.size ? 'Baixe as cartas escolhidas ou toque num jogo seu para agregar. Para passar a vez, escolha 1 carta e descarte.' : 'Escolha cartas para baixar um jogo, ou 1 carta para descartar.';
}

function resultadoHtml(v, eu) {
  const r = v.resultado;
  const lin = (t, nome) => {
    const l = r.linhas[t];
    return `<tr><td>${nome}</td><td>${l.mesa}</td><td>${l.canastras}</td><td>${l.bater}</td><td>${l.morto}</td><td>−${l.mao}</td><td><b>${l.total}</b></td></tr>`;
  };
  return `<div class="reveladas"><table class="res-rodada"><tr><th></th><th>Mesa</th><th>Canastras</th><th>Batida</th><th>Morto</th><th>Mão</th><th>Total</th></tr>${lin(eu, 'Nós')}${lin(1 - eu, 'Eles')}</table></div>`;
}

function desenharBase(el, v, ctx) {
  const { seat, nomes } = ctx;
  const eu = seat % 2;
  const emJogo = v.fase === 'comprar' || v.fase === 'jogar';
  const minhaVez = emJogo && v.vez === seat;
  const comprando = minhaVez && v.fase === 'comprar';
  const jogando = minhaVez && v.fase === 'jogar';
  if (minhaVez && !eraMinhaVez) sininho();
  eraMinhaVez = minhaVez;
  for (const id of [...sel]) if (!v.minha.some((c) => c.id === id)) sel.delete(id);
  if (!jogando) sel.clear();

  const escolhidas = v.minha.filter((c) => sel.has(c.id));
  const forma = escolhidas.length >= 3 && analisar(escolhidas).ok;
  const agrega = (j) => jogando && escolhidas.length > 0 && analisar([...j.cartas, ...escolhidas]).ok;
  const meus = v.jogos[eu].map((j, i) => jogoHtml(j, i, agrega(j))).join('') || '<p class="vazio">Nenhum jogo ainda</p>';
  const deles = v.jogos[1 - eu].map((j, i) => jogoHtml(j, i, false)).join('') || '<p class="vazio">Nenhum jogo ainda</p>';
  const morto = (t) => (v.mortoTomado[t] ? 'morto pego' : 'morto livre');

  el.innerHTML = `
    <div class="pontos">
      <div><b>Nós</b> <span class="n">${v.pontos[eu]}</span> <small>${morto(eu)}</small></div>
      <small>Rodada ${v.rodada} · até ${v.alvo ?? ALVO} pontos</small>
      <div><b>Eles</b> <span class="n">${v.pontos[1 - eu]}</span> <small>${morto(1 - eu)}</small></div>
    </div>
    <div class="jogs">${nomes.map((_, s) => jogador(s, v, nomes, seat)).join('')}</div>
    <div class="mesa-jogos">
      <section><h4>Nossos jogos</h4><div class="lista-jogos">${meus}</div></section>
      <section><h4>Jogos deles</h4><div class="lista-jogos">${deles}</div></section>
    </div>
    <div class="centro">
      <div class="tombo pilhas">
        <button class="pilha${comprando ? ' pode' : ''}" data-compra="monte"${comprando ? '' : ' disabled'} title="Comprar do monte">
          <span class="pilha-cartas"><span class="carta verso"></span><span class="carta verso"></span><span class="carta verso"></span></span><b>Monte</b><small>${plural(v.monte, 'carta', 'cartas')}</small></button>
        <button class="pilha${comprando && v.topo ? ' pode' : ''}" data-compra="pegar"${comprando && v.topo ? '' : ' disabled'} title="Pegar todo o descarte (precisa usar a carta de cima)">
          <span class="pilha-cartas topo">${v.topo ? face(v.topo) : '<span class="carta vazia"></span>'}</span><b>Descarte</b><small>${plural(v.descarteQtd, 'carta', 'cartas')}</small></button>
      </div>
    </div>
    ${v.resultado ? resultadoHtml(v, eu) : ''}
    <p class="status${minhaVez ? ' eu' : ''}" role="status">${esc(status(v, ctx))}</p>
    <div class="acoes">
      ${jogando ? `<button data-act="baixar" class="alto"${forma ? '' : ' disabled'}>Baixar jogo${sel.size ? ` (${sel.size})` : ''}</button>
      <button data-act="descartar"${escolhidas.length === 1 ? '' : ' disabled'}>Descartar</button>` : ''}
      <button data-act="organizar" class="mini">Organizar mão</button>
    </div>
    <div class="minha canastra${minhaVez ? ' turno' : ''}">${ordenar(v.minha).map((c) => `<div class="cm${sel.has(c.id) ? ' sel' : ''}${sel.has(c.id) && forma ? ' ok' : ''}">${carta(c, {}, `draggable="true"${jogando ? ' data-j="1"' : ''}`)}</div>`).join('')}</div>`;

  ligarCartas(el.querySelector('.minha'), {
    achar: (id) => v.minha.find((c) => c.id === id),
    jogar: (id) => {
      if (!jogando) return;
      if (sel.has(id)) sel.delete(id); else sel.add(id);
      desenhar(el, v, ctx);
    },
    fantasma: () => {},
    apagar: () => {},
    redesenhar: () => desenhar(el, v, ctx),
  });
  const enviar = (a) => { sel.clear(); ctx.agir(a); };
  el.querySelectorAll('[data-compra]').forEach((b) => b.addEventListener('click', () => ctx.agir({ t: b.dataset.compra })));
  el.querySelectorAll('[data-agregar]').forEach((b) => b.addEventListener('click', () => enviar({ t: 'agregar', jogo: Number(b.dataset.agregar), ids: [...sel] })));
  el.querySelector('[data-act=baixar]')?.addEventListener('click', () => enviar({ t: 'baixar', ids: [...sel] }));
  el.querySelector('[data-act=descartar]')?.addEventListener('click', () => enviar({ t: 'descartar', id: [...sel][0] }));
  el.querySelector('[data-act=organizar]')?.addEventListener('click', () => {
    const chave = (c) => (c.v === '★' ? 99 : NAIPES.indexOf(c.n) * 20 + RANKS.indexOf(c.v));
    definirOrdem([...v.minha].sort((a, b) => chave(a) - chave(b)).map((c) => c.id));
    desenhar(el, v, ctx);
  });
}

export function placar(v, nomes, seat) {
  const eu = seat % 2;
  const t = (x) => nomes.filter((_, s) => s % 2 === x).map(esc).join(' e ');
  const canastras = (x) => v.jogos[x].filter((j) => j.cartas.length >= 7);
  const hist = v.historico.map((h) => `<tr><td>${h.rodada}</td><td>${h.motivo === 'monte' ? 'acabou o monte' : h.bateu === eu ? 'nós batemos' : 'eles bateram'}</td><td>${h.totais[eu]}</td><td>${h.totais[1 - eu]}</td></tr>`).join('');
  return `<h3>Placar</h3>
    <table><tr><th></th><th>Pontos</th><th>Canastras</th><th>Morto</th></tr>
      <tr><td>Nós (${t(eu)})</td><td><b>${v.pontos[eu]}</b></td><td>${canastras(eu).length}</td><td>${v.mortoTomado[eu] ? 'pego' : 'livre'}</td></tr>
      <tr><td>Eles (${t(1 - eu)})</td><td><b>${v.pontos[1 - eu]}</b></td><td>${canastras(1 - eu).length}</td><td>${v.mortoTomado[1 - eu] ? 'pego' : 'livre'}</td></tr></table>
    <p>Rodada <b>${v.rodada}</b>. A partida vai até <b>${v.alvo}</b> pontos.</p>
    ${hist ? `<h4>Rodadas jogadas</h4><table><tr><th>#</th><th>Fim</th><th>Nós</th><th>Eles</th></tr>${hist}</table>` : ''}`;
}

export const ajuda = `<h3>Como jogar Canastra</h3>
  <ul>
    <li>Em 4 jogadores, duas duplas (assentos 1 e 3 contra 2 e 4). Em 2, cada um por si. Dois baralhos com 4 coringas (★). Cada um recebe 11 cartas, e sobram dois <b>mortos</b> de 11.</li>
    <li>Na sua vez, <b>compre</b> do monte ou <b>pegue todo o descarte</b> (só se usar a carta de cima num jogo). Depois baixe jogos e <b>descarte</b> uma carta para passar a vez.</li>
    <li>Os jogos são <b>sequências</b> do mesmo naipe, de 3 cartas ou mais (o ás vale 1 ou 14). Cada jogo aceita no máximo <b>1 coringa</b>: um ★ ou um 2 fora do lugar. O 2 do mesmo naipe vale como 2 natural (A-2-3).</li>
    <li>Com 7 cartas ou mais, o jogo vira <b>canastra</b>: <b>limpa</b> (sem coringa) vale 200, <b>suja</b> vale 100.</li>
    <li>Quem esvazia a mão pela primeira vez pega o <b>morto</b> e segue jogando. Quem não pegar o morto na rodada perde 100.</li>
    <li>Para <b>bater</b> (esvaziar a mão depois de ter pegado o morto), a dupla precisa de uma <b>canastra limpa</b>. A batida vale 100. Até lá, guarde pelo menos 2 cartas para descartar.</li>
    <li>A rodada também acaba quando o monte acaba. Cada dupla soma as cartas baixadas e as canastras, e desconta as cartas que sobraram nas mãos. Valores: 3 a 7 = 5, 8 a K = 10, A = 15, 2 = 20, ★ = 50.</li>
    <li>Vence a dupla que chegar primeiro a ${ALVO} pontos.</li>
  </ul>
  <h4>Dicas da mesa</h4>
  <ul>
    <li>Toque nas cartas da mão para escolher. Quando as escolhidas formam um jogo, elas ganham contorno verde e o botão <b>Baixar jogo</b> acende.</li>
    <li>Com cartas escolhidas, os jogos da sua dupla que aceitam essas cartas ficam com contorno verde: toque neles para agregar.</li>
    <li>O botão <b>Organizar mão</b> agrupa por naipe e valor. Você também pode arrastar as cartas.</li>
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
