// Plays a 5x5 game between three bots in the terminal: npm run example
import { callNumber, chooseBotNumber, createRng, markedCells, newGame, progressWord, standings } from '../src/index.js';

let game = newGame({ size: 5, seed: 'demo', players: [{ id: 'a', name: 'Amal' }, { id: 'b', name: 'Bilal' }, { id: 'c', name: 'Chitra' }] });
const rng = createRng('demo-bots');

while (game.status === 'playing') {
  const me = game.players.find((p) => p.id === game.turn)!;
  const n = chooseBotNumber(me.board, game.calls.map((c) => c.number), rng)!;
  game = callNumber(game, me.id, n);
  console.log(`${me.name} calls ${n}`);
}

for (const p of standings(game)) {
  const marks = markedCells(p.board, game.calls.map((c) => c.number));
  console.log(`\n${p.rank ? `#${p.rank}` : '--'} ${p.name}  ${progressWord(p.lines)} (${p.lines} lines)`);
  for (let r = 0; r < game.size; r++) {
    const row = p.board.cells.slice(r * game.size, (r + 1) * game.size)
      .map((c, i) => (marks[r * game.size + i] ? `[${String(c.value).padStart(2)}]` : ` ${String(c.value).padStart(2)} `));
    console.log(row.join(''));
  }
}
