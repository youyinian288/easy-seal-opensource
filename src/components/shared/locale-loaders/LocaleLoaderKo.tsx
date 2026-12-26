"use client";

import dict from "@/locales/ko/common.json";
import { registerLocaleDictionary } from "@/lib/translations";

registerLocaleDictionary("ko", dict);

export function LocaleLoaderKo() {
  registerLocaleDictionary("ko", dict);
  return null;
}
