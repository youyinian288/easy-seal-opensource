import Dexie, { Table } from "dexie";
import type { SealTemplate } from "@/types/seal";
import type { PdfDocumentRecord, PdfStampPlacement } from "@/types/pdf";

export interface LocalFolderHandleRecord {
  key: string;
  name: string;
  handle: FileSystemDirectoryHandle;
  updatedAt: string;
}

export interface PdfSignerDraftRecord {
  pdfId: number;
  placements: PdfStampPlacement[];
  currentPage: number;
  scale: number;
  savedAt: number;
}

class EasySealDatabase extends Dexie {
  seals!: Table<SealTemplate>;
  pdfs!: Table<PdfDocumentRecord>;
  localHandles!: Table<LocalFolderHandleRecord, string>;
  pdfDrafts!: Table<PdfSignerDraftRecord, number>;

  constructor() {
    super("EasySealDB");
    this.version(1).stores({
      seals: "++id, name, createdAt, updatedAt",
    });
    this.version(2).stores({
      seals: "++id, name, createdAt, updatedAt",
      pdfs: "++id, name, size, thumbnail, pageCount, createdAt, updatedAt",
    });
    this.version(3).stores({
      seals: "++id, name, createdAt, updatedAt",
      pdfs: "++id, name, size, pageCount, createdAt, updatedAt",
    });
    this.version(4).stores({
      seals: "++id, syncId, name, createdAt, updatedAt",
      pdfs: "++id, name, size, pageCount, createdAt, updatedAt",
    });
    this.version(5).stores({
      seals: "++id, syncId, name, createdAt, updatedAt",
      pdfs: "++id, name, size, pageCount, createdAt, updatedAt",
      localHandles: "key",
    });
    this.version(6).stores({
      seals: "++id, syncId, name, createdAt, updatedAt",
      pdfs: "++id, name, size, pageCount, createdAt, updatedAt",
      localHandles: "key",
      pdfDrafts: "pdfId",
    });
  }
}

export const db = new EasySealDatabase();
