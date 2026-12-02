import "./style.css";
import { registerSW } from "virtual:pwa-register";
import {
  emptyGame,
  hint,
  isWon,
  piecesCovering,
  place,
  resetPlacements,
  squaresCoveredBy,
  undo,
  type GameState,
} from "./chess/game";
import { coveredKeySet } from "./chess/reachability";
import { pieceIconElement } from "./chess/icons";
import { knownMinimum, type KnownMinimum } from "./chess/minimum";
import { readBest, readGame, writeBest, writeGame } from "./chess/storage";
import {
  MAX_BOARD,
  MIN_BOARD,
  PIECE_KINDS,
  PIECE_LABEL,
  algebraic,
  squareKey,
  type PieceKind,
  type Square,
} from "./chess/types";

if (import.meta.env.PROD) registerSW({ immediate: true });

const TOKEN_COLORS = [
  "#9d2933",
  "#1d4e89",
  "#0f6e56",
  "#8a4b05",
  "#5b3a8c",
  "#9a3412",
  "#0f5f6b",
  "#3f3f46",
];

type ModalState =
  | { kind: "none" }
  | { kind: "rules" }
  | { kind: "win" }
  | { kind: "confirm"; message: string; confirmLabel: string; onConfirm: () => void };

type WorkerResponse = {
  id: number;
  count: number | null;
  witness: Square[] | null;
  proved: boolean;
};

const storage = openStorage();
const worker = new Worker(new URL("./solver.worker.ts", import.meta.url), { type: "module" });

let state: GameState = restoreGame();
let selected: number | null = null;
let inspecting = false;
let inspected: Square | null = null;
let hintSquare: Square | null = null;
let hintMessage = "";
let cursor: Square = centerOf(state.n);
let modal: ModalState = { kind: "none" };
let requestId = 0;
let proved: KnownMinimum | null = knownMinimum(state.piece, state.n, state.blocking);
const sessionProofs = new Map<string, KnownMinimum>();

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("Missing #app");

app.innerHTML = `
  <div class="app">
    <header>
      <div class="brand">
        <div class="mark" aria-hidden="true"></div>
        <div>
          <h1>ChessPractise</h1>
          <p class="tagline">Cover every square with as few pieces as you can.</p>
        </div>
      </div>
      <div class="header-actions">
        <button type="button" class="text-btn" id="rules-btn">Rules</button>
        <button type="button" class="text-btn" id="install-btn">Install</button>
      </div>
    </header>
    <main>
      <section class="controls panel" aria-label="Puzzle setup">
        <p class="control-label" id="size-label">Board size</p>
        <div class="scroller" id="sizes" role="group" aria-labelledby="size-label"></div>
        <p class="control-label" id="piece-label" style="margin-top:10px">Piece</p>
        <div class="piece-row" id="pieces" role="group" aria-labelledby="piece-label"></div>
        <p class="note pawn-note" id="pawn-note" hidden></p>
        <label class="switch">
          <input type="checkbox" id="blocking" />
          <span>Pieces block lines</span>
        </label>
        <p class="note blocking-note">Off is the classic domination rule. For one piece type, blocking does not change which squares are visited — a piece on a line re-covers it — but Inspect credits the nearer piece.</p>
        <div class="stats" id="stats"></div>
        <div class="meter" id="meter" role="meter" aria-label="Squares covered" aria-valuemin="0">
          <span id="meter-bar"></span>
        </div>
        <p class="best-line" id="best-line"></p>
        <p class="coach" id="coach"></p>
        <p class="inspect-line" id="inspect-line"></p>
      </section>
      <section class="stage">
        <div class="board-frame">
          <div class="board-wrap" id="board-wrap">
            <div class="ranks" id="ranks"></div>
            <div class="board" id="board" role="grid" aria-label="Chessboard"></div>
            <div class="files" id="files"></div>
          </div>
        </div>
        <p class="mode-banner" id="mode-banner" hidden></p>
        <p class="hint-line" id="hint-line"></p>
        <div class="toolbar">
          <button type="button" class="tool-btn" id="undo-btn">Undo</button>
          <button type="button" class="tool-btn" id="reset-btn">Reset</button>
          <button type="button" class="tool-btn" id="hint-btn">Hint</button>
          <button type="button" class="tool-btn" id="inspect-btn" aria-pressed="false">Inspect</button>
        </div>
      </section>
    </main>
    <p id="live" class="sr-only" aria-live="polite"></p>
  </div>
  <div class="modal-back" id="modal-back" hidden></div>
`;

