import { coveredByPiece, coveredKeySet } from "./reachability";
import {
  type PieceKind,
  type Square,
  squareKey,
} from "./types";

export type GameState = {
  n: number;
  piece: PieceKind;
  blocking: boolean;
  placements: Square[];
};

export function emptyGame(n: number, piece: PieceKind, blocking: boolean): GameState {
  return { n, piece, blocking, placements: [] };
}

export function isOccupied(state: GameState, square: Square): boolean {
  const key = squareKey(square);
  return state.placements.some((placed) => squareKey(placed) === key);
}

export function place(state: GameState, square: Square): GameState {
  if (!onBoard(square, state.n) || isOccupied(state, square)) return state;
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

export function coveredKeys(state: GameState): Set<string> {
  return coveredKeySet(state.piece, state.placements, state.n, state.blocking);
}

export function isWon(state: GameState): boolean {
  return coveredKeys(state).size === state.n * state.n;
}

export function squaresCoveredBy(
  state: GameState,
  placementIndex: number,
): Square[] {
  const from = state.placements[placementIndex];
  if (!from) return [];
  const occupied = state.blocking
    ? new Set(state.placements.map((square) => squareKey(square)))
    : null;
  return coveredByPiece(state.piece, from, state.n, state.blocking, occupied);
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
  const covered = coveredKeys(state);

  if (
    optimalWitness &&
    state.placements.every((square) => witnessHas(optimalWitness, square))
  ) {
    let best: Square | null = null;
    let bestGain = -1;
    for (const square of optimalWitness) {
      if (occupied.has(squareKey(square))) continue;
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
      if (occupied.has(squareKey(square))) continue;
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
    state.blocking,
  );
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
