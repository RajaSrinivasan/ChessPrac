import type { PieceKind } from "./types";

/**
 * Original filled silhouettes, drawn for this app. They use `currentColor`
 * so the same picture works on the piece picker and on the colored board tokens.
 */
function icon(body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" fill="currentColor" aria-hidden="true" focusable="false">${body}</svg>`;
}

const PIECE_ICON_MARKUP: Record<PieceKind, string> = {
  pawn: icon(`
    <circle cx="20" cy="9" r="6.2"/>
    <path d="M13.2 17.2h13.6c1.3 3.4 2.8 6.5 3.8 9.6H9.4c1-3.1 2.5-6.2 3.8-9.6z"/>
    <path d="M7 29.2h26v3.1c0 1.3-4.2 2.7-13 2.7S7 33.6 7 32.3v-3.1z"/>
  `),
  rook: icon(`
    <path d="M6 7h7v5h4V7h6v5h4V7h7v9H6V7zm3 9h22v11H9V16zM6 28h28v5H6v-5z"/>
  `),
  bishop: icon(`
    <path fill-rule="evenodd" d="M20 2.5c1.6 2.4 8.2 10.2 10.2 18.2 1.1 4.4 1.3 7.3 1.3 8.3H8.5c0-1 .2-3.9 1.3-8.3C11.8 12.7 18.4 4.9 20 2.5zm-1.5 13.2h3v7.2h-3v-7.2z"/>
    <path d="M8 31.2h24v3.2c0 1.2-4 2.6-12 2.6s-12-1.4-12-2.6v-3.2z"/>
  `),
  knight: icon(`
    <path fill-rule="evenodd" d="M8 35h24v-6h-3.2c1.8-1.2 4.6-3.4 5.7-6.4 1.4-3.8-.2-7.2-3.4-8.6l2.4-4.6c.6-1.6-.2-3.4-2-4.1-2.2-.8-4.2.4-5 2.2l-1.2-3.2c-.8-2.1-3.4-3-5.4-1.6-1.8 1.2-2 3.4-1 5.1L15 12.2c-2.6 1.6-4.8 4.4-5.6 8.2C8.4 24.6 8 28.4 8 32v3zm14.2-16.2a1.7 1.7 0 1 1 .1 0z"/>
  `),
  queen: icon(`
    <circle cx="6.5" cy="13" r="2.5"/>
    <circle cx="13.5" cy="8.5" r="2.5"/>
    <circle cx="20" cy="16.5" r="2.3"/>
    <circle cx="26.5" cy="8.5" r="2.5"/>
    <circle cx="33.5" cy="13" r="2.5"/>
    <path d="M6.5 14.2 11 19.2 13.5 10.2 20 19.5 26.5 10.2 29 19.2 33.5 14.2 30.2 29H9.8z"/>
    <path d="M8 31h24v3.2c0 1.2-4 2.6-12 2.6S8 35.4 8 34.2V31z"/>
  `),
  king: icon(`
    <rect x="17.2" y="1.6" width="5.6" height="11.2" rx="1"/>
    <rect x="11.6" y="4.4" width="16.8" height="5.6" rx="1"/>
    <path d="M7 17.5 12.2 21 20 14.2 27.8 21 33 17.5 29.6 30H10.4z"/>
    <path d="M8 32h24v3.2c0 1.2-4 2.6-12 2.6S8 36.4 8 35.2V32z"/>
  `),
};

export function pieceIconMarkup(piece: PieceKind): string {
  return PIECE_ICON_MARKUP[piece];
}

/** A detached copy of the piece picture, safe to append into the page. */
export function pieceIconElement(piece: PieceKind): SVGSVGElement {
  const host = document.createElement("div");
  host.innerHTML = PIECE_ICON_MARKUP[piece];
  const svg = host.querySelector("svg");
  if (!svg) throw new Error(`Missing icon for ${piece}`);
  return svg;
}
