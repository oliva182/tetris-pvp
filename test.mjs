// Self-check logica Tetris PvP: node test.mjs
import assert from 'node:assert/strict';
import { Game, GARBAGE, TYPES, COLS, ROWS, gravityMs } from './game.js';

// 1) Sacca di 7: ogni set contiene tutte e 7 le piece; stesso seed => stessa sequenza.
{
  const g = new Game(42);
  g.bag = [];
  const d = Array.from({ length: 7 }, () => g.draw());
  assert.equal(new Set(d).size, 7);
  assert.deepEqual([...d].sort(), [...TYPES].sort());

  const seq = gm => { const out = []; for (let i = 0; i < 5; i++) { out.push(gm.piece); gm.hardDrop(); } return out; };
  assert.deepEqual(seq(new Game(9)), seq(new Game(9)));
}

// 2) Formula attacco: 1 riga = 1 spazzatura.
assert.deepEqual(GARBAGE, [0, 1, 2, 3, 4]);

// 3) Gravità: livello 1 = 1000ms, decresce col livello.
assert.equal(gravityMs(1), 1000);
assert.ok(gravityMs(5) < gravityMs(2) && gravityMs(2) < gravityMs(1));

// 4) Line clear: riga piena rimossa, conteggio aggiornato.
{
  const g = new Game(1);
  g.board[ROWS - 1] = Array(COLS).fill('I');
  assert.equal(g.clearLines(), 1);
  assert.ok(g.board[ROWS - 1].every(c => !c));
  assert.equal(g.lines, 1);
}

// 5) Spazzatura: spinge lo stack verso l'alto, riga grigia con 1 buco; top-out se supera il tetto.
{
  const g = new Game(2);
  g.board[5][0] = 'T';
  g.addGarbage(2);
  assert.equal(g.board[3][0], 'T'); // 5 - 2 righe di spazzatura
  for (const y of [ROWS - 1, ROWS - 2]) {
    const row = g.board[y];
    assert.equal(row.filter(c => c === null).length, 1);
    assert.ok(row.every(c => c === null || c === 'G'));
  }
  const g2 = new Game(3);
  g2.board[0][0] = 'T';
  g2.addGarbage(1);
  assert.ok(g2.dead);
}

// 6) Wall kick SRS: I verticale attaccata al muro sinistro ruota restando nei confini.
{
  const g = new Game(4);
  g.piece = 'I'; g.rot = 1; g.px = -2; g.py = 0; // rot1: colonna 2 => celle a x=0
  g.rotate(1);
  assert.ok(g.cellsNow().every(([x]) => x >= 0 && x < COLS));
  assert.notEqual(g.rot, 1);
}

// 7) Hard drop: la piece si blocca in fondo e viene stampata in griglia.
{
  const g = new Game(5);
  const filled = g.board.flat().filter(Boolean).length;
  g.hardDrop();
  assert.equal(g.board.flat().filter(Boolean).length - filled, 4);
  assert.ok(!g.dead);
  // ghost: sotto di essa c'è collisione (o fondo)
  const gy = g.ghostY();
  assert.ok(g.collides(g.px, gy + 1, g.rot) || gy + 1 >= ROWS);
}

// 8) Collisione allo spawn => dead.
{
  const g = new Game(6);
  g.piece = 'I'; g.px = 3; g.py = -1; g.rot = 0;
  for (let x = 3; x <= 6; x++) g.board[0][x] = 'G';
  assert.ok(g.collides(g.px, g.py, g.rot));
}

console.log('OK — tutti i test superati');