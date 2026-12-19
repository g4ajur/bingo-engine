# bingo-engine

A small, framework-free TypeScript engine for number Bingo, the turn-based game where each player fills a grid with the numbers 1 to N, players take turns calling numbers, and the first to complete enough rows, columns or diagonals (five lines spell B-I-N-G-O on a 5x5 board) wins.

It is the game logic behind Bingo Multiplayer ([App Store](https://apps.apple.com/ae/app/bingo-multiplayer/id6838687348), [Google Play](https://play.google.com/store/apps/details?id=ae.aju.bingo), [web](https://bingo.aju.ae)), rewritten as a standalone, tested library so anyone can build their own version for the web, React Native, Capacitor or a server.

- No dependencies, no UI, no network code: plug in React, Vue, PeerJS, Firebase or WebSockets yourself
- Seeded boards: send a seed instead of a whole board, and every client rebuilds the same boards
- Immutable, JSON-serializable state: works with `useReducer`, Redux or a database row
- Free (blank) cells, board sizes from 3x3 to 10x10, shared places for players who finish on the same call
- A simple bot that picks the number closest to completing its lines

## Install

```bash
npm install bingo-engine
```

## Quick start

```ts
import { newGame, callNumber, standings } from 'bingo-engine';

let game = newGame({
  size: 5,
  seed: 'room-1234', // every client that uses this seed gets the same boards
  players: [
    { id: 'p1', name: 'Amal' },
    { id: 'p2', name: 'Bilal' },
  ],
});

game.turn;                         // 'p1'
game = callNumber(game, 'p1', 13); // returns a new state
game = callNumber(game, 'p2', 7);

game.players[0].lines; // lines completed by Amal so far
game.status;           // 'playing' | 'finished'
standings(game);       // players sorted by finishing place
```

`callNumber` throws a `BingoError` with a `code` of `not-your-turn`, `already-called`, `out-of-range`, `game-over` or `unknown-player`, so you can show the right message.

## Boards

```ts
import { generateBoard, boardFromValues, completedLines, progressWord } from 'bingo-engine';

// Random board with 20 percent free cells, reproducible from the seed.
const board = generateBoard({ size: 6, freePercent: 20, seed: 42 });

// A board the player filled in by hand, row by row (0 = free cell).
const mine = boardFromValues([1, 2, 3, 4, 5, 6, 7, 8, 9], 3);

completedLines(mine, [1, 5, 9]); // [{ kind: 'diagonal', index: 0, cells: [0, 4, 8] }]
progressWord(3);                 // 'BIN'
```

## Bots

```ts
import { chooseBotNumber } from 'bingo-engine';

const me = game.players.find((p) => p.id === game.turn)!;
const pick = chooseBotNumber(me.board, game.calls.map((c) => c.number));
game = callNumber(game, me.id, pick!);
```

## Multiplayer

The engine has no network code on purpose. A common setup:

1. The host creates the game with a random `seed` and sends `{ seed, players, size, freePercent }` to everyone.
2. Each client calls `newGame` with the same options and gets identical boards.
3. Each turn, the current player sends only the number. Every client applies `callNumber`, and all states stay in step.

Try a full game between three bots in the terminal:

```bash
npm install
npm run example
```

## Rules this engine uses

- Numbered cells hold each number from 1 to `maxNumber(size, freePercent)` exactly once.
- Free cells count as marked from the start.
- A line is a full row, a full column or one of the two diagonals.
- A player finishes on reaching `linesToWin` lines (default: the board size). Players who finish on the same call share the place.
- Play continues until everyone still in the game has finished or the numbers run out, unless `stopAtFirstWinner` is set.

## Development

```bash
npm install
npm test
npm run build
```

Issues and pull requests are welcome.

## License

MIT
