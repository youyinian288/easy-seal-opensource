import type { Metadata } from "next";
import { OfflineRegistration } from "@/app/_components/offline-registration";
import { WebMcpRegistration } from "@/app/_components/webmcp-registration";
import { ThemeProvider } from "@/app/_components/providers/theme-provider";
import { LocalFolderLifecycle } from "@/components/shared/LocalFolderPrompt";
import { IOS_APP_ID } from "@/lib/promo";
import {
  BAIDU_SITE_VERIFICATION,
  OG_IMAGE_URL,
  SITE_DESCRIPTION,
  SITE_KEYWORDS,
  SITE_NAME,
  SITE_TITLE,
  SITE_URL,
} from "@/lib/seo";
import "./globals.css";

const googleVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;
const bingVerification = process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION;
const baiduVerification = process.env.NEXT_PUBLIC_BAIDU_SITE_VERIFICATION || BAIDU_SITE_VERIFICATION;
const cfAnalyticsToken = process.env.NEXT_PUBLIC_CF_ANALYTICS_TOKEN;

const otherVerification: Record<string, string> = {};
if (bingVerification) {
  otherVerification["msvalidate.01"] = bingVerification;
}
if (baiduVerification) {
  otherVerification["baidu-site-verification"] = baiduVerification;
}

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  keywords: SITE_KEYWORDS,
  applicationName: SITE_NAME,
  creator: SITE_NAME,
  publisher: SITE_NAME,
  // iOS Safari 原生智能横幅：系统自带关闭按钮，不遮挡内容，不影响 SEO
  itunes: {
    appId: IOS_APP_ID,
  },
  alternates: {
    canonical: SITE_URL,
  },
  verification: {
    ...(googleVerification ? { google: googleVerification } : {}),
    ...(Object.keys(otherVerification).length > 0
      ? { other: otherVerification }
      : {}),
  },
  openGraph: {
    type: "website",
    locale: "zh_CN",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: OG_IMAGE_URL,
        width: 1200,
        height: 630,
        alt: SITE_TITLE,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [OG_IMAGE_URL],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

const EARLY_CHUNK_RECOVERY_SCRIPT = `(function(){try{var K="easy-seal:stale-asset-reload-at",P=/chunkloaderror|loading chunk .* failed|loading css chunk .* failed|failed to fetch dynamically imported module|importing a module script failed/i,busy=false;function isAsset(t){if(!t||!t.tagName)return false;var n=String(t.tagName).toUpperCase();if(n==="SCRIPT"&&typeof t.src==="string")return t.src.indexOf("/_next/static/")!==-1;if(n==="LINK"&&typeof t.href==="string")return t.href.indexOf("/_next/static/")!==-1;return false;}function isErr(e){if(!e)return false;if(e.name==="ChunkLoadError")return true;var m=typeof e==="string"?e:String(e.message||e);return P.test(m);}function recover(){if(busy)return;busy=true;var now=Date.now();try{var last=Number(sessionStorage.getItem(K)||"0");if(last>0&&now-last<30000)return;sessionStorage.setItem(K,String(now));}catch(_){}var tasks=[];try{if(window.caches&&caches.keys)tasks.push(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k.indexOf("easy-seal-")===0;}).map(function(k){return caches.delete(k);}));}));}catch(_){}try{if(navigator.serviceWorker&&navigator.serviceWorker.getRegistrations)tasks.push(navigator.serviceWorker.getRegistrations().then(function(rs){return Promise.all(rs.map(function(r){return r.unregister();}));}));}catch(_){}var done=false;function go(){if(done)return;done=true;location.reload();}if(tasks.length){Promise.allSettled(tasks).then(go);setTimeout(go,2000);}else{go();}}window.addEventListener("error",function(e){if(isAsset(e.target)||isErr(e.error||e.message))recover();},true);window.addEventListener("unhandledrejection",function(e){if(isErr(e.reason))recover();});}catch(_){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        {process.env.NODE_ENV === "production" ? (
          <script
            suppressHydrationWarning
            dangerouslySetInnerHTML={{ __html: EARLY_CHUNK_RECOVERY_SCRIPT }}
          />
        ) : null}
      </head>
      <body
        className="min-h-screen bg-background text-foreground antialiased"
      >
        <ThemeProvider>{children}</ThemeProvider>
        <LocalFolderLifecycle />
        <OfflineRegistration />
        <WebMcpRegistration />
        {cfAnalyticsToken ? (
          <script
            defer
            src="https://static.cloudflareinsights.com/beacon.min.js"
            data-cf-beacon={JSON.stringify({ token: cfAnalyticsToken })}
          />
        ) : null}
      </body>
    </html>
  );
}
