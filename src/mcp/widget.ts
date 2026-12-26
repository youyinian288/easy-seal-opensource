import { normalizeSiteUrl } from "../lib/seal-preset";

export const PREVIEW_WIDGET_URI = "ui://easyseal/preview.html";

function escapeHtmlAttr(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function buildPreviewWidgetHtml(siteUrl: string): string {
  const cleanSite = normalizeSiteUrl(siteUrl);
  const safeCleanSiteAttr = escapeHtmlAttr(cleanSite);
  const safeCleanSiteJson = JSON.stringify(cleanSite).replace(/</g, "\\u003c");
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Easy Seal 印章预览</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #ffffff;
      --fg: #111827;
      --muted: #6b7280;
      --border: rgba(128, 128, 128, 0.24);
      --card: rgba(128, 128, 128, 0.06);
      --accent: #c52d2c;
      --accent-fg: #ffffff;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #111827;
        --fg: #f9fafb;
        --muted: #9ca3af;
        --border: rgba(255, 255, 255, 0.16);
        --card: rgba(255, 255, 255, 0.05);
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      color: var(--fg);
      background: transparent;
    }
    .card {
      border: 1px solid var(--border);
      border-radius: 14px;
      background: var(--bg);
      padding: 16px;
      max-width: 520px;
      margin: 0 auto;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
      margin-bottom: 12px;
    }
    .title {
      font-size: 15px;
      font-weight: 600;
      margin: 0;
    }
    .meta {
      font-size: 12px;
      color: var(--muted);
      white-space: nowrap;
    }
    .stage {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 240px;
      padding: 16px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background-color: #fafafa;
      background-image:
        linear-gradient(45deg, #ececec 25%, transparent 25%),
        linear-gradient(-45deg, #ececec 25%, transparent 25%),
        linear-gradient(45deg, transparent 75%, #ececec 75%),
        linear-gradient(-45deg, transparent 75%, #ececec 75%);
      background-size: 16px 16px;
      background-position: 0 0, 0 8px, 8px -8px, -8px 0;
    }
    .stage img {
      max-width: 280px;
      max-height: 280px;
      width: auto;
      height: auto;
      display: block;
    }
    .empty {
      font-size: 13px;
      color: #6b7280;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 14px;
    }
    .btn {
      appearance: none;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--fg);
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .btn.primary {
      background: var(--accent);
      border-color: var(--accent);
      color: var(--accent-fg);
    }
    .btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .note {
      margin: 10px 0 0;
      font-size: 11px;
      color: var(--muted);
      line-height: 1.4;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h1 class="title" id="seal-title">Easy Seal 电子印章预览</h1>
      <span class="meta" id="seal-meta">准备中…</span>
    </div>
    <div class="stage" id="stage">
      <span class="empty" id="empty-state">等待印章数据…</span>
      <img id="seal-img" alt="电子印章预览" hidden />
    </div>
    <div class="actions">
      <button class="btn" id="btn-svg" type="button" disabled>下载 SVG</button>
      <button class="btn" id="btn-png" type="button" disabled>导出透明 PNG</button>
      <a class="btn primary" id="btn-editor" href="${safeCleanSiteAttr}/seal-editor" target="_blank" rel="noopener noreferrer">
        打开网页版精调 / PDF 盖章
      </a>
    </div>
    <p class="note">仅用于电子印章样式设计与内部文档签章预览，不提供法定 CA 电子签章认证。</p>
  </div>
  <script>
    (function () {
      var titleEl = document.getElementById("seal-title");
      var metaEl = document.getElementById("seal-meta");
      var emptyEl = document.getElementById("empty-state");
      var imgEl = document.getElementById("seal-img");
      var btnSvg = document.getElementById("btn-svg");
      var btnPng = document.getElementById("btn-png");
      var btnEditor = document.getElementById("btn-editor");
      var expectedSiteOrigin = (function () {
        try { return new URL(${safeCleanSiteJson}).origin; } catch (_) { return ""; }
      })();
      var currentPayload = null;
      var currentObjectUrl = null;

      function toSafeUrl(raw, requireSameOrigin) {
        if (typeof raw !== "string" || !raw.trim()) return null;
        try {
          var parsed = new URL(raw, ${safeCleanSiteJson});
          if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
          if (requireSameOrigin && expectedSiteOrigin && parsed.origin !== expectedSiteOrigin) return null;
          return parsed.toString();
        } catch (_) {
          return null;
        }
      }

      function extractPayload(raw) {
        if (!raw || typeof raw !== "object") return null;
        if (raw.structuredContent && typeof raw.structuredContent === "object") return raw.structuredContent;
        if (raw.result && raw.result.structuredContent) return raw.result.structuredContent;
        if (raw.params && raw.params.structuredContent) return raw.params.structuredContent;
        if (raw.svg || raw.svgUrl || raw.editorUrl) return raw;
        return null;
      }

      function applyPayload(raw) {
        var data = extractPayload(raw);
        if (!data) return;
        currentPayload = data;
        if (data.name) titleEl.textContent = String(data.name);
        if (data.width && data.height) {
          metaEl.textContent = String(data.shape || "") + " · " + data.width + "×" + data.height + "px";
        }
        var safeEditorUrl = toSafeUrl(data.editorUrl, true);
        if (safeEditorUrl) btnEditor.href = safeEditorUrl;

        if (currentObjectUrl) {
          URL.revokeObjectURL(currentObjectUrl);
          currentObjectUrl = null;
        }
        var safeSvgUrl = toSafeUrl(data.svgUrl, true);
        if (data.svg) {
          var blob = new Blob([String(data.svg)], { type: "image/svg+xml;charset=utf-8" });
          currentObjectUrl = URL.createObjectURL(blob);
          imgEl.src = currentObjectUrl;
          imgEl.hidden = false;
          emptyEl.hidden = true;
          btnSvg.disabled = false;
          btnPng.disabled = false;
        } else if (safeSvgUrl) {
          imgEl.src = safeSvgUrl;
          imgEl.hidden = false;
          emptyEl.hidden = true;
          btnSvg.disabled = false;
          btnPng.disabled = false;
        }
      }

      function safeFilename(ext) {
        var raw = (currentPayload && currentPayload.name ? String(currentPayload.name) : "easy-seal")
          .replace(/[^a-zA-Z0-9\\u4e00-\\u9fa5_-]+/g, "-")
          .replace(/^-+|-+$/g, "");
        return (raw || "easy-seal") + "." + ext;
      }

      function resolveSvgText() {
        if (currentPayload && currentPayload.svg) {
          return Promise.resolve(String(currentPayload.svg));
        }
        var safeSvgUrl = currentPayload ? toSafeUrl(currentPayload.svgUrl, true) : null;
        if (!safeSvgUrl) return Promise.resolve(null);
        return fetch(safeSvgUrl).then(function (res) {
          if (!res.ok) return null;
          return res.text();
        }).catch(function () { return null; });
      }

      btnSvg.addEventListener("click", function () {
        resolveSvgText().then(function (svgText) {
          if (!svgText) return;
          var blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
          var url = URL.createObjectURL(blob);
          var a = document.createElement("a");
          a.href = url;
          a.download = safeFilename("svg");
          a.click();
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        });
      });

      btnPng.addEventListener("click", function () {
        resolveSvgText().then(function (svgText) {
          if (!svgText || !currentPayload) return;
          var rawW = Number(currentPayload.width || 400) * 2;
          var rawH = Number(currentPayload.height || 400) * 2;
          var w = Math.max(64, Math.min(2048, Number.isFinite(rawW) ? Math.round(rawW) : 800));
          var h = Math.max(64, Math.min(2048, Number.isFinite(rawH) ? Math.round(rawH) : 800));
          var svgBlob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
          var url = URL.createObjectURL(svgBlob);
          var img = new Image();
          img.onerror = function () { URL.revokeObjectURL(url); };
          img.onload = function () {
            var canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            var ctx = canvas.getContext("2d");
            if (ctx) {
              ctx.drawImage(img, 0, 0, w, h);
              canvas.toBlob(function (pngBlob) {
                if (!pngBlob) return;
                var pngUrl = URL.createObjectURL(pngBlob);
                var a = document.createElement("a");
                a.href = pngUrl;
                a.download = safeFilename("png");
                a.click();
                setTimeout(function () { URL.revokeObjectURL(pngUrl); }, 1000);
              }, "image/png");
            }
            URL.revokeObjectURL(url);
          };
          img.src = url;
        });
      });

      if (window.openai && window.openai.toolOutput) {
        applyPayload(window.openai.toolOutput);
      }
      window.addEventListener("openai:set_globals", function (event) {
        var globals = event && event.detail && event.detail.globals;
        if (globals && globals.toolOutput) applyPayload(globals.toolOutput);
      });
      window.addEventListener("message", function (event) {
        if (window.parent && window.parent !== window && event.source !== window.parent) return;
        var msg = event && event.data;
        if (!msg || typeof msg !== "object") return;
        if (msg.method === "ui/notifications/tool-result") {
          applyPayload(msg.params);
        } else {
          applyPayload(msg);
        }
      });
    })();
  </script>
</body>
</html>`;
}
