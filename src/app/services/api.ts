import { FOLDER_STORAGE_KEY, StoredDocument, StoredFolder } from '../types/documents';

// API Service base URL - configurable via Vite env (VITE_API_BASE_URL).
// In Vercel production, set VITE_API_BASE_URL=https://unbias-api.onrender.com (no trailing slash).
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:5001').replace(/\/+$/, '');

export interface User {
  id: string;
  email: string;
  name: string;
  token: string;
}

export interface GrammarIssue {
  id: string;
  type: 'gender' | 'exclusionary' | 'style' | 'coded' | 'neutral' | string;
  message: string;
  suggestion: string;
  startIndex: number;
  endIndex: number;
  severity: 'error' | 'warning' | 'info';
  biasCategory?: string;
  rawSeverity?: number;
}

export interface TextAnalysis {
  analysisId?: string;
  wordCount: number;
  characterCount: number;
  sentenceCount: number;
  readingTime: number;
  biasScore: number;
  tone: string;
  issues: GrammarIssue[];
  financialImpact?: {
    baseSalary?: number;
    cappedPenaltyPct?: number;
    annualWageGapAtRisk?: number;
    tenYearCumulativeImpact?: number;
  };
}

export interface BiasedTerm {
  term: string;
  severity: number;
  biasCategory?: string;
  suggestion?: string;
  explanation?: string;
  impact?: number;
  count?: number;
  impactPerOccurrence?: number;
}

export interface PDFAnalysis {
  analysisId: string;
  originalText: string;
  flaggedTerms: BiasedTerm[];
  totalImpact: number;
  biasCount: number;
  message?: string;
}

export type FinanceImpact = {
  retentionCost: number;
  promotionDelayYears: number;
  biasTax: number;
};

const BASE_TURNOVER_COST = 85000;
const TURNOVER_LIFT_PER_SEV = 0.02;
const PROMO_DELAY_PER_SEV = 0.05;
const MAX_TURNOVER_LIFT = 0.30;
const BIAS_TAX_MULTIPLIER = 1.0;

export function computeFinanceImpact(flagged: BiasedTerm[]): FinanceImpact {
  if (!flagged?.length) {
    return { retentionCost: 0, promotionDelayYears: 0, biasTax: 0 };
  }

  const totalSeverity = flagged.reduce((sum, t) => sum + (t.severity || 0), 0);
  const avgSeverity = totalSeverity / flagged.length;

  const riskLift = Math.min(MAX_TURNOVER_LIFT, avgSeverity * TURNOVER_LIFT_PER_SEV);
  const retentionCost = Math.round(BASE_TURNOVER_COST * riskLift);
  const promotionDelayYears = +((avgSeverity * PROMO_DELAY_PER_SEV).toFixed(2));
  const biasTax = Math.round(
    flagged.reduce((sum, t) => sum + (t.impactPerOccurrence ?? t.impact ?? 0), 0) * BIAS_TAX_MULTIPLIER,
  );

  return { retentionCost, promotionDelayYears, biasTax };
}

export const biasedTermsAPI = {
  async list(): Promise<BiasedTerm[]> {
    const response = await fetch(`${API_BASE_URL}/api/biased-terms`);
    if (!response.ok) throw new Error('Failed to load biased terms');
    return response.json();
  },
};

