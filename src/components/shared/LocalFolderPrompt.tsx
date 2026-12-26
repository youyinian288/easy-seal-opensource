"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { LOCAL_FOLDER_PROMPT_EVENT } from "@/lib/local-folder-events";

const LocalFolderPromptCard = dynamic(
  () => import("@/components/shared/LocalFolderPromptCard").then((m) => m.LocalFolderPromptCard),
  { ssr: false },
);

export function LocalFolderLifecycle() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const handlePrompt = () => {
      setMounted(true);
    };
    window.addEventListener(LOCAL_FOLDER_PROMPT_EVENT, handlePrompt);
    return () => {
      window.removeEventListener(LOCAL_FOLDER_PROMPT_EVENT, handlePrompt);
    };
  }, []);

  return mounted ? <LocalFolderPromptCard /> : null;
}
