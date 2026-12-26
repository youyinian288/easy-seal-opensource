"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

interface CopySnippetProps {
  value: string;
  label?: string;
  copyLabel?: string;
  copiedLabel?: string;
  multiline?: boolean;
  className?: string;
}

export function CopySnippet({
  value,
  label,
  copyLabel = "Copy",
  copiedLabel = "Copied",
  multiline = false,
  className = "",
}: CopySnippetProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement("textarea");
      textarea.value = value;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  if (!multiline) {
    return (
      <div
        className={`flex min-w-0 items-center justify-between gap-2 rounded-[8px] border bg-muted/60 px-3 py-2 text-xs ${className}`}
      >
        <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono text-foreground">
          {value}
        </code>
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label={label ? `${copyLabel}: ${label}` : copyLabel}
          className="btn-secondary h-7 shrink-0 px-2.5 text-xs"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-foreground" aria-hidden="true" />
              <span>{copiedLabel}</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copyLabel}</span>
            </>
          )}
        </button>
      </div>
    );
  }

  return (
    <div className={`overflow-hidden rounded-[8px] border bg-muted/50 ${className}`}>
      <div className="flex items-center justify-between gap-2 border-b bg-muted/70 px-3 py-1.5 text-xs text-muted-foreground">
        <span className="truncate font-medium">{label || "Snippet"}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label={label ? `${copyLabel}: ${label}` : copyLabel}
          className="inline-flex cursor-pointer items-center gap-1 rounded-[4px] border bg-background px-2 py-0.5 text-xs text-foreground transition-colors hover:bg-muted"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3" aria-hidden="true" />
              <span>{copiedLabel}</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" aria-hidden="true" />
              <span>{copyLabel}</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 text-xs leading-relaxed text-foreground">
        <code className="font-mono">{value}</code>
      </pre>
    </div>
  );
}