const readLocalFolders = (): StoredFolder[] => {
  try {
    const raw = localStorage.getItem(FOLDER_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredFolder[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeLocalFolders = (folders: StoredFolder[]) => {
  localStorage.setItem(FOLDER_STORAGE_KEY, JSON.stringify(folders));
};

// Authentication API calls
export const authAPI = {
  async login(email: string, password: string): Promise<User> {
    const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => 'Login failed');
      let message = text || 'Login failed';
      try {
        const data = JSON.parse(text);
        message = data?.error || data?.message || message;
      } catch {
        // Keep plain text message
      }
      console.error('Auth login error:', message);
      throw new Error(message);
    }

    return await response.json();
  },

  async signup(email: string, password: string, name: string): Promise<User> {
    const response = await fetch(`${API_BASE_URL}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name }),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => 'Signup failed');
      let message = text || 'Signup failed';
      try {
        const data = JSON.parse(text);
        message = data?.error || data?.message || message;
      } catch {
        // Keep plain text message
      }
      console.error('Auth signup error:', message);
      throw new Error(message);
    }

    return await response.json();
  },

  async logout(): Promise<void> {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  },
};

// Helper to map Express /api/analyze response -> TextAnalysis
function mapServerAnalysisToTextAnalysis(text: string, data: any): TextAnalysis {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const flaggedTerms: BiasedTerm[] = Array.isArray(data?.flaggedTerms) ? data.flaggedTerms : [];

  const issues: GrammarIssue[] = flaggedTerms.map((t, idx) => {
    const termStr = t.term || '';
    const lowerText = text.toLowerCase();
    const startIndex = termStr ? Math.max(0, lowerText.indexOf(termStr.toLowerCase())) : 0;
    const endIndex = startIndex + termStr.length;

    return {
      id: `srv-${idx}-${termStr}`,
      type: t.biasCategory || 'coded',
      biasCategory: t.biasCategory,
      message: t.explanation || `"${termStr}" flagged (${t.biasCategory || 'bias'})`,
      suggestion: t.suggestion || '',
      startIndex,
      endIndex,
      severity: (t.severity ?? 0) >= 4 ? 'error' : 'warning',
      rawSeverity: t.severity,
    };
  });

  const biasCount = typeof data?.biasCount === 'number' ? data.biasCount : issues.length;
  const calculatedBiasScore = Math.max(0, 100 - biasCount * 10);

  return {
    analysisId: data?.analysisId,
    wordCount: words.length,
    characterCount: text.length,
    sentenceCount: text.split(/[.!?]+/).filter(Boolean).length,
    readingTime: Math.max(1, Math.ceil(words.length / 200)),
    biasScore: calculatedBiasScore,
    tone: biasCount === 0 ? 'Objective & Inclusive' : 'Needs Calibration',
    issues,
    financialImpact: {
      baseSalary: data?.baseSalary,
      cappedPenaltyPct: data?.cappedPenaltyPct,
      annualWageGapAtRisk: data?.annualWageGapAtRisk,
      tenYearCumulativeImpact: data?.tenYearCumulativeImpact,
    },
  };
}

// Text analysis API calls -> Express POST /api/analyze -> FastAPI Gemini Engine
export const textAPI = {
  async analyzeText(
    text: string,
    options?: { roleBand?: string; department?: string; subjectGender?: string }
  ): Promise<TextAnalysis> {
    try {
      const token = localStorage.getItem('token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const response = await fetch(`${API_BASE_URL}/api/analyze`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          text,
          roleBand: options?.roleBand || 'mid',
          department: options?.department,
          subjectGender: options?.subjectGender,
        }),
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => 'Analysis failed');
        throw new Error(errText);
      }

      const data = await response.json();
      return mapServerAnalysisToTextAnalysis(text, data);
    } catch (error) {
      console.error('Backend /api/analyze unavailable, falling back to local mock:', error);
      return generateMockBiasAnalysis(text);
    }
  },

  async saveDocument(title: string, content: string): Promise<{ id: string }> {
    const id = 'local-' + Date.now();
    const savedAt = new Date().toISOString();
    const doc = { id, title, content, savedAt };
    try {
      const existing = JSON.parse(localStorage.getItem('local_documents') || '[]');
      existing.push(doc);
      localStorage.setItem('local_documents', JSON.stringify(existing));
    } catch {
      // ignore storage errors
    }
    return { id };
  },
};

// Rewrite telemetry API -> Express POST /api/rewrite-events
export const rewritesAPI = {
  async logEvent(params: {
    analysisId: string;
    term: string;
    biasCategory?: string;
    severity?: number;
    status: 'accepted' | 'edited' | 'rejected';
    finalText?: string;
  }) {
    const token = localStorage.getItem('token');
    if (!token || !params.analysisId || params.analysisId.startsWith('local-')) return null;

    const response = await fetch(`${API_BASE_URL}/api/rewrite-events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        ...params,
        detectionSource: 'gemini',
      }),
    });

    if (!response.ok) {
      console.warn('Failed to log rewrite event');
      return null;
    }
    return response.json();
  },
};

export const accountAPI = {
  async listDocuments(): Promise<Array<{ id: string; title: string; content: string; savedAt: string }>> {
    try {
      const serverItems = await pdfAPI.getHistory();
      if (Array.isArray(serverItems) && serverItems.length > 0) {
        return serverItems.map((it: any, idx: number) => ({
          id: it._id || it.analysisId || String(it.id) || `srv-${idx}`,
          title: (it.title && String(it.title)) || (it.originalText ? String(it.originalText).slice(0, 50) : 'Analysis'),
          content: it.originalText || it.text || '',
          savedAt: it.createdAt || it.savedAt || new Date().toISOString(),
        }));
      }
    } catch {
      // Fall back to local
    }

    try {
      const local = JSON.parse(localStorage.getItem('local_documents') || '[]');
      return Array.isArray(local) ? local : [];
    } catch {
      return [];
    }
  },

  async deleteDocumentLocal(id: string): Promise<void> {
    try {
      const existing = JSON.parse(localStorage.getItem('local_documents') || '[]');
      const filtered = (Array.isArray(existing) ? existing : []).filter((d: any) => d.id !== id);
      localStorage.setItem('local_documents', JSON.stringify(filtered));
    } catch {
      // ignore
    }
  },

  async changePassword(_oldPassword: string, _newPassword: string): Promise<{ ok: boolean }> {
    return { ok: true };
  },
};

