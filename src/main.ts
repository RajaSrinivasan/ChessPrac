import "./style.css";
import { registerSW } from "virtual:pwa-register";
import {
  APP_VERSION,
  UPDATE_BANNER,
  UPDATE_CHECKING,
  UPDATE_DONE,
  UPDATE_LATEST,
  UPDATED_FLAG,
  checkForAppUpdate,
  refreshToLatest,
  type UpdateHost,
} from "./update";
import {
  coveredKeys,
  emptyGame,
  goalSize,
  hint,
  isStuck,
  isWon,
  openCount,
  opponentAttackKeys,
  piecesCovering,
  place,
  rerollOpponent,
  resetPlacements,
  squaresCoveredBy,
  undo,
  withOpponent,
  type GameState,
} from "./chess/game";
import { pieceIconImage } from "./chess/icons";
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
let proved: KnownMinimum | null = knownMinimum(state.piece, state.n);
let notice = "";
let noticeTimer = 0;
let updateMessage = "";
let updateBanner = false;
let updateBusy = false;
let swRegistration: ServiceWorkerRegistration | undefined;
const sessionProofs = new Map<string, KnownMinimum>();

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("Missing #app");

app.innerHTML = `
  <div class="app setup">
    <button type="button" class="update-banner" id="update-banner" hidden></button>
    <header class="setup-only">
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
    <div class="play-bar play-only">
      <div class="play-row">
        <p class="play-status" id="play-status"></p>
        <button type="button" class="text-btn" id="rules-play">Rules</button>
      </div>
      <p class="stuck-banner" id="stuck-banner" hidden></p>
      <div class="play-actions">
        <button type="button" class="tool-btn" id="undo-btn">Undo</button>
        <button type="button" class="tool-btn" id="inspect-btn" aria-pressed="false">Inspect</button>
        <button type="button" class="tool-btn" id="reset-btn">New game</button>
      </div>
    </div>
    <main>
      <section class="controls panel setup-only" aria-label="Puzzle setup">
        <p class="control-label" id="size-label">Board size</p>
        <div class="scroller" id="sizes" role="group" aria-labelledby="size-label"></div>
        <p class="control-label" id="piece-label" style="margin-top:10px">Piece</p>
        <div class="piece-row" id="pieces" role="group" aria-labelledby="piece-label"></div>
        <label class="switch">
          <input type="checkbox" id="opponent" />
          <span>Opponent piece</span>
        </label>
        <p class="note" id="opponent-note">When this is on, a new game starts with one enemy piece of the same type on a random square. That square stays until you start another game. You do not cover it. Squares it attacks still count, but you cannot place on them.</p>
        <div class="stats" id="stats"></div>
        <div class="meter" id="meter" role="meter" aria-label="Squares covered" aria-valuemin="0">
          <span id="meter-bar"></span>
        </div>
        <p class="best-line" id="best-line"></p>
        <p class="coach" id="coach"></p>
        <button type="button" class="tool-btn primary start-btn" id="start-btn">Start</button>
        <div class="update-row">
          <button type="button" class="text-btn" id="update-btn">Update app</button>
          <span class="version" id="version"></span>
        </div>
        <p class="update-note" id="update-note" hidden></p>
      </section>
      <section class="stage play-only">
        <p class="mode-banner" id="mode-banner" hidden></p>
        <div class="board-frame" id="board-frame">
          <div class="board-wrap" id="board-wrap">
            <div class="ranks" id="ranks"></div>
            <div class="board" id="board" role="grid" aria-label="Chessboard"></div>
            <div class="files" id="files"></div>
          </div>
        </div>
        <p class="hint-line" id="hint-line"></p>
        <p class="inspect-line" id="inspect-line"></p>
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
const shellEl = must(".app");
const frameEl = must<HTMLDivElement>("#board-frame");
const opponentInput = must<HTMLInputElement>("#opponent");
const modalBack = must<HTMLDivElement>("#modal-back");
const installBtn = must<HTMLButtonElement>("#install-btn");

const cells = new Map<string, HTMLButtonElement>();
let builtFor = -1;
let deferredPrompt: BeforeInstallPromptEvent | null = null;
/** Setup is the first screen, and it returns when New game is tapped. */
let setupOpen = (storage ? readGame(storage) : null) === null;

buildSizeButtons();
buildPieceButtons();
consumeUpdateResult();
wire();
registerAppServiceWorker();
requestProof();
render();
window.addEventListener("resize", () => fitBoard());
window.visualViewport?.addEventListener("resize", () => fitBoard());

function wire(): void {
  const openRules = () => {
    modal = { kind: "rules" };
    renderModal();
  };
  must("#rules-btn").addEventListener("click", openRules);
  must("#rules-play").addEventListener("click", openRules);
  must("#start-btn").addEventListener("click", () => beginPlay());
  must("#update-btn").addEventListener("click", () => {
    void runUpdateCheck();
  });
  must("#update-banner").addEventListener("click", () => {
    void refreshFromBanner();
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
  opponentInput.addEventListener("change", () => {
    const turnOn = opponentInput.checked;
    const apply = () => {
      state = withOpponent(state, turnOn);
      selected = null;
      inspected = null;
      hintSquare = null;
      hintMessage = "";
      clearNotice();
      requestProof();
      persist();
      render();
      announce(turnOn ? "An opponent piece is on the board." : "Opponent piece removed.");
    };
    if (state.placements.length === 0) {
      apply();
      return;
    }
    opponentInput.checked = state.opponent !== null;
    modal = {
      kind: "confirm",
      message: "Change the opponent setting? The pieces you placed will be cleared.",
      confirmLabel: "Change",
      onConfirm: apply,
    };
    renderModal();
  });
  must("#undo-btn").addEventListener("click", () => doUndo());
  must("#reset-btn").addEventListener("click", () => {
    const open = () => openSetup();
    if (state.placements.length === 0) {
      open();
      return;
    }
    modal = {
      kind: "confirm",
      message: "Choose a new game? The pieces on this board will be cleared when you start.",
      confirmLabel: "New game",
      onConfirm: open,
    };
    renderModal();
  });
  must("#inspect-btn").addEventListener("click", () => {
    if (inspecting) exitInspect();
    else enterInspect();
  });
  must(".mark").append(pieceIconImage("queen"));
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
      state = emptyGame(n, state.piece, state.opponent !== null);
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
    symbol.append(pieceIconImage(piece));
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = PIECE_LABEL[piece];
    button.append(symbol, name);
    button.addEventListener("click", () => changeSetup(() => {
      state = emptyGame(state.n, piece, state.opponent !== null);
      afterSetupChange();
    }));
    piecesEl.append(button);
  }
}

function openSetup(): void {
  setupOpen = true;
  inspecting = false;
  inspected = null;
  selected = null;
  hintSquare = null;
  hintMessage = "";
  clearNotice();
  render();
  announce("Choose a board, then start.");
}

function beginPlay(): void {
  setupOpen = false;
  state = state.opponent ? rerollOpponent(state) : resetPlacements(state);
  selected = null;
  inspected = null;
  inspecting = false;
  hintSquare = null;
  hintMessage = "";
  cursor = centerOf(state.n);
  clearNotice();
  requestProof();
  persist();
  render();
  announce(state.opponent ? "New game. The opponent has a new square." : "New game.");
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
  if (state.opponent && squareKey(state.opponent) === squareKey(square)) {
    flash("The opponent occupies that square.");
    return;
  }
  if (opponentAttackKeys(state).has(squareKey(square))) {
    flash("The opponent attacks this square. You can cover it, but you cannot place a piece here.");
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
  const stuck = isStuck(state);
  if (won) rememberBest();
  persist();
  render();
  const name = algebraic(square);
  announce(
    won
      ? `Placed a ${PIECE_LABEL[state.piece].toLowerCase()} on ${name}. The board is covered.`
      : stuck
        ? stuckText(openCount(state))
        : `Placed a ${PIECE_LABEL[state.piece].toLowerCase()} on ${name}. ${openCount(state)} squares open.`,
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
  if (isWon(state) || isStuck(state)) return;
  const suggested = hint(state, state.opponent ? null : currentProof()?.witness ?? null);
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

function consumeUpdateResult(): void {
  const params = new URLSearchParams(window.location.search);
  if (params.has("refresh")) {
    params.delete("refresh");
    const query = params.toString();
    const next = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
    history.replaceState(null, "", next);
  }
  try {
    if (sessionStorage.getItem(UPDATED_FLAG) === "1") {
      sessionStorage.removeItem(UPDATED_FLAG);
      updateMessage = UPDATE_DONE;
      window.setTimeout(() => {
        if (updateMessage !== UPDATE_DONE) return;
        updateMessage = "";
        render();
      }, 3200);
    }
  } catch {
    // Private mode can block sessionStorage. The reload still happened.
  }
}

function browserUpdateHost(): UpdateHost {
  return {
    async getRegistration() {
      if (!("serviceWorker" in navigator)) return undefined;
      swRegistration = swRegistration ?? (await navigator.serviceWorker.getRegistration());
      return swRegistration;
    },
    hasController() {
      return "serviceWorker" in navigator && navigator.serviceWorker.controller != null;
    },
    cacheKeys() {
      return "caches" in window ? caches.keys() : Promise.resolve([]);
    },
    deleteCache(name: string) {
      return caches.delete(name);
    },
    reload() {
      const url = new URL(window.location.href);
      url.searchParams.set("refresh", String(Date.now()));
      window.location.replace(url.toString());
    },
    markUpdated() {
      try {
        sessionStorage.setItem(UPDATED_FLAG, "1");
      } catch {
        // The reload still fetches a fresh copy.
      }
    },
    wait(ms: number) {
      return new Promise((resolve) => {
        window.setTimeout(resolve, ms);
      });
    },
  };
}

function showUpdateMessage(message: string): void {
  updateMessage = message;
  render();
  if (message !== UPDATE_LATEST && message !== UPDATE_DONE) return;
  window.setTimeout(() => {
    if (updateMessage !== message) return;
    updateMessage = "";
    render();
  }, 3200);
}

async function runUpdateCheck(): Promise<void> {
  if (updateBusy) return;
  updateBusy = true;
  updateMessage = UPDATE_CHECKING;
  render();
  const outcome = await checkForAppUpdate(browserUpdateHost());
  updateBusy = false;
  if (outcome === "latest") {
    updateBanner = false;
    showUpdateMessage(UPDATE_LATEST);
    return;
  }
  updateMessage = UPDATE_CHECKING;
  render();
}

async function refreshFromBanner(): Promise<void> {
  if (updateBusy) return;
  updateBusy = true;
  updateMessage = UPDATE_CHECKING;
  render();
  const registration = await browserUpdateHost().getRegistration();
  await refreshToLatest(browserUpdateHost(), registration ?? null);
  updateBusy = false;
  showUpdateMessage(UPDATE_DONE);
}

function noteFreshWorker(): void {
  if (!("serviceWorker" in navigator) || navigator.serviceWorker.controller == null) return;
  updateBanner = true;
  if (!updateMessage) render();
}

function registerAppServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  registerSW({
    immediate: true,
    onNeedRefresh() {
      noteFreshWorker();
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      swRegistration = registration;
      const refresh = () => {
        registration.update().catch(() => {});
      };
      refresh();
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") refresh();
      });
      registration.addEventListener("updatefound", () => {
        noteFreshWorker();
      });
    },
  });
}

function render(): void {
  shellEl.classList.toggle("setup", setupOpen);
  shellEl.classList.toggle("playing", !setupOpen);
  must("#version").textContent = `v${APP_VERSION}`;
  const updateNote = must("#update-note");
  updateNote.hidden = updateMessage.length === 0;
  updateNote.textContent = updateMessage;
  const updateBannerEl = must<HTMLButtonElement>("#update-banner");
  updateBannerEl.hidden = !updateBanner && updateMessage.length === 0;
  updateBannerEl.textContent = updateMessage || UPDATE_BANNER;
  must<HTMLButtonElement>("#update-btn").disabled = updateBusy;
  opponentInput.checked = state.opponent !== null;
  for (const button of sizesEl.querySelectorAll<HTMLButtonElement>(".size-btn")) {
    button.setAttribute("aria-pressed", button.dataset.size === String(state.n) ? "true" : "false");
  }
  for (const button of piecesEl.querySelectorAll<HTMLButtonElement>(".piece-btn")) {
    button.setAttribute("aria-pressed", button.dataset.piece === state.piece ? "true" : "false");
  }
  const covered = coveredKeys(state);
  const total = goalSize(state);
  const open = openCount(state);
  const stuck = isStuck(state);
  const proof = state.opponent ? null : currentProof();
  const count = state.placements.length;

  must("#stats").innerHTML = `
    <div class="stat ${proof && count > proof.count ? "over" : ""}"><b>${count}</b><span>Pieces</span></div>
    <div class="stat ${stuck ? "stuck" : ""}"><b>${open}</b><span>${stuck ? "Can't cover" : "Open"}</span></div>
    <div class="stat ${proof && count === proof.count && open === 0 ? "good" : ""}"><b>${proof ? proof.count : "—"}</b><span>${proof ? "Minimum" : "Minimum unknown"}</span></div>
  `;
  const meter = must("#meter");
  meter.setAttribute("aria-valuemax", String(total));
  meter.setAttribute("aria-valuenow", String(covered.size));
  must<HTMLElement>("#meter-bar").style.width = `${(covered.size / total) * 100}%`;

  const best = storage ? readBest(storage, state.piece, state.n, state.opponent !== null) : null;
  must("#best-line").textContent = best
    ? `Best saved score: ${best} ${best === 1 ? "piece" : "pieces"}.`
    : "No saved score for this puzzle yet.";

  must("#coach").textContent = coaching(open, total, proof, count, stuck);
  const pieceWord = count === 1 ? "piece" : "pieces";
  must("#play-status").textContent = stuck
    ? `${stuckText(open)} · ${count} ${pieceWord}`
    : `${open} open · ${count} ${pieceWord}`;
  const stuckBanner = must("#stuck-banner");
  stuckBanner.hidden = !stuck;
  stuckBanner.textContent = stuck ? stuckText(open) : "";
  const hintLine = must("#hint-line");
  hintLine.textContent = notice || (inspecting ? "" : hintMessage);
  hintLine.classList.toggle("notice", notice.length > 0);
  hintLine.hidden = hintLine.textContent.length === 0;
  const inspectLine = must("#inspect-line");
  const inspectMessage = inspectText();
  const idleInspect = !inspecting && selected == null;
  inspectLine.textContent = idleInspect ? "" : inspectMessage;
  inspectLine.hidden = idleInspect;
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
  must<HTMLButtonElement>("#undo-btn").disabled = count === 0;

  syncBoard(covered);
  if (isStandalone()) installBtn.hidden = true;
  fitBoard();
}

function stuckText(open: number): string {
  const noun = open === 1 ? "square" : "squares";
  return `Stuck: ${open} ${noun} can't be covered`;
}

