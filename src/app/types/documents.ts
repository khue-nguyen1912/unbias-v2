export type StoredDocument = {
  id: string;
  name: string;
  updatedAt: string;
  size: string;
  extractedText?: string;
  analysis?: {
    flagged: { term: string; context?: string }[];
    suggestions?: { original: string; rewrite: string }[];
    estimatedImpact?: number;
  };
};

export type StoredFolder = {
  id: string;
  name: string;
  documents: StoredDocument[];
};

export const FOLDER_STORAGE_KEY = 'unbiasFolders';
