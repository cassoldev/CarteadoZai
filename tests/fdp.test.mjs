import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/games/fdp.js';

test('bots jogam partidas completas de 2 a 10 jogadores', () => {
  for (const n of [2, 3, 4, 5, 7, 10]) {
    for (let g = 0; g < 60; g++) {
      const s = F.novo(n);
      for (let passos = 0; s.fase !== 'fim'; passos++) {
        assert.ok(passos < 20000, `partida de ${n} não termina`);
        if (s.fase === 'fimMao') { F.proxima(s); continue; }
        const seat = F.quem(s);
        assert.equal(F.agir(s, seat, F.bot(s, seat)), null);
      }
      assert.ok(Number.isInteger(s.vencedor));
    }
  }
});

test('o último a palpitar não pode fechar a conta', () => {
  const s = F.novo(3);
  while (s.cartasPorMao < 3) { // anda até uma rodada com 3 cartas
    while (s.fase !== 'fimMao' && s.fase !== 'fim') { const q = F.quem(s); F.agir(s, q, F.bot(s, q)); }
    F.proxima(s);
  }
  const c = s.cartasPorMao;
  F.agir(s, s.vez, { t: 'palpite', n: 1 });
  F.agir(s, s.vez, { t: 'palpite', n: 1 });
  const ultimo = s.vez;
  assert.equal(F.vista(s, ultimo).proibido, c - 2);
  assert.match(F.agir(s, ultimo, { t: 'palpite', n: c - 2 }), /fecha a conta/);
  assert.equal(F.agir(s, ultimo, { t: 'palpite', n: c - 1 }), null);
  assert.equal(s.fase, 'jogar');
});

test('rodada de 1 carta: vê a dos outros, não a sua', () => {
  const s = F.novo(3);
  assert.equal(s.cartasPorMao, 1);
  const v = F.vista(s, 0);
  assert.equal(v.minha[0].oculta, true);
  assert.equal(v.maos[1].length, 1);
  assert.equal(v.maos[0].length, 0);
});

test('cartas iguais se anulam e o próximo mais forte ganha', () => {
  const m = '4'; // manilha = 4 (vira 3 não importa aqui; testamos com forças comuns)
  const mesa = [
    { seat: 0, c: { v: 'K', n: '♦' } },
    { seat: 1, c: { v: 'K', n: '♠' } }, // anula o K de 0
    { seat: 2, c: { v: '6', n: '♥' } },
  ];
  // sem exportar a função: joga uma vaza real equivalente
  const s = F.novo(3);
  s.fase = 'jogar'; s.cartasPorMao = 1; s.manilha = m;
  s.maos = [[mesa[0].c], [mesa[1].c], [mesa[2].c]];
  s.palpites = [0, 0, 0]; s.vez = 0; s.lider = 0;
  F.agir(s, 0, { t: 'carta', id: 'x' }); F.agir(s, 1, { t: 'carta', id: 'x' }); F.agir(s, 2, { t: 'carta', id: 'x' });
  assert.equal(s.vazas[0].seat, 2);
});
