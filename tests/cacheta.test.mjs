import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/games/cacheta.js';

const k = (v, n, d = 0) => ({ v, n, id: `${v}${n}${d}` });

test('trinca: mesmo valor, naipes diferentes', () => {
  assert.equal(C.tipoJogo([k('7', '♦'), k('7', '♠'), k('7', '♥')], 'K'), 'trinca');
  assert.equal(C.tipoJogo([k('7', '♦'), k('7', '♦', 1), k('7', '♥')], 'K'), null); // naipe repetido
  assert.equal(C.tipoJogo([k('7', '♦'), k('8', '♠'), k('7', '♥')], 'K'), null);
});

test('sequência: mesmo naipe, valores seguidos, ás baixo ou alto, sem dar a volta', () => {
  assert.equal(C.tipoJogo([k('4', '♠'), k('5', '♠'), k('6', '♠')], 'K'), 'seq');
  assert.equal(C.tipoJogo([k('A', '♠'), k('2', '♠'), k('3', '♠')], 'K'), 'seq');
  assert.equal(C.tipoJogo([k('Q', '♠'), k('J', '♠'), k('10', '♠')], '2'), 'seq');
  assert.equal(C.tipoJogo([k('Q', '♠'), k('K', '♠'), k('A', '♠')], '2'), 'seq');
  assert.equal(C.tipoJogo([k('K', '♠'), k('A', '♠'), k('2', '♠')], '5'), null);
  assert.equal(C.tipoJogo([k('4', '♠'), k('5', '♥'), k('6', '♠')], 'K'), null);
});

test('coringa vale qualquer carta, mas não sozinho', () => {
  assert.equal(C.tipoJogo([k('4', '♠'), k('K', '♦'), k('6', '♠')], 'K'), 'seq'); // K coringa faz o 5
  assert.equal(C.tipoJogo([k('9', '♣'), k('K', '♦'), k('K', '♥')], 'K'), 'trinca');
  assert.equal(C.tipoJogo([k('K', '♣'), k('K', '♦'), k('K', '♥')], 'K'), null);
  assert.equal(C.tipoJogo([k('4', '♠'), k('K', '♦'), k('9', '♠')], 'K'), null); // buraco grande demais
});

test('particionar divide a mão em jogos e melhorCobertura aponta as soltas', () => {
  const mao = [k('7', '♦'), k('7', '♠'), k('7', '♥'), k('4', '♣'), k('5', '♣'), k('6', '♣'), k('9', '♦'), k('9', '♠'), k('9', '♥')];
  assert.equal(C.particionar(mao, 'K').length, 3);
  const quase = [...mao.slice(0, 8), k('2', '♥')];
  assert.equal(C.particionar(quase, 'K'), null);
  const r = C.melhorCobertura(quase, 'K');
  assert.equal(r.jogos.length, 2);
  assert.equal(r.soltas.length, 3);
});

test('ordenarJogo põe o coringa no buraco da sequência', () => {
  const j = C.ordenarJogo([k('6', '♠'), k('K', '♦'), k('4', '♠')], 'K');
  assert.deepEqual(j.map((c) => c.v), ['4', 'K', '6']);
});

test('bater exige a mão inteira em jogos e não aceita devolver a carta do descarte', () => {
  const s = C.novo(2);
  const seat = s.vez;
  s.manilha = 'K';
  s.maos[seat] = [k('7', '♦'), k('7', '♠'), k('7', '♥'), k('4', '♣'), k('5', '♣'), k('6', '♣'), k('9', '♦'), k('9', '♠'), k('9', '♥')];
  assert.equal(C.agir(s, seat, { t: 'monte' }), null);
  s.maos[seat][9] = k('2', '♥'); // a carta comprada não ajuda
  assert.equal(C.vista(s, seat).podeBater.length >= 1, true);
  assert.match(C.agir(s, seat, { t: 'bater', id: '7♦0' }), /não formam jogos/);
  assert.equal(C.agir(s, seat, { t: 'bater', id: '2♥0' }), null);
  assert.equal(s.fase, 'fimMao');
  assert.equal(s.bateu.limpa, true);
  assert.equal(s.tentos[1 - seat], C.TENTOS - 2);
});

test('bots jogam partidas completas de 2 a 8 jogadores', () => {
  for (const n of [2, 3, 5, 8]) {
    for (let g = 0; g < 6; g++) {
      const s = C.novo(n);
      for (let passos = 0; s.fase !== 'fim'; passos++) {
        assert.ok(passos < 40000, `partida de ${n} não termina`);
        if (s.fase === 'fimMao') { C.proxima(s); continue; }
        const q = C.quem(s);
        assert.equal(C.agir(s, q, C.bot(s, q)), null);
      }
    }
  }
});
