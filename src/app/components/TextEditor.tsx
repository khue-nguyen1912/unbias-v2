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
  const [uploading, setUploading] = useState(false);
  const [filename, setFilename] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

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
        
        {/* PDF Upload */}
        <div className="absolute inset-0 w-full h-full p-6 pt-16 bg-transparent flex flex-col">
          <label className="mb-3 text-sm text-muted-foreground">Upload a PDF performance review to scan</label>
          <div className="flex items-center gap-3">
            <input
              type="file"
              accept="application/pdf"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setSelectedFile(file);
                setFilename(file?.name ?? null);
              }}
              className="file-input"
            />

            {filename && (
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">{filename}</span>
                <button
                  type="button"
                  onClick={async () => {
                    if (!selectedFile) return;
                    setUploading(true);
                    try {
                      const form = new FormData();
                      form.append('file', selectedFile);
                      const resp = await fetch('/api/analyze', { method: 'POST', body: form });
                      const json = await resp.json().catch(() => ({}));
                      if (resp.ok) {
                        // The analyze endpoint returns structured analysis with originalText
                        const extracted = (json && typeof json.originalText === 'string') ? json.originalText : '';
                        onChange(extracted);
                        if (!extracted) {
                          // Likely a scanned PDF with no selectable text
                          alert('Upload completed but no selectable text was found in the PDF. Try a different PDF or use an OCR scan.');
                        }
                        // Clear selected file after successful upload
                        setSelectedFile(null);
                      } else {
                        console.error('PDF parse failed', json);
                        const errMsg = (json && (json.error || json.message)) ? (json.error || json.message) : `Status ${resp.status}`;
                        alert(`Failed to parse PDF: ${errMsg}`);
                      }
                    } catch (err) {
                      console.error(err);
                      alert('Network error while uploading PDF');
                    } finally {
                      setUploading(false);
                    }
                  }}
                  className="px-3 py-1 text-sm bg-emerald-500 hover:bg-emerald-600 text-white rounded-md shadow-sm"
                >
                  {uploading ? (
                    <span className="inline-flex items-center gap-2">
                      <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path>
                      </svg>
                      Uploading...
                    </span>
                  ) : (
                    'Upload for Review'
                  )}
                </button>
              </div>
            )}
          </div>

          <div className="mt-4 flex-1 overflow-auto">
            {/* Show extracted text in a transparent textarea so highlight layer still lines up */}
            <textarea
              ref={textareaRef}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onScroll={syncScroll}
              placeholder="Begin your masterpiece here... ✨"
              className="w-full h-full bg-transparent resize-none focus:outline-none font-mono text-base leading-relaxed text-foreground placeholder:text-muted-foreground/30 placeholder:italic"
              style={{ caretColor: '#c89ab8' }}
            />
          </div>
        </div>
      </div>
    </Card>
  );
}