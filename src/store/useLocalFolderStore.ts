import { create } from "zustand";
import { db } from "@/lib/db";
import {
  clearSavedDirectoryHandle,
  getSavedDirectoryHandle,
  isLocalFolderSupported,
  LOCAL_FOLDER_PROMPT_EVENT,
  pickLocalDirectory,
  queryDirectoryPermission,
  readFromDirectory,
  requestDirectoryPermission,
  requestPersistentStorage,
  saveDirectoryHandle,
  writeAllToDirectory,
  writePdfsToDirectory,
  writeSealsToDirectory,
  type DirectoryPermissionState,
  type ExtendedDirectoryHandle,
} from "@/lib/local-folder";
import { dedupeSealName } from "@/lib/seal-backup";
import { savePdfWithThumbnail } from "@/lib/pdf-storage";
import { getStoredUiLanguage, getTranslation } from "@/lib/translations";
import { useSettingStore, type LocalFolderScope } from "./useSettingStore";

export type LocalFolderStatus =
  | "idle"
  | "syncing"
  | "saved"
  | "needs_permission"
  | "error";

export type LocalFolderPromptMode = "setup" | "reauthorize" | null;

interface LocalFolderState {
  supported: boolean;
  hydrated: boolean;
  folderName: string | null;
  permissionState: "unconfigured" | DirectoryPermissionState;
  status: LocalFolderStatus;
  lastSavedAt: string | null;
  lastSealsWritten: number;
  lastPdfsWritten: number;
  error: string | null;
  pendingSync: boolean;
  promptMode: LocalFolderPromptMode;
  promptContext: "seal" | "pdf" | null;
  hydrate: () => Promise<void>;
  chooseFolder: (scopeOverride?: LocalFolderScope) => Promise<boolean>;
  reauthorizeAndSync: () => Promise<boolean>;
  disconnectFolder: () => Promise<void>;
  syncAllNow: () => Promise<boolean>;
  mirrorSeals: (targetSealIds?: readonly number[]) => Promise<void>;
  mirrorPdfById: (pdfId: number) => Promise<void>;
  restoreFromFolder: () => Promise<{ sealsImported: number; pdfsImported: number }>;
  maybePromptAfterSave: (context: "seal" | "pdf") => Promise<void>;
  dismissPrompt: (permanent?: boolean) => void;
  resetState: () => void;
}

let cachedHandle: ExtendedDirectoryHandle | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(task, task);
  writeQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function dispatchPromptEvent() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(LOCAL_FOLDER_PROMPT_EVENT));
  }
}

export function formatLocalFolderError(error: unknown): string {
  const lang = getStoredUiLanguage();
  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (name === "NotAllowedError" || name === "SecurityError" || /permission|denied|not allowed/i.test(message)) {
    return getTranslation(
      "localFolder.errPermissionDenied",
      lang,
      "Folder permission was denied or expired. Please authorize the folder again.",
    );
  }
  if (name === "NotFoundError" || /not found|could not be found/i.test(message)) {
    return getTranslation(
      "localFolder.errNotFound",
      lang,
      "The selected local folder is no longer available. Please choose a folder again.",
    );
  }
  if (
    name === "DataCloneError" ||
    name === "QuotaExceededError" ||
    /IDBObjectStore|DataCloneError|quota/i.test(message)
  ) {
    return getTranslation(
      "localFolder.errStorageFailed",
      lang,
      "Could not save folder access in this browser. Please try again or export a ZIP archive instead.",
    );
  }
  return getTranslation(
    "localFolder.errSyncFailed",
    lang,
    "Local folder sync failed. Please check folder permissions and available disk space.",
  );
}