function coaching(open: number, total: number, proof: KnownMinimum | null, count: number, stuck: boolean): string {
  if (stuck) return `${stuckText(open)}. Undo, or start a new game.`;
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
      const isOpponent = state.opponent?.r === r && state.opponent.c === c;
      const isCovered = covered.has(key);
      const occupiedIndex = state.placements.findIndex((placed) => placed.r === r && placed.c === c);
      const hinted = hintSquare?.r === r && hintSquare.c === c;
      const noPlace = !isOpponent && occupiedIndex < 0 && opponentAttackKeys(state).has(key);
      button.className = [
        "sq",
        dark ? "dark" : "",
        isCovered ? "covered" : "",
        lit.has(key) ? "lit" : "",
        hinted ? "hinted" : "",
        occupiedIndex >= 0 ? "occupied" : "",
        isOpponent ? "opponent" : "",
      ].filter(Boolean).join(" ");
      button.tabIndex = cursor.r === r && cursor.c === c ? 0 : -1;
      button.replaceChildren();
      if (occupiedIndex >= 0) {
        const token = document.createElement("span");
        token.className = credited.has(occupiedIndex) ? "token credited" : "token";
        token.append(pieceIconImage(state.piece));
        button.append(token);
      } else if (isOpponent) {
        const token = document.createElement("span");
        token.className = "token opponent-token";
        token.append(pieceIconImage(state.piece, "black"));
        button.append(token);
      }
      if (noPlace) {
        const ban = document.createElement("span");
        ban.className = "ban";
        ban.setAttribute("aria-hidden", "true");
        button.append(ban);
      }
      const parts = [algebraic(square)];
      if (isOpponent) parts.push(`opponent ${PIECE_LABEL[state.piece]}`);
      else if (occupiedIndex >= 0) parts.push(PIECE_LABEL[state.piece]);
      else if (isCovered) parts.push("covered");
      else parts.push("empty");
      if (noPlace) parts.push("opponent attacks, no placement");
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
    </ul>
    <p>Pieces always block lines. A rook, bishop, or queen includes the first piece on a line and stops there. Knights jump. Placing a piece can cut a line that was open before, including the opponent’s line.</p>
    <p>Opponent piece is optional. A new game places one enemy piece of the same type on a random square, and it stays there until the next new game. You do not have to cover that square. Squares it attacks still have to be visited, but you cannot put a piece on them. The minimum is not shown while an opponent piece is on the board.</p>
    <p>Start leaves this setup behind so the board can use the screen. New game brings the setup back.</p>
    <p>If the squares still open cannot be covered by any legal placement, the game is stuck. That is not a win. Undo, or start a new game.</p>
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
    beginPlay();
    closeModal();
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
  if (state.opponent) {
    proved = null;
    return;
  }
  const known = knownMinimum(state.piece, state.n) ?? sessionProofs.get(key) ?? null;
  proved = known;
  if (known) return;
  requestId += 1;
  worker.postMessage({
    id: requestId,
    n: state.n,
    piece: state.piece,
  });
}

