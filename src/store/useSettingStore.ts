import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  clearStoredBatesCounters,
  persistBatesNextNumber,
  readBatesCountersFromStorage,
  subscribeBatesCounterSync,
} from "@/lib/bates-counter";

export type LanguageCode = "zh-CN" | "zh-TW" | "ja" | "ko" | "en" | "de" | "fr";

export type LocalFolderScope = "seals" | "seals_and_pdfs";

export function isLocalFolderScope(value: unknown): value is LocalFolderScope {
  return value === "seals" || value === "seals_and_pdfs";
}

export type CoordinateCorner = "bottomRight" | "bottomLeft" | "topRight" | "topLeft" | "center";

export interface CoordinatePreset {
  id: string;
  name: string;
  corner: CoordinateCorner;
  offsetXMm: number;
  offsetYMm: number;
  widthMm?: number;
}

export interface LastStampAnchor {
  corner: CoordinateCorner;
  offsetXMm: number;
  offsetYMm: number;
}

export interface BatchWorkflowProfile {
  id: string;
  name: string;
  pageMode: "last" | "first" | "all" | "odd" | "even" | "range" | "crossPage";
  pageRange?: string;
  positionPreset: CoordinateCorner;
  coordinatePresetId?: string;
  sizeMode: "fixed" | "percentWidth";
  sealWidth: number;
  sealWidthPercent?: number;
  margin: number;
  opacity: number;
  flatten: boolean;
  renamePattern: string;
  batesEnabled: boolean;
  batesPrefix: string;
  batesDigits: number;
  batesPosition: "bottomRight" | "bottomLeft" | "topRight" | "topLeft";
  batesResetPerFile?: boolean;
  includeAuditCsv?: boolean;
}

export const SUPPORTED_LANGUAGES: readonly LanguageCode[] = [
  "zh-CN",
  "zh-TW",
  "ja",
  "ko",
  "en",
  "de",
  "fr",
] as const;

export function isSupportedLanguage(value: unknown): value is LanguageCode {
  return (
    value === "zh-CN" ||
    value === "zh-TW" ||
    value === "ja" ||
    value === "ko" ||
    value === "en" ||
    value === "de" ||
    value === "fr"
  );
}

export function normalizeSupportedLanguage(value: unknown): LanguageCode | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (isSupportedLanguage(trimmed)) return trimmed;
  const lower = trimmed.toLowerCase();
  if (lower === "zh-cn") return "zh-CN";
  if (lower === "zh-tw") return "zh-TW";
  if (lower === "ja" || lower === "ko" || lower === "en" || lower === "de" || lower === "fr") {
    return lower;
  }
  return null;
}

interface SettingState {
  language: LanguageCode;
  defaultApprover: string;
  defaultDepartment: string;
  coordinatePresets: CoordinatePreset[];
  /** Cross-session Bates end-number memory keyed by normalized prefix. */
  batesCounters: Record<string, number>;
  /** Remember last relative stamp placement anchor per seal id (0 = generic fallback). */
  rememberLastPosition: boolean;
  lastStampAnchors: Record<string, LastStampAnchor>;
  /** Saved business batch workflow profiles (AEC Submittal, Legal Case, AP Invoices, etc.). */
  batchWorkflows: BatchWorkflowProfile[];
  /** Scope mirrored to a user-selected local directory (seals only or seals + PDFs). */
  localFolderScope: LocalFolderScope;
  /** Whether the user dismissed the gentle first-save prompt to pick a local directory. */
  localFolderPromptDismissed: boolean;
  setLanguage: (language: LanguageCode) => void;
  setLocalFolderScope: (scope: LocalFolderScope) => void;
  setLocalFolderPromptDismissed: (dismissed: boolean) => void;
  setDefaultApprover: (name: string) => void;
  setDefaultDepartment: (dept: string) => void;
  addCoordinatePreset: (preset: Omit<CoordinatePreset, "id">) => CoordinatePreset;
  removeCoordinatePreset: (id: string) => void;
  mergeCoordinatePresets: (presets: readonly CoordinatePreset[]) => void;
  recordBatesNextNumber: (prefix: string, nextNumber: number) => void;
  syncBatesCounters: (counters?: Record<string, number>) => void;
  setRememberLastPosition: (enabled: boolean) => void;
  setLastStampAnchor: (sealKey: string, anchor: LastStampAnchor) => void;
  addBatchWorkflow: (workflow: Omit<BatchWorkflowProfile, "id">) => BatchWorkflowProfile;
  removeBatchWorkflow: (id: string) => void;
  mergeBatchWorkflows: (workflows: readonly BatchWorkflowProfile[]) => void;
  clearSensitiveSettings: () => void;
}

