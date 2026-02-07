// API Service for backend integration
let API_BASE_URL = 'http://localhost:5000';

// Try to detect backend port if default fails (for dev/testing with port fallbacks)
async function findBackendPort(): Promise<void> {
  const ports = [5000, 5001, 5002, 5003, 5004, 5005];
  for (const port of ports) {
    try {
      const response = await fetch(`http://localhost:${port}/`, {
        method: 'GET',
        signal: AbortSignal.timeout(1000),
      }).catch(() => null);
      
      if (response && response.ok) {
        API_BASE_URL = `http://localhost:${port}`;
        console.log(`✅ Backend found on port ${port}`);
        return;
      }
    } catch (e) {
      // Port not responding, try next
    }
  }
  console.log('ℹ️  Using default backend URL:', API_BASE_URL);
}

// Call once on app load
if (typeof window !== 'undefined') {
  findBackendPort().catch(() => {});
}

export interface BiasedTerm {
  term: string;
  severity: number;
  suggestion: string;
  impact: number;
  count?: number;
}

export interface PDFAnalysis {
  analysisId: string;
  originalText: string;
  flaggedTerms: BiasedTerm[];
  totalImpact: number;
  biasCount: number;
  message: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  token: string;
}

export interface GrammarIssue {
  id: string;
  type: 'grammar' | 'spelling' | 'punctuation' | 'style' | 'clarity';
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
  readingTime: number; // in minutes
  readabilityScore: number;
  tone: string;
  issues: GrammarIssue[];
}

// Authentication API calls
export const authAPI = {
  async login(email: string, password: string): Promise<User> {
    const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error || 'Login failed');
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
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error || 'Signup failed');
    }
    return await response.json();
  },

  async logout(): Promise<void> {
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
      });
    } catch (error) {
      // Silently fail - logout on frontend regardless
    }
  },
};

// Text analysis API calls
export const textAPI = {
  async analyzeText(text: string): Promise<TextAnalysis> {
    try {
      const response = await fetch(`${API_BASE_URL}/text/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({ text }),
      });
      
      if (!response.ok) throw new Error('Analysis failed');
      return await response.json();
    } catch (error) {
      // Using mock response for development (no backend running)
      return generateMockAnalysis(text);
    }
  },

  async saveDocument(title: string, content: string): Promise<{ id: string }> {
    try {
      const response = await fetch(`${API_BASE_URL}/documents`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({ title, content }),
      });
      
      if (!response.ok) throw new Error('Save failed');
      return await response.json();
    } catch (error) {
      // Using mock response for development (no backend running)
      return { id: 'mock-doc-' + Date.now() };
    }
  },
};

// Account / document management API (mocked for dev)
export const accountAPI = {
  async listDocuments(): Promise<{ id: string; title: string; content: string; savedAt: string }[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/account/documents`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` },
      });
      if (!response.ok) throw new Error('Failed');
      return await response.json();
    } catch (err) {
      const raw = localStorage.getItem('unbias_documents');
      return raw ? JSON.parse(raw) : [];
    }
  },

  async saveDocumentLocal(doc: { id: string; title: string; content: string }) {
    const raw = localStorage.getItem('unbias_documents');
    const arr = raw ? JSON.parse(raw) : [];
    const existing = arr.find((d: any) => d.id === doc.id);
    if (existing) {
      existing.title = doc.title;
      existing.content = doc.content;
      existing.savedAt = new Date().toISOString();
    } else {
      arr.push({ ...doc, savedAt: new Date().toISOString() });
    }
    localStorage.setItem('unbias_documents', JSON.stringify(arr));
    return { ok: true };
  },

  async deleteDocumentLocal(id: string) {
    const raw = localStorage.getItem('unbias_documents');
    const arr = raw ? JSON.parse(raw) : [];
    const filtered = arr.filter((d: any) => d.id !== id);
    localStorage.setItem('unbias_documents', JSON.stringify(filtered));
    return { ok: true };
  },

  async changePassword(oldPassword: string, newPassword: string) {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('token')}` },
        body: JSON.stringify({ oldPassword, newPassword }),
      });
      if (!response.ok) throw new Error('Change failed');
      return await response.json();
    } catch (err) {
      // Mock success for local dev
      return { ok: true };
    }
  },
};

// Mock data generator for development/demo
function generateMockAnalysis(text: string): TextAnalysis {
  const words = text.trim().split(/\s+/).filter(w => w.length > 0);
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
  
  const mockIssues: GrammarIssue[] = [];
  
  // Generate some mock issues
  if (text.includes('teh')) {
    const index = text.indexOf('teh');
    mockIssues.push({
      id: '1',
      type: 'spelling',
      message: 'Possible spelling mistake found.',
      suggestion: 'the',
      startIndex: index,
      endIndex: index + 3,
      severity: 'error',
    });
  }
  
  if (text.includes('your welcome')) {
    const index = text.indexOf('your welcome');
    mockIssues.push({
      id: '2',
      type: 'grammar',
      message: 'Did you mean "you\'re"?',
      suggestion: 'you\'re welcome',
      startIndex: index,
      endIndex: index + 12,
      severity: 'error',
    });
  }

  if (text.includes('very good')) {
    const index = text.indexOf('very good');
    mockIssues.push({
      id: '3',
      type: 'style',
      message: 'Consider using a more specific adjective.',
      suggestion: 'excellent',
      startIndex: index,
      endIndex: index + 9,
      severity: 'info',
    });
  }

  const tones = ['Professional', 'Casual', 'Formal', 'Friendly', 'Confident'];
  const randomTone = tones[Math.floor(Math.random() * tones.length)];
  
  return {
    wordCount: words.length,
    characterCount: text.length,
    sentenceCount: sentences.length,
    readingTime: Math.ceil(words.length / 200), // ~200 words per minute
    readabilityScore: Math.min(100, 60 + Math.floor(Math.random() * 30)),
    tone: randomTone,
    issues: mockIssues,
  };
}

// PDF Analysis API calls
export const pdfAPI = {
  async analyzePDF(file: File): Promise<any> {
    try {
      // The backend accepts the uploaded PDF under field name `file`
      // at POST /api/parse-pdf. We then produce a structured analysis
      // object from the returned text (fallback analysis lives here
      // for when backend doesn't provide full analysis).
      const formData = new FormData();
      formData.append('file', file);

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

      // If server returned structured analysis, use it. Otherwise fall back to client generator.
      if (data && (data.flaggedTerms || data.biasCount !== undefined)) return data;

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