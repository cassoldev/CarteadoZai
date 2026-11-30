import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../js/games/vinteum.js';

const k = (v, n = '♠') => ({ v, n, id: `${v}${n}` });

// monta a rodada com as cartas exatas; ordem de compra = jogador 0, 1, ..., depois de novo
function mesa(n, cartas, opc = { saldo: 1000, ante: 20, rodadas: 5 }) {
  const s = V.novo(n, opc);
  const seats = s.ordem;
  // redistribui as cartas pedidas: duas por jogador, na ordem de seats
  for (const i of seats) s.maos[i].cartas = [];
  const c = [...cartas];
  for (let k2 = 0; k2 < 2; k2++) for (const i of seats) s.maos[i].cartas.push(c.shift());
  s.sapato = c.reverse(); // o que sobrou vira o baralho (a primeira sobra será comprada primeiro)
  for (const i of seats) s.maos[i].estado = V.naturalDe(s.maos[i]) ? 'parou' : 'jogando';
  s.fase = 'jogar';
  s.vez = -1;
  // volta ao início da ordem
  s.pos = -1;
  const prox = seats.find((i) => s.maos[i].estado === 'jogando');
  if (prox === undefined) { s.vez = null; } else { s.vez = prox; s.pos = seats.indexOf(prox); }
  return s;
}

test('cada um paga a aposta e o pote reúne tudo; os outros não veem as suas cartas', () => {
  const s = V.novo(3, { saldo: 1000, ante: 20, rodadas: 5 });
  assert.equal(s.pote, 60);
  assert.deepEqual(s.fichas, [980, 980, 980]);
  assert.equal(s.fichas.reduce((a, b) => a + b, 0) + s.pote, 3000);
  const v = V.vista(s, 0);
  assert.ok(v.maos[0].cartas);
  assert.equal(v.maos[1].cartas, null);
  assert.equal(v.maos[1].qtd, 2);
});

test('quem chega mais perto de 21 leva o pote', () => {
  const s = mesa(3, [k('10'), k('10', '♥'), k('10', '♦'), k('9'), k('7', '♥'), k('8', '♦')]); // 19, 17, 18
  const ordem = [...s.ordem];
  for (const i of ordem) assert.equal(V.agir(s, i, { t: 'parar' }), null);
  assert.equal(s.fase, 'fimMao');
  assert.deepEqual(s.resultado.vencedores, [ordem[0]]);
  assert.equal(s.fichas[ordem[0]], 1000 - 20 + 60);
});

test('quem estoura perde; se todos os outros estouram, parar já vence', () => {
  const s = mesa(3, [k('10'), k('10', '♥'), k('10', '♦'), k('6'), k('6', '♥'), k('7', '♦'), k('K', '♣'), k('K', '♦')]); // 16, 16, 17
  const [a, b, c] = s.ordem;
  assert.equal(V.agir(s, a, { t: 'pedir' }), null); // 16 + K = 26: estoura
  assert.equal(s.maos[a].estado, 'estourou');
  assert.equal(V.agir(s, b, { t: 'pedir' }), null); // 16 + K = 26: estoura
  assert.equal(V.vista(s, c).maos[a].cartas.length, 3); // cartas de quem estourou ficam à vista
  assert.equal(V.bot(s, c).t, 'parar'); // o último vê que os dois estouraram e para
  assert.equal(V.agir(s, c, { t: 'parar' }), null);
  assert.deepEqual(s.resultado.vencedores, [c]);
});

test('empate divide o pote e a sobra vai para quem joga primeiro', () => {
  const s = V.novo(3, { saldo: 1000, ante: 10, rodadas: 5 }); // pote de 30 dividido em 2 = 15 e 15
  const ordem = [...s.ordem];
  for (const i of ordem) s.maos[i] = { cartas: [], estado: 'jogando' };
  s.maos[ordem[0]].cartas = [k('10'), k('9')];
  s.maos[ordem[1]].cartas = [k('10', '♥'), k('9', '♥')];
  s.maos[ordem[2]].cartas = [k('10', '♦'), k('2', '♦')];
  s.pote = 31; // força uma sobra
  s.fichas = [980, 980, 980];
  s.vez = ordem[0]; s.pos = 0;
  for (const i of ordem) V.agir(s, i, { t: 'parar' });
  assert.deepEqual(s.resultado.vencedores, [ordem[0], ordem[1]]);
  assert.equal(s.resultado.linhas[ordem[0]].ganho, 16); // 15 + a sobra
  assert.equal(s.resultado.linhas[ordem[1]].ganho, 15);
});

test('21 natural (2 cartas) vence outro 21 com mais cartas', () => {
  const s = mesa(2, [k('A'), k('7'), k('K'), k('7', '♥'), k('7', '♦')]); // j0: A+K natural; j1: 7+7 = 14, pede 7 = 21
  const [a, b] = s.ordem;
  assert.equal(s.maos[a].estado, 'parou');
  assert.equal(V.agir(s, b, { t: 'pedir' }), null); // 7+7+7 = 21
  assert.equal(s.fase, 'fimMao');
  assert.deepEqual(s.resultado.vencedores, [a]);
  assert.equal(s.resultado.natural, true);
});

test('todos estouram: cada um recebe a aposta de volta', () => {
  const s = mesa(2, [k('10'), k('10', '♥'), k('6'), k('6', '♥'), k('K', '♣'), k('K', '♦')]); // 16 e 16
  const [a, b] = s.ordem;
  V.agir(s, a, { t: 'pedir' });
  V.agir(s, b, { t: 'pedir' });
  assert.equal(s.resultado.todosEstouraram, true);
  assert.deepEqual(s.fichas, [1000, 1000]);
});

test('quem começa muda a cada rodada', () => {
  const s = V.novo(4, { saldo: 1000, ante: 10, rodadas: 8 });
  const inicios = [s.inicio];
  for (let r = 0; r < 3; r++) {
    for (let i = 0; s.fase === 'jogar' && i < 200; i++) { const q = V.quem(s); V.agir(s, q, V.bot(s, q)); }
    V.proxima(s);
    inicios.push(s.inicio);
  }
  assert.deepEqual(inicios, [0, 1, 2, 3]);
});

test('bots jogam partidas completas (2 a 8 jogadores) sem criar nem perder fichas', () => {
  for (const n of [2, 3, 5, 8]) {
    for (let g = 0; g < 20; g++) {
      const s = V.novo(n, { saldo: 500, ante: 50, rodadas: 12 });
      for (let passos = 0; s.fase !== 'fim'; passos++) {
        assert.ok(passos < 20000, `partida de ${n} não termina`);
        if (s.fase === 'fimMao') { V.proxima(s); continue; }
        const q = V.quem(s);
        assert.equal(V.agir(s, q, V.bot(s, q)), null);
        assert.equal(s.fichas.reduce((a, b) => a + b, 0) + (s.fase === 'jogar' ? s.pote : 0), n * 500);
      }
      assert.equal(s.fichas.reduce((a, b) => a + b, 0), n * 500);
      assert.ok(s.vencedor >= 0 && s.vencedor < n);
    }
  }
});
