import type { PieceKind, Square } from "./types";

/**
 * Domination numbers proved by `npm run precompute`.
 * Generated file — do not edit by hand.
 *
 * Queen and knight entries are exhaustive branch-and-bound results.
 * A missing size is unknown: the app must not invent a minimum.
 * Rook and bishop use the closed forms in formulas.ts.
 */
export type TableEntry = {
  count: number;
  witness: Square[];
};

export const EXACT_TABLE: Partial<Record<PieceKind, Partial<Record<number, TableEntry>>>> = {
  queen: {
    4: { count: 2, witness: [{ r: 1, c: 1 }, { r: 1, c: 2 }] },
    5: { count: 3, witness: [{ r: 2, c: 2 }, { r: 1, c: 2 }, { r: 4, c: 2 }] },
    6: { count: 3, witness: [{ r: 0, c: 0 }, { r: 2, c: 4 }, { r: 4, c: 2 }] },
    7: { count: 4, witness: [{ r: 3, c: 3 }, { r: 2, c: 3 }, { r: 1, c: 3 }, { r: 6, c: 3 }] },
    8: { count: 5, witness: [{ r: 3, c: 3 }, { r: 5, c: 4 }, { r: 0, c: 7 }, { r: 4, c: 2 }, { r: 5, c: 3 }] },
    9: { count: 5, witness: [{ r: 4, c: 4 }, { r: 2, c: 3 }, { r: 5, c: 2 }, { r: 6, c: 5 }, { r: 3, c: 6 }] },
    10: { count: 5, witness: [{ r: 4, c: 4 }, { r: 0, c: 2 }, { r: 2, c: 8 }, { r: 6, c: 0 }, { r: 8, c: 6 }] },
    11: { count: 5, witness: [{ r: 5, c: 5 }, { r: 3, c: 1 }, { r: 1, c: 7 }, { r: 7, c: 9 }, { r: 9, c: 3 }] },
    12: { count: 6, witness: [{ r: 5, c: 5 }, { r: 3, c: 1 }, { r: 1, c: 7 }, { r: 7, c: 9 }, { r: 9, c: 3 }, { r: 11, c: 11 }] },
    13: { count: 7, witness: [{ r: 6, c: 6 }, { r: 8, c: 5 }, { r: 7, c: 8 }, { r: 4, c: 7 }, { r: 5, c: 4 }, { r: 4, c: 6 }, { r: 8, c: 6 }] },
  },
  knight: {
    4: { count: 4, witness: [{ r: 1, c: 1 }, { r: 1, c: 2 }, { r: 0, c: 1 }, { r: 0, c: 2 }] },
    5: { count: 5, witness: [{ r: 2, c: 2 }, { r: 1, c: 2 }, { r: 2, c: 1 }, { r: 4, c: 4 }, { r: 0, c: 3 }] },
    6: { count: 8, witness: [{ r: 2, c: 2 }, { r: 2, c: 3 }, { r: 3, c: 2 }, { r: 3, c: 3 }, { r: 0, c: 0 }, { r: 3, c: 4 }, { r: 4, c: 2 }, { r: 0, c: 5 }] },
    7: { count: 10, witness: [{ r: 4, c: 2 }, { r: 4, c: 3 }, { r: 4, c: 4 }, { r: 4, c: 1 }, { r: 2, c: 4 }, { r: 2, c: 1 }, { r: 2, c: 2 }, { r: 2, c: 3 }, { r: 4, c: 5 }, { r: 2, c: 5 }] },
    8: { count: 12, witness: [{ r: 1, c: 2 }, { r: 2, c: 6 }, { r: 5, c: 1 }, { r: 6, c: 5 }, { r: 2, c: 2 }, { r: 2, c: 5 }, { r: 3, c: 5 }, { r: 5, c: 2 }, { r: 5, c: 5 }, { r: 5, c: 4 }, { r: 2, c: 3 }, { r: 4, c: 2 }] },
    9: { count: 14, witness: [{ r: 1, c: 2 }, { r: 1, c: 6 }, { r: 7, c: 2 }, { r: 7, c: 6 }, { r: 2, c: 2 }, { r: 2, c: 6 }, { r: 4, c: 0 }, { r: 2, c: 3 }, { r: 4, c: 8 }, { r: 2, c: 5 }, { r: 6, c: 2 }, { r: 6, c: 3 }, { r: 6, c: 5 }, { r: 6, c: 6 }] },
    10: { count: 16, witness: [{ r: 1, c: 2 }, { r: 2, c: 8 }, { r: 7, c: 1 }, { r: 8, c: 7 }, { r: 2, c: 2 }, { r: 1, c: 3 }, { r: 2, c: 7 }, { r: 3, c: 7 }, { r: 3, c: 8 }, { r: 7, c: 2 }, { r: 7, c: 6 }, { r: 7, c: 7 }, { r: 2, c: 3 }, { r: 6, c: 1 }, { r: 6, c: 2 }, { r: 8, c: 6 }] },
    11: { count: 21, witness: [{ r: 1, c: 2 }, { r: 1, c: 8 }, { r: 8, c: 1 }, { r: 8, c: 9 }, { r: 2, c: 2 }, { r: 2, c: 8 }, { r: 8, c: 2 }, { r: 8, c: 8 }, { r: 2, c: 3 }, { r: 1, c: 3 }, { r: 2, c: 7 }, { r: 6, c: 1 }, { r: 3, c: 8 }, { r: 3, c: 1 }, { r: 4, c: 8 }, { r: 7, c: 8 }, { r: 8, c: 3 }, { r: 4, c: 3 }, { r: 8, c: 4 }, { r: 9, c: 8 }, { r: 6, c: 6 }] },
  },
};
