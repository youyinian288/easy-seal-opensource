import type { ReactNode } from "react";
import { LocaleSync } from "@/components/shared/LocaleSync";
import { SiteFooter } from "@/components/shared/SiteFooter";
import { SiteHeader } from "@/components/shared/SiteHeader";
import type { LanguageCode } from "@/store/useSettingStore";

interface LocalizedPageShellProps {
  locale: LanguageCode;
  children: ReactNode;
}

/**
 * Header/footer wrapper for localized tool pages that live outside the `(en)`
 * route group. `LocaleSync` keeps the persisted UI language in step with the
 * language-prefixed URL.
 */
export function LocalizedPageShell({
  locale,
  children,
}: LocalizedPageShellProps) {
  return (
    <div className="min-h-screen flex flex-col">
      <LocaleSync locale={locale} />
      <SiteHeader locale={locale} />
      <main className="flex-1">{children}</main>
      <SiteFooter locale={locale} />
    </div>
  );
}
