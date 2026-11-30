import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../js/games/poker.js';

const k = (v, n) => ({ v, n, id: `${v}${n}` });
const mao = (txt) => txt.split(' ').map((x) => k(x.slice(0, -1), x.slice(-1)));

test('ordem das mãos: da carta alta ao straight flush', () => {
  const ordem = [
    '2♠ 5♦ 7♣ 9♥ K♠', '2♠ 2♦ 7♣ 9♥ K♠', '2♠ 2♦ 7♣ 7♥ K♠', '2♠ 2♦ 2♣ 9♥ K♠', '4♠ 5♦ 6♣ 7♥ 8♠', '2♠ 5♠ 7♠ 9♠ K♠',
    '2♠ 2♦ 2♣ 9♥ 9♠', '2♠ 2♦ 2♣ 2♥ K♠', '4♠ 5♠ 6♠ 7♠ 8♠',
  ];
  const sc = ordem.map((t) => P.melhorMao(mao(t), [], 'holdem').sc);
  sc.forEach((s, i) => assert.equal(s[0], i));
  for (let i = 1; i < sc.length; i++) assert.ok(P.comparar(sc[i], sc[i - 1]) > 0);
});

test('a roda (A-2-3-4-5) é a menor sequência; royal flush é a maior', () => {
  const roda = P.melhorMao(mao('A♠ 2♦ 3♣ 4♥ 5♠'), [], 'holdem').sc;
  const seis = P.melhorMao(mao('2♠ 3♦ 4♣ 5♥ 6♠'), [], 'holdem').sc;
  assert.equal(roda[0], 4);
  assert.ok(P.comparar(seis, roda) > 0);
  assert.equal(P.nomeMao(P.melhorMao(mao('10♠ J♠ Q♠ K♠ A♠'), [], 'holdem').sc), 'Royal flush');
});

test('Omaha usa exatamente 2 cartas da mão e 3 da mesa', () => {
  // mesa com 4 ♠: no Hold'em quem tem 1 ♠ faz flush; no Omaha precisa de 2 ♠ na mão
  const board = mao('2♠ 5♠ 9♠ K♠ 3♦');
  const hold = P.melhorMao(mao('A♠ 7♦'), board, 'holdem').sc;
  assert.equal(hold[0], 5);
  const omaha = P.melhorMao(mao('A♠ 7♦ 8♣ 4♥'), board, 'omaha').sc;
  assert.notEqual(omaha[0], 5);
  const omahaFlush = P.melhorMao(mao('A♠ 7♠ 8♣ 4♥'), board, 'omaha').sc;
  assert.equal(omahaFlush[0], 5);
});

test('blinds, ação e pote: desistir leva o pote para o outro', () => {
  const s = P.novo(2, { saldo: 1000 }, 'holdem');
  assert.equal(s.bb, 20);
  assert.equal(s.sb, 10);
  assert.equal(s.fichas.reduce((a, b) => a + b, 0) + s.total.reduce((a, b) => a + b, 0), 2000);
  const sb = s.vez; // heads-up: o dealer (small blind) fala primeiro
  assert.equal(sb, s.dealer);
  assert.equal(P.agir(s, sb, { t: 'desistir' }), null);
  assert.equal(s.fase, 'fimMao');
  assert.equal(s.fichas[1 - sb], 1010);
  assert.equal(s.fichas[sb], 990);
});

test('aumento mínimo e all-in com pote lateral', () => {
  const s = P.novo(3, { saldo: 1000 }, 'holdem');
  s.fichas = [1000, 200, 1000]; // ajuste para forçar side pot
  s.total.fill(0); s.aposta.fill(0);
  Object.assign(s, { dealer: 2, apostaAtual: 0, raiseMin: 20, etapa: 'flop', pend: [0, 1, 2], vez: 0, fase: 'apostando', emJogo: [true, true, true] });
  s.board = mao('2♠ 7♦ 9♣');
  assert.match(P.agir(s, 0, { t: 'aumentar', para: 10 }), /acima|mínimo/);
  assert.equal(P.agir(s, 0, { t: 'aumentar', para: 400 }), null);
  assert.match(P.agir(s, 1, { t: 'aumentar', para: 9999 }), /acima/); // all-in de 200 não cobre os 400: é pagar parcial
  assert.equal(P.agir(s, 1, { t: 'pagar' }), null);
  assert.equal(s.fichas[1], 0);
  assert.equal(s.total[1], 200);
  assert.equal(P.agir(s, 2, { t: 'pagar' }), null);
  assert.equal(s.etapa, 'turn'); // rodada fechou e veio a próxima carta
});

test('bots jogam partidas completas, nos dois formatos, sem criar nem perder fichas', () => {
  for (const modo of ['holdem', 'omaha']) {
    for (const n of [2, 3, 6, 9]) {
      for (let g = 0; g < 3; g++) {
        const s = P.novo(n, { saldo: 500 }, modo);
        for (let passos = 0; s.fase !== 'fim'; passos++) {
          assert.ok(passos < 40000, `${modo} com ${n} não termina`);
          if (s.fase === 'fimMao') { P.proxima(s); continue; }
          const q = P.quem(s);
          assert.equal(P.agir(s, q, P.bot(s, q)), null);
          if (s.fase === 'apostando') assert.equal(s.fichas.reduce((a, b) => a + b, 0) + s.total.reduce((a, b) => a + b, 0), n * 500);
        }
        assert.equal(s.fichas.reduce((a, b) => a + b, 0), n * 500);
        assert.equal(s.fichas.filter((f) => f > 0).length, 1);
      }
    }
  }
});
