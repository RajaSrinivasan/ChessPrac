import { describe, expect, it } from "vitest";
import {
  bishopWitness,
  bishopsIndependent,
  rookWitness,
} from "../src/chess/formulas";
import {
  attackSquares,
  coveredByPiece,
  coveredByPlacements,
  dominates,
} from "../src/chess/reachability";
import type { PieceKind, Square } from "../src/chess/types";
import { squareKey } from "../src/chess/types";

const keys = (squares: Square[]) => squares.map(squareKey).sort();

describe("reachability", () => {
  it("includes the occupied square in coverage", () => {
    const pieces: PieceKind[] = ["rook", "bishop", "knight", "queen"];
    for (const piece of pieces) {
      const covered = coveredByPiece(piece, { r: 0, c: 0 }, 8);
      expect(covered).toContainEqual({ r: 0, c: 0 });
    }
  });

  it("rook attacks the rank and file only", () => {
    const attacks = keys(attackSquares("rook", { r: 3, c: 4 }, 8));
    expect(attacks).toContain("3,0");
    expect(attacks).toContain("3,7");
    expect(attacks).toContain("0,4");
    expect(attacks).toContain("7,4");
    expect(attacks).not.toContain("3,4");
    expect(attacks).not.toContain("4,5");
    expect(attacks).toHaveLength(14);
  });

  it("bishop attacks diagonals only", () => {
    const attacks = keys(attackSquares("bishop", { r: 0, c: 0 }, 8));
    expect(attacks).toEqual(["1,1", "2,2", "3,3", "4,4", "5,5", "6,6", "7,7"]);
  });

  it("queen matches rook plus bishop", () => {
    const queen = new Set(keys(attackSquares("queen", { r: 2, c: 3 }, 8)));
    const rook = keys(attackSquares("rook", { r: 2, c: 3 }, 8));
    const bishop = keys(attackSquares("bishop", { r: 2, c: 3 }, 8));
    for (const key of rook) expect(queen.has(key)).toBe(true);
    for (const key of bishop) expect(queen.has(key)).toBe(true);
    expect(queen.size).toBe(new Set([...rook, ...bishop]).size);
  });

  it("knight leaps in an L and is not blocked", () => {
    const from = { r: 3, c: 3 };
    const open = keys(attackSquares("knight", from, 8));
    expect(open).toEqual(
      ["1,2", "1,4", "2,1", "2,5", "4,1", "4,5", "5,2", "5,4"].sort(),
    );
    const occupied = new Set(["3,4", "4,3", "2,3", "3,2", "4,4", "2,2"]);
    const blocked = keys(attackSquares("knight", from, 8, occupied));
    expect(blocked).toEqual(open);
  });

  it("blocking stops a rook beyond another piece and still counts the capture square", () => {
    const occupied = new Set(["0,2"]);
    const attacks = keys(attackSquares("rook", { r: 0, c: 0 }, 4, occupied));
    expect(attacks).toContain("0,1");
    expect(attacks).toContain("0,2");
    expect(attacks).not.toContain("0,3");
    expect(attacks).toEqual(["0,1", "0,2", "1,0", "2,0", "3,0"].sort());
  });

  it("blocking stops a queen diagonal but not a knight path", () => {
    const occupied = new Set(["1,1"]);
    const queen = keys(attackSquares("queen", { r: 0, c: 0 }, 4, occupied));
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
      expect(dominates("rook", witness, n)).toBe(true);
    }
  });

  it("bishops: one central rank is an independent dominating set", () => {
    for (const n of sizes) {
      const witness = bishopWitness(n);
      expect(witness).toHaveLength(n);
      expect(bishopsIndependent(witness)).toBe(true);
      expect(dominates("bishop", witness, n)).toBe(true);
    }
  });
});

describe("pieces block lines", () => {
  it("a second rook covers past the first rook, while the first rook's ray stops", () => {
    const first = keys(attackSquares("rook", { r: 0, c: 0 }, 4, new Set(["0,0", "0,2"])));
    expect(first).not.toContain("0,3");
    expect(first).toContain("0,2");
    const both = keys(coveredByPlacements("rook", [
      { r: 0, c: 0 },
      { r: 0, c: 2 },
    ], 4));
    expect(both).toContain("0,3");
    expect(both).toContain("3,0");
    expect(both).toContain("3,2");
  });
});
