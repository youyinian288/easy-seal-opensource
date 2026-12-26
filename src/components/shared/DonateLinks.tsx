"use client";

import { Coffee } from "lucide-react";
import { getDonateLinks, type DonatePlatform } from "@/lib/promo";
import { getChromeTranslation } from "@/lib/chrome-translations";
import type { LanguageCode } from "@/store/useSettingStore";

const PLATFORM_LABEL_KEY: Record<DonatePlatform, string> = {
  afdian: "promo.donateAfdian",
  bmc: "promo.donateBmc",
};

/** 「请作者喝杯咖啡」打赏入口；未配置任何打赏链接时不渲染 */
export function DonateLinks({
  language,
  variant,
}: {
  language: LanguageCode;
  variant: "footer" | "card";
}) {
  const links = getDonateLinks(language);
  if (links.length === 0) return null;
  const t = (key: string) => getChromeTranslation(key, language);

  if (variant === "footer") {
    return (
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{t("promo.donateTitle")}</span>
        {links.map((link) => (
          <a
            key={link.platform}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="link-ink font-medium"
          >
            {t(PLATFORM_LABEL_KEY[link.platform])}
          </a>
        ))}
      </p>
    );
  }

  return (
    <div className="flex flex-wrap gap-3">
      {links.map((link, index) => (
        <a
          key={link.platform}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer sponsored"
          className={index === 0 ? "btn-primary" : "btn-secondary"}
        >
          <Coffee className="h-4 w-4" aria-hidden="true" />
          {t(PLATFORM_LABEL_KEY[link.platform])}
        </a>
      ))}
    </div>
  );
}