function generateMockBiasAnalysis(text: string): TextAnalysis {
  const words = text.trim().split(/\s+/).filter((w) => w.length > 0);
  const mockIssues: GrammarIssue[] = [];

  if (text.toLowerCase().includes('bossy')) {
    const index = text.toLowerCase().indexOf('bossy');
    mockIssues.push({
      id: 'b1',
      type: 'gender',
      message: '"Bossy" is often used to describe women for the same behaviors called "assertive" in men.',
      suggestion: 'assertive',
      startIndex: index,
      endIndex: index + 5,
      severity: 'error',
    });
  }

  if (text.toLowerCase().includes('guys')) {
    const index = text.toLowerCase().indexOf('guys');
    mockIssues.push({
      id: 'b2',
      type: 'exclusionary',
      message: 'Consider using gender-neutral language to be more inclusive.',
      suggestion: 'team',
      startIndex: index,
      endIndex: index + 4,
      severity: 'warning',
    });
  }

  return {
    wordCount: words.length,
    characterCount: text.length,
    sentenceCount: Math.max(1, text.split(/[.!?]+/).filter(Boolean).length),
    readingTime: Math.max(1, Math.ceil(words.length / 200)),
    biasScore: Math.max(0, 100 - mockIssues.length * 15),
    tone: 'Professional',
    issues: mockIssues,
  };
}

// PDF Analysis API calls
export const pdfAPI = {
  async analyzePDF(
    file: File,
    options?: { salary?: number; years?: number; marketReturn?: number; department?: string; managerId?: string; subjectGender?: string }
  ): Promise<any> {
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (options?.salary !== undefined) formData.append('salary', String(options.salary));
      if (options?.years !== undefined) formData.append('years', String(options.years));
      if (options?.marketReturn !== undefined) formData.append('marketReturn', String(options.marketReturn));
      if (options?.department) formData.append('department', options.department);
      if (options?.managerId) formData.append('managerId', options.managerId);
      if (options?.subjectGender) formData.append('subjectGender', options.subjectGender);

      const user = localStorage.getItem('user');
      const userId = user ? (JSON.parse(user) as User).id : undefined;

      const headers: Record<string, string> = {};
      const token = localStorage.getItem('token');
      if (token) headers['Authorization'] = `Bearer ${token}`;
      if (userId) headers['x-user-id'] = String(userId);

      const response = await fetch(`${API_BASE_URL}/api/analyze`, {
        method: 'POST',
        headers,
        body: formData,
      });

      if (!response.ok) {
        const err = await response.text();
        throw new Error(err || 'Analysis failed');
      }

      const data = await response.json();

      if (data && (data.flaggedTerms || data.biasCount !== undefined)) {
        const originalText = data.originalText || '';
        const mapped = mapServerAnalysisToTextAnalysis(originalText, data);
        return {
          ...mapped,
          _server: data,
        };
      }

      const text = data && data.text ? data.text : '';
      return generatePDFAnalysisFromText(text);
    } catch (error) {
      console.error('PDF analysis error:', error);
      throw error;
    }
  },

  async getHistory(): Promise<any[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/analyses`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
      });

      if (!response.ok) throw new Error('Failed to fetch history');

      const data = await response.json();
      return data.analyses || [];
    } catch (error) {
      console.error('Error fetching history:', error);
      return [];
    }
  },

  async getStats(): Promise<any> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/stats`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
      });

      if (!response.ok) throw new Error('Failed to fetch stats');
      return await response.json();
    } catch (error) {
      console.error('Error fetching stats:', error);
      return {
        totalAnalyses: 0,
        totalImpact: 0,
        totalBiasedTerms: 0,
        averageImpactPerReview: 0,
      };
    }
  },
};