export const useSettingStore = create<SettingState>()(
  persist(
    (set) => ({
      language: "zh-CN",
      defaultApprover: "",
      defaultDepartment: "",
      coordinatePresets: [],
      batesCounters: {},
      rememberLastPosition: true,
      lastStampAnchors: {},
      batchWorkflows: [],
      localFolderScope: "seals_and_pdfs",
      localFolderPromptDismissed: false,
      setLanguage: (language) => set({ language }),
      setLocalFolderScope: (localFolderScope) => set({ localFolderScope }),
      setLocalFolderPromptDismissed: (localFolderPromptDismissed) =>
        set({ localFolderPromptDismissed }),
      setDefaultApprover: (defaultApprover) => set({ defaultApprover }),
      setDefaultDepartment: (defaultDepartment) => set({ defaultDepartment }),
      addCoordinatePreset: (preset) => {
        const created: CoordinatePreset = {
          ...preset,
          id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `preset-${Date.now()}`,
        };
        set((state) => ({
          coordinatePresets: [
            created,
            ...state.coordinatePresets.filter((item) => item.name !== created.name),
          ].slice(0, 30),
        }));
        return created;
      },
      removeCoordinatePreset: (id) =>
        set((state) => ({
          coordinatePresets: state.coordinatePresets.filter((item) => item.id !== id),
        })),
      mergeCoordinatePresets: (incoming) =>
        set((state) => {
          const byName = new Map(state.coordinatePresets.map((p) => [p.name, p]));
          for (const preset of incoming) {
            byName.set(preset.name, preset);
          }
          return { coordinatePresets: Array.from(byName.values()).slice(0, 30) };
        }),
      recordBatesNextNumber: (prefix, nextNumber) => {
        const merged = persistBatesNextNumber(prefix, nextNumber);
        set({ batesCounters: merged });
      },
      syncBatesCounters: (incoming) => {
        const merged = incoming ?? readBatesCountersFromStorage();
        set({ batesCounters: merged });
      },
      setRememberLastPosition: (rememberLastPosition) => set({ rememberLastPosition }),
      setLastStampAnchor: (sealKey, anchor) =>
        set((state) => ({
          lastStampAnchors: {
            ...state.lastStampAnchors,
            [sealKey]: anchor,
            __last__: anchor,
          },
        })),
      addBatchWorkflow: (workflow) => {
        const created: BatchWorkflowProfile = {
          ...workflow,
          id: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `wf-${Date.now()}`,
        };
        set((state) => ({
          batchWorkflows: [
            created,
            ...state.batchWorkflows.filter((w) => w.name !== created.name),
          ].slice(0, 20),
        }));
        return created;
      },
      removeBatchWorkflow: (id) =>
        set((state) => ({
          batchWorkflows: state.batchWorkflows.filter((w) => w.id !== id),
        })),
      mergeBatchWorkflows: (incoming) =>
        set((state) => {
          const byName = new Map(state.batchWorkflows.map((w) => [w.name, w]));
          for (const wf of incoming) {
            byName.set(wf.name, wf);
          }
          return { batchWorkflows: Array.from(byName.values()).slice(0, 20) };
        }),
      clearSensitiveSettings: () => {
        clearStoredBatesCounters();
        set({
          defaultApprover: "",
          defaultDepartment: "",
          coordinatePresets: [],
          batesCounters: {},
          lastStampAnchors: {},
          batchWorkflows: [],
          localFolderPromptDismissed: false,
        });
      },
    }),
    {
      name: "easy-seal-settings",
      storage: createJSONStorage(() => localStorage),
      // batesCounters has its own dedicated storage key (`easy-seal-bates-counters`).
      // Excluding it here prevents cross-tab Bates BroadcastChannel updates from
      // writing stale settings back into `easy-seal-settings`.
      partialize: (state) => ({
        language: state.language,
        defaultApprover: state.defaultApprover,
        defaultDepartment: state.defaultDepartment,
        coordinatePresets: state.coordinatePresets,
        rememberLastPosition: state.rememberLastPosition,
        lastStampAnchors: state.lastStampAnchors,
        batchWorkflows: state.batchWorkflows,
        localFolderScope: state.localFolderScope,
        localFolderPromptDismissed: state.localFolderPromptDismissed,
      }),
      merge: (persisted, current) => {
        const saved = (
          persisted && typeof persisted === "object" && !Array.isArray(persisted)
            ? persisted
            : {}
        ) as Partial<SettingState>;
        const language = saved.language;
        return {
          ...current,
          language: isSupportedLanguage(language) ? language : "zh-CN",
          defaultApprover: typeof saved.defaultApprover === "string" ? saved.defaultApprover : "",
          defaultDepartment: typeof saved.defaultDepartment === "string" ? saved.defaultDepartment : "",
          coordinatePresets: Array.isArray(saved.coordinatePresets)
            ? saved.coordinatePresets.filter(
                (item): item is CoordinatePreset =>
                  Boolean(item) && typeof item === "object" && !Array.isArray(item),
              )
            : [],
          batesCounters: {
            ...(saved.batesCounters &&
            typeof saved.batesCounters === "object" &&
            !Array.isArray(saved.batesCounters)
              ? saved.batesCounters
              : {}),
            ...readBatesCountersFromStorage(),
          },
          rememberLastPosition:
            typeof saved.rememberLastPosition === "boolean" ? saved.rememberLastPosition : true,
          lastStampAnchors:
            saved.lastStampAnchors &&
            typeof saved.lastStampAnchors === "object" &&
            !Array.isArray(saved.lastStampAnchors)
              ? saved.lastStampAnchors
              : {},
          batchWorkflows: Array.isArray(saved.batchWorkflows)
            ? saved.batchWorkflows.filter(
                (item): item is BatchWorkflowProfile =>
                  Boolean(item) && typeof item === "object" && !Array.isArray(item),
              )
            : [],
          localFolderScope: isLocalFolderScope(saved.localFolderScope)
            ? saved.localFolderScope
            : "seals_and_pdfs",
          localFolderPromptDismissed:
            typeof saved.localFolderPromptDismissed === "boolean"
              ? saved.localFolderPromptDismissed
              : false,
        };
      },
    },
  ),
);

if (typeof window !== "undefined") {
  subscribeBatesCounterSync((counters) => {
    useSettingStore.setState({ batesCounters: counters });
  });
  window.addEventListener("storage", (event) => {
    if (event.key === "easy-seal-settings") {
      void useSettingStore.persist.rehydrate();
    }
  });
}
