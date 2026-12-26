import { create } from "zustand";
import type { PdfFileMeta, PdfDocumentRecord, PdfUploadProgress } from "@/types/pdf";
import {
  listPdfFiles,
  savePdfWithThumbnail,
  getPdfFile,
  deletePdfFile,
} from "@/lib/pdf-storage";
import { getTranslation } from "@/lib/translations";
import { useSettingStore } from "./useSettingStore";

interface PdfState {
  // 数据状态
  pdfs: PdfFileMeta[];
  activePdf: (PdfDocumentRecord & { file: File }) | null;
  isLoading: boolean;
  error: string | null;
  
  // 上传状态
  uploadProgress: PdfUploadProgress[];
  
  // 操作方法
  loadPdfs: () => Promise<void>;
  addPdf: (file: File) => Promise<number>;
  deletePdf: (id: number) => Promise<void>;
  setActivePdfById: (id: number) => Promise<void>;
  clearActivePdf: () => void;
  clearError: () => void;

  // 上传管理
  addUploadProgress: (file: File) => void;
  updateUploadProgress: (file: File, progress: Partial<PdfUploadProgress>) => void;
  removeUploadProgress: (file: File) => void;
}

export const usePdfStore = create<PdfState>((set, get) => ({
  // 初始状态
  pdfs: [],
  activePdf: null,
  isLoading: false,
  error: null,
  uploadProgress: [],

  // 加载PDF列表
  loadPdfs: async () => {
    set({ isLoading: true, error: null });
    try {
      const pdfs = await listPdfFiles();
      set({ pdfs, isLoading: false });
    } catch (error) {
      console.error('加载PDF列表失败:', error);
      const language = useSettingStore.getState().language;
      set({ 
        error: error instanceof Error ? error.message : getTranslation("errors.loadPdfsFailed", language),
        isLoading: false 
      });
    }
  },

  // 添加PDF文件
  addPdf: async (file: File) => {
    const existingNames = get().pdfs.map(pdf => pdf.name);
    
    // 添加上传进度
    get().addUploadProgress(file);
    
    try {
      const result = await savePdfWithThumbnail(file, existingNames);
      
      const language = useSettingStore.getState().language;
      if (!result.success) {
        throw new Error(result.error || getTranslation("errors.savePdfFailed", language));
      }
      
      // 更新上传进度为完成
      get().updateUploadProgress(file, {
        progress: 100,
        status: 'completed'
      });

      if (!result.data) {
        throw new Error(getTranslation("errors.savePdfFailed", language));
      }

      // 更新PDF列表（仅保存轻量元数据，不持有 50MB Blob）
      set((state) => ({
        pdfs: [result.data!, ...state.pdfs],
      }));

      if (result.id !== undefined) {
        const savedId = result.id;
        void import("./useLocalFolderStore")
          .then(({ useLocalFolderStore }) => {
            void useLocalFolderStore.getState().mirrorPdfById(savedId);
          })
          .catch(() => {});
      }
      
      // 延迟移除上传进度
      setTimeout(() => {
        get().removeUploadProgress(file);
      }, 1000);
      
      return result.id!;
    } catch (error) {
      if (error instanceof Error && error.name === "PasswordException") {
        get().removeUploadProgress(file);
        throw error;
      }
      console.error('添加PDF失败:', error);
      const fallback = getTranslation("errors.addPdfFailed", useSettingStore.getState().language);
      
      // 更新上传进度为错误
      get().updateUploadProgress(file, {
        status: 'error',
        error: error instanceof Error ? error.message : fallback
      });
      
      set({ 
        error: error instanceof Error ? error.message : fallback
      });
      
      // 延迟移除上传进度
      setTimeout(() => {
        get().removeUploadProgress(file);
      }, 3000);
      
      throw error;
    }
  },

  // 删除PDF文件
  deletePdf: async (id: number) => {
    try {
      await deletePdfFile(id);
      set((state) => ({
        pdfs: state.pdfs.filter((item) => item.id !== id),
        activePdf: state.activePdf?.id === id ? null : state.activePdf,
      }));
    } catch (error) {
      console.error('删除PDF失败:', error);
      set({ 
        error: error instanceof Error ? error.message : getTranslation("errors.deletePdfFailed", useSettingStore.getState().language)
      });
      throw error;
    }
  },

  // 设置当前活动的PDF
  setActivePdfById: async (id: number) => {
    try {
      const record = await getPdfFile(id);
      if (!record) {
        set({ activePdf: null });
        return;
      }

      // 确保我们有一个有效的File对象
      let file: File;
      if (record.file instanceof File) {
        file = record.file;
      } else {
        // 如果record.file是Blob，直接用Blob构造File，避免await record.file.arrayBuffer()产生整块内存拷贝
        file = new File([record.file], record.name, {
          type: "application/pdf",
          lastModified: Date.now(),
        });
      }

      set({
        activePdf: {
          ...record,
          file,
        },
      });
    } catch (error) {
      console.error('设置活动PDF失败:', error);
      set({ 
        error: error instanceof Error ? error.message : getTranslation("errors.setActivePdfFailed", useSettingStore.getState().language),
        activePdf: null
      });
      throw error;
    }
  },

  // 清除当前活动的PDF
  clearActivePdf: () => set({ activePdf: null }),

  // 清除错误信息
  clearError: () => set({ error: null }),

  // 添加上传进度
  addUploadProgress: (file: File) => {
    set((state) => ({
      uploadProgress: [
        ...state.uploadProgress,
        {
          file,
          progress: 0,
          status: 'uploading'
        }
      ]
    }));
  },

  // 更新上传进度
  updateUploadProgress: (file: File, progress: Partial<PdfUploadProgress>) => {
    set((state) => ({
      uploadProgress: state.uploadProgress.map(item =>
        item.file === file ? { ...item, ...progress } : item
      )
    }));
  },

  // 移除上传进度
  removeUploadProgress: (file: File) => {
    set((state) => ({
      uploadProgress: state.uploadProgress.filter(item => item.file !== file)
    }));
  },
}));
