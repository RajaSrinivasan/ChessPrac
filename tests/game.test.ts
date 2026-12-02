import { describe, expect, it } from "vitest";
import {
  chooseOpponentSquare,
  coveredKeys,
  goalSize,
  hint,
  isStuck,
  isWon,
  openCount,
  opponentAttackKeys,
  place,
  uncoverableCount,
  undo,
  type GameState,
} from "../src/chess/game";
import type { PieceKind } from "../src/chess/types";
import { rookWitness } from "../src/chess/formulas";
import {
  BEST_STORAGE_KEY,
  GAME_STORAGE_KEY,
  readBest,
  readGame,
  writeBest,
  writeGame,
} from "../src/chess/storage";

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(key: string) {
      return data.get(key) ?? null;
    },
    key(index: number) {
      return [...data.keys()][index] ?? null;
    },
    removeItem(key: string) {
      data.delete(key);
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

describe("game flow", () => {
  it("places, undoes, and wins with an optimal rook set", () => {
    let state: GameState = { n: 4, piece: "rook", placements: [], opponent: null };
    const witness = rookWitness(4);
    for (const square of witness) state = place(state, square);
    expect(isWon(state)).toBe(true);
    expect(state.placements).toHaveLength(4);
    state = undo(state);
    expect(isWon(state)).toBe(false);
    expect(state.placements).toHaveLength(3);
  });

  it("refuses a second piece on the same square", () => {
    const state = place(
      { n: 4, piece: "queen", placements: [{ r: 1, c: 1 }], opponent: null },
      { r: 1, c: 1 },
    );
    expect(state.placements).toHaveLength(1);
  });

  it("hints a square from the witness while the player follows it", () => {
    const witness = rookWitness(4);
    const state = {
      n: 4,
      piece: "rook" as const,
      placements: [witness[0]!],
      opponent: null,
    };
    const suggested = hint(state, witness);
    expect(suggested?.fromOptimal).toBe(true);
    expect(witness).toContainEqual(suggested?.square);
  });

  it("falls back to a greedy hint after a piece outside the witness", () => {
    const state = {
      n: 4,
      piece: "rook" as const,
      placements: [{ r: 2, c: 2 }],
      opponent: null,
    };
    const suggested = hint(state, rookWitness(4));
    expect(suggested).not.toBeNull();
    expect(suggested?.fromOptimal).toBe(false);
  });
});

describe("saved scores", () => {
  it("keeps the best score and restores a game", () => {
    const store = memory();
    expect(writeBest(store, "queen", 8, 6)).toBe(6);
    expect(writeBest(store, "queen", 8, 7)).toBe(6);
    expect(writeBest(store, "queen", 8, 5)).toBe(5);
    expect(readBest(store, "queen", 8)).toBe(5);
    expect(readBest(store, "queen", 8, true)).toBeNull();

    writeGame(store, {
      n: 5,
      piece: "knight",
      placements: [{ r: 1, c: 2 }],
      opponent: false,
      opponentSquare: null,
    });
    expect(readGame(store)?.placements).toEqual([{ r: 1, c: 2 }]);
    writeGame(store, {
      n: 5,
      piece: "knight",
      placements: [
        { r: 0, c: 0 },
        { r: 0, c: 0 },
      ],
      opponent: false,
      opponentSquare: null,
    });
    expect(readGame(store)).toBeNull();
  });

  it("ignores leftover king and pawn saves without disturbing current scores", () => {
    const store = memory();
    store.setItem(
      BEST_STORAGE_KEY,
      JSON.stringify({
        "king:8:open": 9,
        "pawn:8:open": 28,
        "queen:8:open": 6,
      }),
    );
    expect(readBest(store, "queen", 8)).toBe(6);
    expect(writeBest(store, "rook", 8, 8)).toBe(8);
    expect(readBest(store, "queen", 8)).toBe(6);

    store.setItem(
      GAME_STORAGE_KEY,
      JSON.stringify({
        n: 8,
        piece: "pawn",
        blocking: false,
        placements: [{ r: 0, c: 0 }],
      }),
    );
    expect(readGame(store)).toBeNull();
    store.setItem(
      GAME_STORAGE_KEY,
      JSON.stringify({
        n: 8,
        piece: "king",
        blocking: true,
        placements: [],
      }),
    );
    expect(readGame(store)).toBeNull();
  });

  it("still reads a game saved before the blocking setting was removed", () => {
    const store = memory();
    store.setItem(
      GAME_STORAGE_KEY,
      JSON.stringify({
        n: 6,
        piece: "bishop",
        blocking: true,
        placements: [{ r: 1, c: 1 }],
      }),
    );
    const game = readGame(store);
    expect(game?.piece).toBe("bishop");
    expect(game?.opponent).toBe(false);
    expect(game?.placements).toEqual([{ r: 1, c: 1 }]);
  });
});

describe("opponent piece", () => {
  const base: GameState = {
    n: 4,
    piece: "rook",
    placements: [],
    opponent: { r: 0, c: 2 },
  };

  it("excludes only the opponent square from the goal and forbids its attacks", () => {
    expect(goalSize(base)).toBe(15);
    const attacks = opponentAttackKeys(base);
    expect(attacks.has("0,0")).toBe(true);
    expect(attacks.has("0,3")).toBe(true);
    expect(attacks.has("2,2")).toBe(true);
    expect(attacks.has("0,2")).toBe(false);
    expect(place(base, { r: 0, c: 0 }).placements).toHaveLength(0);
    expect(place(base, { r: 1, c: 0 }).placements).toEqual([{ r: 1, c: 0 }]);
  });

  it("recomputes the opponent attack when a player piece blocks the line", () => {
    const blocked: GameState = { ...base, placements: [{ r: 0, c: 1 }] };
    const attacks = opponentAttackKeys(blocked);
    expect(attacks.has("0,1")).toBe(true);
    expect(attacks.has("0,0")).toBe(false);
    const covered = place(blocked, { r: 0, c: 0 });
    expect(covered.placements).toEqual([
      { r: 0, c: 1 },
      { r: 0, c: 0 },
    ]);
    expect(coveredKeys(covered).has("0,0")).toBe(true);
    expect(coveredKeys(covered).has("0,2")).toBe(false);
    expect(goalSize(covered)).toBe(15);
    expect(isWon(covered)).toBe(false);
  });

  it("does not move the opponent when the player undoes", () => {
    const placed = place(base, { r: 3, c: 3 });
    const undone = undo(placed);
    expect(undone.opponent).toEqual({ r: 0, c: 2 });
    expect(undone.placements).toHaveLength(0);
  });
});

function playUntilBlocked(state: GameState): GameState {
  for (let guard = 0; guard < 300 && !isWon(state) && !isStuck(state); guard += 1) {
    const suggested = hint(state, null);
    expect(suggested, "a non-stuck board still has a useful placement").not.toBeNull();
    const next = place(state, suggested!.square);
    expect(next.placements).toHaveLength(state.placements.length + 1);
    state = next;
  }
  return state;
}

describe("stuck boards", () => {
  it("is not stuck before any pieces are placed with no opponent", () => {
    const state: GameState = { n: 8, piece: "queen", placements: [], opponent: null };
    expect(isStuck(state)).toBe(false);
    expect(uncoverableCount(state)).toBe(0);
    expect(isWon(state)).toBe(false);
  });

  it("reproduces a stuck end when a bishop opponent blocks the only lines", () => {
    const start: GameState = {
      n: 4,
      piece: "bishop",
      placements: [],
      opponent: { r: 0, c: 0 },
    };
    expect(uncoverableCount(start)).toBeGreaterThan(0);
    expect(isStuck(start)).toBe(false);
    const finished = playUntilBlocked(start);
    expect(isWon(finished)).toBe(false);
    expect(isStuck(finished)).toBe(true);
    expect(openCount(finished)).toBeGreaterThan(0);
    expect(hint(finished, null)).toBeNull();
    expect(isStuck(undo(finished))).toBe(false);
  });

  it("picks an opponent square that leaves every square coverable when one exists", () => {
    const pieces: PieceKind[] = ["rook", "bishop", "knight", "queen"];
    for (const piece of pieces) {
      for (let n = 4; n <= 8; n += 1) {
        const square = chooseOpponentSquare(n, piece, () => 0.17);
        const state: GameState = { n, piece, placements: [], opponent: square };
        expect(uncoverableCount(state), `${piece} ${n} at ${square.r},${square.c}`).toBe(0);
        expect(isStuck(state), `${piece} ${n}`).toBe(false);
      }
    }
  });
});