export const documentsAPI = {
  async listFolders(): Promise<StoredFolder[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/folders`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
      });

      if (!response.ok) throw new Error('Failed to fetch folders');
      const data = await response.json();
      const folders = Array.isArray(data.folders) ? data.folders : [];
      return folders.map((folder: any) => ({
        id: String(folder._id || folder.id),
        name: String(folder.name || 'Untitled'),
        documents: Array.isArray(folder.documents)
          ? folder.documents.map((doc: any) => ({
              id: String(doc._id || doc.id),
              name: String(doc.name || 'Untitled.pdf'),
              updatedAt: String(doc.updatedAt || ''),
              size: String(doc.size || ''),
              extractedText: doc.extractedText || undefined,
              analysis: doc.analysis || undefined,
            }))
          : [],
      }));
    } catch (error) {
      console.error('Folder list error:', error);
      return readLocalFolders();
    }
  },

  async createFolder(name: string): Promise<StoredFolder> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/folders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({ name }),
      });

      if (!response.ok) throw new Error('Failed to create folder');
      const data = await response.json();
      const folder = data.folder || {};
      return {
        id: String(folder._id || folder.id),
        name: String(folder.name || name),
        documents: Array.isArray(folder.documents) ? folder.documents : [],
      };
    } catch (error) {
      console.error('Create folder error:', error);
      const folders = readLocalFolders();
      const next: StoredFolder = { id: `folder-${Date.now()}`, name, documents: [] };
      writeLocalFolders([next, ...folders]);
      return next;
    }
  },

  async saveDocument(folderId: string, document: StoredDocument): Promise<StoredDocument> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/folders/${folderId}/documents`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify(document),
      });

      if (!response.ok) throw new Error('Failed to save document');
      const data = await response.json();
      const doc = data.document || {};
      return {
        id: String(doc._id || doc.id || document.id),
        name: String(doc.name || document.name),
        updatedAt: String(doc.updatedAt || document.updatedAt),
        size: String(doc.size || document.size),
        extractedText: doc.extractedText || document.extractedText,
        analysis: doc.analysis || document.analysis,
        finance: doc.finance || document.finance,
      };
    } catch (error) {
      console.error('Save document error:', error);
      const folders = readLocalFolders();
      const index = folders.findIndex((f) => f.id === folderId);
      if (index >= 0) {
        const updated = { ...folders[index] };
        updated.documents = [document, ...(updated.documents || [])];
        folders[index] = updated;
        writeLocalFolders(folders);
      }
      return document;
    }
  },
};

// Compensation / Raise simulation API
export const compensationAPI = {
  async predictCompensation(params: { text: string; salary: number; years?: number; marketReturn?: number }) {
    const { text, salary, years = 10, marketReturn = 0.06 } = params;
    const response = await fetch(`${API_BASE_URL}/api/predict-compensation`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('token')}`,
      },
      body: JSON.stringify({ text, salary, years, marketReturn }),
    });
    if (!response.ok) throw new Error('Prediction failed');
    return await response.json();
  },

  async simulateRaise(currentSalary: number, penaltyPercent: number) {
    const response = await fetch(`${API_BASE_URL}/api/raise-simulate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('token')}`,
      },
      body: JSON.stringify({ currentSalary, penaltyPercent }),
    });
    if (!response.ok) throw new Error('Simulation failed');
    return await response.json();
  },
};

const DEFAULT_BIASED_TERMS: Array<{
  term: string;
  suggestion: string;
  baseSeverity: number;
  impactPerOccurrence: number;
}> = [
  { term: 'aggressive', suggestion: 'assertive', baseSeverity: 7, impactPerOccurrence: 2500 },
  { term: 'emotional', suggestion: 'expresses strong feelings', baseSeverity: 6, impactPerOccurrence: 2000 },
  { term: 'difficult', suggestion: 'challenging', baseSeverity: 6, impactPerOccurrence: 1800 },
  { term: 'stubborn', suggestion: 'resolute', baseSeverity: 5, impactPerOccurrence: 1500 },
  { term: 'abrasive', suggestion: 'direct', baseSeverity: 7, impactPerOccurrence: 2200 },
];

function generatePDFAnalysisFromText(text: string): PDFAnalysis {
  const lower = (text || '').toLowerCase();
  const flaggedTerms: BiasedTerm[] = [];

  let totalImpact = 0;
  let biasCount = 0;

  for (const t of DEFAULT_BIASED_TERMS) {
    const re = new RegExp(`\\b${escapeRegExp(t.term)}\\b`, 'gi');
    const matches = lower.match(re) || [];
    const count = matches.length;
    if (count > 0) {
      const impact = Math.round(t.impactPerOccurrence * count);
      flaggedTerms.push({
        term: t.term,
        severity: Math.min(10, t.baseSeverity),
        suggestion: t.suggestion,
        impact,
        count,
      });
      totalImpact += impact;
      biasCount += count;
    }
  }

  return {
    analysisId: 'local-' + Date.now(),
    originalText: text || '',
    flaggedTerms,
    totalImpact,
    biasCount,
    message: flaggedTerms.length === 0 ? 'No biased terms detected' : `Detected ${biasCount} biased term(s)`,
  };
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}