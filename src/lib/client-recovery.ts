export const STALE_RELOAD_STORAGE_KEY = "easy-seal:stale-asset-reload-at";
const SETTINGS_STORAGE_KEY = "easy-seal-settings";
const CACHE_PREFIX = "easy-seal-";

const STALE_ASSET_ERROR_PATTERNS = [
  /chunkloaderror/i,
  /loading chunk .* failed/i,
  /loading css chunk .* failed/i,
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /error loading dynamically imported module/i,
  /unable to preload css/i,
];

let recoveryReloadInFlight = false;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function isStaleAssetError(error: unknown): boolean {
  if (!error) return false;

  if (typeof error === "object" && "name" in error) {
    const name = (error as { name?: unknown }).name;
    if (typeof name === "string" && name === "ChunkLoadError") {
      return true;
    }
  }

  let message = "";
  if (typeof error === "string") {
    message = error;
  } else if (error instanceof Error) {
    message = `${error.name} ${error.message}`;
  } else if (typeof error === "object" && "message" in error) {
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === "string") {
      message = msg;
    }
  }

  if (!message) return false;
  return STALE_ASSET_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

export function isStaticAssetLoadTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const candidate = target as {
    tagName?: unknown;
    src?: unknown;
    href?: unknown;
  };
  const tagName =
    typeof candidate.tagName === "string" ? candidate.tagName.toUpperCase() : "";
  if (tagName === "SCRIPT" && typeof candidate.src === "string") {
    return candidate.src.includes("/_next/static/");
  }
  if (tagName === "LINK" && typeof candidate.href === "string") {
    return candidate.href.includes("/_next/static/");
  }
  return false;
}

export async function clearAppCachesAndUnregisterSw(): Promise<void> {
  try {
    if (typeof caches !== "undefined" && typeof caches.keys === "function") {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX))
          .map((key) => caches.delete(key).catch(() => false)),
      );
    }
  } catch {
    // Ignore Cache Storage restrictions
  }

  try {
    if (
      typeof navigator !== "undefined" &&
      "serviceWorker" in navigator &&
      typeof navigator.serviceWorker.getRegistrations === "function"
    ) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map((registration) =>
          registration.unregister().catch(() => false),
        ),
      );
    }
  } catch {
    // Ignore Service Worker unregister errors
  }
}

export function resetCorruptedSettingsIfNeeded(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw === null) return false;
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed) || !isPlainObject(parsed.state)) {
      window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
      return true;
    }
    return false;
  } catch {
    try {
      window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
      return true;
    } catch {
      return false;
    }
  }
}

export async function attemptAutoReloadForStaleAsset(
  cooldownMs = 30_000,
): Promise<boolean> {
  if (typeof window === "undefined" || recoveryReloadInFlight) {
    return false;
  }

  try {
    const raw = window.sessionStorage.getItem(STALE_RELOAD_STORAGE_KEY);
    const lastAttempt = raw ? Number(raw) : Number.NaN;
    if (Number.isFinite(lastAttempt) && Date.now() - lastAttempt < cooldownMs) {
      return false;
    }
    window.sessionStorage.setItem(STALE_RELOAD_STORAGE_KEY, String(Date.now()));
  } catch {
    // Without sessionStorage cooldown tracking, avoid risking a reload loop.
    return false;
  }

  recoveryReloadInFlight = true;
  await Promise.race([
    clearAppCachesAndUnregisterSw(),
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, 1500);
    }),
  ]);
  window.location.reload();
  return true;
}
