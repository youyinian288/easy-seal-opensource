/* global self, caches, Response, Request */

const {
  version,
  corePaths = [],
  localeBundles = {},
  pdfPaths = [],
  assetDigests = {},
} = /* precache config */ null;

const cachePrefix = "easy-seal-precache-";
const runtimePrefix = "easy-seal-runtime-";
const cacheName = cachePrefix + version;
const runtimeCacheName = runtimePrefix + version;
const digestsMetaKey = "/__easy_seal_digests__";
const INSTALL_CONCURRENCY = 6;

const allShellPaths = new Set([
  ...corePaths,
  ...Object.values(localeBundles).flat(),
]);

const ROUTE_LOCALE_PREFIXES = [
  ["/zh-tw", "zh-TW"],
  ["/ja", "ja"],
  ["/ko", "ko"],
  ["/en", "en"],
  ["/de", "de"],
  ["/fr", "fr"],
];

const homePagePaths = new Set([
  "/",
  "/index.txt",
  ...ROUTE_LOCALE_PREFIXES.flatMap(([path]) => [path, `${path}.txt`]),
]);

const NEUTRAL_ROUTES = new Set([
  "/seals",
  "/seals.txt",
  "/pdf-signer",
  "/pdf-signer.txt",
  "/settings",
  "/settings.txt",
  "/about",
  "/about.txt",
  "/feedback",
  "/feedback.txt",
  "/privacy",
  "/privacy.txt",
  "/terms",
  "/terms.txt",
]);

const warmingLocales = new Map();
let warmingPdf = null;

function normalizePathname(pathname) {
  let clean = pathname;
  try {
    clean = decodeURIComponent(pathname);
  } catch {
    // Keep raw pathname if malformed percent-encoding.
  }
  if (clean.length > 1) {
    return clean.replace(/\/+$/, "") || "/";
  }
  return clean;
}

function detectLocaleFromPathname(pathname) {
  const clean = normalizePathname(pathname);
  for (const [prefix, code] of ROUTE_LOCALE_PREFIXES) {
    if (clean === prefix || clean === `${prefix}.txt` || clean.startsWith(`${prefix}/`)) {
      return code;
    }
  }
  if (NEUTRAL_ROUTES.has(clean)) {
    return null;
  }
  return "zh-CN";
}

function isImmutableHashedPath(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    (pathname.startsWith("/fonts/ebas/") && (pathname.endsWith(".woff2") || pathname.endsWith(".woff"))) ||
    (pathname.startsWith("/pdfjs/") && pathname.endsWith(".js")) ||
    /^\/logo-[^/]+\.[0-9a-f]{8}\.webp$/.test(pathname)
  );
}

function isMutableAppResource(pathname, request) {
  if (
    request.mode === "navigate" ||
    homePagePaths.has(pathname) ||
    pathname.endsWith(".html") ||
    pathname.endsWith(".txt")
  ) {
    return true;
  }
  return (
    allShellPaths.has(pathname) &&
    !isImmutableHashedPath(pathname) &&
    !assetDigests[pathname] &&
    !/\.[a-z0-9]+$/i.test(pathname)
  );
}

function isRuntimeCachedPath(pathname) {
  return (
    pathname.startsWith("/fonts/ebas/") ||
    pathname.startsWith("/previews/") ||
    pathname.startsWith("/examples/") ||
    pathname === "/pdf.worker.min.js" ||
    pathname === "/favicon.ico" ||
    pathname === "/apple-icon.png" ||
    pathname === "/icon-512.png"
  );
}

async function runWithConcurrency(items, limit, worker) {
  let index = 0;
  const runners = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (index < items.length) {
        const current = items[index++];
        await worker(current);
      }
    },
  );
  await Promise.all(runners);
}

async function loadPreviousCaches() {
  const allKeys = await caches.keys();
  const prevEntries = await Promise.all(
    allKeys
      .filter((key) => key.startsWith(cachePrefix) && key !== cacheName)
      .map(async (key) => {
        const prevCache = await caches.open(key);
        let digests = null;
        const metaResp = await prevCache.match(digestsMetaKey);
        if (metaResp) {
          try {
            digests = await metaResp.json();
          } catch {
            digests = null;
          }
        }
        return { cache: prevCache, digests };
      }),
  );
  return prevEntries;
}

