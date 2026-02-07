import { useState, useEffect, useCallback } from 'react';
import { TextEditor } from './TextEditor';
import { SuggestionsSidebar } from './SuggestionsSidebar';
import { WritingStats } from './WritingStats';
import { EditorHeader } from './EditorHeader';
import { User, GrammarIssue, TextAnalysis, authAPI, textAPI } from '../services/api';
import { toast } from 'sonner';

interface EditorWorkspaceProps {
  user: User;
  onLogout: () => void;
}

export function EditorWorkspace({ user, onLogout }: EditorWorkspaceProps) {
  const [text, setText] = useState('');
  const [analysis, setAnalysis] = useState<TextAnalysis | null>(null);
  const [ignoredIssues, setIgnoredIssues] = useState<Set<string>>(new Set());
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Core Analysis Logic connecting to FastAPI port 8001
  const handleAnalyze = async (textToAnalyze: string) => {
    if (!textToAnalyze.trim()) return;
    
    setIsLoading(true);
    try {
      // Calls textAPI.analyzeText which uses the Gemini-powered /analyze endpoint
      const analysisResult = await textAPI.analyzeText(textToAnalyze);
      setAnalysis(analysisResult);
    } catch (error) {
      console.error("Backend Connection Error:", error);
      toast.error("Could not connect to the Python backend. Ensure it is running on port 8001.");
    } finally {
      setIsLoading(false);
    }
  };

  // Debounced Effect to prevent excessive API calls while typing
  useEffect(() => {
    if (!text.trim()) {
      setAnalysis(null);
      return;
    }
    const timeoutId = setTimeout(() => {
      handleAnalyze(text);
    }, 1200); 
    return () => clearTimeout(timeoutId);
  }, [text]);

  const filteredIssues = analysis?.issues.filter(
    (issue) => !ignoredIssues.has(issue.id)
  ) || [];

  // Logic to replace biased words with neutral alternatives
  const handleApplySuggestion = useCallback((issue: GrammarIssue) => {
    // Search for the biased word in the text based on indices or content
    // Gemini typically flags words like 'bossy' or 'aggressive'
    const wordToReplace = issue.message.match(/'([^']+)'/)?.[1] || 
                         issue.message.match(/"([^"]+)"/)?.[1];
    
    if (wordToReplace && text.includes(wordToReplace)) {
      const newText = text.replace(wordToReplace, issue.suggestion);
      setText(newText);
      setIgnoredIssues(prev => new Set([...prev, issue.id]));
      toast.success('Bias neutralized!');
    } else {
      // Fallback if regex fails to find the target word
      toast.error('Could not auto-apply. Please replace the word manually.');
    }
  }, [text]);

  const handleIgnoreSuggestion = useCallback((issueId: string) => {
    setIgnoredIssues(prev => new Set([...prev, issueId]));
    toast.info('Suggestion ignored');
  }, []);

  const handleSave = async () => {
    if (!text.trim()) {
      toast.error('Cannot save empty document');
      return;
    }
    setIsSaving(true);
    try {
      const title = text.split('\n')[0].substring(0, 50) || 'Untitled Document';
      await textAPI.saveDocument(title, text);
      toast.success('Document saved successfully');
    } catch (error) {
      toast.error('Failed to save document');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = async () => {
    try {
      await authAPI.logout();
      onLogout();
      toast.success('Logged out successfully');
    } catch (error) {
      onLogout(); 
    }
  };

  return (
    <div className="h-screen flex flex-col bg-gradient-to-br from-rose-50/30 via-pink-50/30 to-purple-50/30">
      <EditorHeader
        user={user}
        onLogout={handleLogout}
        onSave={handleSave}
        isSaving={isSaving || isLoading}
      />
      
      <div className="flex-1 overflow-hidden">
        <div className="h-full grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 p-6">
          <div className="flex flex-col gap-4 min-h-0">
            <div className="flex-1 min-h-0">
              <TextEditor
                value={text}
                onChange={setText}
                issues={filteredIssues}
              />
            </div>
            <div className="lg:hidden">
              <WritingStats analysis={analysis} />
            </div>
          </div>
          
          <div className="hidden lg:flex flex-col gap-4 min-h-0">
            <WritingStats analysis={analysis} />
            <div className="flex-1 min-h-0 relative">
              {isLoading && (
                <div className="absolute inset-0 bg-white/50 backdrop-blur-sm z-10 flex items-center justify-center rounded-xl">
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    <p className="text-xs font-medium text-primary">Analyzing wealth gap risk...</p>
                  </div>
                </div>
              )}
              <SuggestionsSidebar
                issues={filteredIssues}
                onApplySuggestion={handleApplySuggestion}
                onIgnoreSuggestion={handleIgnoreSuggestion}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}