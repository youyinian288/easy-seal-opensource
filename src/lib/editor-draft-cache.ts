import type { SealTemplate } from "@/types";

export const EDITOR_DRAFT_STORAGE_KEY = "easy-seal:editor-unsaved-draft";
const MAX_EDITOR_DRAFTS = 8;

export interface PersistedEditorDraft {
  contextKey: string;
  seal: SealTemplate;
  loadedUpdatedAt?: string;
  savedAt: number;
}

interface PersistedEditorDraftBag {
  version: 2;
  drafts: Record<string, PersistedEditorDraft>;
}

let cachedDraftBag: PersistedEditorDraftBag | null = null;
let pendingDraftWrite: PersistedEditorDraft | null = null;
let pendingDraftTimer: number | null = null;

function readDraftBag(): PersistedEditorDraftBag {
  try {
    if (typeof sessionStorage === "undefined") {
      return cachedDraftBag ?? { version: 2, drafts: {} };
    }
    const raw = sessionStorage.getItem(EDITOR_DRAFT_STORAGE_KEY);
    if (raw === null) {
      if (!pendingDraftWrite && cachedDraftBag && Object.keys(cachedDraftBag.drafts).length > 0) {
        cachedDraftBag = { version: 2, drafts: {} };
      }
      if (!cachedDraftBag) {
        cachedDraftBag = { version: 2, drafts: {} };
      }
      return cachedDraftBag;
    }
    if (cachedDraftBag) return cachedDraftBag;
    const parsed = JSON.parse(raw) as Partial<PersistedEditorDraftBag & PersistedEditorDraft>;
    if (parsed && parsed.version === 2 && parsed.drafts && typeof parsed.drafts === "object") {
      cachedDraftBag = { version: 2, drafts: parsed.drafts };
      return cachedDraftBag;
    }
    if (parsed && typeof parsed.contextKey === "string" && parsed.seal) {
      cachedDraftBag = {
        version: 2,
        drafts: { [parsed.contextKey]: parsed as PersistedEditorDraft },
      };
      return cachedDraftBag;
    }
    cachedDraftBag = { version: 2, drafts: {} };
    return cachedDraftBag;
  } catch {
    cachedDraftBag = { version: 2, drafts: {} };
    return cachedDraftBag;
  }
}

export function readEditorDraft(contextKey: string): PersistedEditorDraft | null {
  const bag = readDraftBag();
  const entry = bag.drafts[contextKey];
  if (!entry || entry.contextKey !== contextKey || !entry.seal) return null;
  return entry;
}

export function writeEditorDraft(draft: PersistedEditorDraft): void {
  try {
    if (typeof sessionStorage === "undefined") return;
    const bag = readDraftBag();
    bag.drafts[draft.contextKey] = draft;
    const entries = Object.entries(bag.drafts)
      .sort((a, b) => b[1].savedAt - a[1].savedAt)
      .slice(0, MAX_EDITOR_DRAFTS);
    cachedDraftBag = { version: 2, drafts: Object.fromEntries(entries) };
    sessionStorage.setItem(EDITOR_DRAFT_STORAGE_KEY, JSON.stringify(cachedDraftBag));
  } catch {
    // Ignore storage quota errors
  }
}

export function flushPendingEditorDraft(): void {
  if (pendingDraftTimer !== null) {
    if (typeof window !== "undefined") {
      window.clearTimeout(pendingDraftTimer);
    }
    pendingDraftTimer = null;
  }
  if (pendingDraftWrite) {
    const draft = pendingDraftWrite;
    pendingDraftWrite = null;
    writeEditorDraft(draft);
  }
}

export function scheduleWriteEditorDraft(draft: PersistedEditorDraft): void {
  pendingDraftWrite = draft;
  // Keep in-memory cache up to date immediately for same-session reads.
  const bag = readDraftBag();
  bag.drafts[draft.contextKey] = draft;
  if (typeof window === "undefined") {
    flushPendingEditorDraft();
    return;
  }
  if (pendingDraftTimer !== null) {
    window.clearTimeout(pendingDraftTimer);
  }
  pendingDraftTimer = window.setTimeout(flushPendingEditorDraft, 400);
}

export function clearEditorDraft(contextKey?: string): void {
  try {
    if (pendingDraftTimer !== null && (!contextKey || pendingDraftWrite?.contextKey === contextKey)) {
      if (typeof window !== "undefined") {
        window.clearTimeout(pendingDraftTimer);
      }
      pendingDraftTimer = null;
      pendingDraftWrite = null;
    } else if (!contextKey || pendingDraftWrite?.contextKey === contextKey) {
      pendingDraftWrite = null;
    }
    if (typeof sessionStorage === "undefined") return;
    if (!contextKey) {
      cachedDraftBag = { version: 2, drafts: {} };
      sessionStorage.removeItem(EDITOR_DRAFT_STORAGE_KEY);
      return;
    }
    const bag = readDraftBag();
    if (!(contextKey in bag.drafts)) return;
    delete bag.drafts[contextKey];
    if (Object.keys(bag.drafts).length === 0) {
      sessionStorage.removeItem(EDITOR_DRAFT_STORAGE_KEY);
    } else {
      sessionStorage.setItem(EDITOR_DRAFT_STORAGE_KEY, JSON.stringify(bag));
    }
  } catch {
    // Ignore
  }
}

/**
 * Cancels any pending debounced draft write, drops the in-memory draft cache,
 * and removes the sessionStorage key (e.g. during Settings local data wipe).
 */
export function resetEditorDraftCache(): void {
  if (pendingDraftTimer !== null) {
    if (typeof window !== "undefined") {
      window.clearTimeout(pendingDraftTimer);
    }
    pendingDraftTimer = null;
  }
  pendingDraftWrite = null;
  cachedDraftBag = null;
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem(EDITOR_DRAFT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restrictions
  }
}
