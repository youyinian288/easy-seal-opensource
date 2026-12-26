import {
  getRouteLocale,
  getWorkspaceFamily,
  homePathForLocale,
  isKnownAppPathname,
  resolveLanguageTargetPath,
  type WorkspaceFamily,
} from "@/lib/locale-paths";
import type { LanguageCode } from "@/store/useSettingStore";

export const NAV_TRAIL_STORAGE_KEY = "easy-seal:nav-trail:v1";
export const WORKSPACE_ORIGINS_STORAGE_KEY = "easy-seal:workspace-origins:v1";

const MAX_TRAIL_ENTRIES = 20;
const MAX_RETURN_TO_LENGTH = 512;

export interface NavTrailEntry {
  url: string;
  pathname: string;
  ts: number;
  pushedInWorkspace?: boolean;
}

export interface WorkspaceOriginRecord {
  returnTo: string;
  ts: number;
}

export type WorkspaceOriginMap = Partial<Record<WorkspaceFamily, WorkspaceOriginRecord>>;

export interface SmartBackResolution {
  target: string;
  canUseNativeBack: boolean;
  source: "param" | "workspace-origin" | "trail" | "fallback";
}

function getSafeSessionStorage(): Storage | null {
  try {
    if (typeof sessionStorage === "undefined") return null;
    return sessionStorage;
  } catch {
    return null;
  }
}

export function cleanPathname(pathname: string | null | undefined): string {
  if (!pathname || pathname === "/") return "/";
  return pathname.replace(/\/+$/, "") || "/";
}

export function normalizeInternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "/";
  try {
    const parsed = new URL(trimmed, "https://easyseal.local");
    const cleanPath = cleanPathname(parsed.pathname);
    return parsed.search ? `${cleanPath}${parsed.search}` : cleanPath;
  } catch {
    return "/";
  }
}

export function sanitizeReturnTo(
  raw: string | null | undefined,
  options?: {
    currentUrl?: string;
    currentPathname?: string;
    disallowSameWorkspace?: boolean;
  },
): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_RETURN_TO_LENGTH) return null;
  if (/[\x00-\x1f\x7f\\]/.test(trimmed)) return null;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed, "https://easyseal.local");
  } catch {
    return null;
  }
  if (parsed.origin !== "https://easyseal.local") return null;

  const targetPath = cleanPathname(parsed.pathname);
  if (!isKnownAppPathname(targetPath)) return null;

  parsed.searchParams.delete("returnTo");
  const qs = parsed.searchParams.toString();
  const normalizedTarget = qs ? `${targetPath}?${qs}` : targetPath;

  if (options?.currentUrl && normalizeInternalUrl(options.currentUrl) === normalizedTarget) {
    return null;
  }

  if (options?.disallowSameWorkspace !== false && options?.currentPathname) {
    const currentFamily = getWorkspaceFamily(options.currentPathname);
    const targetFamily = getWorkspaceFamily(targetPath);
    if (currentFamily && targetFamily && currentFamily === targetFamily) {
      return null;
    }
  }

  return normalizedTarget;
}

export function localizeInternalUrl(url: string, targetLocale: LanguageCode): string {
  const normalized = normalizeInternalUrl(url);
  try {
    const parsed = new URL(normalized, "https://easyseal.local");
    const targetPath = cleanPathname(parsed.pathname);
    const routeLocale = getRouteLocale(targetPath) ?? undefined;
    const mapped = resolveLanguageTargetPath(
      targetPath,
      routeLocale,
      targetLocale,
      parsed.search,
    );
    return mapped ? normalizeInternalUrl(mapped) : normalized;
  } catch {
    return normalized;
  }
}

export function buildEditorReturnUrl(
  currentPathname: string | null | undefined,
  currentSearch?: string,
): string | null {
  if (!currentPathname) return null;
  const cleanPath = cleanPathname(currentPathname);
  const search = currentSearch
    ? currentSearch.startsWith("?")
      ? currentSearch
      : `?${currentSearch}`
    : "";
  return sanitizeReturnTo(`${cleanPath}${search}`, { disallowSameWorkspace: false });
}

