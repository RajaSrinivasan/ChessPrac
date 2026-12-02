import {
  type PieceKind,
  type Square,
  indexOf,
  squareFromIndex,
  squareKey,
} from "./types";

const KNIGHT_DELTAS: readonly (readonly [number, number])[] = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

const SLIDE_ORTHO: readonly (readonly [number, number])[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const SLIDE_DIAG: readonly (readonly [number, number])[] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

export function isSlider(piece: PieceKind): boolean {
  return piece === "rook" || piece === "bishop" || piece === "queen";
}

function onBoard(r: number, c: number, n: number): boolean {
  return r >= 0 && c >= 0 && r < n && c < n;
}

/**
 * Squares a piece attacks from `from`, not including the square it stands on.
 *
 * A rook, bishop, or queen includes the first occupied square on a line and
 * stops there. Knights jump, so other pieces do not block them.
 */
export function attackSquares(
  piece: PieceKind,
  from: Square,
  n: number,
  occupied: ReadonlySet<string> | null = null,
): Square[] {
  const out: Square[] = [];
  const block = isSlider(piece) && occupied != null;

  const pushRay = (dr: number, dc: number): void => {
    let r = from.r + dr;
    let c = from.c + dc;
    while (onBoard(r, c, n)) {
      out.push({ r, c });
      if (block && occupied.has(squareKey({ r, c }))) break;
      r += dr;
      c += dc;
    }
  };

  const pushLeaps = (deltas: readonly (readonly [number, number])[]): void => {
    for (const [dr, dc] of deltas) {
      const r = from.r + dr;
      const c = from.c + dc;
      if (onBoard(r, c, n)) out.push({ r, c });
    }
  };

  switch (piece) {
    case "rook":
      for (const [dr, dc] of SLIDE_ORTHO) pushRay(dr, dc);
      break;
    case "bishop":
      for (const [dr, dc] of SLIDE_DIAG) pushRay(dr, dc);
      break;
    case "queen":
      for (const [dr, dc] of SLIDE_ORTHO) pushRay(dr, dc);
      for (const [dr, dc] of SLIDE_DIAG) pushRay(dr, dc);
      break;
    case "knight":
      pushLeaps(KNIGHT_DELTAS);
      break;
    default: {
      const _exhaustive: never = piece;
      return _exhaustive;
    }
  }

  return out;
}

/** The occupied square plus every square the piece attacks. */
export function coveredByPiece(
  piece: PieceKind,
  from: Square,
  n: number,
  occupied: ReadonlySet<string> | null = null,
): Square[] {
  return [from, ...attackSquares(piece, from, n, occupied)];
}

export function occupiedSet(placements: readonly Square[]): Set<string> {
  const set = new Set<string>();
  for (const square of placements) set.add(squareKey(square));
  return set;
}

/**
 * Union of squares visited by the placed pieces. `blockers` are occupied
 * squares that stop lines but do not themselves attack (the opponent piece).
 */
export function coveredByPlacements(
  piece: PieceKind,
  placements: readonly Square[],
  n: number,
  blockers: readonly Square[] = [],
): Square[] {
  const occupied = occupiedSet([...placements, ...blockers]);
  const seen = new Set<string>();
  const out: Square[] = [];
  for (const from of placements) {
    for (const square of coveredByPiece(piece, from, n, occupied)) {
      const key = squareKey(square);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(square);
    }
  }
  return out;
}

export function coveredKeySet(
  piece: PieceKind,
  placements: readonly Square[],
  n: number,
  blockers: readonly Square[] = [],
): Set<string> {
  const occupied = occupiedSet([...placements, ...blockers]);
  const seen = new Set<string>();
  for (const from of placements) {
    for (const square of coveredByPiece(piece, from, n, occupied)) {
      seen.add(squareKey(square));
    }
  }
  return seen;
}

/** Bit i is set when square index i is covered. Includes each piece's own square. */
export function coverageMask(
  piece: PieceKind,
  fromIndex: number,
  n: number,
  occupiedIndexes: ReadonlySet<number> | null = null,
): bigint {
  const from = squareFromIndex(fromIndex, n);
  const occupied = new Set<string>();
  if (occupiedIndexes) {
    for (const index of occupiedIndexes) {
      occupied.add(squareKey(squareFromIndex(index, n)));
    }
  }
  let mask = 0n;
  for (const square of coveredByPiece(
    piece,
    from,
    n,
    occupiedIndexes ? occupied : null,
  )) {
    mask |= 1n << BigInt(indexOf(square, n));
  }
  return mask;
}

export function placementMask(indexes: readonly number[]): bigint {
  let mask = 0n;
  for (const index of indexes) mask |= 1n << BigInt(index);
  return mask;
}

/** True when the placements visit every square of the n×n board. */
export function dominates(
  piece: PieceKind,
  placements: readonly Square[],
  n: number,
  blockers: readonly Square[] = [],
): boolean {
  const covered = coveredKeySet(piece, placements, n, blockers);
  for (const blocker of blockers) covered.delete(squareKey(blocker));
  return covered.size === n * n - blockers.length;
}

export function indexesDominate(
  piece: PieceKind,
  indexes: readonly number[],
  n: number,
): boolean {
  return dominates(
    piece,
    indexes.map((index) => squareFromIndex(index, n)),
    n,
  );
}
