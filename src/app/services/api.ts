import { FOLDER_STORAGE_KEY, StoredDocument, StoredFolder } from '../types/documents';

// API Service base URL - configurable via Vite env (VITE_API_BASE_URL).
// Default to the Node backend port used in local runs (5000).
// To override in development, set VITE_API_BASE_URL in your .env (e.g. VITE_API_BASE_URL=http://127.0.0.1:8000)
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:5000';

export interface User {
  id: string;
  email: string;
  name: string;
  token: string;
}

export interface GrammarIssue {
  id: string;
  // Updated types for Bias Detection
  type: 'gender' | 'exclusionary' | 'style' | 'coded' | 'neutral';
  message: string;
  suggestion: string;
  startIndex: number;
  endIndex: number;
  severity: 'error' | 'warning' | 'info';
}

export interface TextAnalysis {
  wordCount: number;
  characterCount: number;
  sentenceCount: number;
  readingTime: number; 
  // Changed from readability to biasScore to match your project mission
  biasScore: number; 
  tone: string;
  issues: GrammarIssue[];
}

// Types used by the server-side PDF analysis format
export interface BiasedTerm {
  term: string;
  severity: number;
  suggestion?: string;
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
  retentionCost: number;      // $ cost of elevated turnover risk
  promotionDelayYears: number; // estimated delay to next promotion
  biasTax: number;            // $ summed impact per occurrence
};

// Tunable finance assumptions (client-side only)
const BASE_TURNOVER_COST = 85000;      // average replacement cost per employee
const TURNOVER_LIFT_PER_SEV = 0.02;    // +2% turnover risk per severity point (capped)
const PROMO_DELAY_PER_SEV = 0.05;      // 0.05 years (~18 days) per severity point
const MAX_TURNOVER_LIFT = 0.30;        // cap turnover lift at 30%
const BIAS_TAX_MULTIPLIER = 1.0;       // scale factor on impactPerOccurrence sums

// Compute per-employee finance impact dynamically from flagged terms (no backend changes required)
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
        // Non-JSON response, keep text as-is.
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
        // Non-JSON response, keep text as-is.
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

