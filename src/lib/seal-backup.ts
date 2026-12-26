import type { SealShape, SealTemplate } from "@/types";
import { isSafeImageDataUrl, sanitizeSealConfig } from "@/lib/seal-pack";

export const SEAL_BACKUP_VERSION = 1;

const VALID_SHAPES = new Set<SealShape>([
  "imported",
  "circle",
  "oval",
  "square",
  "rectangle",
  "triangle",
  "custom",
]);

export interface SealBackupEntry {
  name: string;
  nameKey?: string;
  group?: string;
  type: SealShape;
  config: SealTemplate["config"];
  previewUrl?: string;
}

export interface SealBackupPayload {
  app: "easy-seal";
  version: number;
  exportedAt: string;
  seals: SealBackupEntry[];
}

export function serializeSealsBackup(seals: readonly SealTemplate[]): string {
  const payload: SealBackupPayload = {
    app: "easy-seal",
    version: SEAL_BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    seals: seals.map((seal) => ({
      name: seal.name,
      ...(seal.nameKey ? { nameKey: seal.nameKey } : {}),
      ...(seal.group ? { group: seal.group } : {}),
      type: seal.type,
      config: seal.config,
      ...(seal.previewUrl ? { previewUrl: seal.previewUrl } : {}),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function dedupeSealName(baseName: string, existingNames: Set<string>): string {
  const trimmed = baseName.trim() || "Untitled Seal";
  if (!existingNames.has(trimmed)) {
    existingNames.add(trimmed);
    return trimmed;
  }
  let idx = 2;
  while (existingNames.has(`${trimmed} (${idx})`)) {
    idx += 1;
  }
  const unique = `${trimmed} (${idx})`;
  existingNames.add(unique);
  return unique;
}

export function parseSealsBackup(jsonText: string): SealBackupEntry[] {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new Error("Invalid JSON backup file");
  }

  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { seals?: unknown }).seals)
      ? (raw as { seals: unknown[] }).seals
      : null;

  if (!list) {
    throw new Error("Backup file does not contain a valid seals list");
  }

  const parsed: SealBackupEntry[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const type = rec.type as SealShape;
    if (!VALID_SHAPES.has(type)) continue;
    const sanitizedConfig = sanitizeSealConfig(rec.config);
    if (!sanitizedConfig) continue;

    parsed.push({
      name: typeof rec.name === "string" && rec.name.trim() ? rec.name.trim() : "Imported Seal",
      ...(typeof rec.nameKey === "string" ? { nameKey: rec.nameKey } : {}),
      ...(typeof rec.group === "string" && rec.group.trim() ? { group: rec.group.trim() } : {}),
      type,
      config: sanitizedConfig,
      ...(isSafeImageDataUrl(rec.previewUrl)
        ? { previewUrl: rec.previewUrl.trim() }
        : {}),
    });
  }

  if (parsed.length === 0) {
    throw new Error("No valid seal records found in backup file");
  }

  return parsed;
}
