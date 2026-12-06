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

test('coringa vale qualquer carta; cartas do valor do coringa também formam trinca natural', () => {
  assert.equal(C.tipoJogo([k('4', '♠'), k('K', '♦'), k('6', '♠')], 'K'), 'seq'); // K coringa faz o 5
  assert.equal(C.tipoJogo([k('9', '♣'), k('K', '♦'), k('K', '♥')], 'K'), 'trinca');
  assert.equal(C.tipoJogo([k('K', '♣'), k('K', '♦'), k('K', '♥')], 'K'), 'trinca'); // as do valor do coringa valem como trinca natural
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
  assert.equal(s.bateu.com10, false);
  assert.equal(s.tentos[1 - seat], C.TENTOS - 1); // bater com 9 + descarte: cada rival perde 1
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

test('bater com as 10 cartas: sem descartar, e cada rival perde 2 tentos', () => {
  const s = C.novo(3);
  const seat = s.vez;
  s.manilha = 'K';
  // 9 cartas + a comprada (4♣) formando 3 jogos, um deles com 4 cartas (a ponta)
  s.maos[seat] = [k('7', '♦'), k('7', '♠'), k('7', '♥'), k('4', '♣'), k('5', '♣'), k('6', '♣'), k('9', '♦'), k('9', '♠'), k('9', '♥')];
  assert.equal(C.agir(s, seat, { t: 'monte' }), null);
  s.maos[seat][9] = k('3', '♣'); // 3-4-5-6 de paus: a carta comprada é a ponta
  assert.equal(C.vista(s, seat).bater10, true);
  const antes = s.descarte.length;
  assert.equal(C.agir(s, seat, { t: 'bater', dez: true }), null);
  assert.equal(s.bateu.com10, true);
  assert.equal(s.descarte.length, antes); // não descartou nada
  for (let i = 0; i < 3; i++) if (i !== seat) assert.equal(s.tentos[i], C.TENTOS - 2);
  assert.equal(s.tentos[seat], C.TENTOS);
});

test('não dá para bater com 10 se as 10 cartas não formam jogos', () => {
  const s = C.novo(2);
  const seat = s.vez;
  s.manilha = 'K';
  s.maos[seat] = [k('7', '♦'), k('7', '♠'), k('7', '♥'), k('4', '♣'), k('5', '♣'), k('6', '♣'), k('9', '♦'), k('9', '♠'), k('9', '♥')];
  C.agir(s, seat, { t: 'monte' });
  s.maos[seat][9] = k('2', '♥');
  assert.equal(C.vista(s, seat).bater10, false);
  assert.match(C.agir(s, seat, { t: 'bater', dez: true }), /10 cartas/);
});

test('trinca só com cartas do valor do coringa vale (ex.: 7♠ 7♥ 7♦ com coringa 7)', () => {
  assert.equal(C.tipoJogo([k('7', '♠'), k('7', '♥'), k('7', '♦')], '7'), 'trinca');
  assert.equal(C.tipoJogo([k('7', '♠'), k('7', '♠', 1), k('7', '♦')], '7'), null); // naipe repetido continua inválido
  // mão que só bate usando essa trinca: os 7 não cabem nos outros jogos
  const mao = [k('7', '♠'), k('7', '♥'), k('7', '♦'), k('2', '♣'), k('3', '♣'), k('4', '♣'), k('9', '♦'), k('J', '♦'), k('10', '♦')];
  assert.ok(C.particionar(mao, '7'));
});

test('coringa é só a carta seguinte à vira do mesmo naipe', () => {
  for (let i = 0; i < 50; i++) {
    const s = C.novo(2);
    const seguinte = C.RANKS[C.RANKS.indexOf(s.vira.v) + 1] ?? 'A';
    assert.equal(s.manilha, seguinte + s.vira.n);
  }
  const cor = '7♥';
  assert.equal(C.ehCoringa(k('7', '♥'), cor), true);
  assert.equal(C.ehCoringa(k('7', '♥', 1), cor), true); // o do outro baralho também
  assert.equal(C.ehCoringa(k('7', '♠'), cor), false);
  // 7♠ não completa mais a sequência de 4 e 6 de paus... mas 7♠ é natural ali: 5♠ 6♠ 7♠ vale como sequência comum
  assert.equal(C.tipoJogo([k('4', '♣'), k('7', '♠'), k('6', '♣')], cor), null); // 7♠ não é coringa: não vira 5♣
  assert.equal(C.tipoJogo([k('4', '♣'), k('7', '♥'), k('6', '♣')], cor), 'seq'); // 7♥ é coringa: vira o 5♣
  assert.equal(C.tipoJogo([k('5', '♠'), k('6', '♠'), k('7', '♠')], cor), 'seq');
});

test('cada rodada começa com o descarte vazio: o primeiro compra do monte', () => {
  const s = C.novo(3);
  assert.equal(s.descarte.length, 0);
  assert.equal(C.vista(s, s.vez).topo, null);
  assert.match(C.agir(s, s.vez, { t: 'pegar' }), /descarte está vazio/);
  assert.equal(C.bot(s, s.vez).t, 'monte');
  // na rodada seguinte também
  const q = s.vez;
  s.maos[q] = [k('7', '♦'), k('7', '♠'), k('7', '♥'), k('4', '♣'), k('5', '♣'), k('6', '♣'), k('9', '♦'), k('9', '♠'), k('9', '♥')];
  s.manilha = 'K♥';
  C.agir(s, q, { t: 'monte' });
  s.maos[q][9] = k('2', '♥');
  assert.equal(C.agir(s, q, { t: 'bater', id: '2♥0' }), null);
  C.proxima(s);
  assert.equal(s.descarte.length, 0);
});
