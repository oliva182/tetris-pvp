# TETRIS PVP · Neon

Tetris versus split-screen per due giocatori offline (ognuno col proprio PC e tastiera).
Le righe completate mandano spazzatura all'avversario; chi va top-out perde.

## Come si gioca

1. Apri il sito, **Crea stanza**: condividi il codice (o il link con `?room=CODICE`).
2. L'avversario apre il link e digita il codice.
3. Comandi: **frecce / WASD** muovi e ruota, **Spazio** salto. Niente pausa: vale fino a top-out.

## Tecnica

- Sito statico single-page (`index.html` + `game.js`), nessun build.
- Collegamento P2P WebRTC via broker pubblico PeerJS (nessun server da gestire).
  Il broker è best-effort: se la stanza non crea, riprova oppure ospita l'host in locale.
- Logica di gioco deterministica (stesso seed sui due client): `node test.mjs`.
- Smoke test browser (due tab): `node test-browser.cjs` (serve playwright + un http server locale).