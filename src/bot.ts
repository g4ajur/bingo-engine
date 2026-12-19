import { allLines, markedCells, type Board } from './board.js';

/**
 * Picks a number for a computer player: the uncalled number on its own board
 * that brings the most lines closest to completion. Ties are broken by `rng`.
 * Simple and fast enough to run on every turn on a phone.
 */
export function chooseBotNumber(board: Board, called: Iterable<number>, rng: () => number = Math.random): number | null {
  const calledSet = new Set(called);
  const marked = markedCells(board, calledSet);
  const lines = allLines(board.size);
  let best: number[] = [];
  let bestScore = -Infinity;
  board.cells.forEach((cell, index) => {
    if (cell.free || calledSet.has(cell.value)) return;
    let score = 0;
    for (const line of lines) {
      if (!line.cells.includes(index)) continue;
      const done = line.cells.filter((i) => marked[i]).length;
      // A line one cell from done is worth far more than a fresh one.
      score += done === board.size - 1 ? 100 : done * done;
    }
    if (score > bestScore) {
      bestScore = score;
      best = [cell.value];
    } else if (score === bestScore) {
      best.push(cell.value);
    }
  });
  if (best.length === 0) return null;
  return best[Math.floor(rng() * best.length)];
}
