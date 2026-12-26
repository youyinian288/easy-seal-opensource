"use client";

import dict from "@/locales/fr/common.json";
import { registerLocaleDictionary } from "@/lib/translations";

registerLocaleDictionary("fr", dict);

export function LocaleLoaderFr() {
  registerLocaleDictionary("fr", dict);
  return null;
}
