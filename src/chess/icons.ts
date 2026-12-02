import type { PieceKind } from "./types";
import bishopUrl from "./pieces/wB.svg?url";
import blackBishopUrl from "./pieces/bB.svg?url";
import blackKnightUrl from "./pieces/bN.svg?url";
import blackQueenUrl from "./pieces/bQ.svg?url";
import blackRookUrl from "./pieces/bR.svg?url";
import knightUrl from "./pieces/wN.svg?url";
import queenUrl from "./pieces/wQ.svg?url";
import rookUrl from "./pieces/wR.svg?url";

/**
 * Colin M.L. Burnett's standard set. See src/chess/pieces/LICENSE.
 * White pieces are the player's. Black pieces are the opponent's.
 */
const WHITE: Record<PieceKind, string> = {
  rook: rookUrl,
  knight: knightUrl,
  bishop: bishopUrl,
  queen: queenUrl,
};

const BLACK: Record<PieceKind, string> = {
  rook: blackRookUrl,
  knight: blackKnightUrl,
  bishop: blackBishopUrl,
  queen: blackQueenUrl,
};

export function pieceIconImage(
  piece: PieceKind,
  side: "white" | "black" = "white",
): HTMLImageElement {
  const image = document.createElement("img");
  image.src = side === "black" ? BLACK[piece] : WHITE[piece];
  image.alt = "";
  image.draggable = false;
  return image;
}
