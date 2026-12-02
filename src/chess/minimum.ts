import { bishopWitness, kingMinimum, kingWitness, rookWitness } from "./formulas";
import { EXACT_TABLE, type TableEntry } from "./table";
import type { PieceKind, Square } from "./types";

export type KnownMinimum = {
  count: number;
  witness: Square[];
  /**
   * formula: closed form proved in formulas.ts
   * table: exhaustive search or pawn DP recorded by scripts/precompute.ts
   */
  source: "formula" | "table";
};

/**
 * The domination number for this piece and board, or null when this build
 * has not proved it. Never returns a guess.
 *
 * Blocking does not change the number. A slider that stands on a ray
 * re-covers every square beyond it, so the visited set of a placement is the
 * same with lines blocked or open. Kings, knights, and pawns are not sliders.
 */
export function knownMinimum(
  piece: PieceKind,
  n: number,
  _blocking = false,
): KnownMinimum | null {
  if (!Number.isInteger(n) || n < 1) return null;
  if (piece === "rook") {
    return { count: rookWitness(n).length, witness: rookWitness(n), source: "formula" };
  }
  if (piece === "bishop") {
    return { count: bishopWitness(n).length, witness: bishopWitness(n), source: "formula" };
  }
  if (piece === "king") {
    return { count: kingMinimum(n), witness: kingWitness(n), source: "formula" };
  }
  const entry: TableEntry | undefined = EXACT_TABLE[piece]?.[n];
  if (!entry) return null;
  return { count: entry.count, witness: entry.witness, source: "table" };
}
