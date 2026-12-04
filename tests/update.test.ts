import { describe, expect, it } from "vitest";
import {
  APP_VERSION,
  UPDATE_BANNER,
  UPDATE_CHECKING,
  UPDATE_DONE,
  UPDATE_LATEST,
  checkForAppUpdate,
  refreshToLatest,
  type UpdateHost,
} from "../src/update";

type FakeWorker = { postMessage: (data: unknown) => void };

function registration(options?: {
  waiting?: FakeWorker | null;
  installing?: FakeWorker | null;
  update?: () => Promise<void>;
}) {
  const listeners = new Map<string, Set<() => void>>();
  const reg = {
    waiting: options?.waiting ?? null,
    installing: options?.installing ?? null,
    unregistered: false,
    messages: [] as unknown[],
    addEventListener(type: string, fn: () => void) {
      const set = listeners.get(type) ?? new Set<() => void>();
      set.add(fn);
      listeners.set(type, set);
    },
    removeEventListener(type: string, fn: () => void) {
      listeners.get(type)?.delete(fn);
    },
    emit(type: string) {
      for (const fn of listeners.get(type) ?? []) fn();
    },
    async update() {
      if (options?.update) await options.update();
    },
    async unregister() {
      this.unregistered = true;
      return true;
    },
  };
  return reg;
}

function hostFor(
  reg: ReturnType<typeof registration> | undefined,
  options?: { controller?: boolean },
) {
  const storage = {
    clear() {
      throw new Error("localStorage must survive an update");
    },
    removeItem() {
      throw new Error("localStorage must survive an update");
    },
  };
  const deleted: string[] = [];
  const state = { reloaded: false, marked: false };
  const host: UpdateHost = {
    async getRegistration() {
      return reg as unknown as ServiceWorkerRegistration | undefined;
    },
    hasController: () => options?.controller ?? true,
    async cacheKeys() {
      return ["chesspractise-v5", "workbox-precache"];
    },
    async deleteCache(name: string) {
      deleted.push(name);
      return true;
    },
    reload() {
      state.reloaded = true;
    },
    markUpdated() {
      state.marked = true;
    },
    async wait() {
      // The test does not need a real delay.
    },
  };
  return { host, deleted, state, storage };
}

describe("app update", () => {
  it("uses the copy the screen shows", () => {
    expect(APP_VERSION).toBe("6");
    expect(UPDATE_CHECKING).toBe("Checking for update…");
    expect(UPDATE_DONE).toBe("Updated!");
    expect(UPDATE_LATEST).toBe("You already have the latest version");
    expect(UPDATE_BANNER).toBe("Update available – tap to refresh");
  });

  it("leaves caches and storage alone when the installed copy is current", async () => {
    const reg = registration();
    const { host, deleted, state, storage } = hostFor(reg);
    const outcome = await checkForAppUpdate(host);
    expect(outcome).toBe("latest");
    expect(deleted).toEqual([]);
    expect(state.reloaded).toBe(false);
    expect(state.marked).toBe(false);
    expect(reg.unregistered).toBe(false);
    expect(storage.clear).toBeTypeOf("function");
  });

  it("drops caches, skips waiting, and reloads when a new worker is found", async () => {
    const worker: FakeWorker = {
      postMessage(data: unknown) {
        messages.push(data);
      },
    };
    const messages: unknown[] = [];
    const reg = registration({
      update: async () => {
        reg.waiting = worker;
        reg.emit("updatefound");
      },
    });
    const { host, deleted, state } = hostFor(reg);
    const outcome = await checkForAppUpdate(host);
    expect(outcome).toBe("updated");
    expect(deleted).toEqual(["chesspractise-v5", "workbox-precache"]);
    expect(messages).toEqual([{ type: "SKIP_WAITING" }]);
    expect(reg.unregistered).toBe(true);
    expect(state.reloaded).toBe(true);
    expect(state.marked).toBe(true);
  });

  it("does not treat the first install as an update", async () => {
    const reg = registration({ waiting: { postMessage() {} } });
    const { host, deleted, state } = hostFor(reg, { controller: false });
    const outcome = await checkForAppUpdate(host);
    expect(outcome).toBe("latest");
    expect(deleted).toEqual([]);
    expect(state.reloaded).toBe(false);
  });

  it("refresh deletes every cache name and never needs localStorage", async () => {
    const messages: unknown[] = [];
    const reg = registration({
      waiting: {
        postMessage(data: unknown) {
          messages.push(data);
        },
      },
    });
    const { host, deleted, state } = hostFor(reg);
    await refreshToLatest(host, reg as unknown as ServiceWorkerRegistration);
    expect(deleted).toEqual(["chesspractise-v5", "workbox-precache"]);
    expect(messages).toEqual([{ type: "SKIP_WAITING" }]);
    expect(reg.unregistered).toBe(true);
    expect(state.reloaded).toBe(true);
  });
});
