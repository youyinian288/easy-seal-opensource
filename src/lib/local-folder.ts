import { db } from "@/lib/db";
import { sealToDataUrl } from "@/lib/seal";
import {
  parseSealsBackup,
  serializeSealsBackup,
  type SealBackupEntry,
} from "@/lib/seal-backup";
import { createZipBlob, type ZipEntryInput } from "@/lib/zip";
import type { LocalFolderScope } from "@/store/useSettingStore";
import type { PdfDocumentRecord, SealTemplate } from "@/types";

import {
  LOCAL_FOLDER_PROMPT_EVENT,
  LOCAL_FOLDER_UPDATED_EVENT,
} from "./local-folder-events";

export const LOCAL_FOLDER_HANDLE_KEY = "local-backup-directory";
export const LOCAL_FOLDER_BACKUP_FILENAME = "seals-backup.json";
export { LOCAL_FOLDER_PROMPT_EVENT, LOCAL_FOLDER_UPDATED_EVENT };

export type DirectoryPermissionState = "granted" | "prompt" | "denied";

export interface DirectoryPickerOptions {
  id?: string;
  mode?: "read" | "readwrite";
  startIn?: "desktop" | "documents" | "downloads" | "music" | "pictures" | "videos";
}

export interface ExtendedDirectoryHandle extends FileSystemDirectoryHandle {
  queryPermission?: (descriptor?: { mode?: "read" | "readwrite" }) => Promise<PermissionState>;
  requestPermission?: (descriptor?: { mode?: "read" | "readwrite" }) => Promise<PermissionState>;
  values?: () => AsyncIterableIterator<FileSystemHandle>;
}

type WindowWithDirectoryPicker = Window & {
  showDirectoryPicker?: (options?: DirectoryPickerOptions) => Promise<FileSystemDirectoryHandle>;
};

const WINDOWS_RESERVED_NAMES = new Set([
  "CON",
  "PRN",
  "AUX",
  "NUL",
  "COM1",
  "COM2",
  "COM3",
  "COM4",
  "COM5",
  "COM6",
  "COM7",
  "COM8",
  "COM9",
  "LPT1",
  "LPT2",
  "LPT3",
  "LPT4",
  "LPT5",
  "LPT6",
  "LPT7",
  "LPT8",
  "LPT9",
]);

export function isLocalFolderSupported(): boolean {
  if (typeof window === "undefined") return false;
  return typeof (window as WindowWithDirectoryPicker).showDirectoryPicker === "function";
}

export function sanitizeLocalFilename(raw: string, fallback = "file"): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|\x00-\x1f]+/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\s-]+|[.\s-]+$/g, "");
  let safe = cleaned || fallback;
  if (WINDOWS_RESERVED_NAMES.has(safe.toUpperCase())) {
    safe = `${safe}-file`;
  }
  if (safe.length > 100) {
    safe = safe.slice(0, 100).replace(/[.\s-]+$/g, "") || fallback;
  }
  return safe;
}

export function buildSealMirrorFilename(seal: Pick<SealTemplate, "id" | "syncId" | "name">): string {
  const base = sanitizeLocalFilename(seal.name || "seal", "seal");
  const suffix = seal.syncId
    ? seal.syncId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8)
    : seal.id !== undefined
      ? String(seal.id)
      : "item";
  return `${base}-${suffix}.png`;
}

export function buildPdfMirrorFilename(pdf: Pick<PdfDocumentRecord, "id" | "name">): string {
  const withoutExt = (pdf.name || "document").replace(/\.pdf$/i, "");
  const base = sanitizeLocalFilename(withoutExt, "document");
  const suffix = pdf.id !== undefined ? `-${pdf.id}` : "";
  return `${base}${suffix}.pdf`;
}

