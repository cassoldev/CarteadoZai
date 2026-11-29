import { idc, forca } from './truco.js?v=8';
import { sininho, somTruco } from '../som.js?v=8';

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cor = (n) => (n === '♦' || n === '♥' ? 'verm' : 'preto');

function carta(c, v, atributos = '') {
  const man = c.v === v.manilha ? ' manilha' : '';
  return `<button class="carta ${cor(c.n)}${man}" data-id="${idc(c)}" ${atributos}>
    <span class="r">${c.v}</span><span class="n">${c.n}</span><span class="g">${c.n}</span></button>`;
}
// ---- mão: manilha, mata/perde e entornar ----
const NOME_MANILHA = { '♣': 'Zap', '♥': 'Copeta', '♠': 'Espadilha', '♦': 'Pica-fumo' };
const ROTULO_VEREDITO = { mata: 'Mata', empata: 'Empata', perde: 'Perde', junto: 'Parceiro vence' };
let entornando = false; // próxima carta sai virada (a partir da 2ª rodada)
const fm = (m, v) => (m.coberta ? -1 : forca(m.c, v.manilha)); // entornada perde de tudo

// Como a carta se sai contra o que já está na mesa nesta rodada (null se eu abro a rodada).
function veredito(c, v, seat) {
  if (!v.mesa.length) return null;
  const fs = v.mesa.map((m) => ({ s: m.seat, f: fm(m, v) }));
  const max = Math.max(...fs.map((x) => x.f));
  if (fs.filter((x) => x.f === max).every((x) => x.s % 2 === seat % 2)) return 'junto';
  const f = forca(c, v.manilha);
  return f > max ? 'mata' : f === max ? 'empata' : 'perde';
}

function cartaMao(c, v, i, total, meuTurno, seat) {
  const man = c.v === v.manilha;
  const r = meuTurno && !entornando ? veredito(c, v, seat) : null;
  // mata/empata/perde viram contorno na carta (CSS); só o modo entornar usa texto
  const rotulo = meuTurno && entornando ? ['entornar', 'Entornar'] : ['', ''];
  const fita = man ? `<span class="fita"><small>Manilha</small>${NOME_MANILHA[c.n]}</span>` : '';
  return `<div class="cm ${r ?? ''}${man ? ' man' : ''}" style="--g:${((i - (total - 1) / 2) * 3).toFixed(1)}deg">
    ${fita}${carta(c, v, `draggable="true"${meuTurno ? ' data-j="1"' : ''}${r ? ` title="${ROTULO_VEREDITO[r]}"` : ''}`)}<span class="chip ${rotulo[0]}">${rotulo[1]}</span></div>`;
}

// ---- grito de truco ----
const SEGURAR_MS = 1500; // tempo para o grito chegar ao tamanho máximo
const gritoEl = () => document.getElementById('grito');

function carregarGrito(palavra, f) {
  const g = gritoEl();
  if (g.className !== 'carregando') {
    g.className = 'carregando';
    g.innerHTML = '<span class="gt"></span>';
    g.firstElementChild.textContent = palavra;
  }
  g.firstElementChild.style.setProperty('--f', f);
}

function soltarGrito(palavra, f, quem) {
  const g = gritoEl();
  g.className = 'solta';
  g.innerHTML = `<span class="gt" style="--f:${f}">${esc(palavra)}</span><small>${esc(quem)}</small>`;
}

// Segurar o botão carrega o grito; soltar envia a jogada com a força.
function segurar(b, ctx) {
  const a = b.dataset.a;
  const palavra = b.textContent;
  b.addEventListener('click', (e) => e.detail === 0 && ctx.agir({ t: a })); // teclado: grito fraco
  b.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const t0 = performance.now();
    const forca = () => Math.min(1, (performance.now() - t0) / SEGURAR_MS);
    let raf;
    const quadro = () => { carregarGrito(palavra, forca()); raf = requestAnimationFrame(quadro); };
    quadro();
    const fim = (ev) => {
      cancelAnimationFrame(raf);
      gritoEl().className = '';
      gritoEl().innerHTML = '';
      removeEventListener('pointerup', fim);
      removeEventListener('pointercancel', fim);
      if (ev.type === 'pointerup') ctx.agir({ t: a, forca: forca() });
    };
    // na janela: continua valendo se a tela redesenhar o botão no meio do toque
    addEventListener('pointerup', fim);
    addEventListener('pointercancel', fim);
  });
}

