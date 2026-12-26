import type { Metadata } from "next";
import { createPageMetadata } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: "电子印章管理与印章库 - 本地保存高清透明印章",
  description:
    "在浏览器本地创建、预览、搜索与管理您的电子印章模板，支持圆形公章、椭圆发票章、财务章和个人私章，一键进入编辑器或导出透明 PNG。",
  path: "/seals",
  noIndex: true,
});

export default function SealsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
