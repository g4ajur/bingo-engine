import { completedLines, generateBoard, maxNumber, type Board } from './board.js';
import { createRng, hashString } from './random.js';

export interface Player {
  id: string;
  name: string;
  board: Board;
  /** Lines completed so far. */
  lines: number;
  /** Finishing place (1 = first) once the player has enough lines. */
  rank?: number;
  /** Players who leave keep their rank (if any) but are skipped for turns. */
  left?: boolean;
}

export interface Call {
  number: number;
  by: string;
  turn: number;
}

export interface GameState {
  size: number;
  freePercent: number;
  /** Lines a player needs to finish. Default: the board size (five lines on a 5x5 board spell BINGO). */
  linesToWin: number;
  players: Player[];
  calls: Call[];
  /** Id of the player whose turn it is, or null when the game is over. */
  turn: string | null;
  status: 'playing' | 'finished';
  /** End the game as soon as someone finishes. */
  stopAtFirstWinner: boolean;
}

export interface NewGameOptions {
  players: ReadonlyArray<{ id: string; name: string; board?: Board }>;
  size?: number;
  freePercent?: number;
  linesToWin?: number;
  /**
   * Seed for the boards. Each player's board is built from seed + player id,
   * so any client can rebuild any board from the seed alone.
   */
  seed?: number | string;
  /** End the game as soon as the first player finishes. Default false (play on to rank everyone). */
  stopAtFirstWinner?: boolean;
}

export class BingoError extends Error {
  constructor(public code: 'not-your-turn' | 'already-called' | 'out-of-range' | 'game-over' | 'unknown-player', message: string) {
    super(message);
    this.name = 'BingoError';
  }
}

/** Starts a game. Players without their own board get a seeded random one. */
export function newGame(options: NewGameOptions): GameState {
  const size = options.size ?? 5;
  const freePercent = options.freePercent ?? 0;
  if (options.players.length < 1) throw new RangeError('need at least one player');
  const ids = new Set(options.players.map((p) => p.id));
  if (ids.size !== options.players.length) throw new RangeError('player ids must be unique');
  const seed = options.seed ?? Math.floor(Math.random() * 2 ** 32);
  const players: Player[] = options.players.map((p) => ({
    id: p.id,
    name: p.name,
    board: p.board ?? generateBoard({ size, freePercent, rng: createRng(hashString(`${seed}:${p.id}`)) }),
    lines: 0,
  }));
  const state: GameState = {
    size,
    freePercent,
    linesToWin: options.linesToWin ?? size,
    players,
    calls: [],
    turn: players[0].id,
    status: 'playing',
    stopAtFirstWinner: options.stopAtFirstWinner ?? false,
  };
  return state;
}

/** Numbers that can still be called. */
export function remainingNumbers(state: GameState): number[] {
  const called = new Set(state.calls.map((c) => c.number));
  const max = maxNumber(state.size, state.freePercent);
  return Array.from({ length: max }, (_, i) => i + 1).filter((n) => !called.has(n));
}

function nextTurn(players: Player[], current: string): string | null {
  const active = players.filter((p) => !p.left && p.rank === undefined);
  if (active.length === 0) return null;
  const start = players.findIndex((p) => p.id === current);
  for (let step = 1; step <= players.length; step++) {
    const candidate = players[(start + step) % players.length];
    if (!candidate.left && candidate.rank === undefined) return candidate.id;
  }
  return null;
}

/**
 * The player whose turn it is calls a number. Returns a new state (the old one is not changed),
 * so it can be stored as JSON, sent over the network, or used with React's useReducer.
 */
export function callNumber(state: GameState, playerId: string, number: number): GameState {
  if (state.status === 'finished') throw new BingoError('game-over', 'the game is over');
  if (!state.players.some((p) => p.id === playerId)) throw new BingoError('unknown-player', `no player ${playerId}`);
  if (state.turn !== playerId) throw new BingoError('not-your-turn', `it is ${state.turn}'s turn`);
  const max = maxNumber(state.size, state.freePercent);
  if (!Number.isInteger(number) || number < 1 || number > max) throw new BingoError('out-of-range', `numbers run from 1 to ${max}`);
  if (state.calls.some((c) => c.number === number)) throw new BingoError('already-called', `${number} was already called`);

  const calls = [...state.calls, { number, by: playerId, turn: state.calls.length + 1 }];
  const called = calls.map((c) => c.number);
  let nextRank = state.players.filter((p) => p.rank !== undefined).length + 1;
  // Everyone whose board finishes on the same call shares that place.
  const finishingNow = new Set<string>();
  const players = state.players.map((p) => {
    const lines = completedLines(p.board, called).length;
    if (p.rank === undefined && !p.left && lines >= state.linesToWin) finishingNow.add(p.id);
    return { ...p, lines };
  });
  if (finishingNow.size > 0) {
    for (const p of players) if (finishingNow.has(p.id)) p.rank = nextRank;
    nextRank += finishingNow.size;
  }

  const turn = state.stopAtFirstWinner && finishingNow.size > 0 ? null : nextTurn(players, playerId);
  const exhausted = called.length >= max;
  const next: GameState = { ...state, players, calls, turn: exhausted ? null : turn, status: turn === null || exhausted ? 'finished' : 'playing' };
  return next;
}

/** Removes a player from turn order (they quit or dropped). */
export function leaveGame(state: GameState, playerId: string): GameState {
  if (!state.players.some((p) => p.id === playerId)) throw new BingoError('unknown-player', `no player ${playerId}`);
  const players = state.players.map((p) => (p.id === playerId ? { ...p, left: true } : p));
  const turn = state.turn === playerId ? nextTurn(players, playerId) : state.turn;
  return { ...state, players, turn, status: turn === null ? 'finished' : state.status };
}

/** Players sorted by finishing place, then by lines completed. */
export function standings(state: GameState): Player[] {
  return state.players.slice().sort((a, b) => {
    const ra = a.rank ?? Infinity;
    const rb = b.rank ?? Infinity;
    return ra !== rb ? ra - rb : b.lines - a.lines;
  });
}