let eraMinhaVez = false;
let ultimoGrito = null;
function tocarGrito(v, nomes) {
  const g = v.grito;
  if (ultimoGrito === null) { ultimoGrito = g?.id ?? 0; return; } // não repete grito antigo ao entrar
  if (g && g.id !== ultimoGrito) {
    ultimoGrito = g.id;
    soltarGrito(rotuloAposta[g.valor], g.forca, `${nomes[g.seat]} pediu`);
    somTruco(g.forca, g.valor);
  }
}

// Ordem da mão escolhida pelo jogador (só local, não vai para o servidor).
let ordem = [];
function ordenar(mao) {
  const ids = mao.map(idc);
  ordem = ordem.filter((i) => ids.includes(i));
  ids.forEach((i) => ordem.includes(i) || ordem.push(i));
  return [...mao].sort((a, b) => ordem.indexOf(idc(a)) - ordem.indexOf(idc(b)));
}

function ligarMao(el, v, ctx, meuTurno) {
  const mao = el.querySelector('.minha');
  const fantasma = (c) => {
    const t = el.querySelector('.tombo');
    if (!t || !meuTurno) return;
    t.querySelector('.vazio')?.remove();
    t.insertAdjacentHTML('beforeend', `<div class="jogada b fantasma" style="--g:${giro(c)}deg">${entornando ? '<span class="carta verso"></span>' : carta(c, v, 'disabled')}</div>`);
  };
  const apagar = () => el.querySelectorAll('.jogada.fantasma').forEach((f) => f.remove());
  mao.querySelectorAll('.carta').forEach((b) => {
    const c = v.minha.find((x) => idc(x) === b.dataset.id);
    b.addEventListener('click', () => {
      if (!meuTurno) return;
      const coberta = entornando;
      entornando = false;
      ctx.agir(coberta ? { t: 'carta', id: b.dataset.id, coberta: true } : { t: 'carta', id: b.dataset.id });
    });
    b.addEventListener('mouseenter', () => fantasma(c));
    b.addEventListener('focus', () => fantasma(c));
    b.addEventListener('mouseleave', apagar);
    b.addEventListener('blur', apagar);
    b.addEventListener('dragstart', (e) => { apagar(); e.dataTransfer.setData('text/plain', b.dataset.id); b.classList.add('arrastando'); });
    b.addEventListener('dragend', () => b.classList.remove('arrastando'));
    b.addEventListener('dragover', (e) => { e.preventDefault(); b.classList.add('alvo'); });
    b.addEventListener('dragleave', () => b.classList.remove('alvo'));
    b.addEventListener('drop', (e) => {
      e.preventDefault();
      const de = e.dataTransfer.getData('text/plain');
      if (de && de !== b.dataset.id) {
        ordem = ordem.filter((i) => i !== de);
        ordem.splice(ordem.indexOf(b.dataset.id), 0, de);
        desenhar(el, v, ctx);
      }
    });
  });
}

const verso = (n) => Array.from({ length: n }, () => '<span class="carta verso"></span>').join('');
const palitos = (p) => Array.from({ length: 12 }, (_, i) => `<i class="palito${i < p ? ' on' : ''}"></i>`).join('');
const rotuloAposta = { 3: 'Truco!', 6: 'Seis!', 9: 'Nove!', 12: 'Doze!' };

