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
    opponent: opponentOn ? randomSquare(n) : null,
  };
}

export function withOpponent(state: GameState, on: boolean): GameState {
  if (!on) return { ...state, placements: [], opponent: null };
  return { ...state, placements: [], opponent: randomSquare(state.n) };
}

export function rerollOpponent(state: GameState): GameState {
  if (!state.opponent) return { ...state, placements: [] };
  return { ...state, placements: [], opponent: randomSquare(state.n) };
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
  return coveredKeys(state).size === goalSize(state);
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
  if (isWon(state)) return null;
  const occupied = new Set(state.placements.map((square) => squareKey(square)));
  if (state.opponent) occupied.add(squareKey(state.opponent));
  const forbidden = opponentAttackKeys(state);
  const covered = coveredKeys(state);

  if (
    optimalWitness &&
    state.placements.every((square) => witnessHas(optimalWitness, square))
  ) {
    let best: Square | null = null;
    let bestGain = -1;
    for (const square of optimalWitness) {
      if (occupied.has(squareKey(square)) || forbidden.has(squareKey(square))) continue;
      const gain = gainOf(state, square, covered);
      if (gain > bestGain) {
        bestGain = gain;
        best = square;
      }
    }
    if (best && bestGain > 0) return { square: best, fromOptimal: true };
  }

  let best: Square | null = null;
  let bestGain = -1;
  for (let r = 0; r < state.n; r += 1) {
    for (let c = 0; c < state.n; c += 1) {
      const square = { r, c };
      if (occupied.has(squareKey(square)) || forbidden.has(squareKey(square))) continue;
      const gain = gainOf(state, square, covered);
      if (gain > bestGain) {
        bestGain = gain;
        best = square;
      }
    }
  }
  return best ? { square: best, fromOptimal: false } : null;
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
