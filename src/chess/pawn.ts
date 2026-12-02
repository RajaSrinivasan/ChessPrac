import type { Square } from "./types";

export type PawnSolution = {
  count: number;
  witness: Square[];
};

/**
 * Exact pawn domination by dynamic programming over rows.
 *
 * A pawn covers the square it occupies and attacks one step diagonally toward
 * the top of the board (increasing rank). Nothing attacks downward, so a square
 * is covered only by a pawn on it or by a pawn diagonally below it.
 *
 * Squares that the row below did not attack must be occupied. Squares it did
 * attack may still hold a pawn, because that pawn can attack the next rank.
 */
export function solvePawn(n: number): PawnSolution {
  if (n < 1) return { count: 0, witness: [] };
  const states = 1 << n;
  const full = states - 1;
  const attackOf = new Uint16Array(states);
  const popOf = new Uint8Array(states);
  for (let placement = 0; placement < states; placement += 1) {
    attackOf[placement] = pawnAttackMask(placement, n);
    popOf[placement] = popcount16(placement);
  }

  const inf = 1_000_000_000;
  let cost = new Int32Array(states).fill(inf);
  cost[0] = 0;
  const prevAttack: Int32Array[] = [];
  const prevPlace: Int32Array[] = [];

  for (let row = 0; row < n; row += 1) {
    const nextCost = new Int32Array(states).fill(inf);
    const fromAttack = new Int32Array(states).fill(-1);
    const fromPlace = new Int32Array(states).fill(-1);

    for (let pre = 0; pre < states; pre += 1) {
      const base = cost[pre]!;
      if (base >= inf) continue;
      const forced = full & ~pre;
      for (let optional = pre; ; optional = (optional - 1) & pre) {
        const placement = forced | optional;
        const next = attackOf[placement]!;
        const candidate = base + popOf[placement]!;
        if (candidate < nextCost[next]!) {
          nextCost[next] = candidate;
          fromAttack[next] = pre;
          fromPlace[next] = placement;
        }
        if (optional === 0) break;
      }
    }

    cost = nextCost;
    prevAttack.push(fromAttack);
    prevPlace.push(fromPlace);
  }

  let bestCost = inf;
  let bestMask = 0;
  for (let mask = 0; mask < states; mask += 1) {
    if (cost[mask]! < bestCost) {
      bestCost = cost[mask]!;
      bestMask = mask;
    }
  }

  const rowMasks: number[] = new Array(n);
  let mask = bestMask;
  for (let row = n - 1; row >= 0; row -= 1) {
    rowMasks[row] = prevPlace[row]![mask]!;
    mask = prevAttack[row]![mask]!;
  }

  const witness: Square[] = [];
  for (let r = 0; r < n; r += 1) {
    const bits = rowMasks[r] ?? 0;
    for (let c = 0; c < n; c += 1) {
      if ((bits & (1 << c)) !== 0) witness.push({ r, c });
    }
  }

  return { count: bestCost, witness };
}

function pawnAttackMask(placement: number, n: number): number {
  let next = 0;
  for (let c = 0; c < n; c += 1) {
    if ((placement & (1 << c)) === 0) continue;
    if (c > 0) next |= 1 << (c - 1);
    if (c + 1 < n) next |= 1 << (c + 1);
  }
  return next;
}

function popcount16(value: number): number {
  let x = value >>> 0;
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}
