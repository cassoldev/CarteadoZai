import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../js/games/canastra.js';

const k = (v, n, d = 0) => ({ v, n, id: `${v}${n}${d}` });

test('sequência do mesmo naipe, ás baixo ou alto, sem dar a volta', () => {
  assert.equal(K.analisar([k('4', '♠'), k('5', '♠'), k('6', '♠')]).ok, true);
  assert.equal(K.analisar([k('A', '♠'), k('2', '♠'), k('3', '♠')]).ok, true);
  assert.equal(K.analisar([k('Q', '♠'), k('K', '♠'), k('A', '♠')]).ok, true);
  assert.equal(K.analisar([k('K', '♠'), k('A', '♠'), k('3', '♠')]).ok, false);
  assert.equal(K.analisar([k('4', '♠'), k('5', '♥'), k('6', '♠')]).ok, false);
  assert.equal(K.analisar([k('4', '♠'), k('6', '♠'), k('7', '♠')]).ok, false);
});

test('coringa: no máximo um por jogo; o 2 do próprio naipe vale como 2 natural', () => {
  const com = K.analisar([k('4', '♠'), k('★', '★'), k('6', '♠')]);
  assert.equal(com.ok, true);
  assert.equal(com.limpa, false);
  assert.equal(K.analisar([k('4', '♠'), k('★', '★'), k('★', '★', 1), k('7', '♠')]).ok, false);
  const natural = K.analisar([k('A', '♠'), k('2', '♠'), k('3', '♠')]);
  assert.equal(natural.limpa, true); // 2♠ natural: sem coringa
  const sujo = K.analisar([k('4', '♠'), k('2', '♥'), k('6', '♠')]); // 2♥ faz o 5
  assert.equal(sujo.ok, true);
  assert.equal(sujo.limpa, false);
  assert.equal(K.analisar([k('4', '♠'), k('2', '♥'), k('★', '★'), k('7', '♠')]).ok, false);
});

test('canastra limpa: 7 cartas seguidas sem coringa', () => {
  const sete = ['3', '4', '5', '6', '7', '8', '9'].map((v) => k(v, '♦'));
  const a = K.analisar(sete);
  assert.equal(a.ok, true);
  assert.equal(a.limpa, true);
  assert.equal(K.analisar([...sete.slice(0, 3), k('★', '★'), ...sete.slice(4)]).limpa, false);
});

test('bater exige canastra limpa; sem morto, esvaziar a mão pega o morto', () => {
  const s = K.novo(2);
  s.vez = 0; s.fase = 'jogar';
  s.mortoTomado = [false, false];
  s.maos[0] = ['3', '4', '5'].map((v) => k(v, '♣'));
  assert.equal(K.agir(s, 0, { t: 'baixar', ids: s.maos[0].map((c) => c.id) }), null);
  assert.equal(s.mortoTomado[0], true); // esvaziou: pegou o morto
  assert.equal(s.maos[0].length, 11);
  // com morto tomado e sem limpa, não pode esvaziar
  s.maos[0] = ['6', '7', '8'].map((v) => k(v, '♥'));
  assert.match(K.agir(s, 0, { t: 'baixar', ids: s.maos[0].map((c) => c.id) }), /canastra limpa/);
  assert.equal(s.maos[0].length, 3); // jogada desfeita
});

test('pegar o descarte exige poder usar a carta de cima', () => {
  const s = K.novo(2);
  s.vez = 0; s.fase = 'comprar';
  s.maos[0] = [k('4', '♠'), k('5', '♠'), k('9', '♦')];
  s.descarte = [k('K', '♣', 1)];
  assert.match(K.agir(s, 0, { t: 'pegar' }), /usar a carta de cima/);
  s.descarte = [k('6', '♠', 1)];
  assert.equal(K.agir(s, 0, { t: 'pegar' }), null);
  assert.equal(s.obrigada, '6♠1');
  assert.match(K.agir(s, 0, { t: 'descartar', id: '9♦0' }), /Use a carta que veio do descarte/);
});

test('bots jogam rodadas completas até o fim da partida', () => {
  for (const n of [2, 4]) {
    for (let g = 0; g < 4; g++) {
      const s = K.novo(n);
      s.alvo = 400;
      for (let passos = 0; s.fase !== 'fim'; passos++) {
        assert.ok(passos < 60000, `partida de ${n} não termina`);
        if (s.fase === 'fimMao') { K.proxima(s); continue; }
        const q = K.quem(s);
        const err = K.agir(s, q, K.bot(s, q));
        assert.equal(err, null);
      }
      assert.ok(s.vencedor === 0 || s.vencedor === 1);
    }
  }
});