export const useLocalFolderStore = create<LocalFolderState>((set, get) => ({
  supported: false,
  hydrated: false,
  folderName: null,
  permissionState: "unconfigured",
  status: "idle",
  lastSavedAt: null,
  lastSealsWritten: 0,
  lastPdfsWritten: 0,
  error: null,
  pendingSync: false,
  promptMode: null,
  promptContext: null,

  hydrate: async () => {
    const supported = isLocalFolderSupported();
    if (!supported) {
      cachedHandle = null;
      set({
        supported: false,
        hydrated: true,
        folderName: null,
        permissionState: "unconfigured",
      });
      return;
    }

    const handle = await getSavedDirectoryHandle();
    cachedHandle = handle;
    if (!handle) {
      set({
        supported: true,
        hydrated: true,
        folderName: null,
        permissionState: "unconfigured",
        status: "idle",
      });
      return;
    }

    const permission = await queryDirectoryPermission(handle);
    set({
      supported: true,
      hydrated: true,
      folderName: handle.name || "Local Folder",
      permissionState: permission,
      status: permission === "granted" ? "idle" : "needs_permission",
    });
  },

  chooseFolder: async (scopeOverride) => {
    if (!isLocalFolderSupported()) return false;
    set({ error: null });
    try {
      const handle = await pickLocalDirectory();
      if (!handle) return false;

      if (scopeOverride) {
        useSettingStore.getState().setLocalFolderScope(scopeOverride);
      }

      const permission = await requestDirectoryPermission(handle);
      if (permission !== "granted") {
        set({
          permissionState: permission,
          status: "needs_permission",
        });
        return false;
      }

      await saveDirectoryHandle(handle);
      cachedHandle = handle;
      void requestPersistentStorage();

      set({
        supported: true,
        hydrated: true,
        folderName: handle.name || "Local Folder",
        permissionState: "granted",
        promptMode: null,
        pendingSync: false,
        error: null,
      });

      const [localSealCount, localPdfCount] = await Promise.all([
        db.seals.count(),
        db.pdfs.count(),
      ]);
      if (localSealCount === 0 && localPdfCount === 0) {
        const existing = await readFromDirectory(handle, { includePdfs: false }).catch(() => null);
        if (existing && existing.seals.length > 0) {
          await get().restoreFromFolder();
          return true;
        }
      }

      return await get().syncAllNow();
    } catch (error) {
      set({
        status: "error",
        error: formatLocalFolderError(error),
      });
      return false;
    }
  },

  reauthorizeAndSync: async () => {
    const handle = cachedHandle ?? (await getSavedDirectoryHandle());
    if (!handle) {
      return await get().chooseFolder();
    }
    cachedHandle = handle;
    set({ error: null });
    try {
      const permission = await requestDirectoryPermission(handle);
      set({ permissionState: permission });
      if (permission !== "granted") {
        set({ status: "needs_permission" });
        return false;
      }
      set({ promptMode: null, pendingSync: false });
      return await get().syncAllNow();
    } catch (error) {
      set({
        status: "error",
        error: formatLocalFolderError(error),
      });
      return false;
    }
  },

  disconnectFolder: async () => {
    await clearSavedDirectoryHandle();
    cachedHandle = null;
    set({
      folderName: null,
      permissionState: "unconfigured",
      status: "idle",
      lastSavedAt: null,
      lastSealsWritten: 0,
      lastPdfsWritten: 0,
      error: null,
      pendingSync: false,
      promptMode: null,
    });
  },

  syncAllNow: async () => {
    const handle = cachedHandle ?? (await getSavedDirectoryHandle());
    if (!handle) return false;
    cachedHandle = handle;

    return enqueueWrite(async () => {
      const permission = await queryDirectoryPermission(handle);
      if (permission !== "granted") {
        set({
          folderName: handle.name || "Local Folder",
          permissionState: permission,
          status: "needs_permission",
          pendingSync: true,
        });
        return false;
      }

      set({ status: "syncing", error: null });
      try {
        const scope = useSettingStore.getState().localFolderScope;
        const [seals, pdfs] = await Promise.all([
          db.seals.toArray(),
          scope === "seals_and_pdfs" ? db.pdfs.toArray() : Promise.resolve([]),
        ]);
        const result = await writeAllToDirectory(handle, seals, pdfs, scope);
        set({
          folderName: handle.name || "Local Folder",
          permissionState: "granted",
          status: "saved",
          lastSavedAt: new Date().toISOString(),
          lastSealsWritten: result.sealsWritten,
          lastPdfsWritten: result.pdfsWritten,
          pendingSync: false,
          error: null,
        });
        return true;
      } catch (error) {
        set({
          status: "error",
          error: formatLocalFolderError(error),
        });
        return false;
      }
    });
  },

  mirrorSeals: async (targetSealIds) => {
    if (!isLocalFolderSupported()) return;
    const handle = cachedHandle ?? (await getSavedDirectoryHandle());
    if (!handle) return;
    cachedHandle = handle;

    await enqueueWrite(async () => {
      const permission = await queryDirectoryPermission(handle);
      if (permission !== "granted") {
        set({
          supported: true,
          hydrated: true,
          folderName: handle.name || "Local Folder",
          permissionState: permission,
          status: "needs_permission",
          pendingSync: true,
          promptMode: "reauthorize",
          promptContext: "seal",
        });
        dispatchPromptEvent();
        return;
      }

      set({ status: "syncing", error: null });
      try {
        const allSeals = await db.seals.toArray();
        const written = await writeSealsToDirectory(handle, allSeals, {
          targetSealIds: targetSealIds ? new Set(targetSealIds) : undefined,
        });
        set({
          folderName: handle.name || "Local Folder",
          permissionState: "granted",
          status: "saved",
          lastSavedAt: new Date().toISOString(),
          lastSealsWritten: written,
          pendingSync: false,
          error: null,
        });
      } catch (error) {
        set({
          status: "error",
          error: formatLocalFolderError(error),
        });
      }
    });
  },

  mirrorPdfById: async (pdfId) => {
    if (!isLocalFolderSupported()) return;
    if (useSettingStore.getState().localFolderScope !== "seals_and_pdfs") return;
    const handle = cachedHandle ?? (await getSavedDirectoryHandle());
    if (!handle) return;
    cachedHandle = handle;

    await enqueueWrite(async () => {
      const permission = await queryDirectoryPermission(handle);
      if (permission !== "granted") {
        set({
          supported: true,
          hydrated: true,
          folderName: handle.name || "Local Folder",
          permissionState: permission,
          status: "needs_permission",
          pendingSync: true,
          promptMode: "reauthorize",
          promptContext: "pdf",
        });
        dispatchPromptEvent();
        return;
      }

      const record = await db.pdfs.get(pdfId);
      if (!record?.file) return;

      set({ status: "syncing", error: null });
      try {
        const written = await writePdfsToDirectory(handle, [record]);
        set({
          folderName: handle.name || "Local Folder",
          permissionState: "granted",
          status: "saved",
          lastSavedAt: new Date().toISOString(),
          lastPdfsWritten: written,
          pendingSync: false,
          error: null,
        });
      } catch (error) {
        set({
          status: "error",
          error: formatLocalFolderError(error),
        });
      }
    });
  },

  restoreFromFolder: async () => {
    let handle = cachedHandle ?? (await getSavedDirectoryHandle());
    if (!handle) {
      const picked = await pickLocalDirectory();
      if (!picked) return { sealsImported: 0, pdfsImported: 0 };
      handle = picked;
    }

    const permission = await requestDirectoryPermission(handle);
    if (permission !== "granted") {
      set({ permissionState: permission, status: "needs_permission" });
      return { sealsImported: 0, pdfsImported: 0 };
    }

    await saveDirectoryHandle(handle);
    cachedHandle = handle;

    set({ status: "syncing", error: null });
    try {
      const scope = useSettingStore.getState().localFolderScope;
      const { seals, pdfFiles } = await readFromDirectory(handle, {
        includePdfs: scope === "seals_and_pdfs",
      });

      let sealsImported = 0;
      if (seals.length > 0) {
        const existingSeals = await db.seals.toArray();
        const existingNames = new Set(existingSeals.map((s) => s.name));
        const existingFingerprints = new Set(
          existingSeals.map((s) => `${s.name}::${s.type}::${JSON.stringify(s.config)}`),
        );
        const toInsert = seals
          .filter(
            (entry) =>
              !existingFingerprints.has(
                `${entry.name}::${entry.type}::${JSON.stringify(entry.config)}`,
              ),
          )
          .map((entry) => ({
            ...entry,
            name: dedupeSealName(entry.name, existingNames),
          }));

        if (toInsert.length > 0) {
          const { useSealStore } = await import("./useSealStore");
          await useSealStore.getState().addSealsBulk(toInsert);
          sealsImported = toInsert.length;
        }
      }

      let pdfsImported = 0;
      if (pdfFiles.length > 0) {
        const existingPdfs = await db.pdfs.toArray();
        const existingNames = existingPdfs.map((p) => p.name);
        const existingKeySet = new Set(
          existingPdfs.map((p) => `${p.name.toLowerCase()}::${p.size}`),
        );
        for (const file of pdfFiles) {
          const key = `${file.name.toLowerCase()}::${file.size}`;
          if (existingKeySet.has(key)) continue;
          const res = await savePdfWithThumbnail(file, existingNames);
          if (res.success && res.data) {
            existingNames.push(res.data.name);
            existingKeySet.add(key);
            pdfsImported += 1;
          }
        }
        if (pdfsImported > 0) {
          const { usePdfStore } = await import("./usePdfStore");
          await usePdfStore.getState().loadPdfs();
        }
      }

      set({
        supported: true,
        hydrated: true,
        folderName: handle.name || "Local Folder",
        permissionState: "granted",
        status: "saved",
        lastSavedAt: new Date().toISOString(),
        pendingSync: false,
        error: null,
      });

      return { sealsImported, pdfsImported };
    } catch (error) {
      set({
        status: "error",
        error: formatLocalFolderError(error),
      });
      throw error;
    }
  },

  maybePromptAfterSave: async (context) => {
    void requestPersistentStorage();
    if (!isLocalFolderSupported()) return;
    if (!get().hydrated) {
      await get().hydrate();
    }
    const state = get();
    if (state.folderName) {
      if (state.permissionState !== "granted") {
        set({ promptMode: "reauthorize", promptContext: context, pendingSync: true });
        dispatchPromptEvent();
      }
      return;
    }
    if (useSettingStore.getState().localFolderPromptDismissed) return;
    set({
      supported: true,
      promptMode: "setup",
      promptContext: context,
    });
    dispatchPromptEvent();
  },

  dismissPrompt: (permanent = false) => {
    if (permanent) {
      useSettingStore.getState().setLocalFolderPromptDismissed(true);
    }
    set({ promptMode: null });
  },

  resetState: () => {
    cachedHandle = null;
    set({
      folderName: null,
      permissionState: "unconfigured",
      status: "idle",
      lastSavedAt: null,
      lastSealsWritten: 0,
      lastPdfsWritten: 0,
      error: null,
      pendingSync: false,
      promptMode: null,
      promptContext: null,
    });
  },
}));
