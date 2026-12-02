import { describe, expect, it } from "vitest";
import { bishopMinimum, kingMinimum, rookMinimum } from "../src/chess/formulas";
import { knownMinimum } from "../src/chess/minimum";
import { solvePawn } from "../src/chess/pawn";
import { attackSquares, dominates } from "../src/chess/reachability";
import { solveDomination } from "../src/chess/solver";
import { EXACT_TABLE } from "../src/chess/table";
import { indexOf, type PieceKind, type Square } from "../src/chess/types";

const pieces: PieceKind[] = ["rook", "bishop", "knight", "queen", "king", "pawn"];

function bruteMinimum(piece: PieceKind, n: number): { count: number; witness: Square[] } {
  const total = n * n;
  const masks: bigint[] = [];
  for (let index = 0; index < total; index += 1) {
    const square = { r: Math.floor(index / n), c: index % n };
    let mask = 0n;
    mask |= 1n << BigInt(index);
    for (const attack of attackSquares(piece, square, n, false, null)) {
      mask |= 1n << BigInt(indexOf(attack, n));
    }
    masks.push(mask);
  }
  const full = (1n << BigInt(total)) - 1n;

  const search = (
    start: number,
    left: number,
    covered: bigint,
    chosen: number[],
  ): number[] | null => {
    if (covered === full) return chosen.slice();
    if (left === 0) return null;
    for (let index = start; index <= total - left; index += 1) {
      chosen.push(index);
      const found = search(index + 1, left - 1, covered | masks[index]!, chosen);
      if (found) return found;
      chosen.pop();
    }
    return null;
  };

  for (let count = 0; count <= total; count += 1) {
    const found = search(0, count, 0n, []);
    if (found) {
      return {
        count,
        witness: found.map((index) => ({ r: Math.floor(index / n), c: index % n })),
      };
    }
  }
  throw new Error(`no dominating set for ${piece} ${n}`);
}

describe("solver matches an exhaustive oracle", () => {
  it("finds the minimum for every piece on 4×4", () => {
    for (const piece of pieces) {
      const oracle = bruteMinimum(piece, 4);
      const solved = solveDomination({ n: 4, piece, forceSearch: true, timeLimitMs: 10_000 });
      expect(solved.exact, piece).toBe(true);
      expect(solved.count, piece).toBe(oracle.count);
      expect(dominates(piece, solved.witness ?? [], 4, false)).toBe(true);
      expect(dominates(piece, solved.witness ?? [], 4, true)).toBe(true);
    }
  });

  it("finds the minimum for queens, knights, and pawns on 5×5", () => {
    for (const piece of ["queen", "knight", "pawn"] as const) {
      const oracle = bruteMinimum(piece, 5);
      const solved = solveDomination({ n: 5, piece, forceSearch: true, timeLimitMs: 15_000 });
      expect(solved.exact, piece).toBe(true);
      expect(solved.count, piece).toBe(oracle.count);
      expect(solved.witness).toHaveLength(oracle.count);
    }
  });
});

describe("solver agrees with closed forms and pawn DP", () => {
  it("rooks, bishops, and kings on 5×5 and 6×6", () => {
    for (const n of [5, 6]) {
      for (const [piece, expected] of [
        ["rook", rookMinimum(n)],
        ["bishop", bishopMinimum(n)],
        ["king", kingMinimum(n)],
      ] as const) {
        const solved = solveDomination({ n, piece, forceSearch: true, timeLimitMs: 15_000 });
        expect(solved.exact, `${piece} ${n}`).toBe(true);
        expect(solved.count, `${piece} ${n}`).toBe(expected);
      }
    }
  });

  it("pawn search matches the row DP on 4×4 and 5×5", () => {
    for (const n of [4, 5]) {
      const dp = solvePawn(n);
      const solved = solveDomination({ n, piece: "pawn", forceSearch: true, timeLimitMs: 15_000 });
      expect(solved.exact).toBe(true);
      expect(solved.count).toBe(dp.count);
    }
  });
});

describe("classic board", () => {
  it("proves 8×8 queens need 5 and 8×8 knights need 12", () => {
    const queen = solveDomination({ n: 8, piece: "queen", forceSearch: true, timeLimitMs: 8_000 });
    expect(queen.exact).toBe(true);
    expect(queen.count).toBe(5);
    expect(dominates("queen", queen.witness ?? [], 8, false)).toBe(true);

    const knight = solveDomination({ n: 8, piece: "knight", forceSearch: true, timeLimitMs: 8_000 });
    expect(knight.exact).toBe(true);
    expect(knight.count).toBe(12);
    expect(dominates("knight", knight.witness ?? [], 8, true)).toBe(true);
  });
});

describe("published table", () => {
  it("every stored witness dominates and has the stated length", () => {
    for (const piece of ["queen", "knight", "pawn"] as const) {
      const rows = EXACT_TABLE[piece] ?? {};
      for (const [size, entry] of Object.entries(rows)) {
        const n = Number(size);
        expect(entry, `${piece} ${n}`).toBeTruthy();
        expect(entry!.witness).toHaveLength(entry!.count);
        expect(dominates(piece, entry!.witness, n, false), `${piece} ${n}`).toBe(true);
        expect(dominates(piece, entry!.witness, n, true), `${piece} ${n} blocking`).toBe(true);
      }
    }
  });

  it("does not claim a minimum the lookup cannot prove", () => {
    expect(knownMinimum("queen", 4)?.count ?? null).toBe(EXACT_TABLE.queen?.[4]?.count ?? null);
    expect(knownMinimum("rook", 8)?.count).toBe(8);
    expect(knownMinimum("bishop", 16)?.count).toBe(16);
    expect(knownMinimum("king", 8)?.count).toBe(9);
    expect(knownMinimum("king", 16)?.count).toBe(36);
    expect(knownMinimum("queen", 8)?.count).toBe(5);
    expect(knownMinimum("queen", 13)?.count).toBe(7);
    expect(knownMinimum("knight", 8)?.count).toBe(12);
    expect(knownMinimum("knight", 11)?.count).toBe(21);
    expect(knownMinimum("pawn", 8)?.count).toBe(28);
    expect(knownMinimum("pawn", 16)?.count).toBe(104);
    expect(knownMinimum("queen", 14)).toBeNull();
    expect(knownMinimum("queen", 16)).toBeNull();
    expect(knownMinimum("knight", 12)).toBeNull();
    expect(knownMinimum("knight", 16)).toBeNull();
  });
});
