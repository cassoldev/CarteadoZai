import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/games/mau.js';

const k = (v, n, d = 0) => ({ v, n, id: `${v}${n}${d}` });
function mesa(topo, maos) {
  const s = M.novo(maos.length);
  s.descarte = [topo];
  s.naipe = topo.n;
  s.maos = maos;
  s.vez = 0;
  s.pena = 0;
  s.fase = 'jogar';
  return s;
}

test('casa por naipe ou por valor; carta que não combina é recusada', () => {
  const s = mesa(k('5', '♠'), [[k('9', '♠'), k('5', '♦'), k('K', '♥'), k('3', '♣')], [k('2', '♦')]]);
  assert.match(M.agir(s, 0, { t: 'jogar', id: 'K♥0', mau: true }), /não combina/);
  assert.equal(M.agir(s, 0, { t: 'jogar', id: '9♠0', mau: true }), null);
  assert.equal(s.vez, 1);
});

test('7 faz comprar 2 e acumula; só outro 7 responde', () => {
  const s = mesa(k('5', '♠'), [[k('7', '♠'), k('2', '♦'), k('3', '♦')], [k('7', '♦'), k('9', '♠'), k('4', '♣')], [k('2', '♣'), k('3', '♣'), k('4', '♦')]]);
  assert.equal(M.agir(s, 0, { t: 'jogar', id: '7♠0', mau: true }), null);
  assert.equal(s.pena, 2);
  assert.match(M.agir(s, 1, { t: 'jogar', id: '9♠0', mau: true }), /Só um 7/);
  assert.equal(M.agir(s, 1, { t: 'jogar', id: '7♦0', mau: true }), null);
  assert.equal(s.pena, 4);
  assert.equal(M.agir(s, 2, { t: 'comprar' }), null);
  assert.equal(s.maos[2].length, 3 + 4);
  assert.equal(s.pena, 0);
  assert.equal(s.vez, 0);
});

test('Valete vale sempre e muda o naipe; Ás pula o próximo', () => {
  const s = mesa(k('5', '♠'), [[k('J', '♦'), k('A', '♥'), k('2', '♣')], [k('2', '♦')], [k('4', '♥')]]);
  assert.match(M.agir(s, 0, { t: 'jogar', id: 'J♦0' }), /naipe do Valete/);
  assert.equal(M.agir(s, 0, { t: 'jogar', id: 'J♦0', naipe: '♥', mau: true }), null);
  assert.equal(s.naipe, '♥');
  s.vez = 0; // volta a vez para testar o Ás
  assert.equal(M.agir(s, 0, { t: 'jogar', id: 'A♥0', mau: true }), null);
  assert.equal(s.vez, 2); // pulou o assento 1
});

test('esquecer de gritar Mau custa 2 cartas; bater a última carta vence', () => {
  const s = mesa(k('5', '♠'), [[k('9', '♠'), k('3', '♠')], [k('2', '♦')]]);
  assert.equal(M.agir(s, 0, { t: 'jogar', id: '9♠0' }), null); // sem mau
  assert.equal(s.maos[0].length, 1 + 2);
  const t = mesa(k('5', '♠'), [[k('9', '♠')], [k('2', '♦')]]);
  assert.equal(M.agir(t, 0, { t: 'jogar', id: '9♠0' }), null);
  assert.equal(t.fase, 'fim');
  assert.equal(t.vencedor, 0);
});

test('sem jogada: compra 1 e pode jogar a carta comprada', () => {
  const s = mesa(k('5', '♠'), [[k('3', '♦'), k('4', '♦')], [k('2', '♣')]]);
  assert.match(M.agir(s, 0, { t: 'passar' }), /passar/);
  s.monte.push(k('8', '♠', 1)); // a próxima carta do monte combina
  assert.equal(M.agir(s, 0, { t: 'comprar' }), null);
  assert.equal(s.fase, 'comprada');
  assert.equal(M.agir(s, 0, { t: 'jogar', id: '8♠1', mau: true }), null);
});

test('bots jogam partidas completas de 2 a 8 jogadores', () => {
  for (const n of [2, 3, 5, 8]) {
    for (let g = 0; g < 30; g++) {
      const s = M.novo(n);
      for (let passos = 0; s.fase !== 'fim'; passos++) {
        assert.ok(passos < 20000, `partida de ${n} não termina`);
        const q = M.quem(s);
        assert.equal(M.agir(s, q, M.bot(s, q)), null);
      }
      assert.ok(Number.isInteger(s.vencedor));
    }
  }
});
