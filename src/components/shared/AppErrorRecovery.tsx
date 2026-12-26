"use client";

import { useEffect, useState, type CSSProperties } from "react";
import {
  attemptAutoReloadForStaleAsset,
  clearAppCachesAndUnregisterSw,
  isStaleAssetError,
  resetCorruptedSettingsIfNeeded,
} from "@/lib/client-recovery";

type ErrorLocale = "zh-CN" | "zh-TW" | "ja" | "ko" | "en" | "de" | "fr";

interface ErrorCopy {
  eyebrow: string;
  title: string;
  description: string;
  clearAndReload: string;
  reloading: string;
  retry: string;
  backHome: string;
  detailsLabel: string;
}

const HOME_PATHS: Record<ErrorLocale, string> = {
  "zh-CN": "/",
  "zh-TW": "/zh-tw",
  ja: "/ja",
  ko: "/ko",
  en: "/en",
  de: "/de",
  fr: "/fr",
};

const ERROR_COPY: Record<ErrorLocale, ErrorCopy> = {
  "zh-CN": {
    eyebrow: "页面恢复",
    title: "页面加载遇到了一点问题",
    description:
      "通常是因为网站刚发布了新版本，浏览器里还缓存着旧版离线文件。点击下方按钮更新缓存即可恢复，您保存在本地的印章和 PDF 文档不会被删除。",
    clearAndReload: "更新缓存并刷新",
    reloading: "正在更新缓存…",
    retry: "重试",
    backHome: "返回首页",
    detailsLabel: "查看错误详情",
  },
  "zh-TW": {
    eyebrow: "頁面恢復",
    title: "頁面載入遇到了一點問題",
    description:
      "通常是因為網站剛發布了新版本，瀏覽器裡還快取著舊版離線檔案。點擊下方按鈕更新快取即可恢復，您儲存在本機的印章與 PDF 文件不會被刪除。",
    clearAndReload: "更新快取並重新整理",
    reloading: "正在更新快取…",
    retry: "重試",
    backHome: "返回首頁",
    detailsLabel: "檢視錯誤詳情",
  },
  ja: {
    eyebrow: "ページ復旧",
    title: "ページの読み込み中に問題が発生しました",
    description:
      "サイトの更新直後にブラウザの古いオフラインキャッシュが残っている可能性があります。下のボタンからキャッシュを更新してください。ローカルに保存された印鑑や PDF は削除されません。",
    clearAndReload: "キャッシュを更新して再読み込み",
    reloading: "キャッシュを更新中…",
    retry: "再試行",
    backHome: "ホームへ戻る",
    detailsLabel: "エラー詳細を表示",
  },
  ko: {
    eyebrow: "페이지 복구",
    title: "페이지를 불러오는 중 문제가 발생했습니다",
    description:
      "새 버전 배포 후 브라우저에 이전 오프라인 캐시가 남아 있을 때 주로 발생합니다. 아래 버튼을 눌러 캐시를 업데이트하세요. 로컬에 저장된 도장과 PDF 파일은 삭제되지 않습니다.",
    clearAndReload: "캐시 업데이트 및 새로고침",
    reloading: "캐시 업데이트 중…",
    retry: "다시 시도",
    backHome: "홈으로 돌아가기",
    detailsLabel: "오류 세부 정보 보기",
  },
  en: {
    eyebrow: "Recovery",
    title: "Something went wrong while loading this page",
    description:
      "This usually happens right after a site update when your browser is still holding cached files from an older release. Updating the cache below will not delete your locally saved stamps or PDFs.",
    clearAndReload: "Update cache & reload",
    reloading: "Updating cache…",
    retry: "Try again",
    backHome: "Back to home",
    detailsLabel: "Technical details",
  },
  de: {
    eyebrow: "Wiederherstellung",
    title: "Beim Laden der Seite ist ein Problem aufgetreten",
    description:
      "Dies passiert meist direkt nach einer Aktualisierung, wenn der Browser noch veraltete Offline-Dateien im Cache hält. Beim Aktualisieren des Caches bleiben Ihre lokal gespeicherten Stempel und PDFs erhalten.",
    clearAndReload: "Cache aktualisieren & neu laden",
    reloading: "Cache wird aktualisiert…",
    retry: "Erneut versuchen",
    backHome: "Zur Startseite",
    detailsLabel: "Fehlerdetails anzeigen",
  },
  fr: {
    eyebrow: "Récupération",
    title: "Un problème est survenu lors du chargement",
    description:
      "Cela se produit généralement après une mise à jour lorsque votre navigateur conserve d'anciens fichiers en cache. La mise à jour du cache ne supprime ni vos tampons ni vos PDF enregistrés localement.",
    clearAndReload: "Mettre à jour le cache et recharger",
    reloading: "Mise à jour du cache…",
    retry: "Réessayer",
    backHome: "Retour à l'accueil",
    detailsLabel: "Détails techniques",
  },
};

