// Tetris PvP — logica di gioco pura (nessun DOM). Condivisa da index.html e test.mjs.

export const COLS = 10, ROWS = 20;

// PRNG deterministico: stesso seed => stessa sequenza sui due client.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SHAPES = {
  I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
  J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
  L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
  O: [[1, 1], [1, 1]],
  S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
  T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
  Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
};
export const TYPES = Object.keys(SHAPES);
export const COLORS = {
  I: '#00f0ff', J: '#4d7cff', L: '#ff9f1c', O: '#ffe600',
  S: '#39ff14', T: '#c026d3', Z: '#ff2d55', G: '#7c8698',
};

function rotateCW(m) {
  const N = m.length;
  const r = Array.from({ length: N }, () => Array(N).fill(0));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (m[y][x]) r[x][N - 1 - y] = 1;
  return r;
}

// ROT[type][rot] = matrice (rot 0..3, CW). Precomputata una volta.
export const ROT = {};
for (const t of TYPES) {
  ROT[t] = [SHAPES[t]];
  for (let i = 1; i < 4; i++) ROT[t].push(rotateCW(ROT[t][i - 1]));
}

// Wall kicks SRS (convenzione y verso l'alto; il Game inverte y).
const K_JLSTZ = {
  '01': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '10': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '12': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '21': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '23': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '32': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '30': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '03': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
};
const K_I = {
  '01': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '10': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '12': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  '21': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '23': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '32': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '30': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '03': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
};

// Collisione pura (serve anche a ghostYOf sulle snapshot di rete).
export function collidesAt(v, px, py, rot) {
  const m = ROT[v.piece][rot];
  for (let y = 0; y < m.length; y++) for (let x = 0; x < m.length; x++) {
    if (!m[y][x]) continue;
    const bx = px + x, by = py + y;
    if (bx < 0 || bx >= COLS || by >= ROWS) return true;
    if (by >= 0 && v.board[by][bx]) return true;
  }
  return false;
}

export function ghostYOf(v) {
  let y = v.py;
  while (!collidesAt(v, v.px, y + 1, v.rot)) y++;
  return y;
}

// Righe spazzatura inviate: 1:1 con quelle cancellate (richiesta oliva: il single deve sparare).
export const GARBAGE = [0, 1, 2, 3, 4];

// Gravità alla Tetris Company: ms per cella in base al livello.
export function gravityMs(level) {
  const l = Math.min(level, 15);
  return 1000 * Math.pow(0.8 - (l - 1) * 0.007, l - 1);
}

export class Game {
  constructor(seed) {
    this.rng = mulberry32(seed);            // sacca di 7 (stessa sequenza sui due client)
    this.grng = mulberry32((seed ^ 0x9E3779B9) >>> 0); // buchi della spazzatura (locali)
    this.reset();
  }

  reset() {
    this.board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    this.bag = [];
    this.acc = 0;
    this.soft = false;
    this.lines = 0;
    this.dead = false;
    this.next = this.draw();
    this.spawn();
  }

  draw() {
    if (!this.bag.length) {
      this.bag = TYPES.slice();
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    return this.bag.pop();
  }

  spawn() {
    this.piece = this.next;
    this.next = this.draw();
    this.rot = 0;
    this.px = this.piece === 'O' ? 4 : 3;
    this.py = this.piece === 'I' ? -1 : 0;
    if (this.collides(this.px, this.py, this.rot)) this.dead = true;
  }

  collides(px, py, rot) { return collidesAt(this, px, py, rot); }

  snapshot() {
    return {
      board: this.board.map(r => r.slice()),
      lines: this.lines, dead: this.dead,
      piece: this.piece, px: this.px, py: this.py, rot: this.rot, next: this.next,
    };
  }

  cellsNow() {
    const m = ROT[this.piece][this.rot], out = [];
    for (let y = 0; y < m.length; y++) for (let x = 0; x < m.length; x++)
      if (m[y][x]) out.push([this.px + x, this.py + y]);
    return out;
  }

  move(dx) {
    if (!this.dead && !this.collides(this.px + dx, this.py, this.rot)) this.px += dx;
  }

  rotate(dir) {
    if (this.dead || this.piece === 'O') return;
    const nr = (this.rot + dir + 4) % 4;
    const kicks = this.piece === 'I' ? K_I : K_JLSTZ;
    for (const [dx, dy] of kicks[`${this.rot}${nr}`]) {
      if (!this.collides(this.px + dx, this.py - dy, nr)) {
        this.px += dx; this.py -= dy; this.rot = nr;
        return;
      }
    }
  }

  ghostY() {
    let y = this.py;
    while (!this.collides(this.px, y + 1, this.rot)) y++;
    return y;
  }

  hardDrop() {
    if (this.dead) return 0;
    this.py = this.ghostY();
    return this.lock();
  }

  lock() {
    let above = false;
    for (const [x, y] of this.cellsNow()) {
      if (y < 0) { above = true; continue; }
      this.board[y][x] = this.piece;
    }
    const n = this.clearLines();
    if (above) this.dead = true;
    else this.spawn();
    return n;
  }

  clearLines() {
    let n = 0;
    for (let y = ROWS - 1; y >= 0; y--) {
      if (this.board[y].every(c => c)) {
        this.board.splice(y, 1);
        this.board.unshift(Array(COLS).fill(null));
        n++;
      }
    }
    this.lines += n;
    return n;
  }

  // Spazzatura: n righe grigie dal basso (1 buco casuale ognuna).
  addGarbage(n) {
    for (let i = 0; i < n; i++) {
      if (this.board[0].some(c => c)) { this.dead = true; return; }
      this.board.shift();
      const hole = Math.floor(this.grng() * COLS);
      this.board.push(Array.from({ length: COLS }, (_, x) => (x === hole ? null : 'G')));
    }
  }

  level() { return Math.min(15, Math.floor(this.lines / 10) + 1); }

  applyInput(k, v) {
    if (this.dead) return;
    if (k === 'left') this.move(-1);
    else if (k === 'right') this.move(1);
    else if (k === 'cw') this.rotate(1);
    else if (k === 'ccw') this.rotate(-1);
    else if (k === 'hard') this.hardDrop();
    else if (k === 'soft') this.soft = !!v;
  }

  // Un passo di gravità; restituisce le righe cancellate al lock (0 se nessuna).
  tick(dt) {
    if (this.dead) return 0;
    this.acc += dt;
    const iv = gravityMs(this.level()) / (this.soft ? 20 : 1);
    let n = 0;
    while (this.acc >= iv && !this.dead) {
      this.acc -= iv;
      if (!this.collides(this.px, this.py + 1, this.rot)) this.py++;
      else n += this.lock();
    }
    return n;
  }
}