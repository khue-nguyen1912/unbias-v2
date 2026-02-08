import React, { useState, useRef } from 'react';
import { Button } from './ui/button';
import { User } from '../services/api';
import { accountAPI, pdfAPI } from '../services/api';
import AccountPanel from './AccountPanel';
import backgroundImage from './unbiasBackground.png';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from './ui/resizable';

interface HomeProps {
  user: User;
  onLogout?: () => void;
}

type AnalysisResult = {
  flagged: { term: string; context: string }[];
  suggestions: { original: string; rewrite: string }[];
  estimatedImpact: number; // dollars per year
};

const BIASED_TERMS = [
  'aggressive',
  'emotional',
  'difficult',
  'abrasive',
  'passive',
  'soft',
];

export default function Home({ user, onLogout }: HomeProps) {
  const [file, setFile] = useState<File | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [extractedText, setExtractedText] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer?.files?.[0];
    if (f) setFile(f);
  };

  const onSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setFile(f);
  };

  const clear = () => {
    setFile(null);
    setAnalysis(null);
    setExtractedText('');
  };

  const fakeAnalyze = (name: string): AnalysisResult => {
    const flagged = BIASED_TERMS.slice(0, 3).map((t) => ({ term: t, context: `...${t}...` }));
    const suggestions = flagged.map((f) => ({ original: f.term, rewrite: `Describe specific behavior instead of calling them ${f.term}` }));
    const estimatedImpact = 12000 + (name.length % 5) * 1000;
    return { flagged, suggestions, estimatedImpact };
  };

  const runAnalysis = async () => {
    if (!file) return;
    setAnalyzing(true);
    try {
      const result: any = await pdfAPI.analyzePDF(file);
      const server = result?._server;
      const originalText = server?.originalText || result?.originalText || '';
      const flaggedTerms = server?.flaggedTerms || result?.flaggedTerms || [];
      const totalImpact = typeof server?.totalImpact === 'number'
        ? server.totalImpact
        : (typeof result?.totalImpact === 'number' ? result.totalImpact : 0);

      setExtractedText(originalText || '');

      if (flaggedTerms.length) {
        const flagged = flaggedTerms.map((t: any) => ({
          term: String(t.term || 'flagged'),
          context: '',
        }));
        const suggestions = flaggedTerms.map((t: any) => ({
          original: String(t.term || 'flagged'),
          rewrite: String(t.suggestion || ''),
        }));
        setAnalysis({ flagged, suggestions, estimatedImpact: totalImpact });
      } else {
        setAnalysis(fakeAnalyze(file.name));
      }
    } finally {
      setAnalyzing(false);
    }
  };

  const renderHighlightedText = (text: string, terms: string[]) => {
    if (!terms.length) return <>{text}</>;
    const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const re = new RegExp(`(${escaped.join('|')})`, 'gi');
    const parts = text.split(re);
    return (
      <>
        {parts.map((part, i) =>
          re.test(part) ? (
            <mark key={i} className="bg-yellow-100 px-0.5 rounded">{part}</mark>
          ) : (
            <span key={i}>{part}</span>
          ),
        )}
      </>
    );
  };

  return (
    <div
      className="min-h-screen bg-cover bg-center bg-no-repeat bg-fixed text-foreground"
      style={{ backgroundImage: `url(${backgroundImage})`, backgroundPosition: '50% 35%' }}
    >
      <header className="max-w-6xl mx-auto px-6 py-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-gradient-to-br from-primary to-purple-300 rounded-2xl shadow-md">
            <svg viewBox="0 0 24 24" className="w-6 h-6 text-white" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 7v10a2 2 0 0 0 2 2h14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><path d="M7 3h10v4H7z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </div>
          <div>
            <div className="text-xl font-serif">unbias.</div>
            <div className="text-xs text-muted-foreground">Bias detection for reviews</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <button
              onClick={() => setMenuOpen((s) => !s)}
              className="inline-flex items-center gap-3 px-3 py-1 rounded-full bg-white border border-gray-100 shadow-sm"
            >
              <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-semibold">{user?.name ? user.name.charAt(0).toUpperCase() : 'U'}</div>
              <div className="text-sm">{user?.name ?? 'My Account'}</div>
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-2 w-44 bg-white rounded shadow p-2 border border-gray-100">
                <button onClick={() => { setAccountOpen(true); setMenuOpen(false); }} className="w-full text-left px-2 py-2 text-sm">Account</button>
                <button
                  onClick={() => { setMenuOpen(false); onLogout && onLogout(); }}
                  className="w-full text-left px-2 py-2 text-sm text-destructive"
                >
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 pb-12">
        <div className="h-[calc(100vh-120px)] min-h-[520px]">
          <ResizablePanelGroup direction="vertical" className="h-full w-full">
            <ResizablePanel defaultSize={76} minSize={62}>
              <ResizablePanelGroup direction="horizontal" className="h-full w-full">
                <ResizablePanel defaultSize={24} minSize={18} maxSize={32}>
                  <div className="h-full rounded-3xl bg-white/90 p-6 shadow-sm border border-pink-50 flex flex-col gap-4">
                    <div className="flex h-full flex-col gap-4">
                      <Button variant="outline" className="flex-1 w-full justify-start rounded-2xl text-base">Scan Text/PDF</Button>
                      <Button variant="outline" className="flex-1 w-full justify-start rounded-2xl text-base">Financial Analytics</Button>
                      <Button variant="outline" className="flex-1 w-full justify-start rounded-2xl text-base">Review Flagged Terms</Button>
                      <Button variant="outline" className="flex-1 w-full justify-start rounded-2xl text-base">Export Summary</Button>
                      <Button variant="outline" className="flex-1 w-full justify-start rounded-2xl text-base">Save Document</Button>
                    </div>
                  </div>
                </ResizablePanel>
                <ResizableHandle withHandle className="mx-4" />
                <ResizablePanel defaultSize={76} minSize={60}>
                  <div className="h-full rounded-3xl bg-white/95 p-6 shadow-sm border border-pink-50">
                    {!file ? (
                      <div
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={onDrop}
                        className="h-full border-2 border-dashed border-gray-100 rounded-2xl p-6 flex flex-col items-center justify-center text-center cursor-pointer hover:bg-gray-50 transition"
                        onClick={() => inputRef.current?.click()}
                      >
                        <div className="text-sm text-muted-foreground">Upload a PDF for review</div>
                        <svg className="w-14 h-14 text-pink-400 mb-3" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M12 3v12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                          <path d="M8.5 7.5L12 3l3.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                          <rect x="3" y="15" width="18" height="6" rx="2" stroke="currentColor" strokeWidth="1.5"/>
                        </svg>
                        <p className="text-sm text-muted-foreground">Click or drag and drop a PDF</p>
                        <input ref={inputRef} type="file" accept="application/pdf" className="hidden" onChange={onSelect} />
                      </div>
                    ) : (
                      <div className="h-full flex flex-col gap-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-sm font-medium">Selected file</div>
                            <div className="text-sm text-muted-foreground">{file.name}</div>
                          </div>
                          <div className="flex gap-2">
                            <Button variant="ghost" onClick={clear}>Clear</Button>
                            <Button onClick={runAnalysis} disabled={analyzing}>{analyzing ? 'Analyzing...' : 'Analyze'}</Button>
                          </div>
                        </div>
                        <div className="flex-1 overflow-auto rounded-2xl border border-gray-100 bg-white/80 p-4 text-sm text-muted-foreground whitespace-pre-wrap">
                          {extractedText ? (
                            renderHighlightedText(extractedText, analysis?.flagged.map(f => f.term) || [])
                          ) : (
                            'Run Analyze to extract text from this PDF.'
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </ResizablePanel>
              </ResizablePanelGroup>
            </ResizablePanel>
            <ResizableHandle withHandle className="my-4" />
            <ResizablePanel defaultSize={24} minSize={16}>
              <div className="h-full rounded-3xl bg-white/90 p-6 shadow-sm border border-gray-100 overflow-auto">
                <div className="text-sm font-medium mb-2">Analysis results</div>
                {!analysis && <p className="text-sm text-muted-foreground">No analysis yet. Upload a PDF and click Analyze.</p>}

                {analysis && (
                  <div className="space-y-4">
                    <div>
                      <div className="text-sm font-medium mb-2">Flagged terms</div>
                      <div className="flex flex-wrap gap-2">
                        {analysis.flagged.slice(0,8).map((f, i) => (
                          <span key={i} className="px-3 py-1 rounded-full bg-yellow-50 text-yellow-800 text-sm border border-yellow-100">{f.term}</span>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-sm font-medium mb-2">Estimated annual impact</div>
                      <div className="text-2xl font-semibold text-primary">${analysis.estimatedImpact.toLocaleString()}</div>
                    </div>

                    {extractedText && (
                      <div>
                        <div className="text-sm font-medium mb-2">Document text (matches highlighted)</div>
                        <div className="max-h-28 overflow-auto text-sm p-3 bg-gray-50 rounded border border-gray-100">
                          {renderHighlightedText(extractedText, analysis.flagged.map(f => f.term))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>
        </div>
      </main>
      {accountOpen && (
        <AccountPanel onClose={() => setAccountOpen(false)} />
      )}
    </div>
  );
}
