import { useState, useEffect, useCallback } from 'react';
import { TextEditor } from './TextEditor';
import { SuggestionsSidebar } from './SuggestionsSidebar';
import { WritingStats } from './WritingStats';
import { EditorHeader } from './EditorHeader';
import { User, GrammarIssue, TextAnalysis, textAPI, authAPI } from '../services/api';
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

  // Debounced text analysis
  useEffect(() => {
    if (!text.trim()) {
      setAnalysis(null);
      return;
    }

    const timeoutId = setTimeout(async () => {
      try {
        const result = await textAPI.analyzeText(text);
        setAnalysis(result);
      } catch (error) {
        console.error('Analysis failed:', error);
      }
    }, 1000); // Analyze after 1 second of no typing

    return () => clearTimeout(timeoutId);
  }, [text]);

  const filteredIssues = analysis?.issues.filter(
    (issue) => !ignoredIssues.has(issue.id)
  ) || [];

  const handleApplySuggestion = useCallback((issue: GrammarIssue) => {
    const before = text.substring(0, issue.startIndex);
    const after = text.substring(issue.endIndex);
    const newText = before + issue.suggestion + after;
    setText(newText);
    setIgnoredIssues(prev => new Set([...prev, issue.id]));
    toast.success('Suggestion applied');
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
    await authAPI.logout();
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    onLogout();
    toast.success('Logged out successfully');
  };

  return (
    <div className="h-screen flex flex-col bg-gradient-to-br from-rose-50/30 via-pink-50/30 to-purple-50/30">
      <EditorHeader
        user={user}
        onLogout={handleLogout}
        onSave={handleSave}
        isSaving={isSaving}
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
            <div className="flex-1 min-h-0">
              <SuggestionsSidebar
                issues={filteredIssues}
                onApplySuggestion={handleApplySuggestion}
                onIgnoreSuggestion={handleIgnoreSuggestion}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Mobile suggestions - shown as overlay */}
      {filteredIssues.length > 0 && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 max-h-[50vh] bg-white border-t shadow-lg">
          <SuggestionsSidebar
            issues={filteredIssues}
            onApplySuggestion={handleApplySuggestion}
            onIgnoreSuggestion={handleIgnoreSuggestion}
          />
        </div>
      )}
    </div>
  );
}