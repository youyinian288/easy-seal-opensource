"use client";

import dict from "@/locales/en/common.json";
import { registerLocaleDictionary } from "@/lib/translations";

registerLocaleDictionary("en", dict);

export function LocaleLoaderEn() {
  registerLocaleDictionary("en", dict);
  return null;
}