const sizesEl = must("#sizes");
const piecesEl = must("#pieces");
const boardEl = must<HTMLDivElement>("#board");
const ranksEl = must("#ranks");
const filesEl = must("#files");
const wrapEl = must<HTMLDivElement>("#board-wrap");
const stageEl = must(".stage");
const blockingInput = must<HTMLInputElement>("#blocking");
const modalBack = must<HTMLDivElement>("#modal-back");
const installBtn = must<HTMLButtonElement>("#install-btn");

const cells = new Map<string, HTMLButtonElement>();
let builtFor = -1;
let deferredPrompt: BeforeInstallPromptEvent | null = null;

buildSizeButtons();
buildPieceButtons();
wire();
requestProof();
render();
fitBoard();
window.addEventListener("resize", () => fitBoard());

function wire(): void {
  must("#rules-btn").addEventListener("click", () => {
    modal = { kind: "rules" };
    renderModal();
  });
  installBtn.addEventListener("click", () => {
    if (deferredPrompt) {
      const prompt = deferredPrompt;
      deferredPrompt = null;
      void prompt.prompt();
      return;
    }
    modal = { kind: "rules" };
    renderModal();
  });
  blockingInput.addEventListener("change", () => {
    state = { ...state, blocking: blockingInput.checked };
    hintSquare = null;
    hintMessage = "";
    requestProof();
    persist();
    render();
    announce(blockingInput.checked ? "Lines are blocked." : "Lines are open.");
  });
  must("#undo-btn").addEventListener("click", () => doUndo());
  must("#reset-btn").addEventListener("click", () => {
    if (state.placements.length === 0) return;
    modal = {
      kind: "confirm",
      message: "Clear every piece from the board?",
      confirmLabel: "Reset",
      onConfirm: () => {
        state = resetPlacements(state);
        selected = null;
        inspected = null;
        hintSquare = null;
        hintMessage = "";
        persist();
        render();
        announce("Board cleared.");
      },
    };
    renderModal();
  });
  must("#hint-btn").addEventListener("click", () => doHint());
  must("#inspect-btn").addEventListener("click", () => {
    if (inspecting) exitInspect();
    else enterInspect();
  });
  must(".mark").append(pieceIconElement("queen"));
  boardEl.addEventListener("keydown", onBoardKey);
  document.addEventListener("keydown", onDocumentKey);
  modalBack.addEventListener("click", (event) => {
    if (event.target === modalBack) closeModal();
  });
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
  });
  worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
    if (event.data.id !== requestId || !event.data.proved || event.data.count == null) return;
    const proof: KnownMinimum = {
      count: event.data.count,
      witness: event.data.witness ?? [],
      source: "table",
    };
    sessionProofs.set(proofKey(state), proof);
    proved = proof;
    render();
  };
}

function buildSizeButtons(): void {
  for (let n = MIN_BOARD; n <= MAX_BOARD; n += 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "size-btn";
    button.textContent = `${n}`;
    button.dataset.size = String(n);
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => changeSetup(() => {
      state = emptyGame(n, state.piece, state.blocking);
      afterSetupChange();
    }));
    sizesEl.append(button);
  }
}

function buildPieceButtons(): void {
  for (const piece of PIECE_KINDS) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "piece-btn";
    button.dataset.piece = piece;
    button.setAttribute("aria-label", PIECE_LABEL[piece]);
    const symbol = document.createElement("span");
    symbol.className = "sym";
    symbol.setAttribute("aria-hidden", "true");
    symbol.append(pieceIconElement(piece));
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = PIECE_LABEL[piece];
    button.append(symbol, name);
    button.addEventListener("click", () => changeSetup(() => {
      state = emptyGame(state.n, piece, state.blocking);
      afterSetupChange();
    }));
    piecesEl.append(button);
  }
}

