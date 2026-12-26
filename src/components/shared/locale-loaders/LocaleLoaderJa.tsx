"use client";

import dict from "@/locales/ja/common.json";
import { registerLocaleDictionary } from "@/lib/translations";

registerLocaleDictionary("ja", dict);

export function LocaleLoaderJa() {
  registerLocaleDictionary("ja", dict);
  return null;
}
