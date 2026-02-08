import React, { useState, useRef, useEffect } from 'react';
import { Button } from './ui/button';
import { jsPDF } from 'jspdf';
import { User, documentsAPI, pdfAPI } from '../services/api';
import backgroundImage from './unbiasBackground.png';
import butterflyLogo from './butterflyLogo.png';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from './ui/resizable';
import { StoredDocument, StoredFolder } from '../types/documents';

interface HomeProps {
  user: User;
  onLogout?: () => void;
  onOpenDocuments?: () => void;
  openDocument?: StoredDocument | null;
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

export default function Home({ user, onLogout, onOpenDocuments, openDocument }: HomeProps) {
  const [file, setFile] = useState<File | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [extractedText, setExtractedText] = useState('');
  const [selectedDoc, setSelectedDoc] = useState<StoredDocument | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bottomPanelView, setBottomPanelView] = useState<'analysis' | 'financial'>('analysis');

  useEffect(() => {
    if (!openDocument) return;
    setSelectedDoc(openDocument);
    setFile(null);
    setExtractedText(openDocument.extractedText || '');
    if (openDocument.analysis) {
      const next: AnalysisResult = {
        flagged: (openDocument.analysis.flagged || []).map(f => ({ ...f, context: f.context || '' })),
        suggestions: openDocument.analysis.suggestions || [],
        estimatedImpact: openDocument.analysis.estimatedImpact || 0,
      };
      setAnalysis(next);
    } else {
      setAnalysis(null);
    }
  }, [openDocument]);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer?.files?.[0];
    if (f) {
      setSelectedDoc(null);
      setFile(f);
    }
  };

  const onSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      setSelectedDoc(null);
      setFile(f);
    }
  };

  const clear = () => {
    setFile(null);
    setAnalysis(null);
    setExtractedText('');
    setSelectedDoc(null);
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
        setAnalysis({ flagged: [], suggestions: [], estimatedImpact: 0 });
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

  const handleExportSummary = () => {
    if (!file && !selectedDoc) {
      window.alert('Cant export empty file results');
      return;
    }
    const doc = new jsPDF({ unit: 'pt', format: 'letter' });
    const margin = 48;
    let y = 64;

    doc.setFont('times', 'bold');
    doc.setFontSize(18);
    doc.text('Unbias Summary', margin, y);

    y += 28;
    doc.setFont('times', 'normal');
    doc.setFontSize(12);
    doc.text('Flagged terms', margin, y);

    y += 18;
    const flaggedTerms = analysis?.flagged || [];
    if (!flaggedTerms.length) {
      doc.text('No flagged terms found.', margin, y);
      y += 18;
    } else {
      flaggedTerms.slice(0, 12).forEach((term) => {
        doc.text(`- ${term.term}`, margin, y);
        y += 16;
      });
    }

    y = Math.max(y + 12, 360);
    doc.setFont('times', 'bold');
    doc.setFontSize(12);
    doc.text('Salary progression', margin, y);

    const chartTop = y + 14;
    const chartHeight = 120;
    const chartWidth = 440;

    doc.setDrawColor(212, 198, 214);
    doc.rect(margin, chartTop, chartWidth, chartHeight);

    doc.setDrawColor(200, 154, 184);
    doc.setLineWidth(2);
    doc.line(margin + 10, chartTop + 90, margin + 150, chartTop + 70);
    doc.line(margin + 150, chartTop + 70, margin + 300, chartTop + 40);
    doc.line(margin + 300, chartTop + 40, margin + 430, chartTop + 20);

    doc.setDrawColor(227, 163, 193);
    doc.line(margin + 10, chartTop + 95, margin + 150, chartTop + 80);
    doc.line(margin + 150, chartTop + 80, margin + 300, chartTop + 60);
    doc.line(margin + 300, chartTop + 60, margin + 430, chartTop + 45);

    const legendTop = chartTop + chartHeight + 18;
    doc.setFont('times', 'normal');
    doc.setFontSize(10);
    doc.text('Baseline progression', margin + 14, legendTop);
    doc.text('Bias-affected progression', margin + 160, legendTop);

    doc.save('unbias-summary.pdf');
  };

  const handleSaveDocument = async () => {
    if (!file) {
      window.alert('Upload a PDF before saving.');
      return;
    }

    const folders = await documentsAPI.listFolders();
    const folderHint = folders.length
      ? `Existing folders: ${folders.map((f) => f.name).join(', ')}`
      : 'No folders yet. Create one now.';
    const targetName = window.prompt(`Save to which folder? ${folderHint}`);

    if (!targetName || !targetName.trim()) return;

    const trimmedName = targetName.trim();
    const existingFolder = folders.find((f) => f.name.toLowerCase() === trimmedName.toLowerCase());
    const targetFolder: StoredFolder = existingFolder
      ? existingFolder
      : await documentsAPI.createFolder(trimmedName);

    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    const newDoc: StoredDocument = {
      id: `doc-${Date.now()}`,
      name: file.name,
      updatedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      size: `${sizeKb} KB`,
      extractedText: extractedText || undefined,
      analysis: analysis
        ? {
          flagged: analysis.flagged,
          suggestions: analysis.suggestions,
          estimatedImpact: analysis.estimatedImpact,
        }
        : undefined,
    };

    targetFolder.documents = [newDoc, ...targetFolder.documents];

    await documentsAPI.saveDocument(targetFolder.id, newDoc);
    window.alert(`Saved to ${targetFolder.name}.`);
  };

  const hasDocument = Boolean(file || selectedDoc);
  const selectedName = file?.name || selectedDoc?.name || '';
  const canAnalyze = Boolean(file);

  return (
    <div
      className="min-h-screen bg-cover bg-center bg-no-repeat bg-fixed text-foreground"
      style={{ backgroundImage: `url(${backgroundImage})`, backgroundPosition: '50% 35%' }}
    >
      <header className="max-w-6xl mx-auto px-6 py-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl">
            <img src={butterflyLogo} alt="Unbias logo" className="h-7 w-7 object-contain" />
          </div>
          <div>
            <div className="text-xl font-serif">unbias.</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <button
              onClick={() => setMenuOpen((s) => !s)}
              className="inline-flex items-center gap-3 px-3 py-1 rounded-full bg-transparent"
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-r from-primary to-purple-300 text-white flex items-center justify-center font-semibold">{user?.name ? user.name.charAt(0).toUpperCase() : 'U'}</div>
              <div className="text-sm">{user?.name ?? 'My Account'}</div>
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-2 w-44 bg-white rounded shadow p-2 border border-gray-100">
                <button
                  onClick={() => { setMenuOpen(false); onOpenDocuments && onOpenDocuments(); }}
                  className="w-full text-left px-2 py-2 text-sm"
                >
                  My Documents
                </button>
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
                <ResizablePanel defaultSize={24} minSize={24} maxSize={32}>
                  <div className="h-full rounded-3xl bg-white/90 p-6 shadow-sm border border-pink-50 flex flex-col gap-4">
                    <div className="flex h-full flex-col gap-4">
                      <Button
                        variant="outline"
                        className={`flex-1 w-full justify-start rounded-2xl text-base ${bottomPanelView === 'analysis' ? 'bg-primary/20 border-transparent' : ''}`}
                        onClick={() => setBottomPanelView('analysis')}
                      >
                        Review Flagged Terms
                      </Button>
                      <Button
                        variant="outline"
                        className={`flex-1 w-full justify-start rounded-2xl text-base ${bottomPanelView === 'financial' ? 'bg-primary/20 border-transparent' : ''}`}
                        onClick={() => setBottomPanelView('financial')}
                      >
                        Financial Analytics
                      </Button>
                      <Button
                        variant="outline"
                        className="flex-1 w-full justify-start rounded-2xl text-base"
                        onClick={handleExportSummary}
                      >
                        Export Summary
                      </Button>
                      <Button
                        variant="outline"
                        className="flex-1 w-full justify-start rounded-2xl text-base"
                        onClick={handleSaveDocument}
                      >
                        Save Document
                      </Button>
                    </div>
                  </div>
                </ResizablePanel>
                <ResizableHandle withHandle className="mx-4" />
                <ResizablePanel defaultSize={76} minSize={60}>
                  <div className="h-full rounded-3xl bg-white/95 p-6 shadow-sm border border-pink-50">
                    {!hasDocument ? (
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
                            <div className="text-sm font-medium">Selected document</div>
                            <div className="text-sm text-muted-foreground">{selectedName}</div>
                          </div>
                          <div className="flex gap-2">
                            <Button variant="ghost" onClick={clear}>Clear</Button>
                            {canAnalyze ? (
                              <Button onClick={runAnalysis} disabled={analyzing}>{analyzing ? 'Analyzing...' : 'Analyze'}</Button>
                            ) : (
                              <span className="text-xs text-muted-foreground self-center">Saved document</span>
                            )}
                          </div>
                        </div>
                        <div className="flex-1 overflow-auto rounded-2xl border border-gray-100 bg-white/80 p-4 text-sm text-muted-foreground whitespace-pre-wrap">
                          {extractedText ? (
                            renderHighlightedText(extractedText, analysis?.flagged.map(f => f.term) || [])
                          ) : (
                            canAnalyze
                              ? 'Run Analyze to extract text from this PDF.'
                              : 'This saved document has no extracted text.'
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
                {bottomPanelView === 'analysis' ? (
                  <>
                    <div className="text-sm font-medium mb-2">Analysis results</div>
                    {!analysis && <p className="text-sm text-muted-foreground">No analysis yet. Upload a PDF and click Analyze.</p>}

                    {analysis && (
                      <div className="space-y-4">
                        <div>
                          <div className="text-sm font-medium mb-2">Flagged terms</div>
                          {analysis.flagged.length ? (
                            <div className="flex flex-wrap gap-2">
                              {analysis.flagged.slice(0,8).map((f, i) => (
                                <span key={i} className="px-3 py-1 rounded-full bg-yellow-50 text-yellow-800 text-sm border border-yellow-100">{f.term}</span>
                              ))}
                            </div>
                          ) : (
                            <p className="text-sm text-muted-foreground">No flagged terms found.</p>
                          )}
                        </div>

                        <div>
                          <div className="text-sm font-medium mb-2">Estimated annual impact</div>
                          <div className="text-2xl font-semibold text-primary">${analysis.estimatedImpact.toLocaleString()}</div>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-medium">Financial analytics</div>
                      <button
                        type="button"
                        className="text-xs text-primary"
                        onClick={() => setBottomPanelView('analysis')}
                      >
                        Back to results
                      </button>
                    </div>
                    {!hasDocument ? (
                      <p className="text-sm text-muted-foreground">Upload and analyze a PDF to generate salary projections.</p>
                    ) : (
                      <>
                        <p className="text-sm text-muted-foreground">
                          AI-generated predictive curves will compare projected salary progression when biased language continues
                          versus a neutral-feedback baseline.
                        </p>
                        <div className="rounded-2xl border border-purple-100 bg-white/80 p-4">
                          <div className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Salary progression</div>
                          <svg
                            className="mt-3 h-24 w-full"
                            viewBox="0 0 300 80"
                            role="img"
                            aria-label="Salary progression comparison"
                          >
                            <path
                              d="M10 60 C 70 55, 120 45, 170 35 S 260 20, 290 12"
                              fill="none"
                              stroke="#c89ab8"
                              strokeWidth="3"
                              strokeLinecap="round"
                            />
                            <path
                              d="M10 62 C 70 60, 120 54, 170 48 S 260 40, 290 34"
                              fill="none"
                              stroke="#e3a3c1"
                              strokeWidth="3"
                              strokeLinecap="round"
                            />
                          </svg>
                          <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-2">
                              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#c89ab8' }}></span>
                              Baseline progression
                            </span>
                            <span className="inline-flex items-center gap-2">
                              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#e3a3c1' }}></span>
                              Bias-affected progression
                            </span>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>
        </div>
      </main>
    </div>
  );
}