function afterSetupChange(): void {
  selected = null;
  inspected = null;
  hintSquare = null;
  hintMessage = "";
  cursor = centerOf(state.n);
  requestProof();
  persist();
  render();
  announce(`${state.n} by ${state.n} ${PIECE_LABEL[state.piece].toLowerCase()} puzzle.`);
}

function changeSetup(apply: () => void): void {
  if (state.placements.length === 0) {
    apply();
    return;
  }
  modal = {
    kind: "confirm",
    message: "Change the puzzle? The pieces on this board will be cleared.",
    confirmLabel: "Change",
    onConfirm: apply,
  };
  renderModal();
}

function onSquare(square: Square): void {
  cursor = square;
  const index = state.placements.findIndex((placed) => placed.r === square.r && placed.c === square.c);
  if (inspecting) {
    inspected = square;
    selected = index >= 0 ? index : null;
    render();
    return;
  }
  if (index >= 0) {
    selected = selected === index ? null : index;
    inspected = null;
    render();
    return;
  }
  const wonBefore = isWon(state);
  const next = place(state, square);
  if (next === state) return;
  state = next;
  selected = null;
  inspected = null;
  hintSquare = null;
  hintMessage = "";
  const won = isWon(state);
  if (won) rememberBest();
  persist();
  render();
  const name = algebraic(square);
  announce(
    won
      ? `Placed a ${PIECE_LABEL[state.piece].toLowerCase()} on ${name}. The board is covered.`
      : `Placed a ${PIECE_LABEL[state.piece].toLowerCase()} on ${name}. ${openCount()} squares open.`,
  );
  if (!wonBefore && won) {
    modal = { kind: "win" };
    renderModal();
  }
}

function doUndo(): void {
  if (state.placements.length === 0) return;
  state = undo(state);
  selected = null;
  inspected = null;
  hintSquare = null;
  hintMessage = "";
  persist();
  render();
  announce("Undid the last piece.");
  if (modal.kind === "win") closeModal();
}

function doHint(): void {
  if (isWon(state)) return;
  const suggested = hint(state, currentProof()?.witness ?? null);
  if (!suggested) return;
  hintSquare = suggested.square;
  const name = algebraic(suggested.square);
  hintMessage = suggested.fromOptimal
    ? `Try ${name}. It belongs to a minimum solution.`
    : `Try ${name}. It covers the most new squares. This is not claimed to be optimal.`;
  cursor = suggested.square;
  render();
  focusCursor();
  announce(hintMessage);
}

function onBoardKey(event: KeyboardEvent): void {
  let next: Square | null = null;
  if (event.key === "ArrowUp") next = step(cursor, 1, 0);
  else if (event.key === "ArrowDown") next = step(cursor, -1, 0);
  else if (event.key === "ArrowLeft") next = step(cursor, 0, -1);
  else if (event.key === "ArrowRight") next = step(cursor, 0, 1);
  else if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    onSquare(cursor);
    return;
  } else return;
  event.preventDefault();
  if (!next) return;
  cursor = next;
  render();
  focusCursor();
}

function enterInspect(): void {
  inspecting = true;
  render();
  announce("Inspect mode. Tap a square to see what covers it. Done or Escape returns to placing pieces.");
}

function exitInspect(): void {
  if (!inspecting) return;
  inspecting = false;
  inspected = null;
  render();
  announce("Placing pieces again.");
}

function onDocumentKey(event: KeyboardEvent): void {
  if (event.key === "Escape") {
    if (modal.kind !== "none") {
      closeModal();
      return;
    }
    if (inspecting) exitInspect();
    return;
  }
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !event.shiftKey) {
    event.preventDefault();
    doUndo();
    return;
  }
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key.toLowerCase() === "u") doUndo();
  if (event.key.toLowerCase() === "h") doHint();
}

