/**
 * Sanitizes a user-facing filename while preserving all Unicode letters (including Japanese/CJK)
 * and stripping only filesystem-illegal characters.
 */
export function sanitizeDownloadFilename(raw: string | undefined, fallback = "seal"): string {
  const cleaned = (raw ?? "")
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[._-]+|[._-]+$/g, "");
  return cleaned || fallback;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
