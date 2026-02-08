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
    penaltyPercent?: number;
    annualSalaryDiff?: number;
    futureValueLoss?: number;
  };
  finance?: {
    salaryInput: number;
    yearsInput: number;
    marketReturnInput: number;
    chartYears: number;
    chartPenaltyOverride: number | null;
    projection: {
      points: Array<{ year: number; baseline: number; biased: number }>;
      baselinePoints: string;
      biasedPoints: string;
      maxVal: number;
    };
    projectionSummary: {
      baselineEnd: number;
      biasedEnd: number;
      gap: number;
    };
    financeHighlights: Array<{ title: string; detail: string; value: number; color: string; width?: number }>;
    chartShowBaseline?: boolean;
    chartShowBiased?: boolean;
    compPrediction?: { penaltyPercent: number; annualSalaryDiff: number; futureValueLoss: number } | null;
  };
};

export type StoredFolder = {
  id: string;
  name: string;
  documents: StoredDocument[];
};

export const FOLDER_STORAGE_KEY = 'unbiasFolders';