function status(v, ctx) {
  const { seat, nomes } = ctx;
  const quem = (s) => (s === seat ? 'você' : nomes[s]);
  if (v.fase === 'fim') return v.vencedor === seat % 2 ? 'Vitória da sua dupla!' : 'Derrota. Eles chegaram a 12.';
  if (v.fase === 'fimMao') {
    const r = v.resultado;
    const nos = r.time === seat % 2;
    return `${nos ? 'Vocês ganharam' : 'Eles ganharam'} ${r.valor} ponto${r.valor > 1 ? 's' : ''}${r.motivo === 'correu' ? ' (o outro lado correu)' : ''}.`;
  }
  if (v.fase === 'truco') {
    return v.pend.resp === seat
      ? `${nomes[v.pend.de]} pediu ${rotuloAposta[v.pend.valor]}`
      : `${quem(v.pend.de)} pediu ${rotuloAposta[v.pend.valor]}. Aguardando ${quem(v.pend.resp)}…`;
  }
  if (v.fase === 'onze') {
    return v.pend.time === seat
      ? 'Mão de onze: jogar valendo 3 ou correr?'
      : `Mão de onze: ${nomes[v.pend.time]} decide se joga.`;
  }
  return v.vez === seat ? 'Sua vez.' : `Vez de ${nomes[v.vez]}.`;
}

function botoes(v, ctx) {
  const { seat } = ctx;
  if (v.fase === 'truco' && v.pend.resp === seat) {
    return `<button data-a="aceitar" class="ok">Aceitar</button>
      <button data-a="correr" class="perigo">Correr</button>
      ${v.proximoResp ? `<button data-a="aumentar" data-g class="alto">${rotuloAposta[v.proximoResp]}</button>` : ''}`;
  }
  if (v.fase === 'onze' && v.pend.time === seat) {
    return `<button data-a="jogar" class="ok">Jogar (vale 3)</button><button data-a="correr" class="perigo">Correr</button>`;
  }
  let h = '';
  if (v.podeAumentar) h += `<button data-a="truco" data-g class="alto">${rotuloAposta[v.proximo]}</button>`;
  // entornar: só na vez, a partir da 2ª rodada
  if (v.fase === 'jogar' && v.vez === seat && v.vazas.length >= 1) {
    h += `<button data-e aria-pressed="${entornando}" class="${entornando ? 'ligado' : ''}">${entornando ? 'Entornar: escolha a carta' : 'Entornar'}</button>`;
  }
  return h;
}

// Onde a carta de `s` cai na mesa, visto de `seat`: b (eu), t (cima), e (esquerda), d (direita).
const lado = (s, seat, n) => (n === 2 ? (s === seat ? 'b' : 't') : ['b', 'e', 't', 'd'][(s - seat + n) % n]);
// Inclinação fixa por carta (não muda a cada redesenho).
const giro = (c) => [...idc(c)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 97, 0) % 9 * 1.6 - 6.4;

// Mostra a rodada em jogo; ao terminar, as cartas ficam na mesa até alguém jogar a próxima.
function tombo(v, nomes, seat) {
  const ultima = v.vazas[v.vazas.length - 1];
  const antigo = !v.mesa.length && ultima;
  const cartas = v.mesa.length ? v.mesa : ultima ? ultima.cartas : [];
  const html = cartas.map((m) => `<div class="jogada ${lado(m.seat, seat, v.n)}${antigo && ultima.seat === m.seat ? ' vence' : ''}" style="--g:${giro(m.c ?? { v: String(m.seat), n: 'x' })}deg">${m.coberta ? '<span class="carta verso"></span>' : carta(m.c, v, 'disabled')}<small>${esc(nomes[m.seat])}${m.coberta ? ' (entornada)' : ''}</small></div>`).join('');
  return `<div class="tombo${antigo ? ' antigo' : ''}">${html || '<p class="vazio">Mesa vazia</p>'}</div>`;
}