export function readNavTrail(): NavTrailEntry[] {
  const storage = getSafeSessionStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(NAV_TRAIL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is NavTrailEntry =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof item.url === "string" &&
        typeof item.pathname === "string" &&
        typeof item.ts === "number",
    );
  } catch {
    return [];
  }
}

function writeNavTrail(entries: NavTrailEntry[]) {
  const storage = getSafeSessionStorage();
  if (!storage) return;
  try {
    storage.setItem(NAV_TRAIL_STORAGE_KEY, JSON.stringify(entries.slice(-MAX_TRAIL_ENTRIES)));
  } catch {
    // Ignore storage quota errors
  }
}

export function readWorkspaceOrigins(): WorkspaceOriginMap {
  const storage = getSafeSessionStorage();
  if (!storage) return {};
  try {
    const raw = storage.getItem(WORKSPACE_ORIGINS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as WorkspaceOriginMap;
  } catch {
    return {};
  }
}

function writeWorkspaceOrigins(origins: WorkspaceOriginMap) {
  const storage = getSafeSessionStorage();
  if (!storage) return;
  try {
    storage.setItem(WORKSPACE_ORIGINS_STORAGE_KEY, JSON.stringify(origins));
  } catch {
    // Ignore storage quota errors
  }
}

let pendingBackNavigationFlag = false;
let pendingReplaceNavigationFlag = false;

export function markPendingBackNavigation(): void {
  pendingBackNavigationFlag = true;
}

export function consumePendingBackNavigation(): boolean {
  const val = pendingBackNavigationFlag;
  pendingBackNavigationFlag = false;
  return val;
}

export function markPendingReplaceNavigation(): void {
  pendingReplaceNavigationFlag = true;
}

export function consumePendingReplaceNavigation(): boolean {
  const val = pendingReplaceNavigationFlag;
  pendingReplaceNavigationFlag = false;
  return val;
}

export function recordNavigationEntry(
  fullUrl: string,
  options?: { isPopstate?: boolean; isReplace?: boolean },
): void {
  const normalized = normalizeInternalUrl(fullUrl);
  let parsed: URL;
  try {
    parsed = new URL(normalized, "https://easyseal.local");
  } catch {
    return;
  }
  const path = cleanPathname(parsed.pathname);
  if (!isKnownAppPathname(path)) return;

  const returnToParam = sanitizeReturnTo(parsed.searchParams.get("returnTo"), {
    currentUrl: normalized,
    currentPathname: path,
    disallowSameWorkspace: true,
  });

  const now = Date.now();
  const trail = readNavTrail();
  const origins = readWorkspaceOrigins();
  const nextFamily = getWorkspaceFamily(path);
  const isBackTransition = Boolean(options?.isPopstate) || consumePendingBackNavigation();
  const isReplaceTransition = Boolean(options?.isReplace) || consumePendingReplaceNavigation();

  if (trail.length > 0 && trail[trail.length - 1].url === normalized) {
    if (nextFamily && returnToParam) {
      origins[nextFamily] = { returnTo: returnToParam, ts: now };
      writeWorkspaceOrigins(origins);
    }
    return;
  }

  // Only pop the trail when navigating back (popstate or goBack), never on forward clicks
  // into a previously visited workspace (e.g. /seal-editor?id=1 -> /seals -> /seal-editor?id=1).
  if (isBackTransition && trail.length >= 2 && trail[trail.length - 2].url === normalized) {
    writeNavTrail(trail.slice(0, -1));
    return;
  }

  const top = trail[trail.length - 1];
  const topFamily = top ? getWorkspaceFamily(top.pathname) : null;

  if (nextFamily && topFamily === nextFamily) {
    // Intra-workspace transition (e.g. id=new -> id=12, language switch, or PDF queue next/prev).
    // Only keep native router.back() eligible when the transition replaced the history entry.
    const pushedInWorkspace = !isReplaceTransition || Boolean(top?.pushedInWorkspace);
    const updatedTrail = [
      ...trail.slice(0, -1),
      { url: normalized, pathname: path, ts: now, ...(pushedInWorkspace ? { pushedInWorkspace: true } : {}) },
    ];
    writeNavTrail(updatedTrail);
    if (returnToParam) {
      origins[nextFamily] = { returnTo: returnToParam, ts: now };
      writeWorkspaceOrigins(origins);
    }
    return;
  }

  if (nextFamily) {
    if (returnToParam) {
      origins[nextFamily] = { returnTo: returnToParam, ts: now };
      writeWorkspaceOrigins(origins);
    } else if (top && getWorkspaceFamily(top.pathname) !== nextFamily) {
      const originCandidate = sanitizeReturnTo(top.url, {
        currentUrl: normalized,
        currentPathname: path,
        disallowSameWorkspace: true,
      });
      if (originCandidate) {
        origins[nextFamily] = { returnTo: originCandidate, ts: now };
        writeWorkspaceOrigins(origins);
      }
    }
  }

  writeNavTrail([...trail, { url: normalized, pathname: path, ts: now }]);
}

export function clearNavigationHistoryForTests(): void {
  pendingBackNavigationFlag = false;
  pendingReplaceNavigationFlag = false;
  const storage = getSafeSessionStorage();
  if (!storage) return;
  storage.removeItem(NAV_TRAIL_STORAGE_KEY);
  storage.removeItem(WORKSPACE_ORIGINS_STORAGE_KEY);
}

export function resolveSmartBackTarget(params: {
  currentUrl: string;
  currentPathname: string;
  returnToParam?: string | null;
  locale: LanguageCode;
  fallbackPath?: string;
}): SmartBackResolution {
  const currentUrl = normalizeInternalUrl(params.currentUrl);
  const currentPath = cleanPathname(params.currentPathname);
  const currentFamily = getWorkspaceFamily(currentPath);
  const trail = readNavTrail();
  const topTrailEntry = trail.length >= 1 ? trail[trail.length - 1] : undefined;
  const prevTrailEntry = trail.length >= 2 ? trail[trail.length - 2] : undefined;
  const hasNativeHistory = typeof window !== "undefined" && window.history.length > 1;

  const finalize = (
    rawCandidate: string,
    source: SmartBackResolution["source"],
  ): SmartBackResolution => {
    const localized = localizeInternalUrl(rawCandidate, params.locale);
    const safeTarget =
      sanitizeReturnTo(localized, {
        currentUrl,
        currentPathname: currentPath,
        disallowSameWorkspace: Boolean(currentFamily),
      }) ?? homePathForLocale(params.locale);

    const canUseNativeBack =
      hasNativeHistory &&
      Boolean(prevTrailEntry) &&
      !topTrailEntry?.pushedInWorkspace &&
      normalizeInternalUrl(prevTrailEntry!.url) === normalizeInternalUrl(safeTarget);

    return {
      target: safeTarget,
      canUseNativeBack,
      source,
    };
  };

  // 1. Explicit validated ?returnTo= query param
  const safeParam = sanitizeReturnTo(params.returnToParam, {
    currentUrl,
    currentPathname: currentPath,
    disallowSameWorkspace: Boolean(currentFamily),
  });
  if (safeParam) {
    return finalize(safeParam, "param");
  }

  // 2. Persisted workspace origin (survives refresh & router.replace after save)
  if (currentFamily) {
    const origins = readWorkspaceOrigins();
    const recorded = origins[currentFamily]?.returnTo;
    const safeOrigin = sanitizeReturnTo(recorded, {
      currentUrl,
      currentPathname: currentPath,
      disallowSameWorkspace: true,
    });
    if (safeOrigin) {
      return finalize(safeOrigin, "workspace-origin");
    }
  }

  // 3. Most recent valid in-app trail entry outside the current page/workspace
  for (let i = trail.length - 1; i >= 0; i--) {
    const candidate = sanitizeReturnTo(trail[i].url, {
      currentUrl,
      currentPathname: currentPath,
      disallowSameWorkspace: Boolean(currentFamily),
    });
    if (candidate) {
      return finalize(candidate, "trail");
    }
  }

  // 4. Safe fallback (current locale home by default)
  const fallback =
    sanitizeReturnTo(params.fallbackPath, {
      currentUrl,
      currentPathname: currentPath,
      disallowSameWorkspace: false,
    }) ?? homePathForLocale(params.locale);

  return {
    target: fallback,
    canUseNativeBack: false,
    source: "fallback",
  };
}
