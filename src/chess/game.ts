import { attackSquares, coveredByPiece, coveredKeySet } from "./reachability";
import {
  type PieceKind,
  type Square,
  squareKey,
} from "./types";

export type GameState = {
  n: number;
  piece: PieceKind;
  placements: Square[];
  /** Occupied by the opponent. That square is not part of the goal. */
  opponent: Square | null;
};

export function randomSquare(n: number, avoid: readonly Square[] = []): Square {
  const taken = new Set(avoid.map((square) => squareKey(square)));
  const open: Square[] = [];
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      const square = { r, c };
      if (!taken.has(squareKey(square))) open.push(square);
    }
  }
  const choice = open[Math.floor(Math.random() * open.length)] ?? { r: 0, c: 0 };
  return choice;
}

export function emptyGame(n: number, piece: PieceKind, opponentOn = false): GameState {
  return {
    n,
    piece,
    placements: [],
    opponent: opponentOn ? chooseOpponentSquare(n, piece) : null,
  };
}

export function withOpponent(state: GameState, on: boolean): GameState {
  if (!on) return { ...state, placements: [], opponent: null };
  return { ...state, placements: [], opponent: chooseOpponentSquare(state.n, state.piece) };
}

export function rerollOpponent(state: GameState): GameState {
  if (!state.opponent) return { ...state, placements: [] };
  return { ...state, placements: [], opponent: chooseOpponentSquare(state.n, state.piece) };
}

/**
 * Pick an opponent square that leaves every goal square coverable, when one
 * exists. Blocking is included: a line stops at the opponent. If every square
 * leaves something uncoverable, the square that leaves the fewest is used.
 */
export function chooseOpponentSquare(
  n: number,
  piece: PieceKind,
  random: () => number = Math.random,
): Square {
  const squares: Square[] = [];
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) squares.push({ r, c });
  }
  for (let i = squares.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const swap = squares[i]!;
    squares[i] = squares[j]!;
    squares[j] = swap;
  }
  let best = squares[0] ?? { r: 0, c: 0 };
  let bestLeft = Number.POSITIVE_INFINITY;
  for (const square of squares) {
    const left = uncoverableCount({ n, piece, placements: [], opponent: square });
    if (left === 0) return square;
    if (left < bestLeft) {
      bestLeft = left;
      best = square;
    }
  }
  return best;
}

export function isOccupied(state: GameState, square: Square): boolean {
  const key = squareKey(square);
  if (state.opponent && squareKey(state.opponent) === key) return true;
  return state.placements.some((placed) => squareKey(placed) === key);
}

/** Squares the opponent currently attacks. Player pieces block those lines too. */
export function opponentAttackKeys(state: GameState): Set<string> {
  if (!state.opponent) return new Set();
  const occupied = new Set(state.placements.map((square) => squareKey(square)));
  occupied.add(squareKey(state.opponent));
  const keys = new Set<string>();
  for (const square of attackSquares(state.piece, state.opponent, state.n, occupied)) {
    keys.add(squareKey(square));
  }
  return keys;
}

export function place(state: GameState, square: Square): GameState {
  if (!onBoard(square, state.n) || isOccupied(state, square)) return state;
  if (opponentAttackKeys(state).has(squareKey(square))) return state;
  return { ...state, placements: [...state.placements, square] };
}

export function undo(state: GameState): GameState {
  if (state.placements.length === 0) return state;
  return { ...state, placements: state.placements.slice(0, -1) };
}

export function resetPlacements(state: GameState): GameState {
  if (state.placements.length === 0) return state;
  return { ...state, placements: [] };
}

function blockersOf(state: GameState): Square[] {
  return state.opponent ? [state.opponent] : [];
}

export function goalSize(state: GameState): number {
  return state.n * state.n - (state.opponent ? 1 : 0);
}

export function coveredKeys(state: GameState): Set<string> {
  const covered = coveredKeySet(state.piece, state.placements, state.n, blockersOf(state));
  if (state.opponent) covered.delete(squareKey(state.opponent));
  return covered;
}

export function isWon(state: GameState): boolean {
  return openCount(state) === 0;
}

export function openCount(state: GameState): number {
  return goalSize(state) - coveredKeys(state).size;
}

/** Goal squares that are not covered yet. */
export function openKeySet(state: GameState): Set<string> {
  const covered = coveredKeys(state);
  const open = new Set<string>();
  const opponentKey = state.opponent ? squareKey(state.opponent) : null;
  for (let r = 0; r < state.n; r += 1) {
    for (let c = 0; c < state.n; c += 1) {
      const key = squareKey({ r, c });
      if (key === opponentKey || covered.has(key)) continue;
      open.add(key);
    }
  }
  return open;
}

/**
 * True when open squares remain and no legal placement covers any of them.
 * Lines stop at pieces already on the board, including the opponent.
 * A stuck board is not a win.
 */