function rodadas(v, eu) {
  const acabou = v.fase === 'fimMao' || v.fase === 'fim';
  return [0, 1, 2].map((i) => {
    const z = v.vazas[i];
    const atual = !z && !acabou && i === v.vazas.length;
    const res = z ? (z.venc === 'E' ? 'empate' : z.venc === eu ? 'nos' : 'eles') : '';
    const rotulo = { nos: 'Nós', eles: 'Eles', empate: 'Empate' }[res] ?? (atual ? 'em jogo' : '—');
    const minis = z ? z.cartas.map((m) => (m.coberta ? '<span title="Entornada">?</span>' : `<span class="${cor(m.c.n)}${z.seat === m.seat ? ' v' : ''}">${m.c.v}${m.c.n}</span>`)).join('') : '';
    return `<li class="rod ${res}${atual ? ' atual' : ''}"><b>${i + 1}ª rodada</b><span class="res">${rotulo}</span><span class="minis">${minis}</span></li>`;
  }).join('');
}

export function desenhar(el, v, ctx) {
  const { seat, nomes } = ctx;
  const n = v.n;
  const eu = seat % 2;
  const outros = Array.from({ length: n - 1 }, (_, i) => (seat + i + 1) % n);
  // 2 jogadores: oponente em cima. 4: esquerda, parceiro em cima, direita.
  const posicoes = n === 2 ? ['topo'] : ['esq', 'topo', 'dir'];
  const lugares = outros.map((s, i) => {
    const turno = (v.fase === 'jogar' && v.vez === s) || (v.fase === 'truco' && v.pend.resp === s) || (v.fase === 'onze' && v.pend.time === s);
    return `<div class="lugar ${posicoes[i]}${turno ? ' turno' : ''}${s % 2 === eu ? ' parceiro' : ''}">
      <b>${esc(nomes[s])}</b><div class="leque">${verso(v.qtd[s])}</div></div>`;
  });
  const meuTurno = v.fase === 'jogar' && v.vez === seat;
  if (!meuTurno || v.vazas.length < 1) entornando = false;
  // minhaVez inclui responder truco e decidir a mão de onze
  const minhaVez = meuTurno || (v.fase === 'truco' && v.pend.resp === seat) || (v.fase === 'onze' && v.pend.time === seat);
  if (minhaVez && !eraMinhaVez) sininho();
  eraMinhaVez = minhaVez;
  const nomesTime = (t) => nomes.filter((_, s) => s % 2 === t).map(esc).join(' e ');
  const placar = [eu, 1 - eu].map((t, i) => `<div class="time${i ? ' eles' : ''}"><span>${i ? 'Eles' : 'Nós'} <small>${nomesTime(t)}</small></span>
      <div class="palitos">${palitos(v.pts[t])}</div></div>`).join('');

  el.innerHTML = `
    <div class="placar">${placar}</div>
    <div class="mesa n${n}">
      ${lugares.join('')}
      <div class="centro">
        <div class="vira"><small>Vira</small>${carta(v.vira, v, 'disabled')}<small>Manilha: ${v.manilha}</small></div>
        ${tombo(v, nomes, seat)}
        <div class="aposta${v.aposta > 1 ? ' alta' : ''}"><small>Vale</small><b>${v.aposta}</b></div>
        <ol class="rodadas">${rodadas(v, eu)}</ol>
      </div>
    </div>
    <p class="status${minhaVez ? ' eu' : ''}" role="status">${esc(status(v, ctx))}</p>
    <div class="acoes">${botoes(v, ctx)}</div>
    <div class="minha${minhaVez ? ' turno' : ''}${entornando ? ' entornando' : ''}">${ordenar(v.minha).map((c, i, a) => cartaMao(c, v, i, a.length, meuTurno, seat)).join('')}</div>`;

  ligarMao(el, v, ctx, meuTurno);
  el.querySelector('.acoes [data-e]')?.addEventListener('click', () => {
    entornando = !entornando;
    desenhar(el, v, ctx);
  });
  el.querySelectorAll('.acoes [data-a]').forEach((b) => {
    if (b.hasAttribute('data-g')) segurar(b, ctx);
    else b.addEventListener('click', () => ctx.agir({ t: b.dataset.a }));
  });
  tocarGrito(v, nomes);
}