export function parseDataUrlToBytes(dataUrl: string): Uint8Array | null {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(0, commaIdx);
  if (!/;base64$/i.test(header)) return null;
  const base64 = dataUrl.slice(commaIdx + 1).replace(/\s+/g, "");
  if (!base64) return null;
  try {
    if (typeof atob === "function") {
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      return bytes;
    }
    if (typeof Buffer !== "undefined") {
      return new Uint8Array(Buffer.from(base64, "base64"));
    }
    return null;
  } catch {
    return null;
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) {
    return false;
  }
  try {
    const already = await navigator.storage.persisted?.();
    if (already) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function getSavedDirectoryHandle(): Promise<ExtendedDirectoryHandle | null> {
  try {
    const record = await db.localHandles.get(LOCAL_FOLDER_HANDLE_KEY);
    return (record?.handle as ExtendedDirectoryHandle | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function saveDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  await db.localHandles.put({
    key: LOCAL_FOLDER_HANDLE_KEY,
    name: handle.name || "Local Folder",
    handle,
    updatedAt: new Date().toISOString(),
  });
}

export async function clearSavedDirectoryHandle(): Promise<void> {
  try {
    await db.localHandles.delete(LOCAL_FOLDER_HANDLE_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function pickLocalDirectory(): Promise<ExtendedDirectoryHandle | null> {
  if (!isLocalFolderSupported()) return null;
  const picker = (window as WindowWithDirectoryPicker).showDirectoryPicker!;
  try {
    const handle = await picker({
      id: "easy-seal-local-folder",
      mode: "readwrite",
      startIn: "documents",
    });
    return handle as ExtendedDirectoryHandle;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return null;
    }
    throw error;
  }
}

export async function queryDirectoryPermission(
  handle: ExtendedDirectoryHandle,
): Promise<DirectoryPermissionState> {
  try {
    if (typeof handle.queryPermission === "function") {
      const state = await handle.queryPermission({ mode: "readwrite" });
      if (state === "granted" || state === "prompt" || state === "denied") {
        return state;
      }
    }
    return "granted";
  } catch {
    return "denied";
  }
}

export async function requestDirectoryPermission(
  handle: ExtendedDirectoryHandle,
): Promise<DirectoryPermissionState> {
  try {
    if (typeof handle.requestPermission === "function") {
      const state = await handle.requestPermission({ mode: "readwrite" });
      if (state === "granted" || state === "prompt" || state === "denied") {
        return state;
      }
    }
    return "granted";
  } catch {
    return "denied";
  }
}

async function writeFileToDirectory(
  dir: FileSystemDirectoryHandle,
  filename: string,
  content: string | Uint8Array | Blob,
): Promise<void> {
  const fileHandle = await dir.getFileHandle(filename, { create: true });
  const writable = await fileHandle.createWritable();
  try {
    if (content instanceof Uint8Array) {
      const copy = new Uint8Array(content.byteLength);
      copy.set(content);
      await writable.write(new Blob([copy]));
    } else {
      await writable.write(content);
    }
    await writable.close();
  } catch (error) {
    await writable.abort?.().catch(() => {});
    throw error;
  }
}

async function resolveSealPngBytes(seal: SealTemplate): Promise<Uint8Array | null> {
  let dataUrl: string | undefined;
  if (seal.type === "imported" && seal.config.importedImage) {
    dataUrl = seal.config.importedImage;
  } else if (typeof document !== "undefined") {
    try {
      dataUrl = await sealToDataUrl(seal, { scale: 2 });
    } catch {
      dataUrl = seal.previewUrl;
    }
  } else {
    dataUrl = seal.previewUrl;
  }
  if (!dataUrl) return null;
  return parseDataUrlToBytes(dataUrl);
}

export interface DirectorySyncResult {
  sealsWritten: number;
  pdfsWritten: number;
}

export async function writeSealsToDirectory(
  rootHandle: FileSystemDirectoryHandle,
  seals: readonly SealTemplate[],
  options: { targetSealIds?: ReadonlySet<number> } = {},
): Promise<number> {
  const sealsDir = await rootHandle.getDirectoryHandle("seals", { create: true });
  const backupJson = serializeSealsBackup(seals);
  await writeFileToDirectory(sealsDir, LOCAL_FOLDER_BACKUP_FILENAME, backupJson);

  let written = 0;
  for (const seal of seals) {
    if (options.targetSealIds && (seal.id === undefined || !options.targetSealIds.has(seal.id))) {
      continue;
    }
    const pngBytes = await resolveSealPngBytes(seal);
    if (!pngBytes) continue;
    await writeFileToDirectory(sealsDir, buildSealMirrorFilename(seal), pngBytes);
    written += 1;
  }
  return written;
}

export async function writePdfsToDirectory(
  rootHandle: FileSystemDirectoryHandle,
  pdfs: readonly PdfDocumentRecord[],
): Promise<number> {
  if (pdfs.length === 0) return 0;
  const pdfsDir = await rootHandle.getDirectoryHandle("pdfs", { create: true });
  let written = 0;
  for (const pdf of pdfs) {
    if (!pdf.file) continue;
    await writeFileToDirectory(pdfsDir, buildPdfMirrorFilename(pdf), pdf.file);
    written += 1;
  }
  return written;
}

export async function writeAllToDirectory(
  rootHandle: FileSystemDirectoryHandle,
  seals: readonly SealTemplate[],
  pdfs: readonly PdfDocumentRecord[],
  scope: LocalFolderScope,
): Promise<DirectorySyncResult> {
  const sealsWritten = await writeSealsToDirectory(rootHandle, seals);
  const pdfsWritten =
    scope === "seals_and_pdfs" ? await writePdfsToDirectory(rootHandle, pdfs) : 0;
  return { sealsWritten, pdfsWritten };
}

export interface DirectoryRestorePayload {
  seals: SealBackupEntry[];
  pdfFiles: File[];
}

export async function readFromDirectory(
  rootHandle: ExtendedDirectoryHandle,
  options: { includePdfs?: boolean } = {},
): Promise<DirectoryRestorePayload> {
  let seals: SealBackupEntry[] = [];
  const pdfFiles: File[] = [];

  try {
    const sealsDir = await rootHandle.getDirectoryHandle("seals");
    const backupHandle = await sealsDir.getFileHandle(LOCAL_FOLDER_BACKUP_FILENAME);
    const backupFile = await backupHandle.getFile();
    const text = await backupFile.text();
    seals = parseSealsBackup(text);
  } catch {
    // Missing or empty seals backup is allowed when folder only has PDFs
  }

  if (options.includePdfs !== false) {
    try {
      const pdfsDir = (await rootHandle.getDirectoryHandle("pdfs")) as ExtendedDirectoryHandle;
      if (typeof pdfsDir.values === "function") {
        for await (const entry of pdfsDir.values()) {
          if (entry.kind !== "file" || !/\.pdf$/i.test(entry.name)) continue;
          const fileHandle = entry as FileSystemFileHandle;
          const rawFile = await fileHandle.getFile();
          const normalizedName = rawFile.name.replace(/-\d+(?=\.pdf$)/i, "");
          const restoredFile = new File([rawFile], normalizedName || rawFile.name, {
            type: "application/pdf",
            lastModified: rawFile.lastModified,
          });
          pdfFiles.push(restoredFile);
        }
      }
    } catch {
      // Missing pdfs directory is fine
    }
  }

  return { seals, pdfFiles };
}

export async function buildLocalArchiveZipBlob(
  seals: readonly SealTemplate[],
  pdfs: readonly PdfDocumentRecord[],
  scope: LocalFolderScope,
): Promise<{ blob: Blob; sealCount: number; pdfCount: number }> {
  const encoder = new TextEncoder();
  const entries: ZipEntryInput[] = [];

  if (seals.length > 0) {
    entries.push({
      name: LOCAL_FOLDER_BACKUP_FILENAME,
      data: encoder.encode(serializeSealsBackup(seals)),
    });
    for (const seal of seals) {
      const pngBytes = await resolveSealPngBytes(seal);
      if (pngBytes) {
        entries.push({
          name: `seal-${buildSealMirrorFilename(seal)}`,
          data: pngBytes,
        });
      }
    }
  }

  let pdfCount = 0;
  if (scope === "seals_and_pdfs") {
    for (const pdf of pdfs) {
      if (!pdf.file) continue;
      const bytes = new Uint8Array(await pdf.file.arrayBuffer());
      entries.push({
        name: `pdf-${buildPdfMirrorFilename(pdf)}`,
        data: bytes,
      });
      pdfCount += 1;
    }
  }

  return {
    blob: createZipBlob(entries),
    sealCount: seals.length,
    pdfCount,
  };
}
