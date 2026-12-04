/** Shown next to Update app. Matches the service-worker cache generation. */
export const APP_VERSION = "6";

export const UPDATE_CHECKING = "Checking for update…";
export const UPDATE_DONE = "Updated!";
export const UPDATE_LATEST = "You already have the latest version";
export const UPDATE_BANNER = "Update available – tap to refresh";

/** Session-only flag. It is not localStorage, so saved games stay put. */
export const UPDATED_FLAG = "chesspractise.updated";

export type UpdateOutcome = "updated" | "latest";

export interface UpdateHost {
  getRegistration(): Promise<ServiceWorkerRegistration | undefined>;
  /** True when a service worker is already controlling this page. */
  hasController(): boolean;
  cacheKeys(): Promise<string[]>;
  deleteCache(name: string): Promise<boolean>;
  reload(): void;
  markUpdated(): void;
  wait(ms: number): Promise<void>;
}

/**
 * Look for a newer service worker. When one is found, drop Cache Storage,
 * activate it, and reload from the network. Saved games are not touched:
 * this host has no access to localStorage or IndexedDB.
 * When nothing newer is waiting, the installed copy is left as it is.
 */
export async function checkForAppUpdate(host: UpdateHost): Promise<UpdateOutcome> {
  const registration = await host.getRegistration();
  if (!registration) return "latest";

  let found = registration.waiting != null;
  const onFound = () => {
    found = true;
  };
  registration.addEventListener("updatefound", onFound);
  try {
    await registration.update();
  } catch {
    // The check could not reach the server. Keep the installed copy.
  }
  if (registration.installing || registration.waiting) found = true;
  if (!found) {
    await Promise.race([
      new Promise<void>((resolve) => {
        registration.addEventListener("updatefound", () => resolve(), { once: true });
      }),
      host.wait(1200),
    ]);
    if (registration.installing || registration.waiting) found = true;
  }
  registration.removeEventListener("updatefound", onFound);

  if (!found || !host.hasController()) return "latest";
  await refreshToLatest(host, registration);
  return "updated";
}

/** Delete every Cache Storage entry, activate a waiting worker, then reload. */
export async function refreshToLatest(
  host: UpdateHost,
  registration: ServiceWorkerRegistration | null,
): Promise<void> {
  host.markUpdated();
  const keys = await host.cacheKeys();
  await Promise.all(keys.map((key) => host.deleteCache(key)));
  const worker = registration?.waiting ?? registration?.installing ?? null;
  worker?.postMessage({ type: "SKIP_WAITING" });
  if (registration) await registration.unregister();
  host.reload();
}
