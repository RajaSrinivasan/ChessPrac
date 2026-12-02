import { solvePawn } from "../src/chess/pawn";
import { solveDomination } from "../src/chess/solver";
import type { PieceKind } from "../src/chess/types";

const piece = (process.argv[2] ?? "queen") as PieceKind;
const from = Number(process.argv[3] ?? 4);
const to = Number(process.argv[4] ?? 8);
const limit = Number(process.argv[5] ?? 8000);

for (let n = from; n <= to; n += 1) {
  const start = performance.now();
  const solved =
    piece === "pawn"
      ? (() => {
          const pawn = solvePawn(n);
          return { exact: true, count: pawn.count, witness: pawn.witness };
        })()
      : solveDomination({ n, piece, forceSearch: true, timeLimitMs: limit });
  const ms = Math.round(performance.now() - start);
  console.log(
    `${piece} ${n}x${n}: exact=${solved.exact} count=${solved.count} witness=${solved.witness?.length} ${ms}ms`,
  );
}