export function isStuck(state: GameState): boolean {
  const open = openKeySet(state);
  if (open.size === 0) return false;
  return !legalSquares(state).some((square) => coversOpen(state, square, open));
}

/**
 * Goal squares that no single legal placement can cover, with current
 * blockers. Later pieces can only block more lines, and a player piece cannot
 * be placed on a square the opponent attacks, so these stay uncoverable.
 */
export function uncoverableCount(state: GameState): number {
  const open = openKeySet(state);
  if (open.size === 0) return 0;
  for (const square of legalSquares(state)) {
    for (const key of coverageKeys(state, square)) {
      open.delete(key);
      if (open.size === 0) return 0;
    }
  }
  return open.size;
}

export function squaresCoveredBy(
  state: GameState,
  placementIndex: number,
): Square[] {
  const from = state.placements[placementIndex];
  if (!from) return [];
  const occupied = new Set(state.placements.map((square) => squareKey(square)));
  if (state.opponent) occupied.add(squareKey(state.opponent));
  return coveredByPiece(state.piece, from, state.n, occupied);
}

/** Placed pieces whose own coverage includes this square under the active rules. */
export function piecesCovering(state: GameState, square: Square): number[] {
  const key = squareKey(square);
  const indexes: number[] = [];
  for (let i = 0; i < state.placements.length; i += 1) {
    const covered = squaresCoveredBy(state, i);
    if (covered.some((candidate) => squareKey(candidate) === key)) indexes.push(i);
  }
  return indexes;
}

export type Hint = {
  square: Square;
  /** True when the square comes from a proven optimal witness compatible with the current pieces. */
  fromOptimal: boolean;
};

/**
 * Suggest one empty square. Prefers a proven witness when every piece already
 * placed belongs to that witness; otherwise the empty square covering the most
 * new squares.
 */
export function hint(
  state: GameState,
  optimalWitness: readonly Square[] | null,
): Hint | null {
  if (isWon(state) || isStuck(state)) return null;
  const covered = coveredKeys(state);
  const open = openKeySet(state);
  const legal = legalSquares(state);

  if (
    optimalWitness &&
    state.placements.every((square) => witnessHas(optimalWitness, square))
  ) {
    let best: Square | null = null;
    let bestGain = -1;
    for (const square of optimalWitness) {
      if (!legal.some((item) => item.r === square.r && item.c === square.c)) continue;
      if (!coversOpen(state, square, open)) continue;
      const gain = gainOf(state, square, covered);
      if (gain > bestGain) {
        bestGain = gain;
        best = square;
      }
    }
    if (best) return { square: best, fromOptimal: true };
  }

  let best: Square | null = null;
  let bestGain = Number.NEGATIVE_INFINITY;
  for (const square of legal) {
    if (!coversOpen(state, square, open)) continue;
    const gain = gainOf(state, square, covered);
    if (gain > bestGain) {
      bestGain = gain;
      best = square;
    }
  }
  return best ? { square: best, fromOptimal: false } : null;
}

function legalSquares(state: GameState): Square[] {
  const occupied = new Set(state.placements.map((square) => squareKey(square)));
  if (state.opponent) occupied.add(squareKey(state.opponent));
  const forbidden = opponentAttackKeys(state);
  const squares: Square[] = [];
  for (let r = 0; r < state.n; r += 1) {
    for (let c = 0; c < state.n; c += 1) {
      const key = squareKey({ r, c });
      if (occupied.has(key) || forbidden.has(key)) continue;
      squares.push({ r, c });
    }
  }
  return squares;
}

/** Squares the piece on `square` would cover, including its own square. */
function coverageKeys(state: GameState, square: Square): Set<string> {
  const occupied = new Set(state.placements.map((item) => squareKey(item)));
  occupied.add(squareKey(square));
  if (state.opponent) occupied.add(squareKey(state.opponent));
  const keys = new Set<string>();
  for (const covered of coveredByPiece(state.piece, square, state.n, occupied)) {
    keys.add(squareKey(covered));
  }
  if (state.opponent) keys.delete(squareKey(state.opponent));
  return keys;
}

function coversOpen(state: GameState, square: Square, open: Set<string>): boolean {
  for (const key of coverageKeys(state, square)) {
    if (open.has(key)) return true;
  }
  return false;
}

function gainOf(state: GameState, square: Square, covered: Set<string>): number {
  const next = coveredKeySet(
    state.piece,
    [...state.placements, square],
    state.n,
    blockersOf(state),
  );
  if (state.opponent) next.delete(squareKey(state.opponent));
  return next.size - covered.size;
}

function witnessHas(witness: readonly Square[], square: Square): boolean {
  return witness.some((item) => item.r === square.r && item.c === square.c);
}

function onBoard(square: Square, n: number): boolean {
  return (
    Number.isInteger(square.r) &&
    Number.isInteger(square.c) &&
    square.r >= 0 &&
    square.c >= 0 &&
    square.r < n &&
    square.c < n
  );
}
