import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Button } from './ui/button';
import { jsPDF } from 'jspdf';
import { User, documentsAPI, pdfAPI, compensationAPI } from '../services/api';
import backgroundImage from './unbiasBackground.png';
import butterflyLogo from './butterflyLogo.png';
import { StoredDocument, StoredFolder } from '../types/documents';
import { toast } from 'sonner';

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
  penaltyPercent?: number;
  annualSalaryDiff?: number;
  futureValueLoss?: number;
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
  const [reviewText, setReviewText] = useState('');
  const [selectedDoc, setSelectedDoc] = useState<StoredDocument | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bottomPanelView, setBottomPanelView] = useState<'analysis' | 'financial'>('analysis');
  const [activeTerm, setActiveTerm] = useState<string | null>(null);
  const [salaryInput, setSalaryInput] = useState<number>(120000);
  const [yearsInput, setYearsInput] = useState<number>(10);
  const [marketReturnInput, setMarketReturnInput] = useState<number>(6);
  const [compPrediction, setCompPrediction] = useState<{ penaltyPercent: number; annualSalaryDiff: number; futureValueLoss: number } | null>(null);
  const [predicting, setPredicting] = useState(false);

  useEffect(() => {
    if (!openDocument) return;
    setSelectedDoc(openDocument);
    setFile(null);
    setExtractedText(openDocument.extractedText || '');
    if (openDocument.analysis) {
      const docAnalysis: any = openDocument.analysis;
      const next: AnalysisResult = {
        flagged: (docAnalysis.flagged || []).map((f: any) => ({ ...f, context: f.context || '' })),
        suggestions: docAnalysis.suggestions || [],
        estimatedImpact: docAnalysis.estimatedImpact || 0,
        penaltyPercent: docAnalysis.penaltyPercent,
        annualSalaryDiff: docAnalysis.annualSalaryDiff,
        futureValueLoss: docAnalysis.futureValueLoss,
      };
      setAnalysis(next);
      if (docAnalysis.penaltyPercent || docAnalysis.futureValueLoss) {
        setCompPrediction({
          penaltyPercent: Number(docAnalysis.penaltyPercent || 0),
          annualSalaryDiff: Number(docAnalysis.annualSalaryDiff || 0),
          futureValueLoss: Number(docAnalysis.futureValueLoss || 0),
        });
      }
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
    setReviewText('');
    setSelectedDoc(null);
    setActiveTerm(null);
    setCompPrediction(null);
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
      const result: any = await pdfAPI.analyzePDF(file, {
        salary: salaryInput,
        years: yearsInput,
        marketReturn: marketReturnInput / 100,
      });
      const server = result?._server;
      const originalText = server?.originalText || result?.originalText || '';
      let flaggedTerms = server?.flaggedTerms || result?.flaggedTerms || [];
      let totalImpact = typeof server?.totalImpact === 'number'
        ? server.totalImpact
        : (typeof result?.totalImpact === 'number' ? result.totalImpact : 0);
      const penaltyPercent = typeof server?.predictedPenaltyPercent === 'number'
        ? server.predictedPenaltyPercent
        : undefined;
      const futureValueLoss = typeof server?.predictedFutureValueLoss === 'number'
        ? server.predictedFutureValueLoss
        : undefined;
      const annualSalaryDiff = penaltyPercent ? salaryInput * penaltyPercent : undefined;

      setExtractedText(originalText || '');
      setReviewText(originalText || '');

      // Client-side safety net: if the backend missed some biased terms, scan locally using the default list
      if ((flaggedTerms?.length || 0) < 3 && originalText) {
        const existing = new Set((flaggedTerms || []).map((t: any) => (t.term || '').toLowerCase()));
        BIASED_TERMS.forEach((term) => {
          const re = new RegExp(`\b${escapeTerm(term)}\b`, 'gi');
          const matches = originalText.match(re) || [];
          if (matches.length && !existing.has(term.toLowerCase())) {
            const impact = 1800 * matches.length;
            totalImpact += impact;
            flaggedTerms = [
              ...flaggedTerms,
              ...matches.map(() => ({ term, suggestion: `Replace "${term}" with a specific behavior`, impact })),
            ];
            existing.add(term.toLowerCase());
          }
        });
      }

      if (flaggedTerms.length) {
        const flagged = flaggedTerms.map((t: any) => ({
          term: String(t.term || 'flagged'),
          context: '',
        }));
        const suggestions = flaggedTerms.map((t: any) => ({
          original: String(t.term || 'flagged'),
          rewrite: String(t.suggestion || ''),
        }));
        setAnalysis({ flagged, suggestions, estimatedImpact: totalImpact, penaltyPercent, annualSalaryDiff, futureValueLoss });
      } else {
        setAnalysis({ flagged: [], suggestions: [], estimatedImpact: 0 });
      }
      if (penaltyPercent || futureValueLoss) {
        setCompPrediction({
          penaltyPercent: penaltyPercent || 0,
          annualSalaryDiff: annualSalaryDiff || 0,
          futureValueLoss: futureValueLoss || 0,
        });
      }
      setActiveTerm(null);
    } finally {
      setAnalyzing(false);
    }
  };

  const renderHighlightedText = (text: string, terms: string[], suggestionByTerm: Record<string, string>) => {
    if (!terms.length) return <>{text}</>;
    const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const re = new RegExp(`(${escaped.join('|')})`, 'gi');
    const parts = text.split(re);
    return (
      <>
        {parts.map((part, i) => {
          const matched = terms.find((t) => t.toLowerCase() === part.toLowerCase());
          if (matched) {
            const suggestion = suggestionByTerm[matched.toLowerCase()] || suggestionByTerm[matched] || '';
            return (
              <button
                key={i}
                type="button"
                onClick={() => setActiveTerm(matched)}
                className="inline px-1 rounded bg-yellow-100 text-yellow-900 hover:bg-yellow-200 border border-yellow-200"
                title={suggestion || 'Click for suggestion'}
              >
                {part}
              </button>
            );
          }
          return <span key={i}>{part}</span>;
        })}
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

  const runCompPrediction = async () => {
    if (!reviewText.trim()) {
      toast.error('Analyze a document first so we can run the projection.');
      return;
    }
    if (!salaryInput || salaryInput <= 0) {
      toast.error('Enter a base salary to run the projection.');
      return;
    }
    setPredicting(true);
    try {
      const result = await compensationAPI.predictCompensation({
        text: reviewText,
        salary: salaryInput,
        years: yearsInput,
        marketReturn: marketReturnInput / 100,
      });
      setCompPrediction({
        penaltyPercent: Number(result.penaltyPercent || result.penalty || 0),
        annualSalaryDiff: Number(result.annualSalaryDiff || (salaryInput * (result.penaltyPercent || 0))),
        futureValueLoss: Number(result.futureValueLoss || result.predictedFutureValueLoss || 0),
      });
    } catch (err: any) {
      toast.error(err?.message || 'Prediction failed');
    } finally {
      setPredicting(false);
    }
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
        ? ({
          flagged: analysis.flagged,
          suggestions: analysis.suggestions,
          estimatedImpact: analysis.estimatedImpact,
          penaltyPercent: analysis.penaltyPercent,
          annualSalaryDiff: analysis.annualSalaryDiff,
          futureValueLoss: analysis.futureValueLoss,
        } as any)
        : undefined,
    };

    targetFolder.documents = [newDoc, ...targetFolder.documents];

    await documentsAPI.saveDocument(targetFolder.id, newDoc);
    window.alert(`Saved to ${targetFolder.name}.`);
  };

  const hasDocument = Boolean(file || selectedDoc);
  const selectedName = file?.name || selectedDoc?.name || '';
  const canAnalyze = Boolean(file);

  const suggestionByTerm = (analysis?.suggestions || []).reduce<Record<string, string>>((acc, s) => {
    acc[s.original.toLowerCase()] = s.rewrite;
    return acc;
  }, {});

  const escapeTerm = (term: string) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const remainingFlaggedCount = () => {
    if (!analysis || !reviewText) return 0;
    const terms = analysis.flagged.map(f => f.term);
    let total = 0;
    terms.forEach((t) => {
      const re = new RegExp(`\\b${escapeTerm(t)}\\b`, 'gi');
      const matches = reviewText.match(re) || [];
      total += matches.length;
    });
    return total;
  };

  const revisedImpact = () => {
    if (!analysis) return 0;
    const baselineImpact = analysis.estimatedImpact || 0;
    const initialCount = Math.max(1, analysis.flagged.length);
    const remaining = remainingFlaggedCount();
    // simple proportional reduction based on remaining flagged occurrences
    return Math.round(baselineImpact * (remaining / initialCount));
  };

  const compensationProjection = useMemo(() => {
    const r = marketReturnInput / 100;
    const years = Math.max(1, yearsInput);
    const steps = 5;
    const stepSize = years / steps;
    const points: Array<{ year: number; baseline: number; biased: number }> = [];
    const penalty = compPrediction?.penaltyPercent || 0;
    for (let i = 0; i <= steps; i++) {
      const yr = Math.round(i * stepSize);
      const base = salaryInput * Math.pow(1 + r, yr);
      const biased = base * (1 - penalty);
      points.push({ year: yr, baseline: base, biased });
    }
    const maxVal = points.reduce((m, p) => Math.max(m, p.baseline, p.biased), 1);

    // map to svg viewBox 0 0 300 100
    const mapPoints = (arr: number[]) => arr
      .map((v, idx) => {
        const x = (idx / (arr.length - 1)) * 300;
        const y = 100 - (v / maxVal) * 90; // padding top
        return `${x},${y}`;
      })
      .join(' ');

    const baselinePoints = mapPoints(points.map(p => p.baseline));
    const biasedPoints = mapPoints(points.map(p => p.biased));

    return { points, baselinePoints, biasedPoints, maxVal };
  }, [salaryInput, yearsInput, marketReturnInput, compPrediction]);

  const financeHighlights = [
    {
      title: 'Retention Calculator',
      detail: 'Biased reviews increase turnover risk by 30%, costing the company $85k per lost employee.',
      value: 85000,
      color: '#c89ab8',
    },
    {
      title: 'Promotion Velocity',
      detail: "Gendered language is delaying Sarah's promotion by 1.8 years, stalling her billable value.",
      value: 1.8,
      color: '#8bb8e8',
    },
    {
      title: 'Bias Tax Audit',
      detail: 'Removing these 5 biased terms across the department saves $200k in potential litigation risk.',
      value: 200000,
      color: '#9dd8a1',
    },
  ];

  const financeChart = useMemo(() => {
    // Normalized bar data for quick visualization
    const max = Math.max(...financeHighlights.map((i) => i.value || 1));
    return financeHighlights.map((item) => ({
      ...item,
      width: Math.max(12, Math.round((item.value / max) * 100)),
    }));
  }, []);

  const applySuggestion = (term: string) => {
    if (!reviewText) return;
    const suggestion = suggestionByTerm[term.toLowerCase()] || '';
    if (!suggestion) return;
    const re = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const next = reviewText.replace(re, suggestion);
    setReviewText(next);
    setActiveTerm(null);
  };

  return (
    <>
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
        {/* Top action row */}
        <div className="flex flex-wrap gap-3 mb-4">
          <Button
            variant="outline"
            className={`rounded-2xl text-base ${bottomPanelView === 'analysis' ? 'bg-primary/10 border-primary/30' : ''}`}
            onClick={() => setBottomPanelView('analysis')}
          >
            Review Flagged Terms
          </Button>
          <Button
            variant="outline"
            className={`rounded-2xl text-base ${bottomPanelView === 'financial' ? 'bg-primary/10 border-primary/30' : ''}`}
            onClick={() => setBottomPanelView('financial')}
          >
            Financial Analytics
          </Button>
          <Button
            variant="outline"
            className="rounded-2xl text-base"
            onClick={handleExportSummary}
          >
            Export Summary
          </Button>
          <Button
            variant="outline"
            className="rounded-2xl text-base"
            onClick={handleSaveDocument}
          >
            Save Document
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {/* Left: upload + document viewer */}
          <div className="lg:col-span-2 space-y-4">
            <div className="rounded-3xl bg-white/95 p-6 shadow-sm border border-pink-50 min-h-[720px]">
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
                <div className="flex flex-col gap-4 h-full">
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
                    {reviewText ? (
                      renderHighlightedText(
                        reviewText,
                        analysis?.flagged.map(f => f.term) || [],
                        suggestionByTerm,
                      )
                    ) : (
                      canAnalyze
                        ? 'Run Analyze to extract text from this PDF.'
                        : 'This saved document has no extracted text.'
                    )}
                  </div>
                  {activeTerm && (
                    <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                      <div className="font-semibold">Suggestion for “{activeTerm}”</div>
                      <div className="text-sm">{suggestionByTerm[activeTerm.toLowerCase()] || 'No suggestion provided.'}</div>
                      <div className="mt-2 flex items-center gap-2">
                        <Button size="sm" onClick={() => applySuggestion(activeTerm)}>Replace in text</Button>
                        <Button size="sm" variant="secondary" onClick={() => setActiveTerm(null)}>Close</Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right: analysis + financial insight */}
          <div className="space-y-4">
            <div className="rounded-3xl bg-white/90 p-6 shadow-sm border border-gray-100">
              <div className="text-sm font-medium mb-2">Analysis results</div>
              {!analysis && <p className="text-sm text-muted-foreground">No analysis yet. Upload a PDF and click Analyze.</p>}

              {analysis && (
                <div className="space-y-4">
                  <div>
                    <div className="text-sm font-medium mb-2">Flagged terms</div>
                    {analysis.flagged.length ? (
                      <div className="flex flex-wrap gap-2">
                        {analysis.flagged.slice(0,8).map((f, i) => (
                          <span
                            key={i}
                            className="px-3 py-1 rounded-full border text-sm bg-yellow-50 border-yellow-100 text-yellow-800"
                          >
                            {f.term}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">No flagged terms found.</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-3xl bg-white/90 p-6 shadow-sm border border-gray-100 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium">Finance impact tracker</div>
                  <p className="text-xs text-muted-foreground">Retention, promotion velocity, and bias tax in one view.</p>
                </div>
                <Button size="sm" variant="outline" onClick={runCompPrediction} disabled={predicting || !hasDocument}>
                  {predicting ? 'Running...' : 'Refresh with latest analysis'}
                </Button>
              </div>
              <div className="rounded-2xl border border-purple-100 bg-white/80 p-4">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Retention & risk</div>
                    <div className="text-sm text-muted-foreground">Visualized cost and time impact</div>
                  </div>
                  <div className="text-xs text-muted-foreground">Live</div>
                </div>
                <div className="space-y-3">
                  {financeChart.map((item, idx) => (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>{item.title}</span>
                        <span className="font-medium text-foreground">
                          {item.title === 'Promotion Velocity' ? `${item.value.toFixed(1)} yrs` : `$${item.value.toLocaleString()}`}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-gray-100 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${item.width}%`, backgroundColor: item.color, transition: 'width 0.3s ease' }}
                        ></div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-4">
                  <div className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Salary trajectory</div>
                  <svg
                    className="mt-2 h-24 w-full"
                    viewBox="0 0 300 100"
                    role="img"
                    aria-label="Salary trajectory with and without bias"
                  >
                    <polyline
                      fill="none"
                      stroke="#c89ab8"
                      strokeWidth="3"
                      strokeLinecap="round"
                      points={compensationProjection.baselinePoints}
                    />
                    <polyline
                      fill="none"
                      stroke="#e3a3c1"
                      strokeWidth="3"
                      strokeLinecap="round"
                      points={compensationProjection.biasedPoints}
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
              </div>

              <div className="space-y-3 pt-1">
                {financeHighlights.map((item, idx) => (
                  <div key={idx} className="rounded-2xl border border-gray-100 bg-white/80 p-3 shadow-[0_1px_4px_rgba(0,0,0,0.03)]">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-semibold text-foreground">{item.title}</div>
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }}></span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1 leading-snug">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
    </>
  );
}
