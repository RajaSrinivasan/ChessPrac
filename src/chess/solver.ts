import { bishopWitness, kingWitness, rookWitness } from "./formulas";
import { attackSquares } from "./reachability";
import {
  type PieceKind,
  type Square,
  squareFromIndex,
} from "./types";

export type SolveResult = {
  /** True only when the search proved `count` is the minimum. */
  exact: boolean;
  count: number | null;
  witness: Square[] | null;
};

export type SolveOptions = {
  n: number;
  piece: PieceKind;
  /**
   * Ignored by the search. For one piece type, blocking does not change the
   * covered set: the piece that interrupts a ray re-covers the squares beyond
   * it. Callers still pass the flag so the signature matches the rules.
   */
  blocking?: boolean;
  timeLimitMs?: number;
  /** Run the search even for rook, bishop, and king, which have closed forms. */
  forceSearch?: boolean;
};

const INF_TIME = Number.POSITIVE_INFINITY;

/**
 * Exact minimum dominating set for one piece type on an n×n board.
 * Pieces do not block each other in the masks; see the note on `blocking`.
 */
export function solveDomination(options: SolveOptions): SolveResult {
  const { n, piece, timeLimitMs, forceSearch = false } = options;
  if (!Number.isInteger(n) || n < 1) {
    return { exact: false, count: null, witness: null };
  }

  if (!forceSearch && (piece === "rook" || piece === "bishop" || piece === "king")) {
    const witness =
      piece === "rook" ? rookWitness(n) : piece === "bishop" ? bishopWitness(n) : kingWitness(n);
    return { exact: true, count: witness.length, witness };
  }

  if (n === 1) {
    return { exact: true, count: 1, witness: [{ r: 0, c: 0 }] };
  }

  const squares = n * n;
  const words = Math.ceil(squares / 32);
  const masks: Uint32Array[] = [];
  const pops = new Uint16Array(squares);

  for (let index = 0; index < squares; index += 1) {
    const mask = new Uint32Array(words);
    setBit(mask, index);
    const from = squareFromIndex(index, n);
    for (const attack of attackSquares(piece, from, n, false, null)) {
      setBit(mask, attack.r * n + attack.c);
    }
    masks.push(mask);
    pops[index] = popcount(mask);
  }

  const alive = new Uint8Array(squares).fill(1);
  eliminateDominated(masks, alive);

  let maxPop = 1;
  for (let index = 0; index < squares; index += 1) {
    if (alive[index] && pops[index]! > maxPop) maxPop = pops[index]!;
  }

  const coverers: number[][] = Array.from({ length: squares }, () => []);
  for (let placement = 0; placement < squares; placement += 1) {
    if (!alive[placement]) continue;
    forEachBit(masks[placement]!, squares, (square) => {
      coverers[square]!.push(placement);
    });
  }
  for (const list of coverers) {
    list.sort((a, b) => pops[b]! - pops[a]! || a - b);
  }

  const full = new Uint32Array(words);
  for (let index = 0; index < squares; index += 1) setBit(full, index);

  const greedyWitness = multiGreedy(masks, alive, full, squares, 6);
  let best = greedyWitness.length;
  let bestIndexes = greedyWitness;
  const deadline =
    timeLimitMs === undefined ? INF_TIME : performance.now() + timeLimitMs;
  let timedOut = false;
  let nodes = 0;

  const forbidden = new Uint8Array(squares);
  const forbidStack: number[] = [];
  const chosen: number[] = [];

  const packing = (uncovered: Uint32Array): number =>
    packingBound(uncovered, masks, coverers, forbidden, squares);

  const rootBound = Math.max(
    Math.ceil(squares / maxPop),
    packing(full),
  );
  if (best <= rootBound) {
    return toResult(true, bestIndexes, n);
  }

  const rec = (uncovered: Uint32Array, used: number): void => {
    if (timedOut) return;
    nodes += 1;
    if ((nodes & 255) === 0 && performance.now() > deadline) {
      timedOut = true;
      return;
    }
    if (isZero(uncovered)) {
      if (used < best) {
        best = used;
        bestIndexes = chosen.slice();
      }
      return;
    }
    if (used >= best) return;

    const remaining = popcount(uncovered);
    if (used + Math.ceil(remaining / maxPop) >= best) return;
    if (piece === "knight" || piece === "king" || piece === "pawn") {
      if (used + packing(uncovered) >= best) return;
    }

    let pick = -1;
    let pickCount = Number.POSITIVE_INFINITY;
    forEachBit(uncovered, squares, (square) => {
      if (pickCount === 0) return;
      let count = 0;
      const list = coverers[square]!;
      for (let i = 0; i < list.length; i += 1) {
        if (!forbidden[list[i]!] ) count += 1;
        if (count >= pickCount) break;
      }
      if (count < pickCount) {
        pickCount = count;
        pick = square;
      }
    });
    if (pick < 0 || pickCount === 0) return;

    const options: number[] = [];
    for (const placement of coverers[pick]!) {
      if (!forbidden[placement]) options.push(placement);
    }

    const mark = forbidStack.length;
    for (const placement of options) {
      if (!forbidden[placement]) {
        forbidden[placement] = 1;
        forbidStack.push(placement);
      }
      chosen.push(placement);
      const next = uncovered.slice();
      andNot(next, masks[placement]!);
      rec(next, used + 1);
      chosen.pop();
      if (timedOut || best <= used) break;
    }
    while (forbidStack.length > mark) {
      const placement = forbidStack.pop();
      if (placement !== undefined) forbidden[placement] = 0;
    }
  };

  rec(full.slice(), 0);
  return toResult(!timedOut, bestIndexes, n);
}

