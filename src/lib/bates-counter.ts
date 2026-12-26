const BATES_STORAGE_KEY = "easy-seal-bates-counters";
const SETTINGS_STORAGE_KEY = "easy-seal-settings";
const BATES_CHANNEL_NAME = "easy-seal-bates-sync";
const BATES_LOCK_NAME = "easy-seal-bates-counter-lock";

export interface BatesReservation {
  key: string;
  prefix: string;
  startNumber: number;
  reservedCount: number;
  reservedNext: number;
}

export interface ReserveBatesOptions {
  prefix: string;
  requestedStart: number;
  count: number;
  knownStoredNext?: number;
  explicitOverride?: boolean;
}

let inProcessQueue: Promise<void> = Promise.resolve();

export function normalizeBatesKey(prefix: string): string {
  return prefix.trim() || "__default__";
}

function getStorage(): Storage | null {
  try {
    if (typeof globalThis !== "undefined" && "localStorage" in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return null;
}

function readLegacySettingsCounters(storage: Storage): Record<string, number> {
  try {
    const raw = storage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { state?: { batesCounters?: Record<string, unknown> } };
    const counters = parsed?.state?.batesCounters;
    if (!counters || typeof counters !== "object") return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(counters)) {
      if (typeof v === "number" && Number.isFinite(v) && v >= 1) {
        out[k] = Math.floor(v);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function readBatesCountersFromStorage(): Record<string, number> {
  const storage = getStorage();
  if (!storage) return {};
  const merged = readLegacySettingsCounters(storage);
  try {
    const raw = storage.getItem(BATES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed === "object") {
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === "number" && Number.isFinite(v) && v >= 1) {
            merged[k] = Math.floor(v);
          }
        }
      }
    }
  } catch {
    // Ignore corrupt JSON
  }
  return merged;
}

export function readBatesNextNumber(prefix: string): number | undefined {
  const counters = readBatesCountersFromStorage();
  return counters[normalizeBatesKey(prefix)];
}

function writeBatesCountersToStorage(counters: Record<string, number>) {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(BATES_STORAGE_KEY, JSON.stringify(counters));
  } catch {
    // Ignore quota errors
  }
}

function broadcastBatesCounters(counters: Record<string, number>) {
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(BATES_CHANNEL_NAME);
      ch.postMessage({ type: "bates-counters", counters });
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel errors
  }
}

async function withBatesLock<T>(fn: () => Promise<T> | T): Promise<T> {
  const runSerialized = async (): Promise<T> => {
    const nav = typeof navigator !== "undefined" ? navigator : undefined;
    const locks = nav && "locks" in nav ? nav.locks : undefined;
    if (locks && typeof locks.request === "function") {
      return await locks.request(BATES_LOCK_NAME, { mode: "exclusive" }, async () => {
        return await fn();
      });
    }
    return await fn();
  };

  let release!: () => void;
  const prev = inProcessQueue;
  inProcessQueue = new Promise<void>((resolve) => {
    release = resolve;
  });
  await prev;
  try {
    return await runSerialized();
  } finally {
    release();
  }
}

/**
 * Atomically reserves a non-overlapping Bates number range across browser tabs.
 * Prevents concurrent or stale tabs from issuing duplicate Bates numbers.
 */
export async function reserveBatesRange(options: ReserveBatesOptions): Promise<BatesReservation> {
  const key = normalizeBatesKey(options.prefix);
  const safeCount = Math.max(0, Math.floor(options.count));
  const safeRequested = Math.max(0, Math.floor(options.requestedStart));

  return await withBatesLock(() => {
    const counters = readBatesCountersFromStorage();
    const storedNext = counters[key];
    const changedByAnotherTab =
      storedNext !== undefined &&
      options.knownStoredNext !== storedNext;

    let startNumber = safeRequested;
    if (storedNext !== undefined) {
      if (changedByAnotherTab) {
        startNumber = Math.max(safeRequested, storedNext);
      } else if (!options.explicitOverride && safeRequested < storedNext) {
        startNumber = storedNext;
      }
    }

    const reservedNext = Math.max(0, startNumber + safeCount);
    if (safeCount > 0) {
      counters[key] =
        storedNext !== undefined && options.explicitOverride
          ? Math.max(storedNext, reservedNext)
          : reservedNext;
      writeBatesCountersToStorage(counters);
      broadcastBatesCounters(counters);
    }

    return {
      key,
      prefix: options.prefix,
      startNumber,
      reservedCount: safeCount,
      reservedNext,
    };
  });
}

/**
 * Reconciles a previously reserved Bates range after stamping finishes, fails, or is cancelled.
 * If cancelled (actualUsedCount === 0) and no other tab reserved after us, rolls the counter back.
 */
export async function reconcileBatesReservation(
  reservation: BatesReservation,
  actualUsedCount: number,
): Promise<number> {
  const safeUsed = Math.max(0, Math.floor(actualUsedCount));
  const desiredNext = Math.max(0, reservation.startNumber + safeUsed);

  return await withBatesLock(() => {
    const counters = readBatesCountersFromStorage();
    const current = counters[reservation.key];

    if (safeUsed === 0) {
      // Cancelled or total failure: roll back only if nobody else reserved past our tail.
      if (current === reservation.reservedNext) {
        counters[reservation.key] = Math.max(0, reservation.startNumber);
        writeBatesCountersToStorage(counters);
        broadcastBatesCounters(counters);
        return counters[reservation.key];
      }
      return current ?? Math.max(0, reservation.startNumber);
    }

    if (desiredNext < reservation.reservedNext) {
      // Fewer pages actually stamped than reserved: reclaim unused tail if nobody moved past us.
      if (current === reservation.reservedNext) {
        counters[reservation.key] = desiredNext;
        writeBatesCountersToStorage(counters);
        broadcastBatesCounters(counters);
        return desiredNext;
      }
      return current ?? desiredNext;
    }

    if (current === undefined || desiredNext > current) {
      counters[reservation.key] = desiredNext;
      writeBatesCountersToStorage(counters);
      broadcastBatesCounters(counters);
      return desiredNext;
    }

    return current;
  });
}

/**
 * Direct write helper used when recording a Bates next number outside reservation.
 */
export function persistBatesNextNumber(prefix: string, nextNumber: number): Record<string, number> {
  const key = normalizeBatesKey(prefix);
  const safeNext = Math.max(1, Math.floor(nextNumber));
  const counters = readBatesCountersFromStorage();
  counters[key] = safeNext;
  writeBatesCountersToStorage(counters);
  broadcastBatesCounters(counters);
  return counters;
}

export function clearStoredBatesCounters() {
  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem(BATES_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
  broadcastBatesCounters({});
}

export function subscribeBatesCounterSync(
  onUpdate: (counters: Record<string, number>) => void,
): () => void {
  if (typeof window === "undefined") return () => {};

  const handleStorage = (event: StorageEvent) => {
    if (event.key === BATES_STORAGE_KEY || event.key === SETTINGS_STORAGE_KEY || event.key === null) {
      onUpdate(readBatesCountersFromStorage());
    }
  };
  window.addEventListener("storage", handleStorage);

  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(BATES_CHANNEL_NAME);
      channel.onmessage = (event: MessageEvent) => {
        if (event.data?.type === "bates-counters" && event.data.counters) {
          onUpdate(readBatesCountersFromStorage());
        }
      };
    }
  } catch {
    channel = null;
  }

  return () => {
    window.removeEventListener("storage", handleStorage);
    channel?.close();
  };
}
