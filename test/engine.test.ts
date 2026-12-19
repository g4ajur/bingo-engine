import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BingoError, allLines, boardFromValues, callNumber, chooseBotNumber, completedLines, createRng, freeCellCount,
  generateBoard, leaveGame, maxNumber, newGame, progressWord, remainingNumbers, standings,
} from '../src/index.js';

test('seeded random is reproducible', () => {
  const a = createRng('room-42');
  const b = createRng('room-42');
  const seqA = [a(), a(), a()];
  assert.deepEqual(seqA, [b(), b(), b()]);
  assert.ok(seqA.every((x) => x >= 0 && x < 1));
  assert.notDeepEqual(seqA, [createRng('room-43')(), 0, 0].slice(0, 3));
});

test('boards hold each number once and respect free cells', () => {
  for (const size of [3, 5, 6, 8]) {
    for (const freePercent of [0, 20, 40]) {
      const board = generateBoard({ size, freePercent, seed: `${size}-${freePercent}` });
      const free = board.cells.filter((c) => c.free).length;
      assert.equal(free, freeCellCount(size, freePercent));
      const numbers = board.cells.filter((c) => !c.free).map((c) => c.value).sort((x, y) => x - y);
      assert.deepEqual(numbers, Array.from({ length: maxNumber(size, freePercent) }, (_, i) => i + 1));
    }
  }
  assert.deepEqual(generateBoard({ seed: 7 }), generateBoard({ seed: 7 }));
  assert.equal(freeCellCount(5, 99), 10, 'capped at 40 percent');
  assert.throws(() => generateBoard({ size: 2 }));
});

test('lines and progress', () => {
  assert.equal(allLines(5).length, 12);
  // 1 2 3
  // 4 5 6
  // 7 8 9
  const board = boardFromValues([1, 2, 3, 4, 5, 6, 7, 8, 9], 3);
  assert.equal(completedLines(board, [1, 2]).length, 0);
  assert.deepEqual(completedLines(board, [1, 2, 3]).map((l) => l.kind), ['row']);
  const lines = completedLines(board, [1, 5, 9, 3, 7]);
  assert.deepEqual(lines.map((l) => `${l.kind}${l.index}`), ['diagonal0', 'diagonal1']);
  assert.equal(progressWord(3), 'BIN');
  assert.equal(progressWord(7), 'BINGO');
  assert.throws(() => boardFromValues([1, 1, 3, 4, 5, 6, 7, 8, 9], 3));
});

test('free cells count as marked', () => {
  const board = boardFromValues([0, 1, 2, 3, 4, 5, 6, 7, 8], 3);
  assert.deepEqual(completedLines(board, [1, 2]).map((l) => `${l.kind}${l.index}`), ['row0']);
});

test('a two-player game runs turns, ranks and ends', () => {
  const a = boardFromValues([1, 2, 3, 4, 5, 6, 7, 8, 9], 3);
  const b = boardFromValues([9, 8, 7, 6, 5, 4, 3, 2, 1], 3);
  let game = newGame({ size: 3, players: [{ id: 'a', name: 'Aisha', board: a }, { id: 'b', name: 'Ben', board: b }] });
  assert.equal(game.turn, 'a');
  assert.throws(() => callNumber(game, 'b', 1), (e: unknown) => e instanceof BingoError && e.code === 'not-your-turn');
  const before = JSON.stringify(game);
  game = callNumber(game, 'a', 1);
  assert.equal(JSON.stringify(newGame({ size: 3, players: [{ id: 'a', name: 'Aisha', board: a }, { id: 'b', name: 'Ben', board: b }] })), before, 'state is not mutated');
  assert.throws(() => callNumber(game, 'b', 1), (e: unknown) => e instanceof BingoError && e.code === 'already-called');
  assert.throws(() => callNumber(game, 'b', 10), (e: unknown) => e instanceof BingoError && e.code === 'out-of-range');
  for (const [who, n] of [['b', 2], ['a', 3], ['b', 5], ['a', 7], ['b', 9]] as const) game = callNumber(game, who, n);
  // Aisha: row 0 and both diagonals = 3 lines. Ben's board is the mirror image, so he finishes on the same call.
  assert.equal(game.status, 'finished');
  assert.deepEqual(standings(game).map((p) => [p.id, p.rank]), [['a', 1], ['b', 1]], 'same call, shared place');
  assert.throws(() => callNumber(game, 'b', 6), (e: unknown) => e instanceof BingoError && e.code === 'game-over');
});

test('players who finish or leave are skipped', () => {
  let game = newGame({ size: 3, seed: 'abc', players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }] });
  game = leaveGame(game, 'b');
  game = callNumber(game, 'a', remainingNumbers(game)[0]);
  assert.equal(game.turn, 'c');
  assert.equal(remainingNumbers(game).length, 8);
});

test('seeded games give every client the same boards', () => {
  const opts = { seed: 'room-7', players: [{ id: 'host', name: 'H' }, { id: 'guest', name: 'G' }] };
  const one = newGame(opts);
  const two = newGame(opts);
  assert.deepEqual(one.players.map((p) => p.board), two.players.map((p) => p.board));
  assert.notDeepEqual(one.players[0].board, one.players[1].board);
});

test('stopAtFirstWinner ends the game at the first finisher', () => {
  const a = boardFromValues([1, 2, 3, 4, 5, 6, 7, 8, 9], 3);
  const b = boardFromValues([1, 4, 7, 2, 5, 8, 3, 6, 9], 3);
  let game = newGame({ size: 3, linesToWin: 1, stopAtFirstWinner: true, players: [{ id: 'a', name: 'A', board: a }, { id: 'b', name: 'B', board: b }] });
  game = callNumber(game, 'a', 1);
  game = callNumber(game, 'b', 2);
  game = callNumber(game, 'a', 3);
  assert.equal(game.status, 'finished');
  assert.equal(game.turn, null);
  assert.equal(standings(game)[0].id, 'a');
  assert.deepEqual(JSON.parse(JSON.stringify(game)), game, 'state survives JSON');
});

test('bot completes a nearly finished line', () => {
  const board = boardFromValues([1, 2, 3, 4, 5, 6, 7, 8, 9], 3);
  assert.equal(chooseBotNumber(board, [1, 2], createRng(1)), 3);
  assert.equal(chooseBotNumber(board, [1, 2, 3, 4, 5, 6, 7, 8, 9]), null);
});

test('a full bot-only game always ends', () => {
  let game = newGame({ size: 5, seed: 99, players: [1, 2, 3, 4].map((i) => ({ id: `bot${i}`, name: `Bot ${i}` })) });
  const rng = createRng(5);
  let guard = 0;
  while (game.status === 'playing' && guard++ < 100) {
    const me = game.players.find((p) => p.id === game.turn)!;
    const n = chooseBotNumber(me.board, game.calls.map((c) => c.number), rng)!;
    game = callNumber(game, me.id, n);
  }
  assert.equal(game.status, 'finished');
  assert.ok(game.players.every((p) => p.rank !== undefined || p.lines < game.linesToWin));
});
