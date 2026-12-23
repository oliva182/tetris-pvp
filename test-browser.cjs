// Smoke test browser: host + guest su due tab, connessione via broker PeerJS, input, screenshot.
const { chromium } = require('playwright');
const path = process.env.EXE_PATH;

const URL = 'http://127.0.0.1:8123/';
const errors = [];

(async () => {
  const browser = await chromium.launch({ executablePath: path });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const hook = p => {
    p.on('pageerror', e => errors.push('pageerror: ' + e.message));
    p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  };

  const p1 = await ctx.newPage(); hook(p1);
  await p1.goto(URL);
  await p1.click('#btnHost');
  await p1.waitForFunction(() => document.getElementById('roomCode').textContent.length === 5, null, { timeout: 15000 });
  const code = await p1.textContent('#roomCode');
  console.log('stanza:', code);

  const p2 = await ctx.newPage(); hook(p2);
  await p2.goto(URL + '?room=' + code);
  await p2.click('#btnJoin');
  await p2.waitForFunction(() => !document.getElementById('game').hidden, null, { timeout: 15000 });
  await p1.waitForFunction(() => !document.getElementById('game').hidden, null, { timeout: 15000 });
  // countdown 3-2-1-VIA ~2.6s + 0.5s
  await p1.waitForFunction(() => window.__pvp.state === 'playing', null, { timeout: 10000 });
  await p2.waitForFunction(() => window.__pvp.state === 'playing', null, { timeout: 10000 });
  console.log('partita iniziata su entrambi i tab');

  for (const p of [p1, p2]) {
    await p.keyboard.down('ArrowLeft'); await p.waitForTimeout(150); await p.keyboard.up('ArrowLeft');
    await p.keyboard.press('ArrowUp');
    await p.keyboard.down('Space'); await p.waitForTimeout(120); await p.keyboard.up('Space');
    await p.waitForTimeout(300);
  }
  await p1.screenshot({ path: 'shot-p1.png' });
  await p2.screenshot({ path: 'shot-p2.png' });

  const st1 = await p1.evaluate(() => window.__pvp.state);
  const st2 = await p2.evaluate(() => window.__pvp.state);
  console.log('stato:', st1, st2);

  // sincronia: la vista remota di p1 su p2 deve coincidere col board reale di p1
  await p1.waitForTimeout(600);
  const b1 = await p1.evaluate(() => window.__pvp.local.board);
  const b2 = await p2.evaluate(() => window.__pvp.remote.board);
  const sync = JSON.stringify(b1) === JSON.stringify(b2);
  console.log('board sincronizzati:', sync);
  if (!sync) process.exitCode = 1;

  // spazzatura: p1 invia un clear da 4 righe, p2 deve ricevertela sul PROPRIO campo
  await p1.evaluate(() => window.__pvp.sendClear(4));
  await p2.waitForFunction(() => window.__pvp.local.board[19].filter(c => c === 'G').length === 9,
    null, { timeout: 5000 });
  const flash = await p1.evaluate(() => document.getElementById('out2').classList.contains('show'));
  console.log('spazzatura arrivata su p2:', true, '| flash invio su p1:', flash);

  await browser.close();
  const real = errors.filter(e => !/favicon|fonts\.g/i.test(e));
  if (real.length) { console.log('ERRORI JS:', real); process.exit(1); }
  if (st1 !== 'playing' || st2 !== 'playing') { console.log('STATO INATESO'); process.exit(1); }
  console.log('PASS — nessun errore JS, partita viva su entrambi i tab');
})().catch(e => { console.error('FAIL:', e.message); process.exit(1); });