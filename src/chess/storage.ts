import { PIECE_KINDS, type PieceKind, type Square, inRange } from "./types";

export const GAME_STORAGE_KEY = "chesspractise.v1.game";
export const BEST_STORAGE_KEY = "chesspractise.v1.best";

export type SavedGame = {
  n: number;
  piece: PieceKind;
  blocking: boolean;
  placements: Square[];
};

type BestMap = Record<string, number>;

export function bestStorageKey(piece: PieceKind, n: number, blocking: boolean): string {
  return `${piece}:${n}:${blocking ? "block" : "open"}`;
}

export function readBest(
  storage: Pick<Storage, "getItem">,
  piece: PieceKind,
  n: number,
  blocking: boolean,
): number | null {
  const map = readBestMap(storage);
  const value = map[bestStorageKey(piece, n, blocking)];
  return typeof value === "number" && value > 0 ? value : null;
}

export function writeBest(
  storage: Pick<Storage, "getItem" | "setItem">,
  piece: PieceKind,
  n: number,
  blocking: boolean,
  pieces: number,
): number | null {
  if (!Number.isInteger(pieces) || pieces <= 0) return readBest(storage, piece, n, blocking);
  const map = readBestMap(storage);
  const key = bestStorageKey(piece, n, blocking);
  const previous = map[key];
  if (previous !== undefined && previous <= pieces) return previous;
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
    if (typeof parsed.blocking !== "boolean") return null;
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
    return {
      n: parsed.n!,
      piece: parsed.piece,
      blocking: parsed.blocking,
      placements,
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
