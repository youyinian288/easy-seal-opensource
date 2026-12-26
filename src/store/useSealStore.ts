import { create } from "zustand";
import { useSettingStore, type LanguageCode } from "./useSettingStore";
import { getTranslation } from "@/lib/translations";
import { formatSealDate } from "@/utils/date";
import { sealFonts } from "@/utils/fontUtils";
import { db } from "@/lib/db";
import type { SealTemplate } from "@/types";

export interface UpdateSealOptions {
  /** Optimistic concurrency guard: fails with SealConflictError if DB record changed since loaded. */
  expectedUpdatedAt?: string;
  /** Force overwrite even when expectedUpdatedAt differs. */
  force?: boolean;
}

export class SealConflictError extends Error {
  readonly latestSeal: SealTemplate;
  readonly expectedUpdatedAt: string;

  constructor(latestSeal: SealTemplate, expectedUpdatedAt: string) {
    super("Seal was modified in another tab or window");
    this.name = "SealConflictError";
    this.latestSeal = latestSeal;
    this.expectedUpdatedAt = expectedUpdatedAt;
  }
}

export class SealLimitExceededError extends Error {
  readonly limit: number;
  readonly existingCount: number;
  readonly addingCount: number;

  constructor(limit: number, existingCount: number, addingCount: number) {
    super(`Limit exceeded: ${limit}`);
    this.name = "SealLimitExceededError";
    this.limit = limit;
    this.existingCount = existingCount;
    this.addingCount = addingCount;
  }
}

const SEAL_SYNC_CHANNEL = "easy-seal-seals-sync";
const SEAL_SYNC_PING_KEY = "easy-seal-seal-change-ping";

export interface SealCrossTabEvent {
  type: "updated" | "deleted";
  id: number;
  updatedAt?: string;
  senderId: string;
}

const TAB_SENDER_ID =
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `tab-${Math.random().toString(36).slice(2)}`;

function broadcastSealChange(type: "updated" | "deleted", id: number, updatedAt?: string) {
  const payload: SealCrossTabEvent = { type, id, updatedAt, senderId: TAB_SENDER_ID };
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(SEAL_SYNC_CHANNEL);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel errors
  }
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SEAL_SYNC_PING_KEY, JSON.stringify({ ...payload, ts: Date.now() }));
    }
  } catch {
    // Ignore storage errors
  }
}

export function subscribeSealCrossTabUpdates(
  onEvent: (event: SealCrossTabEvent) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const handlePayload = (raw: unknown) => {
    if (!raw || typeof raw !== "object") return;
    const evt = raw as Partial<SealCrossTabEvent>;
    if (evt.senderId === TAB_SENDER_ID) return;
    if ((evt.type === "updated" || evt.type === "deleted") && typeof evt.id === "number") {
      onEvent(evt as SealCrossTabEvent);
    }
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key !== SEAL_SYNC_PING_KEY || !e.newValue) return;
    try {
      handlePayload(JSON.parse(e.newValue));
    } catch {
      // Ignore corrupt payload
    }
  };
  window.addEventListener("storage", onStorage);

  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(SEAL_SYNC_CHANNEL);
      channel.onmessage = (e: MessageEvent) => handlePayload(e.data);
    }
  } catch {
    channel = null;
  }

  return () => {
    window.removeEventListener("storage", onStorage);
    channel?.close();
  };
}

interface SealState {
  seals: SealTemplate[];
  currentSeal: SealTemplate | null;
  isLoading: boolean;
  error: string | null;
  clearError: () => void;
  loadSeals: () => Promise<void>;
  addSeal: (
    seal: Omit<SealTemplate, "id" | "createdAt" | "updatedAt">,
  ) => Promise<number>;
  addSealsBulk: (
    seals: readonly Omit<SealTemplate, "id" | "createdAt" | "updatedAt">[],
  ) => Promise<number[]>;
  updateSeal: (
    id: number,
    changes: Partial<SealTemplate>,
    options?: UpdateSealOptions,
  ) => Promise<SealTemplate>;
  deleteSeal: (id: number) => Promise<void>;
  setCurrentSealById: (id: number | "new", localeOverride?: LanguageCode) => Promise<void>;
  setCurrentSeal: (seal: SealTemplate) => void;
  resetCurrentSeal: () => void;
}