// Text analysis API calls - This connects to your /analyze endpoint
export const textAPI = {
  async analyzeText(text: string): Promise<TextAnalysis> {
    try {
      const response = await fetch(`${API_BASE_URL}/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({ text }),
      });
      
      if (!response.ok) throw new Error('Analysis failed');
      const data = await response.json();
      
      // Calculate biasScore: 100 is perfect, lowers with more issues
      const calculatedBiasScore = Math.max(0, 100 - (data.issues.length * 10));

      return {
        wordCount: text.trim().split(/\s+/).length,
        characterCount: text.length,
        sentenceCount: text.split(/[.!?]+/).filter(Boolean).length,
        readingTime: Math.ceil(text.trim().split(/\s+/).length / 200),
        biasScore: calculatedBiasScore,
        tone: "Analyzing...", // Gemini can provide this in the future
        issues: data.issues,
      };
    } catch (error) {
      console.error("FastAPI not responding, using bias mocks");
      return generateMockBiasAnalysis(text);
    }
  },

  async saveDocument(title: string, content: string): Promise<{ id: string }> {
    // Persist locally so AccountPanel can list/delete saved docs when server
    // history isn't available. Server-side persistence (Mongo) is handled by
    // the Node backend when available, but this local fallback keeps UX
    // functional during development.
    const id = 'local-' + Date.now();
    const savedAt = new Date().toISOString();
    const doc = { id, title, content, savedAt };
    try {
      const existing = JSON.parse(localStorage.getItem('local_documents') || '[]');
      existing.push(doc);
      localStorage.setItem('local_documents', JSON.stringify(existing));
    } catch (e) {
      // ignore storage errors
    }
    return { id };
  },
};

// Account-related helper API (backwards compatibility with existing imports)
export const accountAPI = {
  // Try server history first, otherwise fall back to localStorage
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
    } catch (e) {
      // ignore and fall back to local
    }

    try {
      const local = JSON.parse(localStorage.getItem('local_documents') || '[]');
      return Array.isArray(local) ? local : [];
    } catch (e) {
      return [];
    }
  },

  // Deletes a document from local storage only (server deletion not implemented)
  async deleteDocumentLocal(id: string): Promise<void> {
    try {
      const existing = JSON.parse(localStorage.getItem('local_documents') || '[]');
      const filtered = (Array.isArray(existing) ? existing : []).filter((d) => d.id !== id);
      localStorage.setItem('local_documents', JSON.stringify(filtered));
    } catch (e) {
      // ignore
    }
  },

  // Mock change password (no server-side endpoint in dev mode)
  async changePassword(oldPassword: string, newPassword: string): Promise<{ ok: boolean }> {
    // In production this should call an auth endpoint. For now, return a mock ok.
    return { ok: true };
  },
};

// Mock data generator UPDATED for Bias Detection Demo
function generateMockBiasAnalysis(text: string): TextAnalysis {
  const words = text.trim().split(/\s+/).filter(w => w.length > 0);
  const mockIssues: GrammarIssue[] = [];
  
  // Example 1: Gendered Adjectives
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
  
  // Example 2: Exclusionary Language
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
    sentenceCount: text.split(/[.!?]+/).length - 1,
    readingTime: Math.max(1, Math.ceil(words.length / 200)),
    biasScore: 100 - (mockIssues.length * 15),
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
      // The backend accepts the uploaded PDF under field name `file`
      // at POST /api/parse-pdf. We then produce a structured analysis
      // object from the returned text (fallback analysis lives here
      // for when backend doesn't provide full analysis).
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

      // Use server-side analyze endpoint which persists the analysis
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

      // If server returned structured analysis (Node backend), map it to the
      // frontend TextAnalysis shape so the UI components remain consistent.
      if (data && (data.flaggedTerms || data.biasCount !== undefined)) {
        const originalText = data.originalText || '';
        const wordCount = originalText.trim().split(/\s+/).filter(Boolean).length;
        const characterCount = originalText.length;
        const sentenceCount = originalText.split(/[.!?]+/).filter(Boolean).length;
        const readingTime = Math.max(1, Math.ceil(wordCount / 200));

        // Map flaggedTerms -> issues (GrammarIssue[])
        const issues = (data.flaggedTerms || []).map((t: any, idx: number) => ({
          id: `srv-${idx}-${t.term}`,
          type: t.type || 'gender',
          message: t.term && t.count ? `${t.term} (x${t.count})` : (t.term || 'flagged term'),
          suggestion: t.suggestion || '',
          startIndex: 0,
          endIndex: 0,
          severity: t.severity && typeof t.severity === 'number' ? (t.severity > 6 ? 'error' : 'warning') : 'warning',
        }));

        // Compute a biasScore from biasCount if available, otherwise from totalImpact
        const biasCount = typeof data.biasCount === 'number' ? data.biasCount : (issues.length || 0);
        let biasScore = Math.max(0, 100 - (biasCount * 10));
        if (biasScore === 100 && typeof data.totalImpact === 'number' && data.totalImpact > 0) {
          // scale down slightly if impact exists
          biasScore = Math.max(0, 100 - Math.min(90, Math.round(data.totalImpact / 1000)));
        }

        return {
          wordCount,
          characterCount,
          sentenceCount,
          readingTime,
          biasScore,
          tone: 'Professional',
          issues,
          // keep original server fields for any further needs
          _server: data,
        } as TextAnalysis & { _server?: any };
      }

      const text = (data && data.text) ? data.text : '';
      return generatePDFAnalysisFromText(text);
    } catch (error) {
      console.error('PDF analysis error:', error);
      throw error;
    }
  },

  async getHistory(): Promise<any[]> {
    try {
  const response = await fetch(`${API_BASE_URL}/analyses`, {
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
      const response = await fetch(`${API_BASE_URL}/stats`, {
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
  }
};

// --- Client-side PDF analysis helper (fallback) ---
const DEFAULT_BIASED_TERMS: Array<{
  term: string;
  suggestion: string;
  baseSeverity: number; // 1-10
  impactPerOccurrence: number; // dollars (simple heuristic)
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

  // Fallback: estimate word count-based review length
  const wordCount = (text || '').trim().split(/\s+/).filter(Boolean).length;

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