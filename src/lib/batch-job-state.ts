import type { BatesReservation } from "@/lib/bates-counter";

const BATCH_JOB_STORAGE_KEY = "easy-seal:batch-active-job";

export interface InterruptedBatchJob {
  mode: "multiPdf" | "csvDist";
  done: number;
  total: number;
  fileNames: string[];
  batesEnabled: boolean;
  batesReservation?: BatesReservation;
  startedAt: number;
}

export function saveActiveBatchJob(job: InterruptedBatchJob) {
  try {
    if (typeof sessionStorage === "undefined") return;
    sessionStorage.setItem(BATCH_JOB_STORAGE_KEY, JSON.stringify(job));
  } catch {
    // Ignore storage errors
  }
}

export function readInterruptedBatchJob(): InterruptedBatchJob | null {
  try {
    if (typeof sessionStorage === "undefined") return null;
    const raw = sessionStorage.getItem(BATCH_JOB_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as InterruptedBatchJob;
    if (!parsed || typeof parsed.total !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearActiveBatchJob() {
  try {
    if (typeof sessionStorage === "undefined") return;
    sessionStorage.removeItem(BATCH_JOB_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