function render(): void {
  blockingInput.checked = state.blocking;
  for (const button of sizesEl.querySelectorAll<HTMLButtonElement>(".size-btn")) {
    button.setAttribute("aria-pressed", button.dataset.size === String(state.n) ? "true" : "false");
  }
  for (const button of piecesEl.querySelectorAll<HTMLButtonElement>(".piece-btn")) {
    button.setAttribute("aria-pressed", button.dataset.piece === state.piece ? "true" : "false");
  }
  const pawnNote = must("#pawn-note");
  if (state.piece === "pawn") {
    pawnNote.hidden = false;
    pawnNote.textContent =
      "A pawn covers its own square and attacks one step diagonally toward the top. It does not attack straight ahead.";
  } else {
    pawnNote.hidden = true;
    pawnNote.textContent = "";
  }

  const covered = coveredKeySet(state.piece, state.placements, state.n, state.blocking);
  const total = state.n * state.n;
  const open = total - covered.size;
  const proof = currentProof();
  const count = state.placements.length;

  must("#stats").innerHTML = `
    <div class="stat ${proof && count > proof.count ? "over" : ""}"><b>${count}</b><span>Pieces</span></div>
    <div class="stat"><b>${open}</b><span>Open</span></div>
    <div class="stat ${proof && count === proof.count && open === 0 ? "good" : ""}"><b>${proof ? proof.count : "—"}</b><span>${proof ? "Minimum" : "Minimum unknown"}</span></div>
  `;
  const meter = must("#meter");
  meter.setAttribute("aria-valuemax", String(total));
  meter.setAttribute("aria-valuenow", String(covered.size));
  must<HTMLElement>("#meter-bar").style.width = `${(covered.size / total) * 100}%`;

  const best = storage ? readBest(storage, state.piece, state.n, state.blocking) : null;
  must("#best-line").textContent = best
    ? `Best saved score: ${best} ${best === 1 ? "piece" : "pieces"}.`
    : "No saved score for this puzzle yet.";

  must("#coach").textContent = coaching(open, total, proof, count);
  must("#hint-line").textContent = inspecting ? "" : hintMessage;
  must("#inspect-line").textContent = inspectText();
  const banner = must("#mode-banner");
  banner.hidden = !inspecting;
  banner.textContent = inspecting
    ? "Inspect mode: tap a square to see what covers it. Done, or Escape, returns to placing pieces."
    : "";
  const inspectBtn = must<HTMLButtonElement>("#inspect-btn");
  inspectBtn.setAttribute("aria-pressed", inspecting ? "true" : "false");
  inspectBtn.textContent = inspecting ? "Done" : "Inspect";
  inspectBtn.setAttribute(
    "aria-label",
    inspecting ? "Done inspecting, back to placing pieces" : "Inspect which piece covers a square",
  );
  must<HTMLButtonElement>("#hint-btn").disabled = open === 0;
  must<HTMLButtonElement>("#undo-btn").disabled = count === 0;

  syncBoard(covered);
  if (isStandalone()) installBtn.hidden = true;
  fitBoard();
}

function coaching(open: number, total: number, proof: KnownMinimum | null, count: number): string {
  if (open === 0) {
    if (!proof) return "Board covered. The minimum for this size is not proved in this app.";
    if (count === proof.count) return "Board covered with the minimum number of pieces.";
    return `Board covered. The minimum is ${proof.count}.`;
  }
  if (proof && count > proof.count) return `The minimum is ${proof.count}. Undo and try a tighter placement.`;
  if (proof && count === proof.count) return "That is already the minimum count, and some squares are still open.";
  if (!proof) return `${open} of ${total} squares are still open. The minimum is not proved for this size.`;
  return `${open} of ${total} squares are still open.`;
}

function inspectText(): string {
  if (!inspecting) {
    return selected == null
      ? "Tap a placed piece to see the squares it covers."
      : coverageSentence(selected);
  }
  if (!inspected) return "Inspect is on. Tap a square to see which pieces cover it.";
  const indexes = piecesCovering(state, inspected);
  const name = algebraic(inspected);
  if (indexes.length === 0) return `${name} is not covered.`;
  const who = indexes.map((index) => {
    const square = state.placements[index];
    return square ? algebraic(square) : "";
  });
  return `${name} is covered by the ${PIECE_LABEL[state.piece].toLowerCase()} on ${who.join(" and ")}.`;
}

function coverageSentence(index: number): string {
  const square = state.placements[index];
  if (!square) return "";
  const hits = squaresCoveredBy(state, index).length;
  return `The ${PIECE_LABEL[state.piece].toLowerCase()} on ${algebraic(square)} covers ${hits} squares, including its own.`;
}

