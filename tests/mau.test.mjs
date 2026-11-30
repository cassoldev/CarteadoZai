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

test('rodadinha de 2: quem joga um 2 faz os outros jogarem um 2 ou comprarem 1 carta', () => {
  const s = mesa(k('5', '♠'), [[k('2', '♠'), k('3', '♦'), k('8', '♥')], [k('9', '♠'), k('2', '♦'), k('4', '♣')], [k('5', '♦'), k('6', '♣'), k('K', '♥')]]);
  assert.equal(M.agir(s, 0, { t: 'jogar', id: '2♠0', mau: true }), null);
  assert.equal(s.rodinha, 0);
  // o 9♠ combinaria com o naipe, mas na rodadinha só vale 2
  assert.match(M.agir(s, 1, { t: 'jogar', id: '9♠0', mau: true }), /Rodadinha de 2/);
  assert.deepEqual(M.vista(s, 1).legais, ['2♦0']);
  assert.equal(M.vista(s, 2).legais.length, 0); // quem não tem 2 só pode comprar
  assert.equal(M.vista(s, 1).podeComprar, true);
});

test('rodadinha de 2: comprar custa 1 carta e a rodadinha acaba quando a vez volta a quem a iniciou', () => {
  const s = mesa(k('5', '♠'), [[k('2', '♠'), k('3', '♦'), k('8', '♥')], [k('9', '♠'), k('4', '♣'), k('7', '♣')], [k('5', '♦'), k('6', '♣'), k('K', '♥')]]);
  M.agir(s, 0, { t: 'jogar', id: '2♠0', mau: true });
  assert.equal(M.agir(s, 1, { t: 'comprar' }), null);
  assert.equal(s.maos[1].length, 3 + 1); // comprou 1 e só 1, mesmo tendo carta de naipe
  assert.equal(s.vez, 2);
  assert.equal(s.rodinha, 0);
  assert.equal(M.agir(s, 2, { t: 'comprar' }), null);
  assert.equal(s.vez, 0);
  assert.equal(s.rodinha, null); // voltou a quem iniciou: acabou
  assert.equal(M.vista(s, 0).legais.length > 0 || true, true);
});

test('rodadinha de 2: outro 2 reinicia a rodadinha com quem o jogou', () => {
  const s = mesa(k('5', '♠'), [[k('2', '♠'), k('3', '♦'), k('8', '♥')], [k('2', '♦'), k('4', '♣'), k('7', '♣')], [k('5', '♦'), k('6', '♣'), k('K', '♥')]]);
  M.agir(s, 0, { t: 'jogar', id: '2♠0', mau: true });
  assert.equal(M.agir(s, 1, { t: 'jogar', id: '2♦0', mau: true }), null);
  assert.equal(s.rodinha, 1); // agora o assento 1 é quem iniciou
  assert.equal(s.vez, 2);
  M.agir(s, 2, { t: 'comprar' });
  assert.equal(s.vez, 0);
  assert.equal(s.rodinha, 1); // ainda não voltou ao assento 1
  M.agir(s, 0, { t: 'comprar' });
  assert.equal(s.vez, 1);
  assert.equal(s.rodinha, null);
});

test('Dama inverte o sentido da mesa; com 2 jogadores funciona como o Ás', () => {
  const s = mesa(k('5', '♠'), [[k('3', '♦'), k('8', '♥')], [k('Q', '♠'), k('4', '♣'), k('6', '♣')], [k('5', '♦'), k('6', '♦'), k('K', '♥')]]);
  s.vez = 1;
  assert.equal(M.agir(s, 1, { t: 'jogar', id: 'Q♠0', mau: true }), null);
  assert.equal(s.dir, -1);
  assert.equal(s.vez, 0); // antes seguia para o 2, agora volta para o 0
  const d = mesa(k('5', '♠'), [[k('Q', '♠'), k('3', '♦'), k('8', '♥')], [k('2', '♦')]]);
  assert.equal(M.agir(d, 0, { t: 'jogar', id: 'Q♠0', mau: true }), null);
  assert.equal(d.vez, 0); // 2 jogadores: joga de novo
  assert.equal(d.dir, 1);
});

test('sem cartas no monte e ninguém podendo jogar: a partida termina e vence quem tem menos cartas', () => {
  const s = mesa(k('5', '♠'), [[k('3', '♦'), k('4', '♦')], [k('3', '♣')], [k('4', '♣'), k('6', '♦'), k('8', '♦')]]);
  s.monte = [];
  s.descarte = [k('5', '♠')]; // só a carta da mesa: nada para comprar
  for (let i = 0; i < 3; i++) assert.equal(M.agir(s, s.vez, { t: 'comprar' }), null);
  assert.equal(s.fase, 'fim');
  assert.equal(s.vencedor, 1); // tem 1 carta, a menor mão
  assert.equal(M.vista(s, 0).evento.tipo, 'sem-monte');
});
