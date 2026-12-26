"use client";

import dict from "@/locales/zh-CN/common.json";
import { registerLocaleDictionary } from "@/lib/translations";

registerLocaleDictionary("zh-CN", dict);

export function LocaleLoaderZhCN() {
  registerLocaleDictionary("zh-CN", dict);
  return null;
}