function syncBoard(covered: Set<string>): void {
  if (builtFor !== state.n) {
    builtFor = state.n;
    cells.clear();
    boardEl.replaceChildren();
    ranksEl.replaceChildren();
    filesEl.replaceChildren();
    boardEl.setAttribute("aria-rowcount", String(state.n));
    boardEl.setAttribute("aria-colcount", String(state.n));
    wrapEl.style.setProperty("--n", String(state.n));
    for (let visual = 0; visual < state.n; visual += 1) {
      const rank = document.createElement("span");
      rank.textContent = String(state.n - visual);
      ranksEl.append(rank);
      const file = document.createElement("span");
      file.textContent = String.fromCharCode(97 + visual);
      filesEl.append(file);
    }
    for (let visualRow = 0; visualRow < state.n; visualRow += 1) {
      const r = state.n - 1 - visualRow;
      for (let c = 0; c < state.n; c += 1) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "sq";
        button.dataset.r = String(r);
        button.dataset.c = String(c);
        button.addEventListener("click", () => onSquare({ r, c }));
        boardEl.append(button);
        cells.set(squareKey({ r, c }), button);
      }
    }
    cursor = clamp(cursor);
  }

  const lit = new Set<string>();
  if (selected != null) {
    for (const square of squaresCoveredBy(state, selected)) lit.add(squareKey(square));
  }
  const credited = new Set<number>();
  if (inspected) {
    for (const index of piecesCovering(state, inspected)) credited.add(index);
  }

  for (let r = 0; r < state.n; r += 1) {
    for (let c = 0; c < state.n; c += 1) {
      const square = { r, c };
      const key = squareKey(square);
      const button = cells.get(key);
      if (!button) continue;
      const dark = (r + c) % 2 === 0;
      const isCovered = covered.has(key);
      const occupiedIndex = state.placements.findIndex((placed) => placed.r === r && placed.c === c);
      const hinted = hintSquare?.r === r && hintSquare.c === c;
      button.className = [
        "sq",
        dark ? "dark" : "",
        isCovered ? "covered" : "",
        lit.has(key) ? "lit" : "",
        hinted ? "hinted" : "",
        occupiedIndex >= 0 ? "occupied" : "",
      ].filter(Boolean).join(" ");
      button.tabIndex = cursor.r === r && cursor.c === c ? 0 : -1;
      button.replaceChildren();
      if (occupiedIndex >= 0) {
        const token = document.createElement("span");
        token.className = credited.has(occupiedIndex) ? "token credited" : "token";
        token.style.background = TOKEN_COLORS[occupiedIndex % TOKEN_COLORS.length] ?? "#1a1612";
        token.append(pieceIconElement(state.piece));
        button.append(token);
      }
      const parts = [algebraic(square)];
      if (occupiedIndex >= 0) parts.push(PIECE_LABEL[state.piece]);
      else if (isCovered) parts.push("covered");
      else parts.push("empty");
      if (hinted) parts.push("suggested");
      button.setAttribute("aria-label", parts.join(", "));
      button.setAttribute("aria-selected", cursor.r === r && cursor.c === c ? "true" : "false");
    }
  }
}

function renderModal(): void {
  if (modal.kind === "none") {
    modalBack.hidden = true;
    modalBack.replaceChildren();
    return;
  }
  modalBack.hidden = false;
  const dialog = document.createElement("div");
  dialog.className = "modal";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");

  if (modal.kind === "rules") fillRules(dialog);
  else if (modal.kind === "win") fillWin(dialog);
  else fillConfirm(dialog, modal.message, modal.confirmLabel, modal.onConfirm);

  modalBack.replaceChildren(dialog);
  dialog.querySelector<HTMLButtonElement>("button")?.focus();
}

