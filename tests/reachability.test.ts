import { describe, expect, it } from "vitest";
import {
  bishopWitness,
  bishopsIndependent,
  kingMinimum,
  kingPacking,
  kingWitness,
  rookWitness,
} from "../src/chess/formulas";
import { solvePawn } from "../src/chess/pawn";
import {
  attackSquares,
  coveredByPiece,
  coveredByPlacements,
  coveredKeySet,
  dominates,
} from "../src/chess/reachability";
import type { PieceKind, Square } from "../src/chess/types";
import { squareKey } from "../src/chess/types";

const keys = (squares: Square[]) => squares.map(squareKey).sort();

describe("reachability", () => {
  it("includes the occupied square in coverage", () => {
    const pieces: PieceKind[] = ["rook", "bishop", "knight", "queen", "king", "pawn"];
    for (const piece of pieces) {
      const covered = coveredByPiece(piece, { r: 0, c: 0 }, 8, false, null);
      expect(covered).toContainEqual({ r: 0, c: 0 });
    }
  });

  it("rook attacks the rank and file only", () => {
    const attacks = keys(attackSquares("rook", { r: 3, c: 4 }, 8, false, null));
    expect(attacks).toContain("3,0");
    expect(attacks).toContain("3,7");
    expect(attacks).toContain("0,4");
    expect(attacks).toContain("7,4");
    expect(attacks).not.toContain("3,4");
    expect(attacks).not.toContain("4,5");
    expect(attacks).toHaveLength(14);
  });

  it("bishop attacks diagonals only", () => {
    const attacks = keys(attackSquares("bishop", { r: 0, c: 0 }, 8, false, null));
    expect(attacks).toEqual(["1,1", "2,2", "3,3", "4,4", "5,5", "6,6", "7,7"]);
  });

  it("queen matches rook plus bishop", () => {
    const queen = new Set(keys(attackSquares("queen", { r: 2, c: 3 }, 8, false, null)));
    const rook = keys(attackSquares("rook", { r: 2, c: 3 }, 8, false, null));
    const bishop = keys(attackSquares("bishop", { r: 2, c: 3 }, 8, false, null));
    for (const key of rook) expect(queen.has(key)).toBe(true);
    for (const key of bishop) expect(queen.has(key)).toBe(true);
    expect(queen.size).toBe(new Set([...rook, ...bishop]).size);
  });

  it("knight leaps in an L and is not blocked", () => {
    const from = { r: 3, c: 3 };
    const open = keys(attackSquares("knight", from, 8, false, null));
    expect(open).toEqual(
      ["1,2", "1,4", "2,1", "2,5", "4,1", "4,5", "5,2", "5,4"].sort(),
    );
    const occupied = new Set(["3,4", "4,3", "2,3", "3,2", "4,4", "2,2"]);
    const blocked = keys(attackSquares("knight", from, 8, true, occupied));
    expect(blocked).toEqual(open);
  });

  it("king attacks the eight neighbours and nothing further", () => {
    const attacks = keys(attackSquares("king", { r: 4, c: 4 }, 8, false, null));
    expect(attacks).toHaveLength(8);
    expect(attacks).not.toContain("4,6");
    expect(attacks).toContain("5,5");
    const corner = keys(attackSquares("king", { r: 0, c: 0 }, 8, false, null));
    expect(corner).toEqual(["0,1", "1,0", "1,1"]);
  });

  it("pawn attacks only the two diagonals toward the top", () => {
    const attacks = keys(attackSquares("pawn", { r: 3, c: 3 }, 8, false, null));
    expect(attacks).toEqual(["4,2", "4,4"]);
    const edge = keys(attackSquares("pawn", { r: 0, c: 0 }, 8, false, null));
    expect(edge).toEqual(["1,1"]);
    const top = attackSquares("pawn", { r: 7, c: 4 }, 8, false, null);
    expect(top).toEqual([]);
    const covered = keys(coveredByPiece("pawn", { r: 3, c: 3 }, 8, false, null));
    expect(covered).toEqual(["3,3", "4,2", "4,4"]);
  });

  it("blocking stops a rook beyond another piece and still counts the capture square", () => {
    const occupied = new Set(["0,2"]);
    const attacks = keys(attackSquares("rook", { r: 0, c: 0 }, 4, true, occupied));
    expect(attacks).toContain("0,1");
    expect(attacks).toContain("0,2");
    expect(attacks).not.toContain("0,3");
    expect(attacks).toEqual(["0,1", "0,2", "1,0", "2,0", "3,0"].sort());
  });

  it("an open rook reaches past the square another piece stands on", () => {
    const occupied = new Set(["0,2"]);
    const attacks = keys(attackSquares("rook", { r: 0, c: 0 }, 4, false, occupied));
    expect(attacks).toContain("0,3");
  });

  it("blocking stops a queen diagonal but not a knight path", () => {
    const occupied = new Set(["1,1"]);
    const queen = keys(attackSquares("queen", { r: 0, c: 0 }, 4, true, occupied));
    expect(queen).toContain("1,1");
    expect(queen).not.toContain("2,2");
    expect(queen).not.toContain("3,3");
    expect(queen).toContain("1,0");
    expect(queen).toContain("0,3");
  });
});

