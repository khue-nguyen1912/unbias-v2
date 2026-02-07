import { useEffect, useRef, useState } from 'react';
import { Card } from './ui/card';
import { GrammarIssue } from '../services/api';

interface TextEditorProps {
  value: string;
  onChange: (value: string) => void;
  issues: GrammarIssue[];
}

export function TextEditor({ value, onChange, issues }: TextEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [highlightedHTML, setHighlightedHTML] = useState('');

  useEffect(() => {
    // Create highlighted version of text with issues underlined
    let html = value;
    
    // Sort issues by startIndex in reverse order to avoid index shifting
    const sortedIssues = [...issues].sort((a, b) => b.startIndex - a.startIndex);
    
    sortedIssues.forEach((issue) => {
      const before = html.substring(0, issue.startIndex);
      const highlighted = html.substring(issue.startIndex, issue.endIndex);
      const after = html.substring(issue.endIndex);
      
      const colorClass = 
        issue.severity === 'error' ? 'bg-red-100 border-b-2 border-red-500' :
        issue.severity === 'warning' ? 'bg-orange-100 border-b-2 border-orange-500' :
        'bg-blue-100 border-b-2 border-blue-500';
      
      html = `${before}<span class="${colorClass} cursor-pointer" data-issue-id="${issue.id}">${highlighted}</span>${after}`;
    });
    
    // Replace newlines with <br> for proper rendering
    html = html.replace(/\n/g, '<br>');
    
    setHighlightedHTML(html);
  }, [value, issues]);

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onChange(e.target.value);
  };

  const syncScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    const highlightDiv = document.getElementById('highlight-layer');
    if (highlightDiv) {
      highlightDiv.scrollTop = e.currentTarget.scrollTop;
      highlightDiv.scrollLeft = e.currentTarget.scrollLeft;
    }
  };

  return (
    <Card className="relative h-full shadow-md border-pink-100 bg-white overflow-hidden">
      <div className="absolute top-4 right-4 z-10">
        <div className="flex items-center gap-2 bg-white/90 backdrop-blur-sm px-3 py-1.5 rounded-full border border-pink-100 shadow-sm">
          <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
          <span className="text-xs text-muted-foreground font-medium">Live Analysis</span>
        </div>
      </div>

      <div className="relative h-full">
        {/* Highlight layer */}
        <div
          id="highlight-layer"
          className="absolute inset-0 p-6 pt-16 overflow-auto pointer-events-none whitespace-pre-wrap break-words font-mono text-base leading-relaxed"
          style={{
            color: 'transparent',
          }}
          dangerouslySetInnerHTML={{ __html: highlightedHTML }}
        />
        
        {/* Textarea */}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={handleTextChange}
          onScroll={syncScroll}
          placeholder="Begin your masterpiece here... ✨"
          className="absolute inset-0 w-full h-full p-6 pt-16 bg-transparent resize-none focus:outline-none font-mono text-base leading-relaxed text-foreground placeholder:text-muted-foreground/30 placeholder:italic"
          style={{
            caretColor: '#c89ab8',
          }}
        />
      </div>
    </Card>
  );
}