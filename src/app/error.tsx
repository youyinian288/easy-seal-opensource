"use client";

import { AppErrorRecovery } from "@/components/shared/AppErrorRecovery";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <AppErrorRecovery error={error} reset={reset} />;
}
