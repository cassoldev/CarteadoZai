import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/games/escopa.js';

const k = (v, n) => ({ v, n, id: `${v}${n}` });
function cena({ mesa, mao, outros = [[k('K', '♠')]], monte = [k('2', '♠'), k('3', '♠')], n = 2 }) {
  const s = E.novo(n);
  s.mesa = mesa;
  s.maos = [mao, ...outros];
  s.monte = monte;
  s.capturas = s.capturas.map(() => []);
  s.escopas = s.escopas.map(() => 0);
  s.vez = 0; s.fase = 'jogar'; s.ultimo = null;
  return s;
}

test('valores: A=1, 2 a 7 o número, Dama 8, Valete 9, Rei 10', () => {
  assert.deepEqual(['A', '2', '7', 'Q', 'J', 'K'].map((v) => E.valor(k(v, '♠'))), [1, 2, 7, 8, 9, 10]);
});

test('o baralho tem 40 cartas e a primeira mão dá 3 cartas por jogador e 4 na mesa', () => {
  const s = E.novo(2);
  const total = s.monte.length + s.maos.flat().length + s.mesa.length + s.capturas.flat().length;
  assert.equal(total, 40);
  assert.equal(s.maos[0].length, 3);
  assert.ok(s.mesa.length === 4 || s.mesa.length === 0); // 0 se a abertura já somou 15 para o dealer
});

test('captura somando 15 e recusa soma errada ou captura omitida', () => {
  const s = cena({ mesa: [k('5', '♥'), k('3', '♣'), k('K', '♦')], mao: [k('7', '♠'), k('2', '♥')] });
  assert.match(E.agir(s, 0, { t: 'jogar', id: '7♠', ids: ['3♣'] }), /precisam somar 8/);
  assert.match(E.agir(s, 0, { t: 'jogar', id: '7♠', ids: [] }), /captura algo/); // 7 + 5 + 3 = 15 existe
  assert.equal(E.agir(s, 0, { t: 'jogar', id: '7♠', ids: ['5♥', '3♣'] }), null);
  assert.equal(s.capturas[0].length, 3);
  assert.equal(s.mesa.length, 1);
});

test('só deixa a carta na mesa quando ela não captura nada', () => {
  const s = cena({ mesa: [k('2', '♥'), k('A', '♣')], mao: [k('7', '♠'), k('K', '♥')] });
  assert.equal(E.agir(s, 0, { t: 'jogar', id: 'K♥', ids: [] }), null); // 10 precisa de 5: não existe
  assert.equal(s.mesa.length, 3);
});

test('escopa vale ponto, menos na última jogada da rodada', () => {
  const s = cena({ mesa: [k('5', '♥'), k('3', '♣')], mao: [k('7', '♠'), k('2', '♥')] });
  assert.equal(E.agir(s, 0, { t: 'jogar', id: '7♠', ids: ['5♥', '3♣'] }), null);
  assert.equal(s.escopas[0], 1);
  // última jogada: monte vazio e nenhuma outra carta na mão
  const u = cena({ mesa: [k('5', '♥'), k('3', '♣')], mao: [k('7', '♠')], outros: [[]], monte: [] });
  assert.equal(E.agir(u, 0, { t: 'jogar', id: '7♠', ids: ['5♥', '3♣'] }), null);
  assert.equal(u.escopas[0], 0);
  assert.notEqual(u.fase, 'jogar'); // a rodada acabou
});

test('o que sobra na mesa vai para quem capturou por último', () => {
  const s = cena({ mesa: [k('5', '♥'), k('3', '♣'), k('A', '♦')], mao: [k('7', '♠')], outros: [[k('Q', '♠')]], monte: [] });
  s.ultimo = 1;
  assert.equal(E.agir(s, 0, { t: 'jogar', id: '7♠', ids: ['5♥', '3♣'] }), null); // 0 captura (mesa fica com A♦)
  assert.equal(s.ultimo, 0);
});

test('pontuação da rodada: cartas, ouros, sete de ouros e escopas, sem ponto em empate', () => {
  const s = E.novo(2);
  s.capturas = [[k('7', '♦'), k('2', '♦'), k('3', '♠'), k('4', '♠')], [k('K', '♦'), k('5', '♠'), k('6', '♠')]];
  s.escopas = [1, 0];
  s.mesa = []; s.maos = [[k('A', '♠')], []]; s.monte = []; s.vez = 0; s.fase = 'jogar'; s.pontos = [0, 0];
  s.mesa = [k('9', '♠')]; // A + 9 não fecha 15: deixa na mesa e a rodada acaba
  s.maos = [[k('A', '♠')], []];
  assert.equal(E.agir(s, 0, { t: 'jogar', id: 'A♠', ids: [] }), null);
  const r = s.resultado.linhas;
  assert.equal(r[0].setebello, true);
  assert.equal(r[0].total, 1 /* escopa */ + 1 /* sete de ouros */ + 1 /* cartas */ + 1 /* ouros */);
  assert.equal(r[1].total, 0);
});

test('a meta de pontos vem da opção da sala', () => {
  assert.equal(E.novo(2, { alvo: 21 }).alvo, 21);
  assert.equal(E.novo(2, { alvo: 7 }).alvo, 15); // valor inválido volta ao padrão
});

test('bots jogam partidas completas (2, 3 e 4 jogadores) sem criar nem perder cartas', () => {
  for (const n of [2, 3, 4]) {
    for (let g = 0; g < 20; g++) {
      const s = E.novo(n, { alvo: 11 });
      for (let passos = 0; s.fase !== 'fim'; passos++) {
        assert.ok(passos < 20000, `partida de ${n} não termina`);
        if (s.fase === 'fimMao') { E.proxima(s); continue; }
        const q = E.quem(s);
        assert.equal(E.agir(s, q, E.bot(s, q)), null);
        const total = s.monte.length + s.maos.flat().length + s.mesa.length + s.capturas.flat().length;
        assert.equal(total, 40);
      }
      assert.ok(s.vencedor >= 0);
    }
  }
});
