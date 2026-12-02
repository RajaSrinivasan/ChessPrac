import type { PieceKind } from "./types";
import bishopUrl from "./pieces/wB.svg?url";
import knightUrl from "./pieces/wN.svg?url";
import queenUrl from "./pieces/wQ.svg?url";
import rookUrl from "./pieces/wR.svg?url";

/**
 * Light pieces from Colin M.L. Burnett's standard set.
 * See src/chess/pieces/LICENSE.
 */
export const PIECE_ICON_URL: Record<PieceKind, string> = {
  rook: rookUrl,
  knight: knightUrl,
  bishop: bishopUrl,
  queen: queenUrl,
};

export function pieceIconImage(piece: PieceKind): HTMLImageElement {
  const image = document.createElement("img");
  image.src = PIECE_ICON_URL[piece];
  image.alt = "";
  image.draggable = false;
  return image;
}
