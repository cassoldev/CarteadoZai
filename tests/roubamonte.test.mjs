import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/games/roubamonte.js';

const k = (v, n) => ({ v, n, id: `${v}${n}` });
function cena({ mesa = [], maos, pilhas, repete = 1, monte = [k('2', '♣'), k('3', '♣')] }) {
  const s = R.novo(maos.length, { repete });
  s.mesa = mesa; s.maos = maos; s.pilhas = pilhas ?? maos.map(() => []); s.monte = monte;
  s.vez = 0; s.fase = 'jogar';
  return s;
}

test('o início tem 4 cartas na mesa e 4 na mão de cada um, com 52 cartas no total', () => {
  const s = R.novo(3);
  assert.equal(s.mesa.length, 4);
  assert.deepEqual(s.maos.map((m) => m.length), [4, 4, 4]);
  assert.equal(s.monte.length + s.mesa.length + s.maos.flat().length, 52);
});

test('pegar da mesa: a carta e a igual vão para o seu monte', () => {
  const s = cena({ mesa: [k('7', '♦'), k('9', '♣')], maos: [[k('7', '♠'), k('2', '♥')], [k('3', '♦')]] });
  assert.match(R.agir(s, 0, { t: 'jogar', id: '7♠', alvo: { tipo: 'mesa', id: '9♣' } }), /não é igual/);
  assert.equal(R.agir(s, 0, { t: 'jogar', id: '7♠', alvo: { tipo: 'mesa', id: '7♦' } }), null);
  assert.equal(s.pilhas[0].length, 2);
  assert.equal(s.mesa.length, 1);
});

test('roubar o monte: carta igual à de cima do adversário leva o monte inteiro', () => {
  const s = cena({ maos: [[k('5', '♠'), k('2', '♥')], [k('3', '♦')]], pilhas: [[], [k('A', '♣'), k('K', '♣'), k('5', '♦')]] });
  assert.match(R.agir(s, 0, { t: 'jogar', id: '5♠', alvo: { tipo: 'pilha', seat: 0 } }), /não é igual/);
  assert.equal(R.agir(s, 0, { t: 'jogar', id: '5♠', alvo: { tipo: 'pilha', seat: 1 } }), null);
  assert.equal(s.pilhas[0].length, 4);
  assert.equal(s.pilhas[1].length, 0);
  assert.equal(R.topo(s.pilhas[0]).id, '5♠'); // a carta jogada fica no topo
});

test('só a carta de cima conta: igual a uma carta de baixo do monte não rouba', () => {
  const s = cena({ maos: [[k('A', '♠')], [k('3', '♦')]], pilhas: [[], [k('A', '♣'), k('5', '♦')]] });
  assert.match(R.agir(s, 0, { t: 'jogar', id: 'A♠', alvo: { tipo: 'pilha', seat: 1 } }), /não é igual/);
});

test('somar ao seu próprio monte e deixar na mesa', () => {
  const s = cena({ maos: [[k('6', '♠'), k('2', '♥'), k('8', '♥')], [k('3', '♦')]], pilhas: [[k('6', '♦')], []] });
  assert.equal(R.agir(s, 0, { t: 'jogar', id: '6♠', alvo: { tipo: 'propria' } }), null);
  assert.equal(s.pilhas[0].length, 2);
  s.vez = 0;
  assert.equal(R.agir(s, 0, { t: 'jogar', id: '2♥', alvo: null }), null);
  assert.equal(s.mesa.length, 1);
});

test('a opção da sala decide se quem captura joga de novo', () => {
  const com = cena({ mesa: [k('7', '♦')], maos: [[k('7', '♠'), k('2', '♥')], [k('3', '♦')]], repete: 1 });
  R.agir(com, 0, { t: 'jogar', id: '7♠', alvo: { tipo: 'mesa', id: '7♦' } });
  assert.equal(com.vez, 0);
  const sem = cena({ mesa: [k('7', '♦')], maos: [[k('7', '♠'), k('2', '♥')], [k('3', '♦')]], repete: 0 });
  R.agir(sem, 0, { t: 'jogar', id: '7♠', alvo: { tipo: 'mesa', id: '7♦' } });
  assert.equal(sem.vez, 1);
  assert.equal(R.novo(2, { repete: 0 }).repete, 0);
});

test('quando as mãos acabam, reparte mais 4 até o fim do baralho; vence o maior monte', () => {
  const s = cena({ maos: [[k('2', '♥')], [k('3', '♦')]], monte: [k('4', '♣'), k('5', '♣'), k('6', '♣'), k('7', '♣'), k('8', '♣'), k('9', '♣'), k('10', '♣'), k('J', '♣')], pilhas: [[k('A', '♣'), k('A', '♦')], [k('K', '♣')]] });
  assert.equal(R.agir(s, 0, { t: 'jogar', id: '2♥', alvo: null }), null);
  assert.equal(R.agir(s, 1, { t: 'jogar', id: '3♦', alvo: null }), null);
  assert.deepEqual(s.maos.map((m) => m.length), [4, 4]); // reparte de novo
  assert.equal(s.monte.length, 0);
  for (let i = 0; s.fase !== 'fim' && i < 20; i++) R.agir(s, s.vez, { t: 'jogar', id: s.maos[s.vez][0].id, alvo: null });
  assert.equal(s.fase, 'fim');
  assert.equal(s.vencedor, 0); // 2 cartas contra 1
});

test('bots jogam partidas completas (2 a 6 jogadores) sem criar nem perder cartas', () => {
  for (const n of [2, 3, 4, 5, 6]) {
    for (const repete of [1, 0]) {
      for (let g = 0; g < 25; g++) {
        const s = R.novo(n, { repete });
        for (let passos = 0; s.fase !== 'fim'; passos++) {
          assert.ok(passos < 2000, `partida de ${n} não termina`);
          const q = R.quem(s);
          assert.equal(R.agir(s, q, R.bot(s, q)), null);
          assert.equal(s.monte.length + s.mesa.length + s.maos.flat().length + s.pilhas.flat().length, 52);
        }
        assert.equal(s.pilhas.flat().length + s.mesa.length, 52);
        assert.ok(s.vencedores.length >= 1);
      }
    }
  }
});
