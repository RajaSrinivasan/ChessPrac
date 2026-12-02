/** Chess pieces the player can place. Pawn attacks are defined in reachability.ts. */
export type PieceKind = "rook" | "bishop" | "knight" | "queen" | "king" | "pawn";

export const PIECE_KINDS: readonly PieceKind[] = [
  "rook",
  "bishop",
  "knight",
  "queen",
  "king",
  "pawn",
] as const;

export const PIECE_LABEL: Record<PieceKind, string> = {
  rook: "Rook",
  bishop: "Bishop",
  knight: "Knight",
  queen: "Queen",
  king: "King",
  pawn: "Pawn",
};

/** Single-letter token drawn on the board. Knight is N, matching chess notation. */
export const PIECE_LETTER: Record<PieceKind, string> = {
  rook: "R",
  bishop: "B",
  knight: "N",
  queen: "Q",
  king: "K",
  pawn: "P",
};

export const PIECE_SYMBOL: Record<PieceKind, string> = {
  rook: "♖",
  bishop: "♗",
  knight: "♘",
  queen: "♕",
  king: "♔",
  pawn: "♙",
};

export type Square = {
  r: number;
  c: number;
};

export const MIN_BOARD = 4;
export const MAX_BOARD = 16;

export function inRange(n: number): boolean {
  return Number.isInteger(n) && n >= MIN_BOARD && n <= MAX_BOARD;
}

export function squareKey(square: Square): string {
  return `${square.r},${square.c}`;
}

export function indexOf(square: Square, n: number): number {
  return square.r * n + square.c;
}

export function squareFromIndex(index: number, n: number): Square {
  return { r: Math.floor(index / n), c: index % n };
}

/** Algebraic coordinate, file a on the left, rank 1 along the bottom row. */
export function algebraic(square: Square): string {
  return `${String.fromCharCode(97 + square.c)}${square.r + 1}`;
}