function normalizeLocaleCandidate(raw: unknown): ErrorLocale | null {
  if (typeof raw !== "string") return null;
  const lc = raw.trim().toLowerCase();
  if (lc === "zh-cn") return "zh-CN";
  if (lc === "zh-tw" || lc === "zh-hk" || lc === "zh-mo") return "zh-TW";
  if (lc === "ja" || lc.startsWith("ja-")) return "ja";
  if (lc === "ko" || lc.startsWith("ko-")) return "ko";
  if (lc === "en" || lc.startsWith("en-")) return "en";
  if (lc === "de" || lc.startsWith("de-")) return "de";
  if (lc === "fr" || lc.startsWith("fr-")) return "fr";
  return null;
}

function detectClientLocale(): ErrorLocale {
  if (typeof window === "undefined") return "zh-CN";

  const pathname = window.location.pathname.toLowerCase();
  const prefixes: ReadonlyArray<readonly [string, ErrorLocale]> = [
    ["/zh-tw", "zh-TW"],
    ["/ja", "ja"],
    ["/ko", "ko"],
    ["/en", "en"],
    ["/de", "de"],
    ["/fr", "fr"],
  ];
  for (const [prefix, loc] of prefixes) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return loc;
    }
  }

  const htmlLang = normalizeLocaleCandidate(document.documentElement?.lang);
  if (htmlLang) return htmlLang;

  try {
    const raw = window.localStorage.getItem("easy-seal-settings");
    if (raw) {
      const parsed = JSON.parse(raw) as { state?: { language?: unknown } };
      const stored = normalizeLocaleCandidate(parsed?.state?.language);
      if (stored) return stored;
    }
  } catch {
    // Ignore storage read/parse errors
  }

  return "zh-CN";
}

interface AppErrorRecoveryProps {
  error: Error & { digest?: string };
  reset?: () => void;
  isGlobal?: boolean;
}

