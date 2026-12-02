import { writeFileSync } from "node:fs";
import { solvePawn } from "../src/chess/pawn";
import { dominates } from "../src/chess/reachability";
import { solveDomination } from "../src/chess/solver";
import type { PieceKind, Square } from "../src/chess/types";

/**
 * Safety check only. Values are written when the solver proves them.
 * If a proved value disagrees with the OEIS sequence, the script stops
 * instead of shipping a number.
 *
 * Queen: A075458, n = 1..16
 * Knight: A006075, n = 1..16 (exact through n = 20 in that entry's notes)
 */
const OEIS: Partial<Record<PieceKind, number[]>> = {
  queen: [1, 1, 1, 2, 3, 3, 4, 5, 5, 5, 5, 6, 7, 8, 9, 9],
  knight: [1, 4, 4, 4, 5, 8, 10, 12, 14, 16, 21, 24, 28, 32, 36, 40],
};

type Entry = { count: number; witness: Square[] };
const table: Record<string, Record<number, Entry>> = {
  queen: {},
  knight: {},
  pawn: {},
};

function record(piece: PieceKind, n: number, count: number, witness: Square[]): void {
  if (witness.length !== count) {
    throw new Error(`${piece} ${n}: witness length ${witness.length} != ${count}`);
  }
  if (!dominates(piece, witness, n, false) || !dominates(piece, witness, n, true)) {
    throw new Error(`${piece} ${n}: witness does not dominate`);
  }
  const published = OEIS[piece]?.[n - 1];
  if (published !== undefined && published !== count) {
    throw new Error(`${piece} ${n}: solver proved ${count}, OEIS has ${published}`);
  }
  table[piece]![n] = { count, witness };
  console.log(`${piece} ${n}: ${count}`);
}

const queenLimitMs: Record<number, number> = {
  13: 120_000,
  14: 0,
  15: 0,
  16: 0,
};
const knightLimitMs: Record<number, number> = {
  11: 90_000,
  12: 0,
  13: 0,
  14: 0,
  15: 0,
  16: 0,
};

for (let n = 4; n <= 16; n += 1) {
  const pawn = solvePawn(n);
  record("pawn", n, pawn.count, pawn.witness);
}

for (const piece of ["queen", "knight"] as const) {
  const limits = piece === "queen" ? queenLimitMs : knightLimitMs;
  for (let n = 4; n <= 16; n += 1) {
    const limit = limits[n] ?? 30_000;
    if (limit <= 0) {
      console.log(`${piece} ${n}: skipped`);
      continue;
    }
    const started = performance.now();
    const solved = solveDomination({ n, piece, forceSearch: true, timeLimitMs: limit });
    const seconds = ((performance.now() - started) / 1000).toFixed(2);
    if (!solved.exact || solved.count == null || !solved.witness) {
      console.log(`${piece} ${n}: unproved in ${seconds}s (upper ${solved.count})`);
      continue;
    }
    record(piece, n, solved.count, solved.witness);
    console.log(`  took ${seconds}s`);
  }
}

function fmtSquare(square: Square): string {
  return `{ r: ${square.r}, c: ${square.c} }`;
}

function fmtPiece(piece: string): string {
  const rows = table[piece] ?? {};
  const sizes = Object.keys(rows)
    .map(Number)
    .sort((a, b) => a - b);
  const body = sizes
    .map((n) => {
      const entry = rows[n]!;
      const squares = entry.witness.map(fmtSquare).join(", ");
      return `    ${n}: { count: ${entry.count}, witness: [${squares}] },`;
    })
    .join("\n");
  return `  ${piece}: {\n${body}\n  },`;
}

const source = `import type { PieceKind, Square } from "./types";

/**
 * Domination numbers proved by \`npm run precompute\`.
 * Generated file — do not edit by hand.
 *
 * Queen and knight entries are exhaustive branch-and-bound results.
 * Pawn entries are the exact row dynamic program in pawn.ts.
 * A missing size is unknown: the app must not invent a minimum.
 * Rook, bishop, and king use the closed forms in formulas.ts.
 */
export type TableEntry = {
  count: number;
  witness: Square[];
};

export const EXACT_TABLE: Partial<Record<PieceKind, Partial<Record<number, TableEntry>>>> = {
${fmtPiece("queen")}
${fmtPiece("knight")}
${fmtPiece("pawn")}
};
`;

writeFileSync(new URL("../src/chess/table.ts", import.meta.url), source);
console.log("wrote src/chess/table.ts");
