import React, { useState, useRef } from 'react';
import { Button } from './ui/button';

interface HomeProps {
  onOpenLogin: () => void;
  onOpenSignup: () => void;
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

function fakeAnalyze(filename: string): AnalysisResult {
  // Simple deterministic fake analysis based on filename characters
  const seed = filename.split('').reduce((s, c) => s + c.charCodeAt(0), 0);
  const count = (seed % 4) + 1;
  const flagged = [] as { term: string; context: string }[];
  const suggestions = [] as { original: string; rewrite: string }[];
  for (let i = 0; i < count; i++) {
    const term = BIASED_TERMS[(seed + i) % BIASED_TERMS.length];
    flagged.push({ term, context: `Found phrase near "${term}" in sentence ${i + 1}.` });
    suggestions.push({ original: `…${term}…`, rewrite: `Replace with specific, performance-based behavior description (e.g. "took initiative on X project").` });
  }
  const estimatedImpact = count * 2500 + ((seed % 5) * 1000);
  return { flagged, suggestions, estimatedImpact };
}

export default function Home({ onOpenLogin, onOpenSignup }: HomeProps) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleFile = (f: File | null) => {
    if (!f) return;
    if (f.type !== 'application/pdf') {
      alert('Please upload a PDF file.');
      return;
    }
    setFile(f);
    setPreviewUrl(URL.createObjectURL(f));
    setAnalysis(null);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0] ?? null;
    handleFile(f);
  };

  const onSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    handleFile(f);
  };

  const clear = () => {
    setFile(null);
    setAnalysis(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    if (inputRef.current) inputRef.current.value = '';
  };

  const runAnalysis = async () => {
    if (!file) return;
    setAnalyzing(true);
    // Placeholder: in future send file to backend for real analysis
    await new Promise((r) => setTimeout(r, 700));
    const result = fakeAnalyze(file.name);
    setAnalysis(result);
    setAnalyzing(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-rose-50 via-pink-50 to-purple-50 p-6">
      <div className="w-full max-w-5xl grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
        <div className="bg-white/95 rounded-2xl shadow-lg p-6 border border-pink-100">
          <h1 className="text-2xl font-serif mb-2">Bias Detection — Upload a performance review (PDF)</h1>
          <p className="text-sm text-muted-foreground mb-4">Upload a PDF containing a performance review. The tool will flag potentially biased descriptors, suggest neutral rewrites, and estimate possible compensation impact if this language persists.</p>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDrop}
            className="border-2 border-dashed border-pink-100 rounded-xl p-6 flex flex-col items-center justify-center text-center cursor-pointer hover:bg-pink-50 transition"
            onClick={() => inputRef.current?.click()}
          >
            <svg className="w-12 h-12 text-pink-400 mb-3" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M12 3v12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M8.5 7.5L12 3l3.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              <rect x="3" y="15" width="18" height="6" rx="2" stroke="currentColor" strokeWidth="1.5"/>
            </svg>
            <p className="text-sm text-muted-foreground">Click or drag and drop a PDF file (performance review)</p>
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

              <div className="mt-4">
                {previewUrl ? (
                  <object data={previewUrl} type="application/pdf" width="100%" height={360}>
                    <p>Your browser does not support embedded PDFs. <a href={previewUrl} target="_blank" rel="noreferrer" className="text-primary">Open PDF</a></p>
                  </object>
                ) : (
                  <div className="text-sm text-muted-foreground">Preview not available</div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-6">
          <div className="bg-white/95 rounded-2xl shadow-lg p-6 border border-pink-100">
            <h3 className="text-lg font-medium mb-2">Analysis results</h3>
            {!analysis && <p className="text-sm text-muted-foreground">No analysis yet — upload and click <strong>Analyze</strong> to see flagged language, rewrite suggestions, and an estimated compensation impact.</p>}

            {analysis && (
              <div className="space-y-4">
                <div>
                  <div className="text-sm font-medium mb-2">Flagged terms</div>
                  <ul className="list-disc pl-5 space-y-1 text-sm">
                    {analysis.flagged.map((f, i) => (
                      <li key={i}><strong className="capitalize">{f.term}</strong>: {f.context}</li>
                    ))}
                  </ul>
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
                  <div className="text-2xl font-semibold">${analysis.estimatedImpact.toLocaleString()}</div>
                  <div className="mt-3">
                    <svg width="100%" height="60" viewBox="0 0 300 60" className="bg-white/0">
                      <rect x="0" y="10" width="300" height="40" rx="4" fill="#f3f4f6" />
                      <rect x="10" y="15" width={(Math.min(1, analysis.estimatedImpact / 15000) * 280).toString()} height="30" rx="3" fill="#fb7185" />
                    </svg>
                    <div className="text-xs text-muted-foreground mt-1">Chart shows relative impact vs. a 15k scale</div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white/95 rounded-2xl shadow-sm p-6 border border-pink-50 text-sm text-muted-foreground">
            <h4 className="font-medium mb-2">About this tool</h4>
            <p>This project scans performance reviews for biased language (e.g., "aggressive", "emotional") and suggests neutral, performance-based alternatives. Eventually it will predict compensation impact and allow authenticated users to run batch analyses.</p>
            <div className="mt-3 flex gap-3">
              <Button onClick={onOpenLogin}>Sign in</Button>
              <Button variant="outline" onClick={onOpenSignup}>Create account</Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