export function AppErrorRecovery({
  error,
  reset,
  isGlobal = false,
}: AppErrorRecoveryProps) {
  const [locale, setLocale] = useState<ErrorLocale>("zh-CN");
  const [isReloading, setIsReloading] = useState(false);

  useEffect(() => {
    setLocale(detectClientLocale());
  }, []);

  useEffect(() => {
    if (isStaleAssetError(error)) {
      void attemptAutoReloadForStaleAsset();
    }
  }, [error]);

  const copy = ERROR_COPY[locale];
  const homeHref = HOME_PATHS[locale];

  const handleClearAndReload = async () => {
    if (isReloading) return;
    setIsReloading(true);
    resetCorruptedSettingsIfNeeded();
    await Promise.race([
      clearAppCachesAndUnregisterSw(),
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, 1500);
      }),
    ]);
    window.location.reload();
  };

  const containerStyle: CSSProperties | undefined = isGlobal
    ? {
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "4rem 1.5rem",
        textAlign: "center",
        backgroundColor: "#ffffff",
        color: "#1d1d1f",
        boxSizing: "border-box",
      }
    : undefined;

  const cardStyle: CSSProperties | undefined = isGlobal
    ? {
        boxSizing: "border-box",
        maxWidth: "34rem",
        width: "100%",
        backgroundColor: "#ffffff",
        border: "1px solid #e5e5e7",
        borderRadius: "10px",
        padding: "2rem 1.75rem",
      }
    : undefined;

  const primaryBtnStyle: CSSProperties | undefined = isGlobal
    ? {
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: "8px",
        border: "1px solid #191919",
        backgroundColor: "#191919",
        color: "#ffffff",
        padding: "0.625rem 1.25rem",
        fontSize: "0.875rem",
        fontWeight: 500,
        cursor: "pointer",
      }
    : undefined;

  const secondaryBtnStyle: CSSProperties | undefined = isGlobal
    ? {
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: "8px",
        border: "1px solid #e5e5e7",
        backgroundColor: "#ffffff",
        color: "#1d1d1f",
        padding: "0.625rem 1.125rem",
        fontSize: "0.875rem",
        fontWeight: 500,
        textDecoration: "none",
        cursor: "pointer",
      }
    : undefined;

  return (
    <main
      className={
        isGlobal
          ? undefined
          : "flex min-h-[75vh] flex-col items-center justify-center px-6 py-16 text-center"
      }
      style={containerStyle}
    >
      <div
        className={isGlobal ? undefined : "surface mx-auto w-full max-w-xl p-8"}
        style={cardStyle}
      >
        <p
          className={isGlobal ? undefined : "eyebrow"}
          style={
            isGlobal
              ? {
                  margin: 0,
                  fontSize: "0.75rem",
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  color: "#6e6e73",
                }
              : undefined
          }
        >
          {copy.eyebrow}
        </p>
        <h1
          className={
            isGlobal
              ? undefined
              : "mt-4 font-seal-heading text-2xl font-semibold tracking-tight sm:text-3xl"
          }
          style={
            isGlobal
              ? {
                  marginTop: "0.75rem",
                  marginBottom: 0,
                  fontSize: "1.5rem",
                  fontWeight: 600,
                  lineHeight: 1.3,
                  color: "#1d1d1f",
                }
              : undefined
          }
        >
          {copy.title}
        </h1>
        <p
          className={
            isGlobal
              ? undefined
              : "mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base"
          }
          style={
            isGlobal
              ? {
                  marginTop: "0.75rem",
                  marginBottom: 0,
                  fontSize: "0.9375rem",
                  lineHeight: 1.65,
                  color: "#6e6e73",
                }
              : undefined
          }
        >
          {copy.description}
        </p>

        <div
          className={
            isGlobal ? undefined : "mt-7 flex flex-wrap items-center justify-center gap-3"
          }
          style={
            isGlobal
              ? {
                  marginTop: "1.75rem",
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.75rem",
                }
              : undefined
          }
        >
          <button
            type="button"
            disabled={isReloading}
            onClick={() => void handleClearAndReload()}
            className={isGlobal ? undefined : "btn-primary"}
            style={primaryBtnStyle}
          >
            {isReloading ? copy.reloading : copy.clearAndReload}
          </button>

          {reset ? (
            <button
              type="button"
              onClick={reset}
              className={isGlobal ? undefined : "btn-secondary"}
              style={secondaryBtnStyle}
            >
              {copy.retry}
            </button>
          ) : null}

          <a
            href={homeHref}
            className={isGlobal ? undefined : "btn-secondary"}
            style={secondaryBtnStyle}
          >
            {copy.backHome}
          </a>
        </div>

        {(error?.message || error?.digest) && (
          <details
            className={
              isGlobal ? undefined : "mt-6 border-t pt-4 text-left text-xs text-muted-foreground"
            }
            style={
              isGlobal
                ? {
                    marginTop: "1.5rem",
                    borderTop: "1px solid #e5e5e7",
                    paddingTop: "1rem",
                    textAlign: "left",
                    fontSize: "0.75rem",
                    color: "#6e6e73",
                  }
                : undefined
            }
          >
            <summary
              className={isGlobal ? undefined : "cursor-pointer select-none font-medium"}
              style={isGlobal ? { cursor: "pointer", fontWeight: 500 } : undefined}
            >
              {copy.detailsLabel}
            </summary>
            <pre
              className={
                isGlobal
                  ? undefined
                  : "mt-2 overflow-x-auto whitespace-pre-wrap break-words rounded bg-muted/60 p-3 font-mono text-[11px]"
              }
              style={
                isGlobal
                  ? {
                      marginTop: "0.5rem",
                      overflowX: "auto",
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word",
                      borderRadius: "6px",
                      backgroundColor: "#f5f5f7",
                      padding: "0.75rem",
                      fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                      fontSize: "0.7rem",
                    }
                  : undefined
              }
            >
              {[error?.message, error?.digest ? `digest: ${error.digest}` : null]
                .filter(Boolean)
                .join("\n")}
            </pre>
          </details>
        )}
      </div>
    </main>
  );
}
