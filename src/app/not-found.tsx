import type { Metadata } from "next";
import { NotFoundClient } from "@/components/shared/NotFoundClient";

export const metadata: Metadata = {
  title: "页面不存在",
  description: "你访问的页面不存在或已被移动。",
  robots: {
    index: false,
    follow: false,
  },
  alternates: {
    canonical: null,
  },
};

export default function NotFound() {
  return <NotFoundClient />;
}