function fillRules(dialog: HTMLElement): void {
  dialog.setAttribute("aria-label", "Rules");
  dialog.innerHTML = `
    <h2>How to play</h2>
    <p>Choose a board from 4×4 to 16×16 and one piece. Each placement marks that square, plus every square the piece attacks, as visited. Cover the whole board with as few pieces as you can.</p>
    <ul>
      <li><b>Rook</b> attacks the rank and file.</li>
      <li><b>Bishop</b> attacks the diagonals.</li>
      <li><b>Queen</b> attacks as a rook and a bishop.</li>
      <li><b>Knight</b> attacks in an L and jumps.</li>
      <li><b>King</b> attacks the neighbouring squares.</li>
      <li><b>Pawn</b> attacks one step diagonally toward the top of the board. It does not attack straight ahead, sideways, or backward. Its own square still counts.</li>
    </ul>
    <p>Lines are open by default: pieces do not block each other. Turning blocking on credits the nearer piece when you inspect a square. For a single piece type the visited set stays the same, because the piece that stands on a line covers the squares beyond it.</p>
    <p>The minimum is the domination number. It is shown only when this app has proved it. Otherwise it says unknown.</p>
    <p>Visited squares are marked with a dot in the middle. A piece on a square replaces the dot. Hint draws an orange frame. Inspect tints the squares a selected piece covers.</p>
    <p><b>Keyboard:</b> arrows move, Enter places, U undoes, H hints. Esc leaves Inspect mode, or closes this dialog.</p>
    <h2>Install</h2>
    <ul>
      <li><b>Chrome on Mac:</b> use the install icon in the address bar, or the Install button, after opening the built app or the GitHub Pages site.</li>
      <li><b>Safari on Mac:</b> File → Add to Dock in recent Safari, or keep the site in the Dock from Share.</li>
      <li><b>iPhone:</b> Share → Add to Home Screen.</li>
      <li><b>Android:</b> Chrome menu → Install app or Add to Home screen.</li>
    </ul>
    <p>After it has loaded once, the installed app opens without a network.</p>
  `;
  const actions = document.createElement("div");
  actions.className = "modal-actions";
  const close = document.createElement("button");
  close.type = "button";
  close.className = "text-btn primary";
  close.textContent = "Close";
  close.addEventListener("click", () => closeModal());
  actions.append(close);
  dialog.append(actions);
}

function fillWin(dialog: HTMLElement): void {
  const proof = currentProof();
  const count = state.placements.length;
  const noun = count === 1
    ? PIECE_LABEL[state.piece].toLowerCase()
    : `${PIECE_LABEL[state.piece].toLowerCase()}s`;
  dialog.setAttribute("aria-label", "Board covered");
  const title = document.createElement("h2");
  title.textContent = proof && count === proof.count ? "Minimum found" : "Board covered";
  const body = document.createElement("p");
  const lead = `You covered the ${state.n}×${state.n} board with ${count} ${noun}.`;
  if (!proof) body.textContent = `${lead} The minimum for this puzzle is not proved in this app. The score is saved.`;
  else if (count === proof.count) body.textContent = `${lead} That matches the minimum.`;
  else body.textContent = `${lead} The minimum is ${proof.count}.`;
  dialog.append(title, body);
  const actions = document.createElement("div");
  actions.className = "modal-actions";
  const review = button("Review board", "text-btn", () => closeModal());
  const again = button("Play again", "text-btn primary", () => {
    state = resetPlacements(state);
    selected = null;
    inspected = null;
    hintSquare = null;
    hintMessage = "";
    persist();
    closeModal();
    render();
  });
  actions.append(review, again);
  dialog.append(actions);
}

function fillConfirm(
  dialog: HTMLElement,
  message: string,
  confirmLabel: string,
  onConfirm: () => void,
): void {
  dialog.setAttribute("aria-label", confirmLabel);
  const title = document.createElement("h2");
  title.textContent = confirmLabel;
  const body = document.createElement("p");
  body.textContent = message;
  dialog.append(title, body);
  const actions = document.createElement("div");
  actions.className = "modal-actions";
  actions.append(
    button("Cancel", "text-btn", () => closeModal()),
    button(confirmLabel, "text-btn primary", () => {
      closeModal();
      onConfirm();
    }),
  );
  dialog.append(actions);
}

function button(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.className = className;
  element.textContent = label;
  element.addEventListener("click", onClick);
  return element;
}

function closeModal(): void {
  modal = { kind: "none" };
  renderModal();
}