async function cachePathList(pathsToCache, prevCaches) {
  const cache = await caches.open(cacheName);
  const toFetch = [];

  for (const path of pathsToCache) {
    const already = await cache.match(path, { ignoreSearch: true });
    if (already) continue;

    if (isImmutableHashedPath(path)) {
      let reused = null;
      for (const prev of prevCaches) {
        reused = await prev.cache.match(path, { ignoreSearch: true });
        if (reused) break;
      }
      if (reused) {
        await cache.put(path, reused);
        continue;
      }
      toFetch.push({ cacheKey: path, request: new Request(path) });
      continue;
    }

    const expectedDigest = assetDigests[path];
    if (expectedDigest) {
      let reused = null;
      for (const prev of prevCaches) {
        if (prev.digests && prev.digests[path] === expectedDigest) {
          reused = await prev.cache.match(path, { ignoreSearch: true });
          if (reused) break;
        }
      }
      if (reused) {
        await cache.put(path, reused);
        continue;
      }
      toFetch.push({ cacheKey: path, request: new Request(path) });
      continue;
    }

    // Clean URL with ETag revalidation instead of query-string cache busting.
    toFetch.push({
      cacheKey: path,
      request: new Request(path, { cache: "no-cache" }),
    });
  }

  await runWithConcurrency(toFetch, INSTALL_CONCURRENCY, async ({ cacheKey, request }) => {
    const response = await fetch(request);
    if (!response.ok) {
      throw new Error(`Precache failed for ${cacheKey}: ${response.status}`);
    }
    await cache.put(cacheKey, response);
  });
}

function warmLocale(locale) {
  if (!locale || !localeBundles[locale]) return Promise.resolve();
  const existing = warmingLocales.get(locale);
  if (existing) return existing;

  const task = (async () => {
    try {
      await cachePathList(localeBundles[locale], []);
    } finally {
      warmingLocales.delete(locale);
    }
  })();
  warmingLocales.set(locale, task);
  return task;
}

async function detectInitialLocales() {
  const locales = new Set();
  try {
    const clients = await self.clients.matchAll({
      type: "window",
      includeUncontrolled: true,
    });
    for (const client of clients) {
      const loc = detectLocaleFromPathname(new URL(client.url).pathname);
      if (loc && localeBundles[loc]) {
        locales.add(loc);
      }
    }
  } catch {
    // Ignore client inspection errors and fall back to default locale.
  }
  if (locales.size === 0) {
    locales.add("zh-CN");
  }
  return [...locales];
}

