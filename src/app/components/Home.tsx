import React, { useState, useRef } from 'react';
import { Button } from './ui/button';
import { User } from '../services/api';
import { accountAPI } from '../services/api';
import AccountPanel from './AccountPanel';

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
    // Simulate work and simple extraction for demo purposes
    await new Promise((r) => setTimeout(r, 700));
    const result = fakeAnalyze(file.name);
    setAnalysis(result);
    setExtractedText(`Sample extracted text from ${file.name}. This document mentions aggressive and emotional behavior in places.`);
    setAnalyzing(false);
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
    <div className="min-h-screen bg-gradient-to-b from-white via-rose-50 to-purple-50">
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

      <main className="max-w-6xl mx-auto px-6 py-12">
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <h1 className="text-4xl md:text-5xl font-serif leading-tight">Detect biased language in performance reviews — and rewrite for impact</h1>
            <p className="text-lg text-muted-foreground max-w-xl">Upload performance reviews, highlight biased descriptors, get neutral rewrite suggestions and a projected compensation impact if this language persists.</p>

            <div className="flex flex-wrap gap-4">
              <div className="bg-white rounded-2xl shadow-sm p-4 border border-gray-100">
                <div className="text-sm font-medium">Flag biased words</div>
                <div className="text-xs text-muted-foreground">Find terms like "aggressive" or "emotional"</div>
              </div>
              <div className="bg-white rounded-2xl shadow-sm p-4 border border-gray-100">
                <div className="text-sm font-medium">Rewrite suggestions</div>
                <div className="text-xs text-muted-foreground">Turn labels into performance descriptions</div>
              </div>
              <div className="bg-white rounded-2xl shadow-sm p-4 border border-gray-100">
                <div className="text-sm font-medium">Impact projection</div>
                <div className="text-xs text-muted-foreground">See potential compensation effects</div>
              </div>
            </div>
          </div>

          <div>
            <div className="bg-white rounded-3xl shadow-xl p-6 border border-pink-50">
              <div className="text-sm text-muted-foreground">Upload a PDF for review</div>
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={onDrop}
                className="mt-4 border-2 border-dashed border-gray-100 rounded-xl p-6 flex flex-col items-center justify-center text-center cursor-pointer hover:bg-gray-50 transition"
                onClick={() => inputRef.current?.click()}
              >
                <svg className="w-14 h-14 text-pink-400 mb-3" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M12 3v12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M8.5 7.5L12 3l3.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  <rect x="3" y="15" width="18" height="6" rx="2" stroke="currentColor" strokeWidth="1.5"/>
                </svg>
                <p className="text-sm text-muted-foreground">Click or drag and drop a PDF</p>
                <input ref={inputRef} type="file" accept="application/pdf" className="hidden" onChange={onSelect} />
              </div>

              {file && (
                <div className="mt-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium">Selected file</div>
                      <div className="text-sm text-muted-foreground">{file.name}</div>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="ghost" onClick={clear}>Clear</Button>
                      <Button onClick={runAnalysis} disabled={analyzing}>{analyzing ? 'Analyzing…' : 'Analyze'}</Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="mt-12 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl shadow p-6 border border-gray-100">
            <h3 className="text-lg font-medium mb-3">Analysis results</h3>
            {!analysis && <p className="text-sm text-muted-foreground">No analysis yet — upload a PDF and click <strong>Analyze</strong>.</p>}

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
                  <div className="text-sm font-medium mb-2">Suggested rewrites</div>
                  <ul className="list-decimal pl-5 space-y-1 text-sm">
                    {analysis.suggestions.map((s, i) => (
                      <li key={i}><span className="text-muted-foreground">{s.original}</span> → <span>{s.rewrite}</span></li>
                    ))}
                  </ul>
                </div>

                <div>
                  <div className="text-sm font-medium mb-2">Estimated annual compensation impact</div>
                  <div className="text-2xl font-semibold text-primary">${analysis.estimatedImpact.toLocaleString()}</div>
                </div>

                {extractedText && (
                  <div>
                    <div className="text-sm font-medium mb-2">Document text (matches highlighted)</div>
                    <div className="max-h-48 overflow-auto text-sm p-3 bg-gray-50 rounded border border-gray-100">
                      {renderHighlightedText(extractedText, analysis.flagged.map(f => f.term))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl shadow p-6 border border-gray-100">
            <h4 className="font-medium mb-2">5‑Year impact projection</h4>
            {analysis ? (
              <div>
                <div className="text-sm text-muted-foreground mb-2">Projected yearly impact (growth 3%). Total shown below.</div>
                <div className="bg-white p-3 rounded">
                  {(() => {
                    const years = 5;
                    const growth = 0.03;
                    const vals = Array.from({ length: years }, (_, i) => Math.round(analysis.estimatedImpact * Math.pow(1 + growth, i)));
                    const total = vals.reduce((s, v) => s + v, 0);
                    return (
                      <div className="space-y-3">
                        <div className="flex items-center gap-3">
                          {vals.map((v, i) => (
                            <div key={i} className="flex-1 text-center">
                              <div className="text-sm font-semibold">${v.toLocaleString()}</div>
                              <div className="text-xs text-muted-foreground">Y{i+1}</div>
                            </div>
                          ))}
                        </div>
                        <div className="text-xs text-muted-foreground">Total over 5 years: <strong>${total.toLocaleString()}</strong></div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            ) : (
              <div className="text-sm text-muted-foreground">No projection yet — run an analysis to see projections.</div>
            )}
          </div>
        </section>
      </main>
      {accountOpen && (
        <AccountPanel onClose={() => setAccountOpen(false)} />
      )}
    </div>
  );
}
