"use client";

import dict from "@/locales/zh-TW/common.json";
import { registerLocaleDictionary } from "@/lib/translations";

registerLocaleDictionary("zh-TW", dict);

export function LocaleLoaderZhTW() {
  registerLocaleDictionary("zh-TW", dict);
  return null;
}
