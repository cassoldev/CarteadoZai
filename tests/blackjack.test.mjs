import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../js/games/blackjack.js';

const k = (v, n = '♠', d = 0) => ({ v, n, id: `${v}${n}${d}` });

test('pontos: ás vale 11 ou 1, figuras valem 10', () => {
  assert.deepEqual(B.pontos([k('A'), k('K')]), { total: 21, suave: true });
  assert.deepEqual(B.pontos([k('A'), k('A', '♥'), k('9')]), { total: 21, suave: true });
  assert.deepEqual(B.pontos([k('A'), k('6'), k('K')]), { total: 17, suave: false });
  assert.deepEqual(B.pontos([k('K'), k('Q'), k('5')]), { total: 25, suave: false });
});

// monta uma rodada com as cartas na ordem exata (o sapato é lido de trás para frente)
function mesa(n, cartas, opc = { saldo: 1000, rodadas: 5 }) {
  const s = B.novo(n, opc);
  s.sapato = [...cartas.reverse()];
  return s;
}
function apostarTodos(s, valor = 100) {
  for (let i = 0; i < s.n; i++) assert.equal(B.agir(s, i, { t: 'apostar', valor }), null);
}

test('blackjack natural paga 3:2', () => {
  // ordem de distribuição com 1 jogador: jogador, banca (carta aberta), jogador, banca (carta virada)
  const s = mesa(1, [k('A'), k('6', '♥'), k('K'), k('10', '♥')]);
  apostarTodos(s);
  assert.equal(s.maos[0][0].estado, 'bj');
  assert.equal(s.fase, 'dealer');
  while (B.auto(s)) B.passoAuto(s);
  assert.equal(s.resultado.linhas[0].maos[0].res, 'blackjack');
  assert.equal(s.fichas[0], 1000 - 100 + 250); // aposta devolvida + 1,5x
});

test('banca com blackjack: quem não tem blackjack perde, quem tem empata', () => {
  // com 2 jogadores a ordem é j0, j1, banca (aberta), j0, j1, banca (virada)
  const s = mesa(2, [k('9'), k('A', '♠'), k('A', '♥'), k('9', '♣'), k('K'), k('K', '♥')]);
  apostarTodos(s);
  assert.equal(s.fase, 'fimMao'); // a banca espiou e tinha blackjack: rodada encerrada na hora
  assert.equal(s.resultado.dealerBJ, true);
  assert.equal(s.resultado.linhas[0].maos[0].res, 'perdeu'); // 9+9 = 18
  assert.equal(s.resultado.linhas[1].maos[0].res, 'empate'); // A+K também é blackjack
  assert.equal(s.fichas[0], 900);
  assert.equal(s.fichas[1], 1000);
});

test('a banca compra até 17 e quem fica mais perto ganha', () => {
  // jogador 10+9 = 19 e para; banca 6+10 = 16 compra 5 = 21
  const s = mesa(1, [k('10'), k('6', '♥'), k('9'), k('10', '♥'), k('5', '♣')]);
  apostarTodos(s);
  assert.equal(B.agir(s, 0, { t: 'parar' }), null);
  while (B.auto(s)) B.passoAuto(s);
  assert.equal(B.pontos(s.dealer).total, 21);
  assert.equal(s.resultado.linhas[0].maos[0].res, 'perdeu');
});

test('dobrar: aposta em dobro, uma carta só e a mão acaba', () => {
  const s = mesa(1, [k('5'), k('6', '♥'), k('6', '♦'), k('10', '♥'), k('K', '♣'), k('7', '♣')]);
  apostarTodos(s);
  assert.equal(s.fase, 'jogar');
  assert.equal(B.opcoesDaMao(s, 0).dobrar, true);
  assert.equal(B.agir(s, 0, { t: 'dobrar' }), null);
  assert.equal(s.maos[0][0].aposta, 200);
  assert.equal(s.maos[0][0].cartas.length, 3);
  assert.equal(s.fichas[0], 1000 - 200);
  assert.equal(s.fase, 'dealer');
});

test('dividir: duas mãos com a mesma aposta; ases recebem uma carta só', () => {
  const s = mesa(1, [k('8'), k('6', '♥'), k('8', '♦'), k('10', '♥'), k('3', '♣'), k('K', '♠')]);
  apostarTodos(s);
  assert.equal(B.opcoesDaMao(s, 0).dividir, true);
  assert.equal(B.agir(s, 0, { t: 'dividir' }), null);
  assert.equal(s.maos[0].length, 2);
  assert.equal(s.fichas[0], 1000 - 200);
  assert.equal(s.maos[0][0].cartas.length, 2);
  const ases = mesa(1, [k('A'), k('6', '♥'), k('A', '♦'), k('10', '♥'), k('3', '♣'), k('K', '♠')]);
  apostarTodos(ases);
  assert.equal(B.agir(ases, 0, { t: 'dividir' }), null);
  assert.ok(ases.maos[0].every((m) => m.estado === 'parou' && m.cartas.length === 2));
  assert.equal(ases.fase, 'dealer');
});

test('estourar perde a aposta e a banca não precisa comprar', () => {
  const s = mesa(1, [k('10'), k('9', '♥'), k('6', '♦'), k('7', '♥'), k('K', '♣')]);
  apostarTodos(s);
  assert.equal(B.agir(s, 0, { t: 'pedir' }), null); // 16 + K = 26
  assert.equal(s.maos[0][0].estado, 'estourou');
  while (B.auto(s)) B.passoAuto(s);
  assert.equal(s.resultado.linhas[0].maos[0].res, 'estourou');
  assert.equal(s.fichas[0], 900);
  assert.equal(s.dealer.length, 2);
});

test('aposta inválida é recusada', () => {
  const s = B.novo(1, { saldo: 500 });
  assert.match(B.agir(s, 0, { t: 'apostar', valor: 5 }), /mínimo/);
  assert.match(B.agir(s, 0, { t: 'apostar', valor: 15 }), /em 10/);
  assert.match(B.agir(s, 0, { t: 'apostar', valor: 600 }), /tantas fichas/);
});

test('bots jogam partidas completas de 1 a 6 jogadores', () => {
  for (const n of [1, 2, 4, 6]) {
    for (let g = 0; g < 15; g++) {
      const s = B.novo(n, { saldo: 500, rodadas: 12 });
      for (let passos = 0; s.fase !== 'fim'; passos++) {
        assert.ok(passos < 20000, `partida de ${n} não termina`);
        if (s.fase === 'fimMao') { B.proxima(s); continue; }
        if (B.auto(s)) { B.passoAuto(s); continue; }
        const q = B.quem(s);
        assert.equal(B.agir(s, q, B.bot(s, q)), null);
        assert.ok(s.fichas.every((f) => f >= 0));
      }
      assert.ok(s.vencedor >= 0 && s.vencedor < n);
    }
  }
});
