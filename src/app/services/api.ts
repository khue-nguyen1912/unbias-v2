// API Service for FastAPI Backend Integration
// Replace with your actual FastAPI backend URL
const API_BASE_URL = 'http://localhost:8000/api';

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
    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      
      if (!response.ok) throw new Error('Login failed');
      return await response.json();
    } catch (error) {
      // Using mock response for development (no backend running)
      return {
        id: '1',
        email,
        name: email.split('@')[0],
        token: 'mock-jwt-token-' + Date.now(),
      };
    }
  },

  async signup(email: string, password: string, name: string): Promise<User> {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name }),
      });
      
      if (!response.ok) throw new Error('Signup failed');
      return await response.json();
    } catch (error) {
      // Using mock response for development (no backend running)
      return {
        id: '1',
        email,
        name,
        token: 'mock-jwt-token-' + Date.now(),
      };
    }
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