function formatTodaySealDate(language: LanguageCode, today = new Date()): string {
  if (language === "de") return formatSealDate("DD.MM.YYYY", today);
  if (language === "fr") return formatSealDate("DD/MM/YYYY", today);
  if (language === "en") return formatSealDate("MMM DD YYYY", today);
  const year = today.getFullYear();
  const month = today.getMonth() + 1;
  const day = today.getDate();
  if (language === "zh-CN" || language === "zh-TW") {
    return `${year}年${month}月${day}日`;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const defaultTemplate = (): SealTemplate => ({
  name: "新印章",
  type: "circle",
  config: {
    width: 400,
    height: 400,
    color: "#cf3029",
    borderColor: "#cf3029",
    borderWidth: 10,
    mainText: "某某科技有限公司",
    mainTextConfig: {
      fontFamily: "SimHei",
      fontSize: 48,
      spacing: 2,
      offsetY: 0,
      wordSpacing: 0,
      lineSpacing: 0,
    },
    subText: "合同专用章",
    subTextConfig: {
      layout: "line",
      fontFamily: "SimHei",
      fontSize: 36,
      offsetY: 0,
      wordSpacing: 0,
      lineSpacing: 0,
    },
    code: "123456789",
    codeConfig: {
      layout: "lowerArc",
      fontFamily: "Arial",
      fontSize: 20,
      offsetY: 0,
      wordSpacing: 0,
      lineSpacing: 0,
    },
    date: formatTodaySealDate("zh-CN"),
    dateConfig: {
      fontFamily: "SimSun",
      fontSize: 18,
      offsetY: 0,
      wordSpacing: 0,
      lineSpacing: 0,
    },
    centerIcon: "star",
    centerIconSize: 64,
    texture: "none",
    widthAspectHeight: 1.0,
    physicalWidthMm: 42,
    physicalHeightMm: 42,
  },
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});

let localMirrorTimer: ReturnType<typeof setTimeout> | null = null;
const pendingMirrorSealIds = new Set<number>();

function triggerLocalFolderMirror(sealIds: readonly number[]) {
  if (typeof window === "undefined") return;
  for (const id of sealIds) {
    pendingMirrorSealIds.add(id);
  }
  if (localMirrorTimer) {
    clearTimeout(localMirrorTimer);
  }
  localMirrorTimer = setTimeout(() => {
    localMirrorTimer = null;
    const ids = Array.from(pendingMirrorSealIds);
    pendingMirrorSealIds.clear();
    import("./useLocalFolderStore")
      .then(({ useLocalFolderStore }) => {
        void useLocalFolderStore.getState().mirrorSeals(ids);
      })
      .catch(() => {});
  }, 400);
}

export const useSealStore = create<SealState>((set, get) => ({
  seals: [],
  currentSeal: null,
  isLoading: false,
  error: null,
  clearError: () => set({ error: null }),
  loadSeals: async () => {
    set({ isLoading: true });
    try {
      const seals = await db.seals.orderBy("updatedAt").reverse().toArray();
      set({ seals, error: null });
    } catch (error) {
      const language = useSettingStore.getState().language;
      set({
        error:
          error instanceof Error
            ? error.message
            : getTranslation("errors.loadSealsFailed", language),
      });
      throw error;
    } finally { set({ isLoading: false }); }
  },
  addSeal: async (seal) => {
    const now = new Date().toISOString();
    const id = await db.transaction("rw", db.seals, async () => {
      return await db.seals.add({
        ...seal,
        syncId: seal.syncId ?? crypto.randomUUID(),
        createdAt: now,
        updatedAt: now,
      });
    });
    await get().loadSeals();
    triggerLocalFolderMirror([id]);
    return id;
  },
  addSealsBulk: async (items) => {
    if (items.length === 0) return [];
    const baseMs = Date.now();
    const records: SealTemplate[] = items.map((seal, index) => {
      const timestamp = new Date(baseMs + index).toISOString();
      return {
        ...seal,
        syncId: seal.syncId ?? crypto.randomUUID(),
        createdAt: timestamp,
        updatedAt: timestamp,
      };
    });
    const ids = await db.transaction("rw", db.seals, async () => {
      return (await db.seals.bulkAdd(records, { allKeys: true })) as number[];
    });
    await get().loadSeals();
    triggerLocalFolderMirror(ids);
    return ids;
  },
  updateSeal: async (id, changes, options) => {
    const nextRecord = await db.transaction("rw", db.seals, async () => {
      const existing = await db.seals.get(id);
      if (!existing) {
        throw new Error(
          getTranslation("errors.sealNotFound", useSettingStore.getState().language),
        );
      }
      if (
        options?.expectedUpdatedAt &&
        !options.force &&
        existing.updatedAt !== options.expectedUpdatedAt
      ) {
        throw new SealConflictError(existing, options.expectedUpdatedAt);
      }
      const designEdited = changes.config !== undefined || changes.type !== undefined;
      const hasDistinctIosConfig =
        changes.iosConfig !== undefined && changes.iosConfig !== existing.iosConfig;
      const nowMs = Date.now();
      const prevMs = Date.parse(existing.updatedAt);
      const nextUpdatedAt = new Date(
        Number.isFinite(prevMs) && nowMs <= prevMs ? prevMs + 1 : nowMs,
      ).toISOString();
      const updated: SealTemplate = {
        ...existing,
        ...changes,
        id,
        iosConfig: hasDistinctIosConfig
          ? changes.iosConfig
          : designEdited
            ? undefined
            : existing.iosConfig,
        syncId: existing.syncId ?? crypto.randomUUID(),
        updatedAt: nextUpdatedAt,
      };
      await db.seals.put(updated);
      return updated;
    });
    await get().loadSeals();
    set({ currentSeal: nextRecord });
    broadcastSealChange("updated", id, nextRecord.updatedAt);
    triggerLocalFolderMirror([id]);
    return nextRecord;
  },
  deleteSeal: async (id) => {
    await db.seals.delete(id);
    await get().loadSeals();
    if (get().currentSeal?.id === id) {
      set({ currentSeal: null });
    }
    broadcastSealChange("deleted", id);
  },
  setCurrentSealById: async (id, localeOverride) => {
    if (id === "new") {
      const language = localeOverride ?? useSettingStore.getState().language;
      if (language === "ja" || language === "ko" || language === "de" || language === "fr") {
        const { getAllTemplates } = await import("@/lib/seal-templates");
        const [first] = getAllTemplates(language);
        const defaultName =
          language === "ja"
            ? "新しい印鑑"
            : language === "ko"
              ? "새 도장"
              : language === "de"
                ? "Neuer Stempel"
                : "Nouveau tampon";
        set({ currentSeal: { ...first, id: undefined, name: defaultName } });
      } else if (language === "zh-TW") {
        const base = defaultTemplate();
        set({
          currentSeal: {
            ...base,
            name: "新印章",
            config: {
              ...base.config,
              mainText: "超級酷炫科技有限公司",
              mainTextConfig: {
                ...base.config.mainTextConfig,
                fontFamily: sealFonts.zhTW.serif,
              },
              subText: "合約專用章",
              subTextConfig: {
                ...base.config.subTextConfig,
                fontFamily: sealFonts.zhTW.serif,
              },
              date: formatTodaySealDate("zh-TW"),
              dateConfig: {
                fontSize: 18,
                offsetY: 0,
                ...base.config.dateConfig,
                fontFamily: sealFonts.zhTW.serif,
              },
            },
          },
        });
      } else if (language === "en") {
        const base = defaultTemplate();
        set({
          currentSeal: {
            ...base,
            name: "New Seal",
            config: {
              ...base.config,
              mainText: "ACME GLOBAL TECHNOLOGIES INC.",
              mainTextConfig: {
                ...base.config.mainTextConfig,
                fontFamily: "Arial",
                fontSize: 30,
                wordSpacing: 2,
              },
              subText: "APPROVED",
              subTextConfig: {
                ...base.config.subTextConfig,
                fontFamily: "Arial",
                fontSize: 28,
              },
              code: "EST. 2026",
              date: formatTodaySealDate("en"),
            },
          },
        });
      } else {
        set({ currentSeal: defaultTemplate() });
      }
      return;
    }
    const seal = await db.seals.get(id);
    set({ currentSeal: seal ?? null });
  },
  setCurrentSeal: (seal) => set({ currentSeal: seal }),
  resetCurrentSeal: () => set({ currentSeal: null }),
}));