function toResult(exact: boolean, indexes: readonly number[], n: number): SolveResult {
  return {
    exact,
    count: indexes.length,
    witness: indexes.map((index) => squareFromIndex(index, n)),
  };
}

function eliminateDominated(masks: readonly Uint32Array[], alive: Uint8Array): void {
  const total = alive.length;
  for (let i = 0; i < total; i += 1) {
    if (!alive[i]) continue;
    for (let j = i + 1; j < total; j += 1) {
      if (!alive[j]) continue;
      const iInJ = isSubset(masks[i]!, masks[j]!);
      const jInI = isSubset(masks[j]!, masks[i]!);
      if (iInJ && jInI) alive[j] = 0;
      else if (iInJ) {
        alive[i] = 0;
        break;
      } else if (jInI) alive[j] = 0;
    }
  }
}

function multiGreedy(
  masks: readonly Uint32Array[],
  alive: Uint8Array,
  full: Uint32Array,
  squares: number,
  trials: number,
): number[] {
  let best: number[] | null = null;
  for (let trial = 0; trial < trials; trial += 1) {
    const chosen = greedyOnce(masks, alive, full, squares, trial);
    if (!best || chosen.length < best.length) best = chosen;
  }
  return best ?? [];
}

function greedyOnce(
  masks: readonly Uint32Array[],
  alive: Uint8Array,
  full: Uint32Array,
  squares: number,
  trial: number,
): number[] {
  const uncovered = full.slice();
  const chosen: number[] = [];
  while (!isZero(uncovered)) {
    let bestPlacement = -1;
    let bestScore = -1;
    for (let placement = 0; placement < squares; placement += 1) {
      if (!alive[placement]) continue;
      const gain = popcountAnd(masks[placement]!, uncovered);
      if (gain === 0) continue;
      const jitter = (placement * (trial + 3) + trial * 17) % 64;
      const score = gain * 128 - jitter;
      if (score > bestScore) {
        bestScore = score;
        bestPlacement = placement;
      }
    }
    if (bestPlacement < 0) break;
    chosen.push(bestPlacement);
    andNot(uncovered, masks[bestPlacement]!);
  }
  return chosen;
}

/**
 * Number of uncovered squares no single placement can cover two of.
 * A valid lower bound on the pieces still required.
 */
function packingBound(
  uncovered: Uint32Array,
  masks: readonly Uint32Array[],
  coverers: readonly number[][],
  forbidden: Uint8Array,
  squares: number,
): number {
  const dead = new Uint8Array(squares);
  const order: number[] = [];
  forEachBit(uncovered, squares, (square) => order.push(square));
  order.sort((a, b) => {
    const ac = availableCoverers(coverers[a]!, forbidden);
    const bc = availableCoverers(coverers[b]!, forbidden);
    return ac - bc || a - b;
  });

  let bound = 0;
  for (const square of order) {
    if (dead[square] || !hasBit(uncovered, square)) continue;
    bound += 1;
    dead[square] = 1;
    for (const placement of coverers[square]!) {
      if (forbidden[placement]) continue;
      forEachBit(masks[placement]!, squares, (hit) => {
        dead[hit] = 1;
      });
    }
  }
  return bound;
}

function availableCoverers(list: readonly number[], forbidden: Uint8Array): number {
  let count = 0;
  for (const placement of list) if (!forbidden[placement]) count += 1;
  return count;
}

function isSubset(smaller: Uint32Array, larger: Uint32Array): boolean {
  for (let i = 0; i < smaller.length; i += 1) {
    const word = smaller[i]!;
    if ((word & ~larger[i]!) !== 0) return false;
  }
  return true;
}

function setBit(mask: Uint32Array, index: number): void {
  mask[index >> 5] = (mask[index >> 5]! | (1 << (index & 31))) >>> 0;
}

function hasBit(mask: Uint32Array, index: number): boolean {
  return (mask[index >> 5]! & (1 << (index & 31))) !== 0;
}

function andNot(target: Uint32Array, other: Uint32Array): void {
  for (let i = 0; i < target.length; i += 1) {
    target[i] = (target[i]! & ~other[i]!) >>> 0;
  }
}

function isZero(mask: Uint32Array): boolean {
  for (let i = 0; i < mask.length; i += 1) if (mask[i]) return false;
  return true;
}

function popcount(mask: Uint32Array): number {
  let count = 0;
  for (let i = 0; i < mask.length; i += 1) count += popcount32(mask[i]!);
  return count;
}

function popcountAnd(a: Uint32Array, b: Uint32Array): number {
  let count = 0;
  for (let i = 0; i < a.length; i += 1) count += popcount32((a[i]! & b[i]!) >>> 0);
  return count;
}

function popcount32(value: number): number {
  let x = value >>> 0;
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

function ctz32(value: number): number {
  const isolated = (value & -value) >>> 0;
  return Math.clz32(isolated) ^ 31;
}

function forEachBit(mask: Uint32Array, limit: number, visit: (index: number) => void): void {
  for (let word = 0; word < mask.length; word += 1) {
    let bits = mask[word]! >>> 0;
    while (bits) {
      const index = (word << 5) + ctz32(bits);
      if (index < limit) visit(index);
      bits = (bits & (bits - 1)) >>> 0;
    }
  }
}
