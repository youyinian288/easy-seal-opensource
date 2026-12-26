"use client";

import { AppErrorRecovery } from "@/components/shared/AppErrorRecovery";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="zh-CN">
      <body
        style={{
          margin: 0,
          backgroundColor: "#ffffff",
          color: "#1d1d1f",
          fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', system-ui, sans-serif",
        }}
      >
        <AppErrorRecovery error={error} reset={reset} isGlobal />
      </body>
    </html>
  );
}