function currentProof(): KnownMinimum | null {
  if (state.opponent) return null;
  return proved && proved.count > 0 ? proved : null;
}

function proofKey(game: GameState): string {
  return `${game.piece}:${game.n}`;
}

function rememberBest(): void {
  if (!storage || !isWon(state)) return;
  writeBest(storage, state.piece, state.n, state.placements.length, state.opponent !== null);
}

function persist(): void {
  if (!storage || setupOpen) return;
  writeGame(storage, {
    n: state.n,
    piece: state.piece,
    placements: state.placements,
    opponent: state.opponent !== null,
    opponentSquare: state.opponent,
  });
}

function flash(message: string): void {
  notice = message;
  window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => {
    notice = "";
    const line = document.querySelector<HTMLElement>("#hint-line");
    if (line) {
      line.textContent = hintMessage;
      line.classList.remove("notice");
    }
  }, 3200);
  render();
}

function clearNotice(): void {
  notice = "";
  window.clearTimeout(noticeTimer);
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
  if (setupOpen) return;
  const wrapStyle = getComputedStyle(wrapEl);
  const padX = parseFloat(wrapStyle.paddingLeft) + parseFloat(wrapStyle.paddingRight);
  const padY = parseFloat(wrapStyle.paddingTop) + parseFloat(wrapStyle.paddingBottom);
  const gutter = 16 + 4;
  const innerW = frameEl.clientWidth - padX - gutter;
  const innerH = frameEl.clientHeight - padY - gutter;
  let cell = Math.floor(Math.min(innerW, innerH) / state.n);
  applyCell(Math.max(8, cell));
  const wrapBox = wrapEl.getBoundingClientRect();
  const frameBox = frameEl.getBoundingClientRect();
  const shellStyle = getComputedStyle(shellEl);
  const limit = window.innerHeight - (parseFloat(shellStyle.paddingBottom) || 0);
  const overflow = Math.max(
    wrapBox.right - frameBox.right,
    wrapBox.bottom - frameBox.bottom,
    wrapBox.bottom - limit,
    0,
  );
  if (overflow > 1) applyCell(Math.max(8, cell - Math.ceil(overflow / state.n) - 1));
}

function focusCursor(): void {
  cells.get(squareKey(cursor))?.focus();
}

function announce(message: string): void {
  must("#live").textContent = message;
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
    placements: saved.placements,
    opponent: saved.opponent ? saved.opponentSquare ?? randomSquareFallback(saved.n) : null,
  };
}

function randomSquareFallback(n: number): Square {
  return { r: Math.floor(Math.random() * n), c: Math.floor(Math.random() * n) };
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