const motivos = { vazas: 'ganhou nas vazas', correu: 'o outro lado correu' };

export function placar(v, nomes, seat) {
  const eu = seat % 2;
  const t = (x) => nomes.filter((_, s) => s % 2 === x).map(esc).join(' e ');
  const vz = v.vazas.map((z, i) => `<li>Vaza ${i + 1}: ${z.venc === 'E' ? 'empatou' : z.venc === eu ? 'nós' : 'eles'}</li>`).join('');
  const hist = v.historico.map((r, i) => `<tr><td>${i + 1}</td><td>${r.time === eu ? 'Nós' : 'Eles'}</td><td>+${r.valor}</td><td>${motivos[r.motivo]}</td></tr>`).join('');
  return `<h3>Placar</h3>
    <table><tr><th></th><th>Pontos</th></tr>
      <tr><td>Nós (${t(eu)})</td><td><b>${v.pts[eu]}</b></td></tr>
      <tr><td>Eles (${t(1 - eu)})</td><td><b>${v.pts[1 - eu]}</b></td></tr></table>
    <p>A mão atual vale <b>${v.aposta}</b>. Manilha: <b>${v.manilha}</b>.</p>
    ${vz ? `<ul>${vz}</ul>` : ''}
    ${hist ? `<h4>Mãos jogadas</h4><table><tr><th>#</th><th>Quem</th><th>Pontos</th><th>Como</th></tr>${hist}</table>` : ''}`;
}

export const ajuda = `<h3>Como jogar Truco Paulista</h3>
  <ul>
    <li>Baralho de 40 cartas (sem 8, 9 e 10). Cada um recebe 3 cartas e uma é virada: o <b>vira</b>.</li>
    <li>Da mais fraca à mais forte: 4, 5, 6, 7, Q, J, K, A, 2, 3.</li>
    <li><b>Manilha</b>: a carta seguinte ao vira. Vence todas, e entre as manilhas a ordem é ♦ ♠ ♥ ♣ (o ♣ é o zap).</li>
    <li>A mão tem até 3 vazas. Quem ganha 2 leva a mão. Se a primeira empata, quem ganhar a segunda leva; se a segunda empata, vale a primeira.</li>
    <li>A mão vale 1 ponto. Na sua vez, peça <b>Truco</b> (3), depois Seis, Nove e Doze. O outro lado aceita, corre (você ganha o valor anterior) ou aumenta.</li>
    <li>Só quem aceitou o último aumento pode aumentar de novo.</li>
    <li><b>Mão de onze</b>: com 11 pontos, jogue valendo 3 ou corra (o outro lado ganha 1). Sem truco nessa mão.</li>
    <li>Com 11 a 11, a mão vale 1 e não tem truco. Vence quem chegar a 12.</li>
    <li><b>Entornar</b>: a partir da 2ª rodada, jogue a carta virada. Ela perde de qualquer carta aberta, mas esconde o que você tem. O outro lado só vê as costas.</li>
  </ul>
  <h4>Dicas da mesa</h4>
  <ul>
    <li>Na sua vez, o contorno da carta mostra o que ela faz contra a mais forte da mesa: <b>verde</b> mata, <b>tracejado</b> empata e <b>vermelho</b> perde. Sem contorno, seu parceiro já está ganhando (ou você abre a rodada). Manilhas ganham a fita amarela com o nome (Zap, Copeta, Espadilha, Pica-fumo).</li>
    <li>Arraste as cartas da sua mão para reorganizar.</li>
    <li>Passe o mouse sobre uma carta para ver onde ela vai cair.</li>
    <li>Saiu da partida? Volte pelo mesmo link em até 3 minutos para manter o lugar. Depois disso um bot assume.</li>
  </ul>`;