function requestProof(): void {
  const key = proofKey(state);
  const known = knownMinimum(state.piece, state.n, state.blocking) ?? sessionProofs.get(key) ?? null;
  proved = known;
  if (known) return;
  requestId += 1;
  worker.postMessage({
    id: requestId,
    n: state.n,
    piece: state.piece,
    blocking: state.blocking,
  });
}

function currentProof(): KnownMinimum | null {
  return proved && proved.count > 0 ? proved : null;
}

function proofKey(game: GameState): string {
  return `${game.piece}:${game.n}:${game.blocking ? 1 : 0}`;
}

function rememberBest(): void {
  if (!storage || !isWon(state)) return;
  writeBest(storage, state.piece, state.n, state.blocking, state.placements.length);
}

function persist(): void {
  if (!storage) return;
  writeGame(storage, {
    n: state.n,
    piece: state.piece,
    blocking: state.blocking,
    placements: state.placements,
  });
}

function applyCell(cell: number): void {
  const size = Math.min(76, Math.max(10, cell));
  const track = `repeat(${state.n}, ${size}px)`;
  wrapEl.style.setProperty("--cell", `${size}px`);
  wrapEl.style.fontSize = `${Math.max(8, Math.round(size * 0.42))}px`;
  // Tracks are set in JS. Safari has been unreliable with repeat(var(--n), var(--cell)).
  boardEl.style.gridTemplateColumns = track;
  boardEl.style.gridTemplateRows = track;
  boardEl.style.width = `${size * state.n}px`;
  boardEl.style.height = `${size * state.n}px`;
  ranksEl.style.gridTemplateRows = track;
  filesEl.style.gridTemplateColumns = track;
}

function fitBoard(): void {
  const toolbar = must(".toolbar");
  const hintLine = must("#hint-line");
  const short = window.innerHeight < 700;
  const banner = must("#mode-banner");
  const bannerH = banner.hidden ? 0 : banner.offsetHeight + 8;
  const maxW = Math.max(120, stageEl.clientWidth - 40);
  let cell = Math.floor(maxW / state.n);
  if (!short) {
    const maxH = stageEl.clientHeight - toolbar.offsetHeight - hintLine.offsetHeight - bannerH - 40;
    cell = Math.min(cell, Math.floor(Math.max(48, maxH) / state.n));
  }
  applyCell(cell);
  if (!short) {
    const overflow = toolbar.getBoundingClientRect().bottom - window.innerHeight;
    if (overflow > 0) applyCell(cell - Math.ceil(overflow / state.n) - 1);
  }
}

function focusCursor(): void {
  cells.get(squareKey(cursor))?.focus();
}

function announce(message: string): void {
  must("#live").textContent = message;
}

function openCount(): number {
  return state.n * state.n - coveredKeySet(state.piece, state.placements, state.n, state.blocking).size;
}

function step(from: Square, dr: number, dc: number): Square | null {
  const next = { r: from.r + dr, c: from.c + dc };
  if (next.r < 0 || next.c < 0 || next.r >= state.n || next.c >= state.n) return null;
  return next;
}

function clamp(square: Square): Square {
  return {
    r: Math.min(state.n - 1, Math.max(0, square.r)),
    c: Math.min(state.n - 1, Math.max(0, square.c)),
  };
}

function centerOf(n: number): Square {
  return { r: Math.floor((n - 1) / 2), c: Math.floor(n / 2) };
}

function isStandalone(): boolean {
  const ios = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || ios.standalone === true;
}

function restoreGame(): GameState {
  const saved = storage ? readGame(storage) : null;
  if (!saved) return emptyGame(8, "queen", false);
  return {
    n: saved.n,
    piece: saved.piece,
    blocking: saved.blocking,
    placements: saved.placements,
  };
}

function openStorage(): Storage | null {
  try {
    const key = "__chesspractise";
    localStorage.setItem(key, "1");
    localStorage.removeItem(key);
    return localStorage;
  } catch {
    return null;
  }
}

function must<T extends Element = HTMLElement>(selector: string): T {
  const node = app?.querySelector<T>(selector) ?? document.querySelector<T>(selector);
  if (!node) throw new Error(`Missing ${selector}`);
  return node;
}
