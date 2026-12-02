import { bishopWitness, rookWitness } from "./formulas";
import { EXACT_TABLE, type TableEntry } from "./table";
import type { PieceKind, Square } from "./types";

export type KnownMinimum = {
  count: number;
  witness: Square[];
  /**
   * formula: closed form proved in formulas.ts
   * table: exhaustive search recorded by scripts/precompute.ts
   */
  source: "formula" | "table";
};

/**
 * The domination number for this piece and board, or null when this build
 * has not proved it. Never returns a guess.
 *
 * Lines always stop at the first piece. These numbers still hold: the rook
 * and bishop constructions do not need a ray to pass through another piece,
 * knights jump, and each queen witness was checked with blocking on. An
 * opponent piece makes the minimum unknown.
 */
export function knownMinimum(piece: PieceKind, n: number): KnownMinimum | null {
  if (!Number.isInteger(n) || n < 1) return null;
  if (piece === "rook") {
    return { count: rookWitness(n).length, witness: rookWitness(n), source: "formula" };
  }
  if (piece === "bishop") {
    return { count: bishopWitness(n).length, witness: bishopWitness(n), source: "formula" };
  }
  const entry: TableEntry | undefined = EXACT_TABLE[piece]?.[n];
  if (!entry) return null;
  return { count: entry.count, witness: entry.witness, source: "table" };
}
