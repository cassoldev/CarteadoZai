import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../js/games/truco.js';

test('ganhadorMao cobre empates', () => {
  assert.equal(T.ganhadorMao([0], 0), null);
  assert.equal(T.ganhadorMao([0, 0], 1), 0);
  assert.equal(T.ganhadorMao(['E', 1], 0), 1);
  assert.equal(T.ganhadorMao([1, 'E'], 0), 1);
  assert.equal(T.ganhadorMao([0, 1], 0), null);
  assert.equal(T.ganhadorMao([0, 1, 'E'], 1), 0);
  assert.equal(T.ganhadorMao([0, 1, 1], 0), 1);
  assert.equal(T.ganhadorMao(['E', 'E', 'E'], 1), 1);
});

test('manilha vence e zap é a maior', () => {
  const m = '7';
  assert.ok(T.forca({ v: '7', n: '♣' }, m) > T.forca({ v: '3', n: '♥' }, m));
  assert.ok(T.forca({ v: '7', n: '♣' }, m) > T.forca({ v: '7', n: '♥' }, m));
});

test('bots jogam 300 partidas completas sem erro', () => {
  for (const n of [2, 4]) {
    for (let g = 0; g < 150; g++) {
      const s = T.novo(n);
      for (let passos = 0; s.fase !== 'fim'; passos++) {
        assert.ok(passos < 5000, 'partida não termina');
        if (s.fase === 'fimMao') { T.proxima(s); continue; }
        const seat = T.quem(s);
        const err = T.agir(s, seat, T.bot(s, seat));
        assert.equal(err, null);
      }
      assert.ok(s.pts[s.vencedor] === 12 && s.pts[1 - s.vencedor] <= 12);
    }
  }
});

test('grito guarda a força limitada entre 0 e 1', () => {
  const s = T.novo(2);
  const seat = T.quem(s);
  assert.equal(T.agir(s, seat, { t: 'truco', forca: 99 }), null);
  assert.equal(s.grito.forca, 1);
  assert.equal(s.grito.valor, 3);
  assert.equal(T.agir(s, s.pend.resp, { t: 'aumentar', forca: 'x' }), null);
  assert.equal(s.grito.forca, 0);
  assert.equal(s.grito.valor, 6); // grito é do valor novo, não do aceito
  assert.equal(T.vista(s, 0).grito.valor, 6);
});

test('entornar: só da 2ª rodada, perde de tudo e esconde a carta', () => {
  const s = T.novo(2);
  const a = T.quem(s);
  assert.match(T.agir(s, a, { t: 'carta', id: T.idc(s.maos[a][0]), coberta: true }), /2ª rodada/);
  // 1ª rodada normal
  T.agir(s, a, { t: 'carta', id: T.idc(s.maos[a][0]) });
  const b = T.quem(s);
  T.agir(s, b, { t: 'carta', id: T.idc(s.maos[b][0]) });
  if (s.fase !== 'jogar') return; // mão já decidida (não ocorre com 1 vaza)
  const lider = T.quem(s);
  const outro = 1 - lider;
  assert.equal(T.agir(s, lider, { t: 'carta', id: T.idc(s.maos[lider][0]), coberta: true }), null);
  assert.equal(T.vista(s, outro).mesa[0].c, null); // o outro não vê
  assert.ok(T.vista(s, lider).mesa[0].c); // o dono vê
  T.agir(s, outro, { t: 'carta', id: T.idc(s.maos[outro][0]) });
  assert.equal(s.vazas[1].venc, outro % 2); // carta aberta sempre ganha da entornada
});

test('mão de onze: a dupla do 11 vê as cartas do parceiro, o outro lado não', () => {
  const s = T.novo(4);
  s.pts = [11, 3];
  s.fase = 'fimMao';
  T.proxima(s); // nova mão já com a dupla 0 em 11 pontos
  assert.equal(s.fase, 'onze');
  const v0 = T.vista(s, 0), v2 = T.vista(s, 2);
  assert.equal(v0.parceiro.seat, 2);
  assert.deepEqual(v0.parceiro.cartas, s.maos[2]);
  assert.equal(v2.parceiro.seat, 0);
  assert.deepEqual(v2.parceiro.cartas, s.maos[0]);
  assert.equal(T.vista(s, 1).parceiro, null); // quem não está em 11 não vê
  assert.equal(T.vista(s, 3).parceiro, null);
});

test('mão de ferro (11 a 11) e jogo de 2 jogadores: ninguém vê cartas do parceiro', () => {
  const ferro = T.novo(4);
  ferro.pts = [11, 11]; ferro.fase = 'fimMao'; T.proxima(ferro);
  for (let i = 0; i < 4; i++) assert.equal(T.vista(ferro, i).parceiro, null);
  const dois = T.novo(2);
  dois.pts = [11, 0]; dois.fase = 'fimMao'; T.proxima(dois);
  assert.equal(T.vista(dois, 0).parceiro, null);
});

test('mão de onze: se a dupla do 11 decide jogar, a outra dupla também vê as cartas do parceiro', () => {
  const s = T.novo(4);
  s.pts = [11, 3];
  s.fase = 'fimMao';
  T.proxima(s);
  assert.equal(T.vista(s, 1).parceiro, null); // enquanto decidem, só a dupla do 11 vê
  assert.equal(T.agir(s, 0, { t: 'jogar' }), null);
  assert.equal(s.fase, 'jogar');
  const v1 = T.vista(s, 1), v3 = T.vista(s, 3);
  assert.equal(v1.parceiro.seat, 3);
  assert.deepEqual(v1.parceiro.cartas, s.maos[3]);
  assert.equal(v3.parceiro.seat, 1);
  assert.equal(T.vista(s, 0).parceiro.seat, 2); // a dupla do 11 continua vendo
});

test('mão de onze: se a dupla do 11 corre, a outra dupla nunca chega a ver as cartas', () => {
  const s = T.novo(4);
  s.pts = [11, 3];
  s.fase = 'fimMao';
  T.proxima(s);
  assert.equal(T.agir(s, 0, { t: 'correr' }), null);
  assert.equal(T.vista(s, 1).parceiro, null);
  T.proxima(s); // próxima mão: a dupla 0 segue com 11, e a outra dupla ainda não vê nada
  assert.equal(T.vista(s, 1).parceiro, null);
});
