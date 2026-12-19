import { createRng, shuffle, type Rng } from './random.js';

export interface Cell {
  /** Number on the cell, or 0 for a free (blank) cell. */
  value: number;
  /** Free cells count as marked from the start. */
  free: boolean;
}

export interface Board {
  size: number;
  /** Row-major list of size * size cells. */
  cells: Cell[];
}

export interface BoardOptions {
  /** Side length of the square board. 3 to 10. Default 5. */
  size?: number;
  /**
   * Share of cells that are free, from 0 to 40 percent. Free cells make games
   * shorter on big boards. Default 0.
   */
  freePercent?: number;
  /** Seed for a reproducible board. Ignored when `rng` is given. */
  seed?: number | string;
  rng?: Rng;
}

export type LineKind = 'row' | 'column' | 'diagonal';

export interface Line {
  kind: LineKind;
  /** Row or column index; 0 for the main diagonal and 1 for the anti-diagonal. */
  index: number;
  /** Cell indexes that make up the line. */
  cells: number[];
}

function checkSize(size: number): void {
  if (!Number.isInteger(size) || size < 3 || size > 10) throw new RangeError('size must be an integer from 3 to 10');
}

/** Number of free cells for a board size and free percentage. */
export function freeCellCount(size: number, freePercent = 0): number {
  checkSize(size);
  const p = Math.min(40, Math.max(0, freePercent));
  return Math.floor(size * size * (p / 100));
}

/** Highest number that appears on a board (and in the game): numbered cells run 1..max. */
export function maxNumber(size: number, freePercent = 0): number {
  return size * size - freeCellCount(size, freePercent);
}

/**
 * Builds a board holding each number from 1 to `maxNumber` exactly once,
 * in random positions, with free cells placed at random.
 */
export function generateBoard(options: BoardOptions = {}): Board {
  const size = options.size ?? 5;
  const free = freeCellCount(size, options.freePercent);
  const rng = options.rng ?? (options.seed !== undefined ? createRng(options.seed) : Math.random);
  const total = size * size;
  const freeIndexes = new Set(shuffle([...Array(total).keys()], rng).slice(0, free));
  const numbers = shuffle(Array.from({ length: total - free }, (_, i) => i + 1), rng);
  let n = 0;
  const cells: Cell[] = [];
  for (let i = 0; i < total; i++) {
    cells.push(freeIndexes.has(i) ? { value: 0, free: true } : { value: numbers[n++], free: false });
  }
  return { size, cells };
}

/**
 * Builds a board from numbers a player placed by hand (row by row, 0 for a free cell).
 * Throws if the numbers are not each of 1..max exactly once.
 */
export function boardFromValues(values: readonly number[], size: number): Board {
  checkSize(size);
  if (values.length !== size * size) throw new RangeError(`expected ${size * size} values`);
  const numbers = values.filter((v) => v !== 0);
  const max = numbers.length;
  const seen = new Set(numbers);
  if (seen.size !== max || numbers.some((v) => !Number.isInteger(v) || v < 1 || v > max)) {
    throw new RangeError(`numbers must be 1..${max}, each once`);
  }
  return { size, cells: values.map((v) => ({ value: v, free: v === 0 })) };
}

/** All lines of a board: every row, every column and both diagonals. */
export function allLines(size: number): Line[] {
  checkSize(size);
  const lines: Line[] = [];
  for (let r = 0; r < size; r++) lines.push({ kind: 'row', index: r, cells: [...Array(size).keys()].map((c) => r * size + c) });
  for (let c = 0; c < size; c++) lines.push({ kind: 'column', index: c, cells: [...Array(size).keys()].map((r) => r * size + c) });
  lines.push({ kind: 'diagonal', index: 0, cells: [...Array(size).keys()].map((i) => i * size + i) });
  lines.push({ kind: 'diagonal', index: 1, cells: [...Array(size).keys()].map((i) => i * size + (size - 1 - i)) });
  return lines;
}

/** Whether each cell counts as marked, given the numbers called so far. */
export function markedCells(board: Board, called: Iterable<number>): boolean[] {
  const set = new Set(called);
  return board.cells.map((cell) => cell.free || set.has(cell.value));
}

/** Lines fully marked by the numbers called so far. */
export function completedLines(board: Board, called: Iterable<number>): Line[] {
  const marked = markedCells(board, called);
  return allLines(board.size).filter((line) => line.cells.every((i) => marked[i]));
}

/**
 * Letters earned so far, one per completed line, spelling the word
 * (B, BI, BIN...). Boards bigger than the word repeat its last letter count.
 */
export function progressWord(lines: number, word = 'BINGO'): string {
  return word.slice(0, Math.min(lines, word.length));
}
