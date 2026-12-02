import type { Square } from "./types";

/**
 * Rook domination number of an n×n board is n, whether or not pieces block.
 *
 * Fewer than n rooks leaves an empty row and an empty column, and their
 * intersection is neither occupied nor attacked. Blocking cannot add attacks.
 * n rooks along rank 1 cover the board: the rank is occupied, and each file
 * holds one rook. With blocking, those rooks stop each other along the rank,
 * but every square of the rank is occupied and each file is clear.
 */
export function rookMinimum(n: number): number {
  return n;
}

export function rookWitness(n: number): Square[] {
  return Array.from({ length: n }, (_, c) => ({ r: 0, c }));
}

/**
 * Bishop domination number of an n×n board is n, with or without blocking.
 *
 * A bishop covers at most one square in any single file, so n bishops are
 * necessary. Placing one bishop on every square of a central rank meets that
 * bound. Bishops on the same rank never share a diagonal, so they do not
 * block one another and the same placement works when lines are blocked.
 */
export function bishopMinimum(n: number): number {
  return n;
}

export function bishopRank(n: number): number {
  return Math.floor((n - 1) / 2);
}

export function bishopWitness(n: number): Square[] {
  const row = bishopRank(n);
  return Array.from({ length: n }, (_, c) => ({ r: row, c }));
}

export function sameDiagonal(a: Square, b: Square): boolean {
  return a.r - a.c === b.r - b.c || a.r + a.c === b.r + b.c;
}

export function bishopsIndependent(squares: readonly Square[]): boolean {
  for (let i = 0; i < squares.length; i += 1) {
    for (let j = i + 1; j < squares.length; j += 1) {
      const a = squares[i];
      const b = squares[j];
      if (a && b && sameDiagonal(a, b)) return false;
    }
  }
  return true;
}
