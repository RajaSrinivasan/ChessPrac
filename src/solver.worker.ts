import { knownMinimum } from "./chess/minimum";
import { solveDomination } from "./chess/solver";
import type { PieceKind, Square } from "./chess/types";

type RequestMessage = {
  id: number;
  n: number;
  piece: PieceKind;
  blocking: boolean;
};

type ResponseMessage = {
  id: number;
  count: number | null;
  witness: Square[] | null;
  proved: boolean;
};

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = (event: MessageEvent<RequestMessage>) => {
  const { id, n, piece, blocking } = event.data;
  const known = knownMinimum(piece, n, blocking);
  if (known) {
    const response: ResponseMessage = {
      id,
      count: known.count,
      witness: known.witness,
      proved: true,
    };
    scope.postMessage(response);
    return;
  }

  // Large unknown boards are not searched on the phone; the table is the record.
  if (n > 9) {
    const response: ResponseMessage = { id, count: null, witness: null, proved: false };
    scope.postMessage(response);
    return;
  }

  const solved = solveDomination({
    n,
    piece,
    blocking,
    forceSearch: true,
    timeLimitMs: 4000,
  });
  const response: ResponseMessage = {
    id,
    count: solved.exact ? solved.count : null,
    witness: solved.exact ? solved.witness : null,
    proved: solved.exact,
  };
  scope.postMessage(response);
};
