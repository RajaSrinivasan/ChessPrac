import { PIECE_KINDS, type PieceKind, type Square, inRange } from "./types";

export const GAME_STORAGE_KEY = "chesspractise.v1.game";
export const BEST_STORAGE_KEY = "chesspractise.v1.best";

export type SavedGame = {
  n: number;
  piece: PieceKind;
  placements: Square[];
  opponent: boolean;
  opponentSquare: Square | null;
};

type BestMap = Record<string, number>;

export function bestStorageKey(piece: PieceKind, n: number, opponent = false): string {
  return opponent ? `${piece}:${n}:opponent` : `${piece}:${n}`;
}

export function readBest(
  storage: Pick<Storage, "getItem">,
  piece: PieceKind,
  n: number,
  opponent = false,
): number | null {
  const map = readBestMap(storage);
  const keys = opponent
    ? [bestStorageKey(piece, n, true)]
    : [bestStorageKey(piece, n), `${piece}:${n}:open`, `${piece}:${n}:block`];
  let best: number | null = null;
  for (const key of keys) {
    const value = map[key];
    if (typeof value === "number" && value > 0 && (best === null || value < best)) best = value;
  }
  return best;
}

export function writeBest(
  storage: Pick<Storage, "getItem" | "setItem">,
  piece: PieceKind,
  n: number,
  pieces: number,
  opponent = false,
): number | null {
  if (!Number.isInteger(pieces) || pieces <= 0) return readBest(storage, piece, n, opponent);
  const map = readBestMap(storage);
  const key = bestStorageKey(piece, n, opponent);
  const previous = readBest(storage, piece, n, opponent);
  if (previous !== null && previous <= pieces) return previous;
  map[key] = pieces;
  storage.setItem(BEST_STORAGE_KEY, JSON.stringify(map));
  return pieces;
}

export function readGame(storage: Pick<Storage, "getItem">): SavedGame | null {
  const raw = storage.getItem(GAME_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SavedGame>;
    if (!parsed || typeof parsed !== "object") return null;
    if (!inRange(parsed.n ?? 0)) return null;
    if (!parsed.piece || !PIECE_KINDS.includes(parsed.piece)) return null;
    if (!Array.isArray(parsed.placements)) return null;
    const placements: Square[] = [];
    const seen = new Set<string>();
    for (const square of parsed.placements) {
      if (!square || !Number.isInteger(square.r) || !Number.isInteger(square.c)) return null;
      if (square.r < 0 || square.c < 0 || square.r >= parsed.n! || square.c >= parsed.n!) {
        return null;
      }
      const key = `${square.r},${square.c}`;
      if (seen.has(key)) return null;
      seen.add(key);
      placements.push({ r: square.r, c: square.c });
    }
    const opponent = parsed.opponent === true;
    const rawSquare = parsed.opponentSquare;
    let opponentSquare: Square | null = null;
    if (
      opponent &&
      rawSquare &&
      Number.isInteger(rawSquare.r) &&
      Number.isInteger(rawSquare.c) &&
      rawSquare.r >= 0 &&
      rawSquare.c >= 0 &&
      rawSquare.r < parsed.n! &&
      rawSquare.c < parsed.n! &&
      !seen.has(`${rawSquare.r},${rawSquare.c}`)
    ) {
      opponentSquare = { r: rawSquare.r, c: rawSquare.c };
    }
    return {
      n: parsed.n!,
      piece: parsed.piece,
      placements,
      opponent,
      opponentSquare,
    };
  } catch {
    return null;
  }
}

export function writeGame(storage: Pick<Storage, "setItem">, game: SavedGame): void {
  storage.setItem(GAME_STORAGE_KEY, JSON.stringify(game));
}

function readBestMap(storage: Pick<Storage, "getItem">): BestMap {
  const raw = storage.getItem(BEST_STORAGE_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const map: BestMap = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "number" && Number.isInteger(value) && value > 0) map[key] = value;
    }
    return map;
  } catch {
    return {};
  }
}