function warmPdfAssets() {
  if (!pdfPaths.length) return Promise.resolve();
  if (warmingPdf) return warmingPdf;
  warmingPdf = (async () => {
    try {
      const cache = await caches.open(runtimeCacheName);
      await runWithConcurrency(pdfPaths, 3, async (path) => {
        const existing = await cache.match(path, { ignoreSearch: true });
        if (existing) return;
        const response = await fetch(new Request(path));
        if (response.ok) {
          await cache.put(path, response);
        }
      });
    } finally {
      warmingPdf = null;
    }
  })();
  return warmingPdf;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const prevCaches = await loadPreviousCaches();
    const initialLocales = await detectInitialLocales();
    const initialPaths = [
      ...corePaths,
      ...initialLocales.flatMap((loc) => localeBundles[loc] ?? []),
    ];

    await cachePathList(initialPaths, prevCaches);

    const cache = await caches.open(cacheName);
    await cache.put(
      digestsMetaKey,
      new Response(JSON.stringify(assetDigests), {
        headers: { "Content-Type": "application/json" },
      }),
    );
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    if (self.registration.navigationPreload) {
      try {
        await self.registration.navigationPreload.enable();
      } catch {
        // Ignore if navigationPreload is unavailable in this environment.
      }
    }
    const keys = await caches.keys();
    const staleRuntimeKeys = keys.filter(
      (key) => key !== runtimeCacheName && key.startsWith(runtimePrefix),
    );
    if (pdfPaths.length > 0 && staleRuntimeKeys.length > 0) {
      const nextRuntimeCache = await caches.open(runtimeCacheName);
      const prevRuntimeCaches = await Promise.all(
        staleRuntimeKeys.map((key) => caches.open(key)),
      );
      await Promise.all(
        pdfPaths
          .filter((path) => isImmutableHashedPath(path))
          .map(async (path) => {
            const existing = await nextRuntimeCache.match(path, { ignoreSearch: true });
            if (existing) return;
            for (const prevCache of prevRuntimeCaches) {
              const hit = await prevCache.match(path, { ignoreSearch: true });
              if (hit) {
                await nextRuntimeCache.put(path, hit);
                return;
              }
            }
          }),
      );
    }
    await Promise.all(
      keys
        .filter(
          (key) =>
            (key !== cacheName && key.startsWith(cachePrefix)) ||
            (key !== runtimeCacheName && key.startsWith(runtimePrefix)),
        )
        .map((key) => caches.delete(key)),
    );
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (data && data.type === "WARM_LOCALE" && typeof data.locale === "string") {
    event.waitUntil(warmLocale(data.locale).catch(() => {}));
  } else if (data && data.type === "WARM_PDF") {
    event.waitUntil(warmPdfAssets().catch(() => {}));
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    request.headers.has("range")
  ) {
    return;
  }

  const pathname = normalizePathname(url.pathname);
  if (pathname === digestsMetaKey) return;

  if (isMutableAppResource(pathname, request)) {
    // Always fetch HTML pages and Next.js RSC (.txt) payloads network-first so
    // deployments never mix new chunks with stale cached HTML/RSC payloads.
    event.respondWith((async () => {
      let response;
      try {
        if (request.mode === "navigate" && event.preloadResponse) {
          const preloaded = await event.preloadResponse;
          if (preloaded) {
            response = preloaded;
          }
        }
        if (!response) {
          response = await fetch(request, { cache: "no-cache" });
        }
      } catch {
        const precache = await caches.open(cacheName);
        const precached = await precache.match(pathname, { ignoreSearch: true });
        if (precached) return precached;
        const runtime = await caches.open(runtimeCacheName);
        const runtimeCached = await runtime.match(pathname, { ignoreSearch: true });
        if (runtimeCached) return runtimeCached;
        if (request.mode === "navigate") {
          return new Response(
            "此页面无法离线访问，请返回首页或联网后重试。\nThis page is unavailable offline. Return to the homepage or reconnect.",
            { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } },
          );
        }
        return Response.error();
      }
      if (response.ok) {
        const offlineCopy = response.clone();
        event.waitUntil((async () => {
          if (allShellPaths.has(pathname)) {
            const cache = await caches.open(cacheName);
            const existing = await cache.match(pathname, { ignoreSearch: true });
            if (!url.search || !existing) {
              await cache.put(pathname, offlineCopy);
            }
            if (!existing) {
              await warmLocale(detectLocaleFromPathname(pathname));
            }
          } else {
            const cache = await caches.open(runtimeCacheName);
            await cache.put(pathname, offlineCopy);
          }
        })().catch(() => {}));
      }
      return response;
    })());
  } else if (isImmutableHashedPath(pathname) || allShellPaths.has(pathname)) {
    event.respondWith((async () => {
      const targetCacheName = allShellPaths.has(pathname) ? cacheName : runtimeCacheName;
      const cache = await caches.open(targetCacheName);
      const cached = await cache.match(pathname, { ignoreSearch: true });
      if (cached) return cached;

      if (allShellPaths.has(pathname)) {
        const locale = detectLocaleFromPathname(pathname);
        if (locale) {
          event.waitUntil(warmLocale(locale).catch(() => {}));
        }
      }

      const response = await fetch(request);
      if (response.ok) {
        await cache.put(pathname, response.clone());
      }
      return response;
    })());
  } else if (isRuntimeCachedPath(pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(runtimeCacheName);
      const cached = await cache.match(pathname, { ignoreSearch: true });
      const networkPromise = fetch(request)
        .then(async (response) => {
          if (response.ok) {
            await cache.put(pathname, response.clone());
          }
          return response;
        })
        .catch(() => null);
      if (cached) {
        event.waitUntil(networkPromise);
        return cached;
      }
      const response = await networkPromise;
      return response ?? new Response("Resource unavailable offline", { status: 503 });
    })());
  }
});