describe("closed forms", () => {
  const sizes = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];

  it("rooks: n pieces on the first rank dominate, blocked or not", () => {
    for (const n of sizes) {
      const witness = rookWitness(n);
      expect(witness).toHaveLength(n);
      expect(dominates("rook", witness, n, false)).toBe(true);
      expect(dominates("rook", witness, n, true)).toBe(true);
    }
  });

  it("kings match the packing lower bound and the lattice covers the board", () => {
    for (const n of sizes) {
      const packed = kingPacking(n);
      expect(packed).toHaveLength(kingMinimum(n));
      for (let i = 0; i < packed.length; i += 1) {
        for (let j = i + 1; j < packed.length; j += 1) {
          const a = packed[i]!;
          const b = packed[j]!;
          expect(Math.max(Math.abs(a.r - b.r), Math.abs(a.c - b.c))).toBeGreaterThanOrEqual(3);
        }
      }
      const witness = kingWitness(n);
      expect(witness).toHaveLength(kingMinimum(n));
      expect(dominates("king", witness, n, false)).toBe(true);
      expect(dominates("king", witness, n, true)).toBe(true);
    }
  });

  it("bishops: one central rank is an independent dominating set", () => {
    for (const n of sizes) {
      const witness = bishopWitness(n);
      expect(witness).toHaveLength(n);
      expect(bishopsIndependent(witness)).toBe(true);
      expect(dominates("bishop", witness, n, false)).toBe(true);
      expect(dominates("bishop", witness, n, true)).toBe(true);
    }
  });
});

describe("blocking does not change the visited set for one piece type", () => {
  const pieces: PieceKind[] = ["rook", "bishop", "knight", "queen", "king", "pawn"];

  function randomPlacements(n: number, count: number, seed: number): Square[] {
    const chosen: Square[] = [];
    const used = new Set<number>();
    let state = seed >>> 0;
    while (chosen.length < count) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const index = state % (n * n);
      if (used.has(index)) continue;
      used.add(index);
      chosen.push({ r: Math.floor(index / n), c: index % n });
    }
    return chosen;
  }

  it("matches on random placements", () => {
    for (const piece of pieces) {
      for (let seed = 1; seed <= 20; seed += 1) {
        const placements = randomPlacements(7, 5, seed * 17 + piece.length);
        const open = [...coveredKeySet(piece, placements, 7, false)].sort();
        const blocked = [...coveredKeySet(piece, placements, 7, true)].sort();
        expect(blocked, `${piece} seed ${seed}`).toEqual(open);
      }
    }
  });

  it("still attributes a blocked ray to the nearer piece only", () => {
    const placements = [
      { r: 0, c: 0 },
      { r: 0, c: 2 },
    ];
    const open = coveredByPlacements("rook", placements, 4, false);
    const blocked = coveredByPlacements("rook", placements, 4, true);
    expect(keys(blocked)).toEqual(keys(open));
    const far = attackSquares("rook", placements[0]!, 4, true, new Set(["0,0", "0,2"]));
    expect(keys(far)).not.toContain("0,3");
  });
});

describe("pawn dynamic program", () => {
  it("covers every board size we ship and agrees with a one-pawn lower bound", () => {
    for (let n = 1; n <= 16; n += 1) {
      const solved = solvePawn(n);
      expect(solved.witness).toHaveLength(solved.count);
      expect(dominates("pawn", solved.witness, n, false)).toBe(true);
      expect(dominates("pawn", solved.witness, n, true)).toBe(true);
      expect(solved.count).toBeGreaterThanOrEqual(Math.ceil((n * n) / 3));
    }
  });
});
