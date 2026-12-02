import { describe, expect, it } from "vitest";
import { hint, isWon, place, undo, type GameState } from "../src/chess/game";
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
    let state: GameState = { n: 4, piece: "rook", blocking: false, placements: [] };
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
      { n: 4, piece: "queen", blocking: false, placements: [{ r: 1, c: 1 }] },
      { r: 1, c: 1 },
    );
    expect(state.placements).toHaveLength(1);
  });

  it("hints a square from the witness while the player follows it", () => {
    const witness = rookWitness(4);
    const state = {
      n: 4,
      piece: "rook" as const,
      blocking: false,
      placements: [witness[0]!],
    };
    const suggested = hint(state, witness);
    expect(suggested?.fromOptimal).toBe(true);
    expect(witness).toContainEqual(suggested?.square);
  });

  it("falls back to a greedy hint after a piece outside the witness", () => {
    const state = {
      n: 4,
      piece: "rook" as const,
      blocking: true,
      placements: [{ r: 2, c: 2 }],
    };
    const suggested = hint(state, rookWitness(4));
    expect(suggested).not.toBeNull();
    expect(suggested?.fromOptimal).toBe(false);
  });
});

describe("saved scores", () => {
  it("keeps the best score and restores a game", () => {
    const store = memory();
    expect(writeBest(store, "queen", 8, false, 6)).toBe(6);
    expect(writeBest(store, "queen", 8, false, 7)).toBe(6);
    expect(writeBest(store, "queen", 8, false, 5)).toBe(5);
    expect(readBest(store, "queen", 8, false)).toBe(5);
    expect(readBest(store, "queen", 8, true)).toBeNull();

    writeGame(store, {
      n: 5,
      piece: "knight",
      blocking: false,
      placements: [{ r: 1, c: 2 }],
    });
    expect(readGame(store)?.placements).toEqual([{ r: 1, c: 2 }]);
    writeGame(store, {
      n: 5,
      piece: "knight",
      blocking: false,
      placements: [
        { r: 0, c: 0 },
        { r: 0, c: 0 },
      ],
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
    expect(readBest(store, "queen", 8, false)).toBe(6);
    expect(writeBest(store, "rook", 8, false, 8)).toBe(8);
    expect(readBest(store, "queen", 8, false)).toBe(6);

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
});
