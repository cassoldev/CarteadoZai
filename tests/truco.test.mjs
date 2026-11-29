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
