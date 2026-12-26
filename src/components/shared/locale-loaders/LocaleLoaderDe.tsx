"use client";

import dict from "@/locales/de/common.json";
import { registerLocaleDictionary } from "@/lib/translations";

registerLocaleDictionary("de", dict);

export function LocaleLoaderDe() {
  registerLocaleDictionary("de", dict);
  return null;
}
