import type { Metadata } from "next";
import { createLocalizedHomeMetadata } from "@/lib/i18n-seo";
import { LocalizedHomePage } from "@/components/home/LocalizedHomePage";

export const metadata: Metadata = createLocalizedHomeMetadata("de");

export default function GermanHomePage() {
  return <LocalizedHomePage locale="de" />;
}
