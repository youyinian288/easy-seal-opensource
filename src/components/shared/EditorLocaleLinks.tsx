"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { LOCALE_LABELS, SEAL_EDITOR_PATHS } from "@/lib/locale-paths";
import { localizeInternalUrl } from "@/lib/navigation";
import type { LanguageCode } from "@/store/useSettingStore";

interface EditorLocaleLinksProps {
  otherLocales: readonly LanguageCode[];
  ariaLabel: string;
}

function EditorLocaleLinksInner({ otherLocales, ariaLabel }: EditorLocaleLinksProps) {
  const searchParams = useSearchParams();

  const buildLocaleHref = (code: LanguageCode) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("lang");
    const rawReturnTo = params.get("returnTo");
    if (rawReturnTo) {
      params.set("returnTo", localizeInternalUrl(rawReturnTo, code));
    }
    const qs = params.toString();
    const suffix = qs ? `?${qs}` : "";
    return `${SEAL_EDITOR_PATHS[code]}${suffix}`;
  };

  return (
    <nav
      aria-label={ariaLabel}
      className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground"
    >
      {otherLocales.map((code) => (
        <Link
          key={code}
          href={buildLocaleHref(code)}
          hrefLang={code}
          prefetch={false}
          className="link-ink font-medium"
        >
          {LOCALE_LABELS[code].native}
        </Link>
      ))}
    </nav>
  );
}

export function EditorLocaleLinks(props: EditorLocaleLinksProps) {
  return (
    <Suspense
      fallback={
        <nav
          aria-label={props.ariaLabel}
          className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground"
        >
          {props.otherLocales.map((code) => (
            <Link
              key={code}
              href={SEAL_EDITOR_PATHS[code]}
              hrefLang={code}
              prefetch={false}
              className="link-ink font-medium"
            >
              {LOCALE_LABELS[code].native}
            </Link>
          ))}
        </nav>
      }
    >
      <EditorLocaleLinksInner {...props} />
    </Suspense>
  );
}
